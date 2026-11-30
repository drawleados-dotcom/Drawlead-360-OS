import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PsJobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { AutoAudit, createWithCode, userName, userNames } from '../automotive/auto-common';
import { OPEN_PS, PsSettings, psJobScope, readSettings } from './ps-common';
import { CompleteDto, CreatePsJobDto, PsActionDto, PsJobDto, PsLineDto, PsPaymentDto, PsSearchQuery, ScheduleDto } from './ps.dto';

type Tx = Prisma.TransactionClient;
const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;
/** The quote can change until the job is scheduled. */
const QUOTE_EDITABLE: PsJobStatus[] = ['REQUESTED', 'QUOTED', 'ACCEPTED', 'DECLINED'];
const BUSY: PsJobStatus[] = ['SCHEDULED', 'IN_PROGRESS'];

export const PS_STATUS_LABEL: Record<PsJobStatus, string> = {
  REQUESTED: 'New request',
  QUOTED: 'Quote sent',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  SCHEDULED: 'Scheduled',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

const can = (tenant: TenantContext, user: AuthUser, perm: string) => user.isSuperAdmin || tenant.permissions.has(perm);

@Injectable()
export class PsJobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AutoAudit,
  ) {}

  async settings(tenant: TenantContext): Promise<PsSettings> {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    return readSettings(biz.settings, biz.industryKey);
  }

  // ── Read ────────────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: PsSearchQuery) {
    const term = q.q?.trim();
    const status = q.status === 'OPEN' ? { in: [...OPEN_PS] as PsJobStatus[] } : q.status && q.status !== 'ALL' ? (q.status as PsJobStatus) : undefined;
    const rows = await this.prisma.psJob.findMany({
      where: {
        businessId: tenant.businessId,
        ...psJobScope(tenant, user),
        ...(status ? { status } : {}),
        ...(term
          ? {
              AND: [
                {
                  OR: [
                    { number: { contains: term, mode: 'insensitive' } },
                    { service: { contains: term, mode: 'insensitive' } },
                    { siteAddress: { contains: term, mode: 'insensitive' } },
                    { customer: { name: { contains: term, mode: 'insensitive' } } },
                    { customer: { phone: { contains: term } } },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { customer: { select: { id: true, name: true, phone: true } }, invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true } } },
    });
    const names = await userNames(this.prisma, rows.flatMap((r) => [r.leadUserId, ...r.teamUserIds]));
    return rows.map((r) => ({
      ...r,
      lead: r.leadUserId ? names.get(r.leadUserId) ?? null : null,
      team: r.teamUserIds.map((id) => names.get(id) ?? 'Staff'),
      checklistDone: Array.isArray(r.checklist) ? (r.checklist as { done: boolean }[]).filter((c) => c.done).length : 0,
      checklistTotal: Array.isArray(r.checklist) ? (r.checklist as unknown[]).length : 0,
    }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const j = await this.prisma.psJob.findFirst({
      where: { id, businessId: tenant.businessId, ...psJobScope(tenant, user) },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, address: true } },
        lines: { orderBy: { createdAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' } },
        invoice: { include: { payments: { orderBy: { date: 'asc' }, select: { id: true, amount: true, date: true, method: true, reference: true } } } },
      },
    });
    if (!j) throw new NotFoundException('Job not found');
    const names = await userNames(this.prisma, [j.leadUserId, j.completedByUserId, ...j.teamUserIds]);
    const settings = await this.settings(tenant);
    return {
      ...j,
      statusLabel: PS_STATUS_LABEL[j.status],
      lead: j.leadUserId ? names.get(j.leadUserId) ?? null : null,
      team: j.teamUserIds.map((tid) => ({ id: tid, name: names.get(tid) ?? 'Staff' })),
      completedBy: j.completedByUserId ? names.get(j.completedByUserId) ?? null : null,
      outstanding: j.invoice && j.invoice.status !== 'VOID' ? Math.max(0, j.invoice.total - j.invoice.amountPaid) : 0,
      requireQuote: settings.requireQuote,
      jobLabel: settings.jobLabel,
      paymentInstructions: settings.paymentInstructions,
    };
  }

  // ── Create & edit ───────────────────────────────────────────────────────────
  async create(tenant: TenantContext, user: AuthUser | null, dto: CreatePsJobDto, source: 'STAFF' | 'PORTAL', meta?: RequestMeta) {
    const businessId = tenant.businessId;
    const customer = await this.prisma.customer.findFirst({ where: { id: dto.customerId, businessId }, select: { id: true, address: true } });
    if (!customer) throw new BadRequestException('Customer does not belong to this business');
    const siteAddress = dto.siteAddress?.trim() || customer.address;
    if (!siteAddress) throw new BadRequestException('Enter the site address');
    const settings = await this.settings(tenant);
    const def = settings.services.find((x) => x.name === dto.service);
    const actor = user ? await userName(this.prisma, user.id) : 'Customer';
    const job = await this.prisma.$transaction(async (tx) => {
      const created = await createWithCode(
        'SJ-',
        () => tx.psJob.count({ where: { businessId } }),
        async (code) => !!(await tx.psJob.findFirst({ where: { businessId, number: code }, select: { id: true } })),
        (number) =>
          tx.psJob.create({
            data: {
              businessId, number, customerId: customer.id, service: dto.service.trim(), description: dto.description.trim(), siteAddress,
              siteType: dto.siteType ?? null, siteArea: dto.siteArea ?? null, preferredDate: dto.preferredDate ? new Date(`${dto.preferredDate}T00:00:00.000Z`) : null,
              source, taxRate: settings.taxRate, createdByUserId: user?.id ?? null,
            },
          }),
      );
      if (def && (dto.prefill ?? true)) {
        const qty = def.unit === 'sq ft' && dto.siteArea ? dto.siteArea : 1;
        await tx.psJobLine.create({ data: { businessId, jobId: created.id, description: def.name, quantity: qty, unit: def.unit, rate: def.rate, amount: Math.round(qty * def.rate) } });
      }
      await this.event(tx, tenant, created.id, 'created', 'REQUESTED', source === 'PORTAL' ? 'Requested by the customer online' : 'Request taken', user?.id ?? null, actor);
      await this.recompute(tx, created.id);
      return created;
    });
    await this.audit.log(tenant, user, 'PsJob', 'psvc.job.created', job.id, meta, { number: job.number, source });
    return job;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: PsJobDto, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    if (j.status === 'COMPLETED' || j.status === 'CANCELLED') throw new BadRequestException('This job is closed');
    const { preferredDate, discount, ...rest } = dto;
    await this.prisma.$transaction(async (tx) => {
      await tx.psJob.update({
        where: { id },
        data: { ...rest, ...(preferredDate !== undefined ? { preferredDate: preferredDate ? new Date(`${preferredDate}T00:00:00.000Z`) : null } : {}), ...(discount !== undefined && QUOTE_EDITABLE.includes(j.status) ? { discount } : {}) },
      });
      if (discount !== undefined) {
        if (!QUOTE_EDITABLE.includes(j.status)) throw new BadRequestException('The price can’t change once the job is scheduled');
        await this.recompute(tx, id);
        await this.quoteChanged(tx, tenant, user, j.status, id);
      }
    });
    await this.audit.log(tenant, user, 'PsJob', 'psvc.job.updated', id, meta);
    return this.get(tenant, user, id);
  }

  async addLine(tenant: TenantContext, user: AuthUser, id: string, dto: PsLineDto, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    if (!QUOTE_EDITABLE.includes(j.status)) throw new BadRequestException('The quote can’t change once the job is scheduled');
    await this.prisma.$transaction(async (tx) => {
      await tx.psJobLine.create({ data: { businessId: tenant.businessId, jobId: id, description: dto.description.trim(), quantity: dto.quantity, unit: dto.unit.trim(), rate: dto.rate, amount: Math.round(dto.quantity * dto.rate) } });
      await this.recompute(tx, id);
      await this.quoteChanged(tx, tenant, user, j.status, id);
    });
    await this.audit.log(tenant, user, 'PsJob', 'psvc.job.line_added', id, meta, { description: dto.description });
    return this.get(tenant, user, id);
  }

  async removeLine(tenant: TenantContext, user: AuthUser, id: string, lineId: string, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    if (!QUOTE_EDITABLE.includes(j.status)) throw new BadRequestException('The quote can’t change once the job is scheduled');
    const n = await this.prisma.psJobLine.deleteMany({ where: { id: lineId, jobId: id, businessId: tenant.businessId } });
    if (!n.count) throw new NotFoundException('Line not found');
    await this.prisma.$transaction(async (tx) => {
      await this.recompute(tx, id);
      await this.quoteChanged(tx, tenant, user, j.status, id);
    });
    await this.audit.log(tenant, user, 'PsJob', 'psvc.job.line_removed', id, meta);
    return this.get(tenant, user, id);
  }

  // ── Workflow ────────────────────────────────────────────────────────────────
  async action(tenant: TenantContext, user: AuthUser, id: string, dto: PsActionDto, meta: RequestMeta) {
    const manage = can(tenant, user, 'psvc.job.manage');
    if (!manage && !(dto.action === 'start' && can(tenant, user, 'psvc.job.work'))) throw new ForbiddenException('You can’t do this on a job');
    const j = await this.load(tenant, user, id);
    const settings = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const lines = await this.prisma.psJobLine.count({ where: { jobId: id } });
    const from = (allowed: PsJobStatus[]) => {
      if (!allowed.includes(j.status)) throw new BadRequestException(`Can’t do that while the job is “${PS_STATUS_LABEL[j.status]}”`);
    };
    let to: PsJobStatus;
    let note = dto.note?.trim() || null;
    const extra: Prisma.PsJobUpdateInput = {};
    switch (dto.action) {
      case 'send_quote':
        from(['REQUESTED', 'DECLINED']);
        if (!lines) throw new BadRequestException('Add at least one line to the quote');
        to = 'QUOTED';
        extra.quoteRevision = { increment: 1 };
        extra.quotedAt = new Date();
        extra.quoteValidUntil = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) + settings.quoteValidDays * DAY_MS);
        note = note ?? 'Quote sent to the customer';
        break;
      case 'accept':
        from(['QUOTED']);
        to = 'ACCEPTED';
        extra.acceptedAt = new Date();
        extra.acceptedBy = `${actor} (for the customer)`;
        note = note ?? 'Quote accepted (recorded by staff)';
        break;
      case 'decline':
        from(['QUOTED']);
        to = 'DECLINED';
        note = note ?? 'Quote declined';
        break;
      case 'start':
        from(['SCHEDULED']);
        to = 'IN_PROGRESS';
        extra.startedAt = new Date();
        note = note ?? 'Work started on site';
        break;
      case 'cancel':
        from([...OPEN_PS, 'DECLINED']);
        to = 'CANCELLED';
        break;
    }
    await this.prisma.$transaction(async (tx) => {
      if (to === 'CANCELLED' && j.invoiceId) {
        const inv = await tx.invoice.findUniqueOrThrow({ where: { id: j.invoiceId } });
        if (inv.amountPaid > 0) throw new BadRequestException('This job has payments; refund them before cancelling');
        await tx.invoice.update({ where: { id: inv.id }, data: { status: 'VOID' } });
      }
      const moved = await tx.psJob.updateMany({ where: { id, status: j.status }, data: { status: to } });
      if (!moved.count) throw new ConflictException('Someone else just updated this job; reload and try again');
      if (Object.keys(extra).length) await tx.psJob.update({ where: { id }, data: extra });
      await this.event(tx, tenant, id, dto.action === 'accept' ? 'accepted' : dto.action === 'decline' ? 'declined' : dto.action === 'send_quote' ? 'quote_sent' : 'status', to, note, user.id, actor);
    });
    await this.audit.log(tenant, user, 'PsJob', `psvc.job.${dto.action}`, id, meta, { from: j.status, to });
    return this.get(tenant, user, id);
  }

  /** The customer's own decision on the quote, from the portal. */
  async customerDecision(tenant: TenantContext, user: AuthUser, id: string, accept: boolean, note?: string) {
    const j = await this.prisma.psJob.findFirst({ where: { id, businessId: tenant.businessId, customer: { userId: user.id } }, include: { customer: { select: { name: true } } } });
    if (!j) throw new NotFoundException('Job not found');
    if (j.status !== 'QUOTED') throw new BadRequestException('There is no quote waiting for your answer');
    if (j.quoteValidUntil && j.quoteValidUntil.getTime() + DAY_MS < Date.now()) throw new BadRequestException('This quote has expired; please ask for a fresh one');
    const to: PsJobStatus = accept ? 'ACCEPTED' : 'DECLINED';
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.psJob.updateMany({ where: { id, status: 'QUOTED' }, data: { status: to, ...(accept ? { acceptedAt: new Date(), acceptedBy: `${j.customer.name} (customer portal)` } : {}) } });
      if (!moved.count) throw new ConflictException('The quote just changed; reload and try again');
      await this.event(tx, tenant, id, accept ? 'accepted' : 'declined', to, note?.trim() || (accept ? 'Quote accepted by the customer' : 'Quote declined by the customer'), user.id, `${j.customer.name} (customer)`);
    });
    await this.audit.log(tenant, user, 'PsJob', accept ? 'psvc.job.customer_accepted' : 'psvc.job.customer_declined', id, undefined, { revision: j.quoteRevision });
    return { ok: true, status: to };
  }

  /** Books the team; no member can be on two jobs at the same time. */
  async schedule(tenant: TenantContext, user: AuthUser, id: string, dto: ScheduleDto, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    const settings = await this.settings(tenant);
    const allowed: PsJobStatus[] = settings.requireQuote ? ['ACCEPTED', 'SCHEDULED'] : ['REQUESTED', 'QUOTED', 'ACCEPTED', 'SCHEDULED'];
    if (!allowed.includes(j.status)) throw new BadRequestException(settings.requireQuote && ['REQUESTED', 'QUOTED'].includes(j.status) ? 'The customer has to accept the quote before the job is scheduled' : `Can’t schedule a job that is “${PS_STATUS_LABEL[j.status]}”`);
    const start = new Date(dto.start);
    const end = new Date(dto.end);
    if (!(end > start)) throw new BadRequestException('End time must be after the start time');
    if (end.getTime() - start.getTime() > 14 * DAY_MS) throw new BadRequestException('A job can’t run longer than 14 days');
    const startIst = new Date(start.getTime() + IST_MS);
    const mins = startIst.getUTCHours() * 60 + startIst.getUTCMinutes();
    if (mins < settings.openHour * 60 || mins >= settings.closeHour * 60) throw new BadRequestException(`Start between ${settings.openHour}:00 and ${settings.closeHour}:00`);
    const team = [...new Set([dto.leadUserId, ...(dto.teamUserIds ?? [])])];
    for (const uid of team) {
      const m = await this.prisma.membership.findFirst({ where: { userId: uid, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], NOT: { role: { slug: 'client' } } }, select: { id: true } });
      if (!m) throw new BadRequestException('Team member does not belong to this business');
    }
    const actor = await userName(this.prisma, user.id);
    const names = await userNames(this.prisma, team);
    const lines = (await this.prisma.psJobLine.findMany({ where: { jobId: id }, select: { description: true } })).map((l) => l.description);
    const def = settings.services.find((x) => x.name === j.service);
    await this.prisma.$transaction(async (tx) => {
      // One booking at a time per business, so two coordinators can't book the same person.
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `ps-schedule:${tenant.businessId}`);
      for (const uid of team) {
        const clash = await tx.psJob.findFirst({
          where: { businessId: tenant.businessId, id: { not: id }, status: { in: BUSY }, scheduledStart: { lt: end }, scheduledEnd: { gt: start }, OR: [{ leadUserId: uid }, { teamUserIds: { has: uid } }] },
          select: { number: true, scheduledStart: true },
        });
        if (clash) throw new ConflictException(`${names.get(uid) ?? 'A team member'} is already on ${clash.number} at that time`);
      }
      const checklist = j.checklist ?? (def?.checklist ?? []).map((label) => ({ label, done: false }));
      const moved = await tx.psJob.updateMany({ where: { id, status: j.status }, data: { status: 'SCHEDULED', scheduledStart: start, scheduledEnd: end, leadUserId: dto.leadUserId, teamUserIds: team.filter((t) => t !== dto.leadUserId), checklist: checklist as Prisma.InputJsonValue } });
      if (!moved.count) throw new ConflictException('Someone else just updated this job; reload and try again');
      const when = start.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      await this.event(tx, tenant, id, j.status === 'SCHEDULED' ? 'rescheduled' : 'scheduled', 'SCHEDULED', `${j.status === 'SCHEDULED' ? 'Rescheduled' : 'Scheduled'} for ${when} · ${team.map((t) => names.get(t) ?? 'Staff').join(', ')}`, user.id, actor);
    });
    void lines;
    await this.audit.log(tenant, user, 'PsJob', j.status === 'SCHEDULED' ? 'psvc.job.rescheduled' : 'psvc.job.scheduled', id, meta, { start: dto.start, team });
    return this.get(tenant, user, id);
  }

  async tick(tenant: TenantContext, user: AuthUser, id: string, index: number, done: boolean) {
    const j = await this.load(tenant, user, id);
    if (j.status !== 'IN_PROGRESS') throw new BadRequestException('Start the job before ticking the checklist');
    const list = Array.isArray(j.checklist) ? ([...(j.checklist as { label: string; done: boolean }[])]) : [];
    if (!list[index]) throw new NotFoundException('Checklist item not found');
    list[index] = { ...list[index], done };
    await this.prisma.psJob.update({ where: { id }, data: { checklist: list as unknown as Prisma.InputJsonValue } });
    return { ok: true, checklist: list };
  }

  async complete(tenant: TenantContext, user: AuthUser, id: string, dto: CompleteDto, meta: RequestMeta) {
    if (!can(tenant, user, 'psvc.job.work') && !can(tenant, user, 'psvc.job.manage')) throw new ForbiddenException('You can’t complete jobs');
    const j = await this.load(tenant, user, id);
    if (j.status !== 'IN_PROGRESS') throw new BadRequestException('Only jobs in progress can be completed');
    const list = Array.isArray(j.checklist) ? (j.checklist as { label: string; done: boolean }[]) : [];
    const open = list.filter((c) => !c.done).map((c) => c.label);
    const remarks = dto.remarks?.trim() || null;
    if (open.length && !remarks) throw new BadRequestException(`Tick every checklist item, or explain in the remarks why these were skipped: ${open.join(', ')}`);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.psJob.updateMany({ where: { id, status: 'IN_PROGRESS' }, data: { status: 'COMPLETED', completedAt: new Date(), completedByUserId: user.id, remarks } });
      if (!moved.count) throw new ConflictException('Someone else just updated this job');
      await this.event(tx, tenant, id, 'completed', 'COMPLETED', [`Work completed (${list.length - open.length}/${list.length} checks)`, open.length ? `skipped: ${open.join(', ')}` : null, remarks].filter(Boolean).join('. '), user.id, actor);
    });
    await this.audit.log(tenant, user, 'PsJob', 'psvc.job.completed', id, meta, { skipped: open });
    return this.get(tenant, user, id);
  }

  // ── Billing ─────────────────────────────────────────────────────────────────
  async invoice(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const j = await this.prisma.psJob.findFirst({ where: { id, businessId: tenant.businessId }, include: { lines: { orderBy: { createdAt: 'asc' } } } });
    if (!j) throw new NotFoundException('Job not found');
    if (j.invoiceId) throw new ConflictException('This job already has an invoice');
    if (j.status !== 'COMPLETED') throw new BadRequestException('Raise the invoice once the job is completed');
    if (!j.lines.length) throw new BadRequestException('Nothing to bill');
    const settings = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const inv = await this.prisma.$transaction(async (tx) => {
      const items = j.lines.map((l) => ({ description: `${l.description} (${l.unit})`, quantity: l.quantity, rate: l.rate }));
      if (j.discount > 0) items.push({ description: 'Discount', quantity: 1, rate: -j.discount });
      const created = await tx.invoice.create({
        data: {
          businessId: tenant.businessId, number: await nextInvoiceNumber(tx, tenant.businessId), customerId: j.customerId, issueDate: new Date(), dueDate: new Date(Date.now() + 7 * DAY_MS),
          status: 'SENT', category: 'PROPERTY_SERVICE', items: items as unknown as Prisma.InputJsonValue, subtotal: Math.max(0, j.subtotal - j.discount), taxRate: j.taxRate, taxAmount: j.taxAmount, total: j.total,
          notes: [`${settings.jobLabel} ${j.number} · ${j.service} · ${j.siteAddress}`, settings.paymentInstructions].filter(Boolean).join('\n'),
        },
      });
      await tx.psJob.update({ where: { id }, data: { invoiceId: created.id } });
      await this.event(tx, tenant, id, 'invoiced', null, `Invoice ${created.number} raised`, user.id, actor);
      return created;
    });
    await this.audit.log(tenant, user, 'Invoice', 'psvc.invoice.created', inv.id, meta, { job: j.number, total: inv.total });
    return this.get(tenant, user, id);
  }

  async payment(tenant: TenantContext, user: AuthUser, id: string, dto: PsPaymentDto, meta: RequestMeta) {
    const j = await this.prisma.psJob.findFirst({ where: { id, businessId: tenant.businessId }, select: { invoiceId: true, customerId: true } });
    if (!j) throw new NotFoundException('Job not found');
    if (!j.invoiceId) throw new BadRequestException('Raise the invoice first');
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: j.invoiceId! } });
      if (inv.status === 'VOID') throw new BadRequestException('This invoice is void');
      const due = inv.total - inv.amountPaid;
      if (due <= 0) throw new BadRequestException('This invoice is already paid');
      if (dto.amount > due) throw new BadRequestException(`Only ${due} is due on this invoice`);
      const paid = inv.amountPaid + dto.amount;
      const moved = await tx.invoice.updateMany({ where: { id: inv.id, amountPaid: inv.amountPaid }, data: { amountPaid: paid, status: paid >= inv.total ? 'PAID' : 'PARTIAL' } });
      if (!moved.count) throw new ConflictException('Another payment was just recorded; reload and try again');
      await tx.payment.create({ data: { businessId: tenant.businessId, invoiceId: inv.id, customerId: j.customerId, amount: dto.amount, date: new Date(), method: dto.method, reference: dto.reference ?? null, createdByUserId: user.id } });
      await this.event(tx, tenant, id, 'payment', null, `Payment received: ${dto.amount} by ${dto.method}${dto.reference ? ` (${dto.reference})` : ''}`, user.id, actor);
    });
    await this.audit.log(tenant, user, 'Invoice', 'psvc.payment.recorded', j.invoiceId, meta, { amount: dto.amount, method: dto.method });
    return this.get(tenant, user, id);
  }

  async rate(tenant: TenantContext, user: AuthUser, id: string, rating: number, feedback?: string) {
    const j = await this.prisma.psJob.findFirst({ where: { id, businessId: tenant.businessId, customer: { userId: user.id } }, include: { customer: { select: { name: true } } } });
    if (!j) throw new NotFoundException('Job not found');
    if (j.status !== 'COMPLETED') throw new BadRequestException('You can rate a job once it is completed');
    await this.prisma.$transaction(async (tx) => {
      await tx.psJob.update({ where: { id }, data: { rating, feedback: feedback?.trim() || null } });
      await this.event(tx, tenant, id, 'rated', null, `Rated ${rating}/5${feedback?.trim() ? `: “${feedback.trim()}”` : ''}`, user.id, `${j.customer.name} (customer)`);
    });
    return { ok: true };
  }

  // ── Internals ───────────────────────────────────────────────────────────────
  private async load(tenant: TenantContext, user: AuthUser, id: string) {
    const j = await this.prisma.psJob.findFirst({ where: { id, businessId: tenant.businessId, ...psJobScope(tenant, user) } });
    if (!j) throw new NotFoundException('Job not found');
    return j;
  }

  private event(tx: Tx, tenant: TenantContext, jobId: string, action: string, status: string | null, note: string | null, actorUserId: string | null, actorName: string | null) {
    return tx.psJobEvent.create({ data: { businessId: tenant.businessId, jobId, action, status, note, actorUserId, actorName } });
  }

  /** A changed price withdraws a sent / accepted quote: it has to go out again. */
  private async quoteChanged(tx: Tx, tenant: TenantContext, user: AuthUser, was: PsJobStatus, id: string) {
    if (was !== 'QUOTED' && was !== 'ACCEPTED') return;
    await tx.psJob.update({ where: { id }, data: { status: 'REQUESTED', acceptedAt: null, acceptedBy: null } });
    await this.event(tx, tenant, id, 'status', 'REQUESTED', `Quote changed after it was ${was === 'ACCEPTED' ? 'accepted' : 'sent'}; send the revised quote to the customer`, user.id, await userName(tx, user.id));
  }

  private async recompute(tx: Tx, id: string) {
    const [j, lines] = await Promise.all([tx.psJob.findUniqueOrThrow({ where: { id }, select: { discount: true, taxRate: true } }), tx.psJobLine.findMany({ where: { jobId: id }, select: { amount: true } })]);
    const subtotal = lines.reduce((n, l) => n + l.amount, 0);
    const discount = Math.min(j.discount, subtotal);
    const taxAmount = Math.round(((subtotal - discount) * j.taxRate) / 100);
    await tx.psJob.update({ where: { id }, data: { subtotal, discount, taxAmount, total: subtotal - discount + taxAmount } });
  }
}
