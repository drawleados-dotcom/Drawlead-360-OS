import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AutoJobStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { AutoAudit, assertAutoRefs, createWithCode, jobScope, normReg, q3, readSettings, userName, userNames } from './auto-common';
import { CreateJobCardDto, DeliverDto, JobActionDto, JobCardDto, JobLineDto, JobListQuery, PaymentDto, QcDto } from './auto.dto';

type Tx = Prisma.TransactionClient;
const DAY_MS = 86_400_000;

const OPEN: AutoJobStatus[] = ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'WAITING_PARTS', 'QUALITY_CHECK', 'READY'];
/** Estimate lines can change until the vehicle goes for quality check. */
const EDITABLE: AutoJobStatus[] = ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'WAITING_PARTS'];
/** After approval, extra work goes back to the customer for approval. */
const APPROVED_STAGES: AutoJobStatus[] = ['APPROVED', 'IN_PROGRESS', 'WAITING_PARTS'];
/** The mechanic's own actions (no auto.jobcard.manage needed). */
const WORK_ACTIONS = new Set(['start', 'wait_parts', 'resume', 'to_qc']);

const STATUS_LABEL: Record<AutoJobStatus, string> = {
  RECEIVED: 'Vehicle received',
  INSPECTION: 'Inspection',
  ESTIMATE_SENT: 'Waiting for approval',
  APPROVED: 'Approved',
  REJECTED: 'Estimate rejected',
  IN_PROGRESS: 'Work in progress',
  WAITING_PARTS: 'Waiting for parts',
  QUALITY_CHECK: 'Quality check',
  READY: 'Ready for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

const can = (tenant: TenantContext, user: AuthUser, perm: string) => user.isSuperAdmin || tenant.permissions.has(perm);

@Injectable()
export class JobCardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AutoAudit,
  ) {}

  // ── Read ────────────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: JobListQuery) {
    const term = q.q?.trim();
    const status = q.status === 'OPEN' ? { in: OPEN } : q.status && q.status !== 'ALL' ? (q.status as AutoJobStatus) : undefined;
    const rows = await this.prisma.autoJobCard.findMany({
      where: {
        businessId: tenant.businessId,
        ...jobScope(tenant, user),
        ...(status ? { status } : {}),
        ...(term
          ? {
              OR: [
                { number: { contains: term, mode: 'insensitive' } },
                { vehicle: { regNumber: { contains: normReg(term) || term } } },
                { customer: { name: { contains: term, mode: 'insensitive' } } },
                { customer: { phone: { contains: term } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: {
        vehicle: { select: { id: true, regNumber: true, type: true, make: true, model: true } },
        customer: { select: { id: true, name: true, phone: true } },
        lines: { select: { done: true, kind: true } },
        invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true } },
      },
    });
    const names = await userNames(this.prisma, rows.flatMap((r) => [r.mechanicUserId, r.advisorUserId]));
    return rows.map(({ lines, ...r }) => ({
      ...r,
      mechanic: r.mechanicUserId ? names.get(r.mechanicUserId) ?? null : null,
      advisor: r.advisorUserId ? names.get(r.advisorUserId) ?? null : null,
      tasks: { total: lines.filter((l) => l.kind === 'LABOUR').length, done: lines.filter((l) => l.kind === 'LABOUR' && l.done).length },
      overdue: !!r.promisedAt && r.promisedAt.getTime() < Date.now() && OPEN.includes(r.status) && r.status !== 'READY',
    }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const j = await this.prisma.autoJobCard.findFirst({
      where: { id, businessId: tenant.businessId, ...jobScope(tenant, user) },
      include: {
        vehicle: true,
        customer: { select: { id: true, name: true, phone: true, email: true, address: true } },
        appointment: { select: { id: true, scheduledAt: true, service: true } },
        lines: { orderBy: { createdAt: 'asc' }, include: { item: { select: { id: true, name: true, sku: true, quantity: true, unit: true } } } },
        events: { orderBy: { createdAt: 'asc' } },
        invoice: { include: { payments: { orderBy: { date: 'asc' }, select: { id: true, amount: true, date: true, method: true, reference: true } } } },
      },
    });
    if (!j) throw new NotFoundException('Job card not found');
    const names = await userNames(this.prisma, [j.mechanicUserId, j.advisorUserId, j.qcByUserId, j.deliveredByUserId]);
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { name: true, settings: true, branches: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1, select: { phone: true, address: true, city: true } } } });
    const settings = readSettings(biz.settings);
    return {
      ...j,
      statusLabel: STATUS_LABEL[j.status],
      mechanic: j.mechanicUserId ? names.get(j.mechanicUserId) ?? null : null,
      advisor: j.advisorUserId ? names.get(j.advisorUserId) ?? null : null,
      qcBy: j.qcByUserId ? names.get(j.qcByUserId) ?? null : null,
      deliveredBy: j.deliveredByUserId ? names.get(j.deliveredByUserId) ?? null : null,
      outstanding: j.invoice && j.invoice.status !== 'VOID' ? Math.max(0, j.invoice.total - j.invoice.amountPaid) : 0,
      requireApproval: settings.requireApproval,
      qcChecklist: settings.qcChecklist,
      workshop: { name: biz.name, phone: biz.branches[0]?.phone ?? null, address: [biz.branches[0]?.address, biz.branches[0]?.city].filter(Boolean).join(', ') || null, paymentInstructions: settings.paymentInstructions },
    };
  }

  // ── Create & edit ───────────────────────────────────────────────────────────
  async create(tenant: TenantContext, user: AuthUser, dto: CreateJobCardDto, meta: RequestMeta) {
    const businessId = tenant.businessId;
    const vehicle = await this.prisma.autoVehicle.findFirst({ where: { id: dto.vehicleId, businessId }, select: { id: true, customerId: true, odometer: true } });
    if (!vehicle) throw new BadRequestException('Vehicle does not belong to this business');
    await assertAutoRefs(this.prisma, tenant, { userIds: [dto.mechanicUserId, dto.advisorUserId] });
    const open = await this.prisma.autoJobCard.findFirst({ where: { businessId, vehicleId: vehicle.id, status: { in: OPEN } }, select: { number: true } });
    if (open) throw new ConflictException(`This vehicle already has an open job card (${open.number})`);
    if (dto.appointmentId) {
      const a = await this.prisma.autoAppointment.findFirst({ where: { id: dto.appointmentId, businessId, vehicleId: vehicle.id }, select: { id: true, jobCard: { select: { id: true } } } });
      if (!a) throw new BadRequestException('Booking not found for this vehicle');
      if (a.jobCard) throw new ConflictException('This booking already has a job card');
    }
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { settings: true } });
    const settings = readSettings(biz.settings);
    const actor = await userName(this.prisma, user.id);
    const serviceLines = (dto.services ?? [])
      .map((name) => settings.services.find((s) => s.name === name) ?? { name, labour: settings.labourRate })
      .map((s) => ({ businessId, kind: 'LABOUR', description: s.name, quantity: 1, rate: s.labour, amount: s.labour }));

    const job = await this.prisma.$transaction(async (tx) => {
      const created = await createWithCode(
        'JC-',
        () => tx.autoJobCard.count({ where: { businessId } }),
        async (code) => !!(await tx.autoJobCard.findFirst({ where: { businessId, number: code }, select: { id: true } })),
        (number) =>
          tx.autoJobCard.create({
            data: {
              businessId,
              number,
              customerId: vehicle.customerId,
              vehicleId: vehicle.id,
              appointmentId: dto.appointmentId ?? null,
              odometerIn: dto.odometerIn ?? vehicle.odometer,
              fuelLevel: dto.fuelLevel ?? null,
              complaints: dto.complaints.trim(),
              inspectionNotes: dto.inspectionNotes ?? null,
              advisorUserId: dto.advisorUserId ?? user.id,
              mechanicUserId: dto.mechanicUserId ?? null,
              promisedAt: dto.promisedAt ? new Date(dto.promisedAt) : null,
              taxRate: settings.taxRate,
              discount: dto.discount ?? 0,
              createdByUserId: user.id,
            },
          }),
      );
      if (serviceLines.length) await tx.autoJobLine.createMany({ data: serviceLines.map((l) => ({ ...l, jobCardId: created.id })) });
      if (dto.appointmentId) await tx.autoAppointment.update({ where: { id: dto.appointmentId }, data: { status: 'CHECKED_IN' } });
      if ((dto.odometerIn ?? 0) > vehicle.odometer) await tx.autoVehicle.update({ where: { id: vehicle.id }, data: { odometer: dto.odometerIn } });
      await this.event(tx, tenant, created.id, 'created', 'RECEIVED', 'Vehicle checked in', user.id, actor);
      await this.recompute(tx, created.id);
      return created;
    });
    await this.audit.log(tenant, user, 'AutoJobCard', 'auto.jobcard.created', job.id, meta, { number: job.number });
    return job;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: JobCardDto, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    if (!OPEN.includes(j.status)) throw new BadRequestException('This job card is closed');
    await assertAutoRefs(this.prisma, tenant, { userIds: [dto.mechanicUserId, dto.advisorUserId] });
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.autoJobCard.update({
        where: { id },
        data: {
          ...dto,
          ...(dto.promisedAt !== undefined ? { promisedAt: dto.promisedAt ? new Date(dto.promisedAt) : null } : {}),
        },
      });
      if (dto.mechanicUserId !== undefined && dto.mechanicUserId !== j.mechanicUserId) {
        const who = dto.mechanicUserId ? await userName(tx, dto.mechanicUserId) : null;
        await this.event(tx, tenant, id, 'assigned', null, who ? `Assigned to ${who}` : 'Mechanic unassigned', user.id, actor);
      }
      if (dto.discount !== undefined) await this.recompute(tx, id);
    });
    await this.audit.log(tenant, user, 'AutoJobCard', 'auto.jobcard.updated', id, meta);
    return this.get(tenant, user, id);
  }

  // ── Estimate lines ──────────────────────────────────────────────────────────
  async addLine(tenant: TenantContext, user: AuthUser, id: string, dto: JobLineDto, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    if (!EDITABLE.includes(j.status)) throw new BadRequestException('The estimate can’t change once the vehicle is in quality check');
    if (dto.kind === 'PART' && dto.itemId) await assertAutoRefs(this.prisma, tenant, { itemIds: [dto.itemId] });
    const settings = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.autoJobLine.create({
        data: {
          businessId: tenant.businessId,
          jobCardId: id,
          kind: dto.kind,
          description: dto.description.trim(),
          itemId: dto.kind === 'PART' ? dto.itemId ?? null : null,
          quantity: q3(dto.quantity),
          rate: dto.rate,
          amount: Math.round(dto.quantity * dto.rate),
        },
      });
      await this.recompute(tx, id);
      // Extra work after approval needs the customer's OK again.
      if (settings.requireApproval && APPROVED_STAGES.includes(j.status)) {
        await tx.autoJobCard.update({ where: { id }, data: { status: 'ESTIMATE_SENT', estimateRevision: { increment: 1 }, approvedAt: null, approvedBy: null } });
        await this.event(tx, tenant, id, 'estimate_sent', 'ESTIMATE_SENT', `Extra work added (${dto.description.trim()}): revised estimate sent for approval`, user.id, actor);
      }
    });
    await this.audit.log(tenant, user, 'AutoJobCard', 'auto.jobcard.line_added', id, meta, { kind: dto.kind, description: dto.description });
    return this.get(tenant, user, id);
  }

  async removeLine(tenant: TenantContext, user: AuthUser, id: string, lineId: string, meta: RequestMeta) {
    const j = await this.load(tenant, user, id);
    if (!EDITABLE.includes(j.status)) throw new BadRequestException('The estimate can’t change once the vehicle is in quality check');
    const line = await this.prisma.autoJobLine.findFirst({ where: { id: lineId, jobCardId: id, businessId: tenant.businessId } });
    if (!line) throw new NotFoundException('Line not found');
    await this.prisma.$transaction(async (tx) => {
      if (line.itemId && line.issuedQty > 0) await this.restock(tx, tenant, user, line.itemId, line.issuedQty, `Returned from ${j.number}`);
      await tx.autoJobLine.delete({ where: { id: lineId } });
      await this.recompute(tx, id);
    });
    await this.audit.log(tenant, user, 'AutoJobCard', 'auto.jobcard.line_removed', id, meta, { description: line.description });
    return this.get(tenant, user, id);
  }

  async setLineDone(tenant: TenantContext, user: AuthUser, id: string, lineId: string, done: boolean) {
    const j = await this.load(tenant, user, id);
    if (!['IN_PROGRESS', 'WAITING_PARTS'].includes(j.status)) throw new BadRequestException('Start the work before ticking tasks off');
    const n = await this.prisma.autoJobLine.updateMany({ where: { id: lineId, jobCardId: id, businessId: tenant.businessId }, data: { done } });
    if (!n.count) throw new NotFoundException('Line not found');
    return { ok: true };
  }

  // ── Workflow ────────────────────────────────────────────────────────────────
  async action(tenant: TenantContext, user: AuthUser, id: string, dto: JobActionDto, meta: RequestMeta) {
    const manage = can(tenant, user, 'auto.jobcard.manage');
    if (!manage && !(WORK_ACTIONS.has(dto.action) && can(tenant, user, 'auto.jobcard.work'))) throw new ForbiddenException('You can’t do this on a job card');
    const j = await this.load(tenant, user, id);
    const settings = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const lines = await this.prisma.autoJobLine.count({ where: { jobCardId: id } });

    const go = (from: AutoJobStatus[], to: AutoJobStatus) => {
      if (!from.includes(j.status)) throw new BadRequestException(`Can’t do that while the job card is “${STATUS_LABEL[j.status]}”`);
      return to;
    };
    let to: AutoJobStatus;
    let note = dto.note?.trim() || null;
    let issue = false;
    const extra: Prisma.AutoJobCardUpdateInput = {};
    switch (dto.action) {
      case 'inspect':
        to = go(['RECEIVED'], 'INSPECTION');
        break;
      case 'send_estimate':
        to = go(['RECEIVED', 'INSPECTION', 'REJECTED'], 'ESTIMATE_SENT');
        if (!lines) throw new BadRequestException('Add labour or parts to the estimate first');
        extra.estimateRevision = { increment: 1 };
        note = note ?? 'Estimate sent to the customer for approval';
        break;
      case 'approve':
        to = go(['ESTIMATE_SENT'], 'APPROVED');
        extra.approvedAt = new Date();
        extra.approvedBy = `${actor} (for the customer)`;
        note = note ?? 'Estimate approved (recorded by staff)';
        break;
      case 'reject':
        to = go(['ESTIMATE_SENT'], 'REJECTED');
        note = note ?? 'Estimate rejected';
        break;
      case 'start':
        to = go(settings.requireApproval ? ['APPROVED'] : ['RECEIVED', 'INSPECTION', 'APPROVED', 'ESTIMATE_SENT'], 'IN_PROGRESS');
        if (!lines) throw new BadRequestException('Add the work to be done first');
        issue = true;
        break;
      case 'wait_parts':
        to = go(['IN_PROGRESS'], 'WAITING_PARTS');
        break;
      case 'resume':
        to = go(['WAITING_PARTS'], 'IN_PROGRESS');
        issue = true;
        break;
      case 'to_qc':
        to = go(['IN_PROGRESS'], 'QUALITY_CHECK');
        issue = true;
        break;
      case 'cancel':
        to = go(OPEN, 'CANCELLED');
        break;
    }
    if (settings.requireApproval && to === 'IN_PROGRESS' && j.status !== 'WAITING_PARTS' && !j.approvedAt)
      throw new BadRequestException('The customer hasn’t approved the estimate yet');

    await this.prisma.$transaction(async (tx) => {
      if (issue) await this.issueParts(tx, tenant, user, id, j.number);
      if (to === 'CANCELLED') {
        const issued = await tx.autoJobLine.findMany({ where: { jobCardId: id, issuedQty: { gt: 0 }, itemId: { not: null } } });
        for (const l of issued) {
          await this.restock(tx, tenant, user, l.itemId!, l.issuedQty, `Returned: ${j.number} cancelled`);
          await tx.autoJobLine.update({ where: { id: l.id }, data: { issuedQty: 0 } });
        }
        if (j.invoiceId) {
          const inv = await tx.invoice.findUniqueOrThrow({ where: { id: j.invoiceId } });
          if (inv.amountPaid > 0) throw new BadRequestException('This job has payments; refund them before cancelling');
          await tx.invoice.update({ where: { id: inv.id }, data: { status: 'VOID' } });
        }
      }
      const moved = await tx.autoJobCard.updateMany({ where: { id, status: j.status }, data: { status: to } });
      if (!moved.count) throw new ConflictException('Someone else just updated this job card; reload and try again');
      if (Object.keys(extra).length) await tx.autoJobCard.update({ where: { id }, data: extra });
      await this.event(tx, tenant, id, dto.action === 'approve' ? 'approved' : dto.action === 'reject' ? 'rejected' : dto.action === 'send_estimate' ? 'estimate_sent' : 'status', to, note, user.id, actor);
    });
    await this.audit.log(tenant, user, 'AutoJobCard', `auto.jobcard.${dto.action}`, id, meta, { from: j.status, to });
    return this.get(tenant, user, id);
  }

  /** The customer's own decision from the portal. */
  async customerDecision(tenant: TenantContext, user: AuthUser, id: string, approve: boolean, note: string | undefined) {
    const j = await this.prisma.autoJobCard.findFirst({ where: { id, businessId: tenant.businessId, customer: { userId: user.id } } });
    if (!j) throw new NotFoundException('Job card not found');
    if (j.status !== 'ESTIMATE_SENT') throw new BadRequestException('There is no estimate waiting for your approval');
    const to: AutoJobStatus = approve ? 'APPROVED' : 'REJECTED';
    const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: j.customerId }, select: { name: true } });
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.autoJobCard.updateMany({
        where: { id, status: 'ESTIMATE_SENT' },
        data: { status: to, ...(approve ? { approvedAt: new Date(), approvedBy: `${customer.name} (customer portal)` } : {}) },
      });
      if (!moved.count) throw new ConflictException('The estimate just changed; reload and try again');
      await this.event(tx, tenant, id, approve ? 'approved' : 'rejected', to, note?.trim() || (approve ? 'Estimate approved by the customer' : 'Estimate rejected by the customer'), user.id, `${customer.name} (customer)`);
    });
    await this.audit.log(tenant, user, 'AutoJobCard', approve ? 'auto.jobcard.customer_approved' : 'auto.jobcard.customer_rejected', id, undefined, { revision: j.estimateRevision });
    return { ok: true, status: to };
  }

  async qc(tenant: TenantContext, user: AuthUser, id: string, dto: QcDto, meta: RequestMeta) {
    const j = await this.prisma.autoJobCard.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!j) throw new NotFoundException('Job card not found');
    if (j.status !== 'QUALITY_CHECK') throw new BadRequestException('This vehicle isn’t waiting for quality check');
    if (!dto.items.length) throw new BadRequestException('Fill in the checklist');
    const passed = dto.items.every((i) => i.ok);
    const actor = await userName(this.prisma, user.id);
    const failed = dto.items.filter((i) => !i.ok).map((i) => i.label);
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.autoJobCard.updateMany({
        where: { id, status: 'QUALITY_CHECK' },
        data: {
          status: passed ? 'READY' : 'IN_PROGRESS',
          qc: { items: dto.items, remarks: dto.remarks ?? null, passed } as unknown as Prisma.InputJsonValue,
          qcByUserId: user.id,
          qcAt: new Date(),
          ...(passed ? { completedAt: new Date() } : {}),
        },
      });
      if (!moved.count) throw new ConflictException('Someone else just updated this job card');
      await this.event(tx, tenant, id, passed ? 'qc_passed' : 'qc_failed', passed ? 'READY' : 'IN_PROGRESS', passed ? `Quality check passed${dto.remarks ? `: ${dto.remarks}` : ''}` : `Rework needed: ${failed.join(', ')}${dto.remarks ? `. ${dto.remarks}` : ''}`, user.id, actor);
    });
    await this.audit.log(tenant, user, 'AutoJobCard', passed ? 'auto.jobcard.qc_passed' : 'auto.jobcard.qc_failed', id, meta, { failed });
    return this.get(tenant, user, id);
  }

  // ── Billing & delivery ──────────────────────────────────────────────────────
  async invoice(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const j = await this.prisma.autoJobCard.findFirst({ where: { id, businessId: tenant.businessId }, include: { lines: { orderBy: { createdAt: 'asc' } }, vehicle: { select: { regNumber: true, make: true, model: true } } } });
    if (!j) throw new NotFoundException('Job card not found');
    if (j.invoiceId) throw new ConflictException('This job card already has an invoice');
    if (!['QUALITY_CHECK', 'READY', 'DELIVERED'].includes(j.status)) throw new BadRequestException('Raise the invoice once the work is finished');
    if (!j.lines.length) throw new BadRequestException('Nothing to bill');
    const settings = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const inv = await this.prisma.$transaction(async (tx) => {
      const items = j.lines.map((l) => ({ description: `${l.kind === 'PART' ? 'Part' : 'Labour'}: ${l.description}`, quantity: l.quantity, rate: l.rate }));
      if (j.discount > 0) items.push({ description: 'Discount', quantity: 1, rate: -j.discount });
      const created = await tx.invoice.create({
        data: {
          businessId: tenant.businessId,
          number: await nextInvoiceNumber(tx, tenant.businessId),
          customerId: j.customerId,
          issueDate: new Date(),
          dueDate: new Date(Date.now() + 7 * DAY_MS),
          status: 'SENT',
          category: 'AUTO_SERVICE',
          items: items as unknown as Prisma.InputJsonValue,
          subtotal: Math.max(0, j.subtotal - j.discount),
          taxRate: j.taxRate,
          taxAmount: j.taxAmount,
          total: j.total,
          notes: [`Job card ${j.number} · ${j.vehicle.regNumber} ${j.vehicle.make} ${j.vehicle.model}`, settings.paymentInstructions].filter(Boolean).join('\n'),
        },
      });
      await tx.autoJobCard.update({ where: { id }, data: { invoiceId: created.id } });
      await this.event(tx, tenant, id, 'invoiced', null, `Invoice ${created.number} raised`, user.id, actor);
      return created;
    });
    await this.audit.log(tenant, user, 'Invoice', 'auto.invoice.created', inv.id, meta, { jobCard: j.number, total: inv.total });
    return this.get(tenant, user, id);
  }

  async payment(tenant: TenantContext, user: AuthUser, id: string, dto: PaymentDto, meta: RequestMeta) {
    const j = await this.prisma.autoJobCard.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true, number: true, invoiceId: true, customerId: true } });
    if (!j) throw new NotFoundException('Job card not found');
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
    await this.audit.log(tenant, user, 'Invoice', 'auto.payment.recorded', j.invoiceId, meta, { amount: dto.amount, method: dto.method });
    return this.get(tenant, user, id);
  }

  async deliver(tenant: TenantContext, user: AuthUser, id: string, dto: DeliverDto, meta: RequestMeta) {
    const j = await this.prisma.autoJobCard.findFirst({ where: { id, businessId: tenant.businessId }, include: { invoice: { select: { total: true, amountPaid: true, status: true } } } });
    if (!j) throw new NotFoundException('Job card not found');
    if (j.status !== 'READY') throw new BadRequestException('Only vehicles that passed quality check can be delivered');
    if (!j.invoiceId) throw new BadRequestException('Raise the invoice before handing the vehicle over');
    const settings = await this.settings(tenant);
    const actor = await userName(this.prisma, user.id);
    const balance = j.invoice ? Math.max(0, j.invoice.total - j.invoice.amountPaid) : 0;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.autoJobCard.updateMany({ where: { id, status: 'READY' }, data: { status: 'DELIVERED', deliveredAt: now, deliveredByUserId: user.id } });
      if (!moved.count) throw new ConflictException('Someone else just updated this job card');
      const v = await tx.autoVehicle.findUniqueOrThrow({ where: { id: j.vehicleId }, select: { odometer: true } });
      await tx.autoVehicle.update({
        where: { id: j.vehicleId },
        data: { odometer: Math.max(v.odometer, j.odometerIn), lastServiceAt: now, nextServiceDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) + settings.serviceIntervalDays * DAY_MS) },
      });
      await this.event(tx, tenant, id, 'delivered', 'DELIVERED', [`Vehicle handed over to the customer`, balance > 0 ? `balance due ${balance}` : null, dto.note?.trim() || null].filter(Boolean).join('; '), user.id, actor);
    });
    await this.audit.log(tenant, user, 'AutoJobCard', 'auto.jobcard.delivered', id, meta, { balance });
    return this.get(tenant, user, id);
  }

  // ── Internals ───────────────────────────────────────────────────────────────
  private async load(tenant: TenantContext, user: AuthUser, id: string) {
    const j = await this.prisma.autoJobCard.findFirst({ where: { id, businessId: tenant.businessId, ...jobScope(tenant, user) } });
    if (!j) throw new NotFoundException('Job card not found');
    return j;
  }

  private async settings(tenant: TenantContext) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    return readSettings(biz.settings);
  }

  private event(tx: Tx, tenant: TenantContext, jobCardId: string, action: string, status: string | null, note: string | null, actorUserId: string | null, actorName: string | null) {
    return tx.autoJobEvent.create({ data: { businessId: tenant.businessId, jobCardId, action, status, note, actorUserId, actorName } });
  }

  private async recompute(tx: Tx, id: string) {
    const [j, lines] = await Promise.all([tx.autoJobCard.findUniqueOrThrow({ where: { id }, select: { discount: true, taxRate: true } }), tx.autoJobLine.findMany({ where: { jobCardId: id }, select: { amount: true } })]);
    const subtotal = lines.reduce((n, l) => n + l.amount, 0);
    const discount = Math.min(j.discount, subtotal);
    const taxAmount = Math.round(((subtotal - discount) * j.taxRate) / 100);
    await tx.autoJobCard.update({ where: { id }, data: { subtotal, discount, taxAmount, total: subtotal - discount + taxAmount } });
  }

  /** Takes the parts on the job card out of stock (only what hasn't been taken yet). */
  private async issueParts(tx: Tx, tenant: TenantContext, user: AuthUser, id: string, number: string) {
    const lines = await tx.autoJobLine.findMany({ where: { jobCardId: id, kind: 'PART', itemId: { not: null } } });
    for (const l of lines) {
      const diff = q3(l.quantity - l.issuedQty);
      if (diff === 0) continue;
      if (diff < 0) {
        await this.restock(tx, tenant, user, l.itemId!, -diff, `Returned from ${number}`);
      } else {
        const item = await tx.inventoryItem.findFirst({ where: { id: l.itemId!, businessId: tenant.businessId } });
        if (!item) throw new BadRequestException(`Spare part for “${l.description}” not found`);
        const next = q3(item.quantity - diff);
        if (next < 0) throw new BadRequestException(`Not enough ${item.name} in stock: ${item.quantity} ${item.unit} on hand, ${diff} needed. Stock it in or mark the job “Waiting for parts”.`);
        const updated = await tx.inventoryItem.updateMany({ where: { id: item.id, quantity: item.quantity }, data: { quantity: next } });
        if (!updated.count) throw new ConflictException('Stock changed while saving, please retry');
        await tx.stockMovement.create({ data: { businessId: tenant.businessId, itemId: item.id, type: 'OUT', quantity: diff, unitCost: item.unitCost, totalCost: Math.round(diff * item.unitCost), note: `Used on job card ${number}`, actorUserId: user.id } });
      }
      await tx.autoJobLine.update({ where: { id: l.id }, data: { issuedQty: l.quantity } });
    }
  }

  private async restock(tx: Tx, tenant: TenantContext, user: AuthUser, itemId: string, qty: number, note: string) {
    const item = await tx.inventoryItem.findFirst({ where: { id: itemId, businessId: tenant.businessId } });
    if (!item) return;
    await tx.inventoryItem.update({ where: { id: itemId }, data: { quantity: { increment: q3(qty) } } });
    await tx.stockMovement.create({ data: { businessId: tenant.businessId, itemId, type: 'IN', quantity: q3(qty), unitCost: item.unitCost, totalCost: Math.round(qty * item.unitCost), note, actorUserId: user.id } });
  }
}
