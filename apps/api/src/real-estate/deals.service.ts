import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DealStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';
import {
  EstateAccess,
  addMonths,
  assertEstateRefs,
  commissionAmount,
  day,
  dealValue,
  isoDay,
} from './re-common';
import { signedFilePath } from './storage';
import { AddInstallmentDto, CreateDealDto, DealStatusDto, InstallmentInput, ListDealsQuery, UpdateDealDto } from './real-estate.dto';

type Db = Prisma.TransactionClient;
const OPEN: DealStatus[] = ['BOOKED', 'AGREEMENT', 'ACTIVE'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (d: Date) => `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;

/** Allowed status moves per deal type. */
const FLOW: Record<'SALE' | 'RENTAL', Partial<Record<DealStatus, DealStatus[]>>> = {
  SALE: { BOOKED: ['AGREEMENT', 'COMPLETED', 'CANCELLED'], AGREEMENT: ['COMPLETED', 'CANCELLED'] },
  RENTAL: { BOOKED: ['ACTIVE', 'CANCELLED'], ACTIVE: ['COMPLETED'] },
};

const LIST_INCLUDE = {
  property: { select: { id: true, code: true, title: true, locality: true, city: true, coverFileId: true } },
  customer: { select: { id: true, name: true, phone: true } },
  agent: { select: { id: true, name: true, color: true } },
  installments: { select: { amount: true, dueDate: true, invoice: { select: { total: true, amountPaid: true, status: true } } } },
} satisfies Prisma.DealInclude;

export function installmentState(i: { dueDate: Date; amount: number; invoice: { total: number; amountPaid: number; status: string } | null }) {
  const today = day(new Date().toISOString());
  if (i.invoice?.status === 'VOID') return 'VOID';
  if (i.invoice && i.invoice.amountPaid >= i.invoice.total) return 'PAID';
  if (i.invoice && i.invoice.amountPaid > 0) return i.dueDate < today ? 'OVERDUE' : 'PARTIAL';
  if (i.dueDate < today) return 'OVERDUE';
  return i.invoice ? 'INVOICED' : 'UPCOMING';
}

/** Totals for a payment schedule. Invoice totals include tax, so "due" tracks invoices where raised. */
export function scheduleSummary(rows: { dueDate: Date; amount: number; invoice: { total: number; amountPaid: number; status: string } | null }[]) {
  let scheduled = 0, invoiced = 0, received = 0, overdue = 0, outstanding = 0;
  for (const i of rows) {
    if (i.invoice?.status === 'VOID') continue;
    const total = i.invoice?.total ?? i.amount;
    const paid = i.invoice?.amountPaid ?? 0;
    scheduled += total;
    if (i.invoice) invoiced += i.invoice.total;
    received += paid;
    outstanding += total - paid;
    if (installmentState(i) === 'OVERDUE') overdue += total - paid;
  }
  return { scheduled, invoiced, received, outstanding, overdue };
}

@Injectable()
export class DealsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: EstateAccess,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListDealsQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.deal.findMany({
      where: {
        businessId: tenant.businessId,
        ...this.access.agentFilter(scope),
        ...(q.agentId && scope.all ? { agentId: q.agentId } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.customerId ? { customerId: q.customerId } : {}),
        ...(q.propertyId ? { propertyId: q.propertyId } : {}),
        ...(s
          ? {
              OR: [
                { number: { contains: s, mode: 'insensitive' } },
                { customer: { name: { contains: s, mode: 'insensitive' } } },
                { property: { title: { contains: s, mode: 'insensitive' } } },
                { property: { code: { contains: s, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: LIST_INCLUDE,
    });
    return rows.map(({ installments, ...d }) => ({ ...d, value: dealValue(d), ...scheduleSummary(installments) }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const deal = await this.prisma.deal.findFirst({
      where: { id, businessId: tenant.businessId, ...this.access.agentFilter(scope) },
      include: {
        property: true,
        customer: { select: { id: true, name: true, phone: true, email: true, address: true, userId: true } },
        agent: { select: { id: true, name: true, phone: true, email: true, color: true, commissionRate: true } },
        lead: { select: { id: true, name: true, stage: true } },
        installments: {
          orderBy: [{ dueDate: 'asc' }, { sortOrder: 'asc' }],
          include: { invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true, taxAmount: true, issueDate: true } } },
        },
        commissions: { include: { agent: { select: { id: true, name: true } } } },
        files: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!deal) throw new NotFoundException('Deal not found');
    const invoiceIds = deal.installments.map((i) => i.invoiceId).filter((x): x is string => !!x);
    const payments = invoiceIds.length
      ? await this.prisma.payment.findMany({
          where: { businessId: tenant.businessId, invoiceId: { in: invoiceIds } },
          orderBy: { date: 'desc' },
          include: { invoice: { select: { id: true, number: true } } },
        })
      : [];
    const biz = await this.prisma.business.findUnique({
      where: { id: tenant.businessId },
      select: { name: true, legalName: true, currency: true, settings: true, branches: { where: { isPrimary: true }, select: { address: true, city: true, phone: true } } },
    });
    const settings = await this.access.settings(tenant);
    const canSeeCommission = scope.all || tenant.permissions.has('realestate.commission.read');
    return {
      ...deal,
      value: dealValue(deal),
      property: { ...deal.property, coverUrl: deal.property.coverFileId ? signedFilePath(deal.property.coverFileId) : null },
      installments: deal.installments.map((i) => ({ ...i, state: installmentState(i) })),
      summary: scheduleSummary(deal.installments),
      commissions: canSeeCommission ? deal.commissions : [],
      payments,
      files: deal.files.map((f) => ({ ...f, url: signedFilePath(f.id), downloadUrl: signedFilePath(f.id, true) })),
      business: { name: biz?.name, legalName: biz?.legalName, currency: biz?.currency, branch: biz?.branches[0] ?? null, paymentInstructions: settings.paymentInstructions },
    };
  }

  private async nextDealNumber(db: Db, businessId: string) {
    return nextNumber(
      'BK-',
      4,
      () => db.deal.count({ where: { businessId } }),
      async (n) => !!(await db.deal.findFirst({ where: { businessId, number: n }, select: { id: true } })),
    );
  }

  private async nextInvoiceNumber(db: Db, businessId: string) {
    return nextNumber(
      'INV-',
      4,
      () => db.invoice.count({ where: { businessId } }),
      async (n) => !!(await db.invoice.findFirst({ where: { businessId, number: n }, select: { id: true } })),
    );
  }

  /** Builds the payment schedule for a new deal. */
  private schedule(dto: CreateDealDto, leaseStart: Date | null, leaseMonths: number): InstallmentInput[] {
    const booking = dto.bookingAmount ?? 0;
    if (dto.type === 'SALE') {
      if (dto.installments?.length) {
        const sum = dto.installments.reduce((s, i) => s + i.amount, 0);
        if (sum !== dto.price) throw new BadRequestException(`Payment plan totals ${sum}, but the price is ${dto.price}`);
        return dto.installments;
      }
      if (booking > dto.price) throw new BadRequestException('Booking amount is more than the price');
      const rows: InstallmentInput[] = [];
      if (booking > 0) rows.push({ label: 'Booking amount', dueDate: dto.bookingDate, amount: booking });
      if (dto.price - booking > 0) {
        rows.push({ label: 'Balance on registration', dueDate: isoDay(addMonths(day(dto.bookingDate), 2)), amount: dto.price - booking });
      }
      return rows;
    }
    // RENTAL: deposit + monthly rent with yearly escalation.
    const start = leaseStart!;
    const rows: InstallmentInput[] = [];
    if (booking > 0) rows.push({ label: 'Token advance', dueDate: dto.bookingDate, amount: booking });
    if ((dto.deposit ?? 0) > 0) rows.push({ label: 'Security deposit', dueDate: isoDay(start), amount: dto.deposit! });
    let rent = dto.price;
    for (let m = 0; m < leaseMonths; m++) {
      if (m > 0 && m % 12 === 0 && dto.escalationPct) rent = Math.round(rent * (1 + dto.escalationPct / 100));
      const due = m === 0 ? start : addMonths(start, m, dto.rentDueDay ?? start.getUTCDate());
      rows.push({ label: `Rent – ${monthLabel(addMonths(start, m, 1))}`, dueDate: isoDay(due), amount: rent });
    }
    return rows;
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateDealDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    if (!dto.customerId && !dto.leadId) throw new BadRequestException('Pick a client or a lead to convert');
    await assertEstateRefs(this.prisma, tenant, { propertyId: dto.propertyId, agentId: dto.agentId, leadId: dto.leadId, customerId: dto.customerId });
    const property = await this.prisma.property.findFirstOrThrow({ where: { id: dto.propertyId, businessId: tenant.businessId } });
    if ((dto.type === 'SALE') !== (property.listingType === 'SALE')) {
      throw new BadRequestException(`${property.code} is listed for ${property.listingType === 'SALE' ? 'sale' : 'rent'}`);
    }
    if (property.status !== 'AVAILABLE' && property.status !== 'RESERVED') {
      throw new ConflictException(`${property.code} is ${property.status.toLowerCase().replace('_', ' ')}`);
    }
    if (await this.prisma.deal.count({ where: { propertyId: property.id, status: { in: OPEN } } })) {
      throw new ConflictException(`${property.code} already has an open booking`);
    }
    const agentId = dto.agentId === undefined ? (property.agentId ?? scope.agentId) : dto.agentId;
    if (!scope.all && agentId !== scope.agentId) throw new ForbiddenException('You can only book deals as yourself');
    const agent = agentId ? await this.prisma.agent.findUnique({ where: { id: agentId } }) : null;
    const settings = await this.access.settings(tenant);
    const rate = dto.commissionRate ?? (dto.type === 'SALE' ? (agent?.commissionRate ?? settings.defaultCommission) : settings.defaultRentalCommission);

    const leaseMonths = dto.leaseMonths ?? 11;
    const leaseStart = dto.type === 'RENTAL' ? day(dto.leaseStart ?? dto.bookingDate) : null;
    const leaseEnd = leaseStart ? new Date(addMonths(leaseStart, leaseMonths).getTime() - 86_400_000) : null;
    const plan = this.schedule(dto, leaseStart, leaseMonths);

    const deal = await this.prisma.$transaction(async (tx) => {
      // Client: existing, the lead's converted client, or convert the lead now.
      let customerId = dto.customerId ?? null;
      if (dto.leadId) {
        const lead = await tx.lead.findFirstOrThrow({ where: { id: dto.leadId, businessId: tenant.businessId } });
        if (!customerId) {
          customerId =
            lead.customerId ??
            (
              await tx.customer.create({
                data: {
                  businessId: tenant.businessId,
                  name: lead.name,
                  email: lead.email,
                  phone: lead.phone,
                  company: lead.company,
                  preferences: (lead.customFields ?? undefined) as Prisma.InputJsonValue | undefined,
                },
              })
            ).id;
        }
        await tx.lead.update({
          where: { id: lead.id },
          data: { stage: 'WON', customerId, convertedAt: lead.convertedAt ?? new Date(), value: lead.value ?? dto.price },
        });
        await tx.activity.create({
          data: {
            businessId: tenant.businessId,
            leadId: lead.id,
            type: 'CONVERTED',
            content: `Booked ${property.code} ${property.title} (${dto.type === 'SALE' ? 'sale' : 'rental'})`,
            actorUserId: user.id,
          },
        });
      }
      const created = await tx.deal.create({
        data: {
          businessId: tenant.businessId,
          number: await this.nextDealNumber(tx, tenant.businessId),
          type: dto.type,
          propertyId: property.id,
          customerId: customerId!,
          agentId: agentId ?? null,
          leadId: dto.leadId ?? null,
          price: dto.price,
          bookingAmount: dto.bookingAmount ?? 0,
          deposit: dto.deposit ?? 0,
          bookingDate: day(dto.bookingDate),
          leaseStart,
          leaseEnd,
          rentDueDay: dto.type === 'RENTAL' ? (dto.rentDueDay ?? leaseStart!.getUTCDate()) : null,
          escalationPct: dto.escalationPct ?? null,
          commissionRate: rate,
          notes: dto.notes ?? null,
          createdByUserId: user.id,
          installments: {
            create: plan.map((p, i) => ({ businessId: tenant.businessId, label: p.label, dueDate: day(p.dueDate), amount: p.amount, sortOrder: i })),
          },
        },
        include: { installments: { orderBy: { sortOrder: 'asc' } } },
      });
      await tx.property.update({ where: { id: property.id }, data: { status: 'RESERVED' } });
      if (agentId) {
        await tx.commission.create({
          data: {
            businessId: tenant.businessId,
            dealId: created.id,
            agentId,
            rate,
            amount: commissionAmount(dealValue(created), rate),
          },
        });
      }
      // The booking / token advance is invoiced straight away so it can be receipted.
      const first = created.installments[0];
      if (first && (dto.bookingAmount ?? 0) > 0) {
        await this.raise(tx, tenant, created.id, first.id, settings.rentTaxRate);
      }
      return created;
    });

    await this.notifyTeam(tenant, user, agentId, {
      type: 'deal.booked',
      title: `New ${dto.type === 'SALE' ? 'booking' : 'rental booking'}: ${deal.number}`,
      body: `${property.code} ${property.title}`,
      link: `/real-estate/deals/${deal.id}`,
      dedupeKey: `deal-booked:${deal.id}`,
    });
    await this.log(tenant, user, 'deal.booked', deal.id, meta, { number: deal.number, type: deal.type, propertyId: property.id, price: deal.price });
    return deal;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateDealDto, meta: RequestMeta) {
    const deal = await this.ensure(tenant, user, id);
    if (dto.agentId !== undefined) {
      await assertEstateRefs(this.prisma, tenant, { agentId: dto.agentId });
      if (!tenant.permissions.has('realestate.data.all') && !user.isSuperAdmin) throw new ForbiddenException('Only managers can reassign deals');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const d = await tx.deal.update({
        where: { id },
        data: {
          ...(dto.agentId !== undefined ? { agentId: dto.agentId } : {}),
          ...(dto.commissionRate !== undefined ? { commissionRate: dto.commissionRate } : {}),
          ...(dto.agreementDate !== undefined ? { agreementDate: dto.agreementDate ? day(dto.agreementDate) : null } : {}),
          ...(dto.leaseEnd !== undefined ? { leaseEnd: dto.leaseEnd ? day(dto.leaseEnd) : null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });
      // Keep the unpaid commission in step with the agent / rate.
      if (dto.agentId !== undefined || dto.commissionRate !== undefined || dto.leaseEnd !== undefined) {
        await tx.commission.deleteMany({ where: { dealId: id, status: { in: ['PENDING', 'CANCELLED'] } } });
        const paid = await tx.commission.count({ where: { dealId: id, status: { in: ['APPROVED', 'PAID'] } } });
        if (d.agentId && !paid && d.status !== 'CANCELLED') {
          await tx.commission.create({
            data: { businessId: tenant.businessId, dealId: id, agentId: d.agentId, rate: d.commissionRate, amount: commissionAmount(dealValue(d), d.commissionRate) },
          });
        }
      }
      return d;
    });
    await this.log(tenant, user, 'deal.updated', id, meta, { fields: Object.keys(dto), number: deal.number });
    return updated;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: DealStatusDto, meta: RequestMeta) {
    const deal = await this.ensure(tenant, user, id);
    const allowed = FLOW[deal.type][deal.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(`A ${deal.type.toLowerCase()} can't move from ${deal.status.toLowerCase()} to ${dto.status.toLowerCase()}`);
    }
    if (dto.status === 'CANCELLED' && !dto.reason) throw new BadRequestException('Give a reason for cancelling');
    const when = day(dto.date ?? new Date().toISOString());

    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.DealUpdateInput = { status: dto.status };
      if (dto.status === 'AGREEMENT' || dto.status === 'ACTIVE') data.agreementDate = deal.agreementDate ?? when;
      if (dto.status === 'COMPLETED') data.completionDate = when;
      if (dto.status === 'CANCELLED') data.cancelReason = dto.reason;
      await tx.deal.update({ where: { id }, data });

      if (dto.status === 'COMPLETED' && deal.type === 'SALE') {
        await tx.property.update({ where: { id: deal.propertyId }, data: { status: 'SOLD', closedAt: new Date() } });
      }
      if (dto.status === 'ACTIVE') {
        await tx.property.update({ where: { id: deal.propertyId }, data: { status: 'RENTED', closedAt: new Date() } });
      }
      // Commission becomes payable once the sale registers / the lease starts.
      if ((dto.status === 'COMPLETED' && deal.type === 'SALE') || dto.status === 'ACTIVE') {
        await tx.commission.updateMany({ where: { dealId: id, status: 'PENDING' }, data: { status: 'APPROVED', approvedAt: new Date() } });
      }
      if (dto.status === 'CANCELLED' || (dto.status === 'COMPLETED' && deal.type === 'RENTAL')) {
        // Lease ended / deal cancelled: drop future un-invoiced lines and void unpaid invoices.
        const lines = await tx.dealInstallment.findMany({ where: { dealId: id }, include: { invoice: true } });
        for (const l of lines) {
          if (!l.invoice && (dto.status === 'CANCELLED' || l.dueDate > when)) {
            await tx.dealInstallment.delete({ where: { id: l.id } });
          } else if (dto.status === 'CANCELLED' && l.invoice && l.invoice.amountPaid === 0 && l.invoice.status !== 'VOID') {
            await tx.invoice.update({ where: { id: l.invoice.id }, data: { status: 'VOID' } });
          }
        }
        if (dto.status === 'CANCELLED') {
          await tx.commission.updateMany({ where: { dealId: id, status: { in: ['PENDING', 'APPROVED'] } }, data: { status: 'CANCELLED' } });
        }
        if (dto.status === 'COMPLETED') await tx.deal.update({ where: { id }, data: { leaseEnd: when } });
        const otherOpen = await tx.deal.count({ where: { propertyId: deal.propertyId, status: { in: OPEN }, NOT: { id } } });
        if (!otherOpen) {
          await tx.property.update({ where: { id: deal.propertyId }, data: { status: 'AVAILABLE', closedAt: null, listedAt: new Date() } });
        }
      }
    });

    await this.notifyTeam(tenant, user, deal.agentId, {
      type: 'deal.status',
      title: `${deal.number} ${dto.status === 'ACTIVE' ? 'lease started' : dto.status.toLowerCase()}`,
      body: dto.reason ?? undefined,
      link: `/real-estate/deals/${id}`,
      dedupeKey: `deal-status:${id}:${dto.status}`,
    });
    await this.log(tenant, user, 'deal.status_changed', id, meta, { number: deal.number, from: deal.status, to: dto.status, reason: dto.reason ?? null });
    return this.get(tenant, user, id);
  }

  async addInstallment(tenant: TenantContext, user: AuthUser, id: string, dto: AddInstallmentDto, meta: RequestMeta) {
    const deal = await this.ensure(tenant, user, id);
    if (!OPEN.includes(deal.status)) throw new BadRequestException('This deal is closed');
    const count = await this.prisma.dealInstallment.count({ where: { dealId: id } });
    const row = await this.prisma.dealInstallment.create({
      data: { businessId: tenant.businessId, dealId: id, label: dto.label, dueDate: day(dto.dueDate), amount: dto.amount, sortOrder: count },
    });
    await this.log(tenant, user, 'deal.installment_added', id, meta, { label: dto.label, amount: dto.amount });
    return row;
  }

  async removeInstallment(tenant: TenantContext, user: AuthUser, id: string, installmentId: string, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    const row = await this.prisma.dealInstallment.findFirst({ where: { id: installmentId, dealId: id } });
    if (!row) throw new NotFoundException('Instalment not found');
    if (row.invoiceId) throw new ConflictException('This instalment is already invoiced — void the invoice in Finance instead');
    await this.prisma.dealInstallment.delete({ where: { id: installmentId } });
    await this.log(tenant, user, 'deal.installment_removed', id, meta, { label: row.label, amount: row.amount });
    return { ok: true };
  }

  async raiseInvoice(tenant: TenantContext, user: AuthUser, id: string, installmentId: string, meta: RequestMeta) {
    const deal = await this.ensure(tenant, user, id);
    if (deal.status === 'CANCELLED') throw new BadRequestException('This deal is cancelled');
    const settings = await this.access.settings(tenant);
    const invoice = await this.prisma.$transaction((tx) => this.raise(tx, tenant, id, installmentId, settings.rentTaxRate));
    await this.log(tenant, user, 'deal.invoice_raised', id, meta, { invoiceId: invoice.id, number: invoice.number });
    return invoice;
  }

  /**
   * Turns a schedule line into an issued Finance invoice (receivables, payments
   * and reports then work as for any invoice). Rent lines carry the configured GST.
   */
  async raise(db: Db, tenant: TenantContext, dealId: string, installmentId: string, rentTaxRate: number) {
    const line = await db.dealInstallment.findFirst({
      where: { id: installmentId, dealId, businessId: tenant.businessId },
      include: { deal: { include: { property: { select: { code: true, title: true } } } } },
    });
    if (!line) throw new NotFoundException('Instalment not found');
    if (line.invoiceId) throw new ConflictException('Already invoiced');
    const { deal } = line;
    const isRent = deal.type === 'RENTAL' && line.label.startsWith('Rent');
    const taxRate = isRent ? rentTaxRate : 0;
    const taxAmount = Math.round((line.amount * taxRate) / 100);
    const category = deal.type === 'SALE' ? (line.label === 'Booking amount' ? 'BOOKING' : 'SALE') : isRent ? 'RENT' : line.label.includes('deposit') ? 'DEPOSIT' : 'BOOKING';
    const invoice = await db.invoice.create({
      data: {
        businessId: tenant.businessId,
        number: await this.nextInvoiceNumber(db, tenant.businessId),
        customerId: deal.customerId,
        issueDate: new Date(),
        dueDate: line.dueDate,
        status: 'SENT',
        category,
        items: [{ description: `${line.label} — ${deal.property.code} ${deal.property.title} (${deal.number})`, quantity: 1, rate: line.amount }] as unknown as Prisma.InputJsonValue,
        subtotal: line.amount,
        taxRate,
        taxAmount,
        total: line.amount + taxAmount,
        notes: `${deal.type === 'SALE' ? 'Property sale' : 'Lease'} ${deal.number}`,
      },
    });
    await db.dealInstallment.update({ where: { id: line.id }, data: { invoiceId: invoice.id } });
    return invoice;
  }

  private async ensure(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const deal = await this.prisma.deal.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.agentFilter(scope) } });
    if (!deal) throw new NotFoundException('Deal not found');
    return deal;
  }

  /** Managers + the deal's agent hear about bookings and status changes. */
  private async notifyTeam(
    tenant: TenantContext,
    actor: AuthUser,
    agentId: string | null,
    n: { type: string; title: string; body?: string; link: string; dedupeKey: string },
  ) {
    const managers = await this.notifications.usersWithRole(tenant.businessId, ['owner', 'admin', 'real-estate-manager']);
    const agent = agentId ? await this.prisma.agent.findUnique({ where: { id: agentId }, select: { userId: true } }) : null;
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [...managers, agent?.userId].filter((u) => u !== actor.id),
      ...n,
    });
  }

  private log(tenant: TenantContext, user: AuthUser, action: string, id: string, meta: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType: 'Deal',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }
}
