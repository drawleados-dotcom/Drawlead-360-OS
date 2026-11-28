import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { FreightStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { withUrls } from './documents.service';
import {
  ContainerDto,
  ContainerUpdateDto,
  CreateFreightBookingDto,
  CreateMilestoneDto,
  FreightBookingDto,
  FreightStatusDto,
  InvoiceFreightDto,
  ListFreightQuery,
  MilestoneDto,
} from './transport.dto';
import { DAY_MS, TransportAudit, assertRefs, createWithCode, day, loadSettings, optTime } from './tsp-common';

export const FREIGHT_TITLE: Record<FreightStatus, string> = {
  ENQUIRY: 'Enquiry received',
  BOOKED: 'Booking confirmed',
  CARGO_RECEIVED: 'Cargo received',
  DEPARTED: 'Departed',
  IN_TRANSIT: 'In transit',
  ARRIVED: 'Arrived',
  CUSTOMS_CLEARED: 'Customs cleared',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

/** Default milestone plan per mode. */
function templateMilestones(mode: string, origin: string, dest: string) {
  if (mode === 'AIR') return ['Booking confirmed', `Cargo received at ${origin}`, 'Export customs cleared', `Flight departed ${origin}`, `Arrived ${dest}`, 'Import customs cleared', 'Delivered'];
  if (mode === 'SEA') return ['Booking confirmed', 'Empty container released', 'Container stuffed & sealed', `Gated in at ${origin}`, 'Export customs cleared', `Vessel sailed from ${origin}`, `Arrived ${dest}`, 'Import customs cleared', 'Delivered'];
  if (mode === 'RAIL') return ['Booking confirmed', `Loaded at ${origin}`, 'Train departed', `Arrived ${dest}`, 'Delivered'];
  return ['Booking confirmed', `Loaded at ${origin}`, 'In transit', `Arrived ${dest}`, 'Delivered'];
}

const OPEN: FreightStatus[] = ['ENQUIRY', 'BOOKED', 'CARGO_RECEIVED', 'DEPARTED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS_CLEARED'];

@Injectable()
export class FreightService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
  ) {}

  async list(tenant: TenantContext, q: ListFreightQuery) {
    const s = q.q?.trim();
    const now = new Date();
    const rows = await this.prisma.freightBooking.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.status ? { status: q.status } : {}),
        ...(q.mode ? { mode: q.mode } : {}),
        ...(q.customerId ? { customerId: q.customerId } : {}),
        ...(q.view === 'active' ? { status: { in: OPEN } } : q.view === 'upcoming' ? { status: { in: ['ENQUIRY', 'BOOKED', 'CARGO_RECEIVED'] }, etd: { gte: now } } : q.view === 'completed' ? { status: { in: ['DELIVERED', 'CANCELLED'] } } : {}),
        ...(s ? { OR: [{ number: { contains: s, mode: 'insensitive' } }, { blAwbNo: { contains: s, mode: 'insensitive' } }, { carrier: { contains: s, mode: 'insensitive' } }, { originPort: { contains: s, mode: 'insensitive' } }, { destinationPort: { contains: s, mode: 'insensitive' } }, { customer: { name: { contains: s, mode: 'insensitive' } } }, { containers: { some: { number: { contains: s.toUpperCase() } } } }] } : {}),
        ...(q.from || q.to ? { etd: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + DAY_MS) } : {}) } } : {}),
      },
      orderBy: [{ etd: 'asc' }, { createdAt: 'desc' }],
      take: 300,
      include: {
        customer: { select: { id: true, name: true } },
        invoice: { select: { id: true, number: true, status: true } },
        containers: { select: { id: true, number: true, type: true, status: true } },
        milestones: { orderBy: { seq: 'asc' }, select: { title: true, actualAt: true, plannedAt: true } },
      },
    });
    return rows.map(({ milestones, ...b }) => {
      const done = milestones.filter((m) => m.actualAt).length;
      const next = milestones.find((m) => !m.actualAt) ?? null;
      return {
        ...b,
        revenue: b.freightCharge + b.otherCharges,
        margin: b.freightCharge + b.otherCharges - b.costAmount,
        milestonesDone: done,
        milestonesTotal: milestones.length,
        nextMilestone: next,
        late: OPEN.includes(b.status) && !!b.eta && b.eta < now && !b.ata,
      };
    });
  }

  async get(tenant: TenantContext, id: string) {
    const b = await this.prisma.freightBooking.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, company: true } },
        invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true, dueDate: true } },
        containers: { orderBy: { createdAt: 'asc' } },
        milestones: { orderBy: { seq: 'asc' } },
        shipments: { select: { id: true, number: true, status: true, receiverName: true, receiverCity: true } },
      },
    });
    if (!b) throw new NotFoundException('Freight booking not found');
    const documents = await this.prisma.transportDocument.findMany({ where: { businessId: tenant.businessId, entityType: 'FREIGHT', entityId: id }, orderBy: { createdAt: 'desc' } });
    return {
      ...b,
      documents: documents.map(withUrls),
      money: {
        revenue: b.freightCharge + b.otherCharges,
        cost: b.costAmount,
        margin: b.freightCharge + b.otherCharges - b.costAmount,
        marginPct: b.freightCharge + b.otherCharges > 0 ? Math.round(((b.freightCharge + b.otherCharges - b.costAmount) / (b.freightCharge + b.otherCharges)) * 100) : null,
      },
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateFreightBookingDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId });
    const businessId = tenant.businessId;
    const { cutoffDate, etd, eta, atd, ata, ...rest } = dto;
    const booking = await this.prisma.$transaction(async (tx) => {
      const b = await createWithCode(
        'FRT-', 4,
        () => tx.freightBooking.count({ where: { businessId } }),
        async (c) => !!(await tx.freightBooking.findFirst({ where: { businessId, number: c }, select: { id: true } })),
        (number) =>
          tx.freightBooking.create({
            data: {
              ...rest, businessId, number, createdByUserId: user.id,
              cutoffDate: optTime(cutoffDate) ?? null, etd: optTime(etd) ?? null, eta: optTime(eta) ?? null, atd: optTime(atd) ?? null, ata: optTime(ata) ?? null,
            },
          }),
      );
      const titles = templateMilestones(b.mode, b.originPort, b.destinationPort);
      await tx.freightMilestone.createMany({
        data: titles.map((title, i) => ({
          businessId, bookingId: b.id, seq: i + 1, title,
          plannedAt: i === 0 ? new Date() : /sailed|departed/i.test(title) ? b.etd : /^Arrived/.test(title) ? b.eta : null,
          actualAt: i === 0 && b.status !== 'ENQUIRY' ? new Date() : null,
        })),
      });
      return b;
    });
    await this.audit.log(tenant, user, 'FreightBooking', 'transport.freight.created', booking.id, meta, { number: booking.number, mode: booking.mode });
    return booking;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: FreightBookingDto, meta: RequestMeta) {
    const b = await this.ensure(tenant, id);
    const money = ['freightCharge', 'otherCharges', 'taxRate', 'customerId'].some((k) => (dto as Record<string, unknown>)[k] !== undefined);
    if (b.invoiceId && money) throw new ConflictException('This booking is invoiced. Change charges on the invoice in Finance.');
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId });
    const { cutoffDate, etd, eta, atd, ata, ...rest } = dto;
    const row = await this.prisma.freightBooking.update({
      where: { id },
      data: { ...rest, cutoffDate: optTime(cutoffDate), etd: optTime(etd), eta: optTime(eta), atd: optTime(atd), ata: optTime(ata) },
    });
    await this.audit.log(tenant, user, 'FreightBooking', 'transport.freight.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: FreightStatusDto, meta: RequestMeta) {
    const b = await this.ensure(tenant, id);
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.freightBooking.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === 'DEPARTED' && !b.atd ? { atd: now } : {}),
          ...(dto.status === 'ARRIVED' && !b.ata ? { ata: now } : {}),
        },
      });
      // Tick the matching planned milestone, or log a new one.
      const pending = await tx.freightMilestone.findMany({ where: { bookingId: id, actualAt: null }, orderBy: { seq: 'asc' } });
      const word: Partial<Record<FreightStatus, RegExp>> = {
        BOOKED: /booking/i, CARGO_RECEIVED: /cargo received|stuffed|loaded/i, DEPARTED: /sailed|departed/i,
        ARRIVED: /^arrived/i, CUSTOMS_CLEARED: /import customs/i, DELIVERED: /delivered/i,
      };
      const match = word[dto.status] ? pending.find((m) => word[dto.status]!.test(m.title)) : undefined;
      if (match) {
        await tx.freightMilestone.update({ where: { id: match.id }, data: { actualAt: now, location: dto.location ?? match.location, note: dto.note ?? match.note } });
        // Earlier steps are done by now too.
        await tx.freightMilestone.updateMany({ where: { bookingId: id, actualAt: null, seq: { lt: match.seq } }, data: { actualAt: now } });
      } else if (dto.status !== 'CANCELLED') {
        const last = await tx.freightMilestone.findFirst({ where: { bookingId: id }, orderBy: { seq: 'desc' }, select: { seq: true } });
        await tx.freightMilestone.create({ data: { businessId: tenant.businessId, bookingId: id, seq: (last?.seq ?? 0) + 1, title: FREIGHT_TITLE[dto.status], location: dto.location ?? null, note: dto.note ?? null, actualAt: now } });
      }
      if (dto.status === 'DELIVERED') await tx.freightContainer.updateMany({ where: { bookingId: id, status: { not: 'RETURNED' } }, data: { status: 'DELIVERED' } });
      return r;
    });
    await this.audit.log(tenant, user, 'FreightBooking', 'transport.freight.status', id, meta, { from: b.status, to: dto.status });
    return row;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const b = await this.ensure(tenant, id);
    if (b.invoiceId) throw new ConflictException('This booking is invoiced. Cancel it instead.');
    await this.prisma.freightBooking.delete({ where: { id } });
    await this.audit.log(tenant, user, 'FreightBooking', 'transport.freight.deleted', id, meta, { number: b.number });
    return { ok: true };
  }

  async invoice(tenant: TenantContext, user: AuthUser, id: string, dto: InvoiceFreightDto, meta: RequestMeta) {
    const b = await this.ensure(tenant, id);
    if (b.invoiceId) throw new ConflictException('Already invoiced');
    if (!b.customerId) throw new ConflictException('Choose the customer to bill first');
    const businessId = tenant.businessId;
    const settings = await loadSettings(this.prisma, businessId);
    const subtotal = b.freightCharge + b.otherCharges;
    const taxAmount = Math.round((subtotal * b.taxRate) / 100);
    const total = subtotal + taxAmount;
    const paid = Math.min(dto.paidNow ?? 0, total);
    const issue = new Date();
    const inv = await this.prisma.$transaction(async (tx) => {
      const items = [
        { description: `${b.number}: ${b.mode.toLowerCase()} freight ${b.originPort} → ${b.destinationPort}${b.blAwbNo ? ` (${b.blAwbNo})` : ''}`, quantity: 1, rate: b.freightCharge },
        ...(b.otherCharges ? [{ description: 'Handling, documentation & local charges', quantity: 1, rate: b.otherCharges }] : []),
      ];
      const i = await tx.invoice.create({
        data: {
          businessId, number: await nextInvoiceNumber(tx, businessId), customerId: b.customerId!, issueDate: issue,
          dueDate: new Date(issue.getTime() + settings.invoiceDueDays * DAY_MS), status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT',
          category: 'FREIGHT', items: items as unknown as Prisma.InputJsonValue, subtotal, taxRate: b.taxRate, taxAmount, total, amountPaid: paid,
          notes: settings.paymentInstructions || null,
        },
      });
      if (paid > 0) await tx.payment.create({ data: { businessId, invoiceId: i.id, customerId: b.customerId!, amount: paid, date: issue, method: dto.paymentMethod || 'Bank transfer', createdByUserId: user.id } });
      await tx.freightBooking.update({ where: { id }, data: { invoiceId: i.id } });
      return i;
    });
    await this.audit.log(tenant, user, 'Invoice', 'transport.freight.invoiced', inv.id, meta, { booking: b.number, total });
    return inv;
  }

  // ── Containers ──────────────────────────────────────────────────────────────
  async addContainer(tenant: TenantContext, user: AuthUser, id: string, dto: ContainerDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    const c = await this.prisma.freightContainer.create({ data: { ...dto, number: dto.number.toUpperCase().replace(/\s/g, ''), businessId: tenant.businessId, bookingId: id } });
    await this.audit.log(tenant, user, 'FreightContainer', 'transport.freight.container_added', c.id, meta, { number: c.number });
    return c;
  }

  async updateContainer(tenant: TenantContext, user: AuthUser, id: string, containerId: string, dto: ContainerUpdateDto, meta: RequestMeta) {
    const c = await this.prisma.freightContainer.findFirst({ where: { id: containerId, bookingId: id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Container not found');
    const row = await this.prisma.freightContainer.update({ where: { id: containerId }, data: { ...dto, ...(dto.number ? { number: dto.number.toUpperCase().replace(/\s/g, '') } : {}) } });
    await this.audit.log(tenant, user, 'FreightContainer', 'transport.freight.container_updated', containerId, meta, { fields: Object.keys(dto) });
    return row;
  }

  async removeContainer(tenant: TenantContext, user: AuthUser, id: string, containerId: string, meta: RequestMeta) {
    const c = await this.prisma.freightContainer.findFirst({ where: { id: containerId, bookingId: id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Container not found');
    await this.prisma.freightContainer.delete({ where: { id: containerId } });
    await this.audit.log(tenant, user, 'FreightContainer', 'transport.freight.container_removed', containerId, meta);
    return { ok: true };
  }

  // ── Milestones ──────────────────────────────────────────────────────────────
  async addMilestone(tenant: TenantContext, user: AuthUser, id: string, dto: CreateMilestoneDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    const last = await this.prisma.freightMilestone.findFirst({ where: { bookingId: id }, orderBy: { seq: 'desc' }, select: { seq: true } });
    const m = await this.prisma.freightMilestone.create({
      data: { businessId: tenant.businessId, bookingId: id, seq: (last?.seq ?? 0) + 1, title: dto.title, location: dto.location ?? null, note: dto.note ?? null, plannedAt: optTime(dto.plannedAt) ?? null, actualAt: optTime(dto.actualAt) ?? null },
    });
    await this.audit.log(tenant, user, 'FreightMilestone', 'transport.freight.milestone_added', m.id, meta, { title: m.title });
    return m;
  }

  async updateMilestone(tenant: TenantContext, user: AuthUser, id: string, milestoneId: string, dto: MilestoneDto, meta: RequestMeta) {
    const m = await this.prisma.freightMilestone.findFirst({ where: { id: milestoneId, bookingId: id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Milestone not found');
    const { plannedAt, actualAt, ...rest } = dto;
    const row = await this.prisma.freightMilestone.update({ where: { id: milestoneId }, data: { ...rest, plannedAt: optTime(plannedAt), actualAt: optTime(actualAt) } });
    await this.audit.log(tenant, user, 'FreightMilestone', 'transport.freight.milestone_updated', milestoneId, meta, { fields: Object.keys(dto) });
    return row;
  }

  async removeMilestone(tenant: TenantContext, user: AuthUser, id: string, milestoneId: string, meta: RequestMeta) {
    const m = await this.prisma.freightMilestone.findFirst({ where: { id: milestoneId, bookingId: id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Milestone not found');
    await this.prisma.freightMilestone.delete({ where: { id: milestoneId } });
    await this.audit.log(tenant, user, 'FreightMilestone', 'transport.freight.milestone_removed', milestoneId, meta);
    return { ok: true };
  }

  /** Departures and arrivals in the coming weeks. */
  async schedule(tenant: TenantContext) {
    const now = new Date();
    const horizon = new Date(now.getTime() + 45 * DAY_MS);
    const rows = await this.prisma.freightBooking.findMany({
      where: { businessId: tenant.businessId, status: { in: OPEN }, OR: [{ etd: { gte: new Date(now.getTime() - DAY_MS), lte: horizon } }, { eta: { gte: new Date(now.getTime() - DAY_MS), lte: horizon } }, { cutoffDate: { gte: now, lte: horizon } }] },
      select: { id: true, number: true, mode: true, carrier: true, vesselFlight: true, voyageNo: true, originPort: true, destinationPort: true, cutoffDate: true, etd: true, eta: true, atd: true, ata: true, status: true, customer: { select: { name: true } } },
    });
    const events: { date: Date; kind: 'CUTOFF' | 'DEPARTURE' | 'ARRIVAL'; booking: (typeof rows)[number] }[] = [];
    for (const b of rows) {
      if (b.cutoffDate && b.cutoffDate >= now) events.push({ date: b.cutoffDate, kind: 'CUTOFF', booking: b });
      if (b.etd && !b.atd) events.push({ date: b.etd, kind: 'DEPARTURE', booking: b });
      if (b.eta && !b.ata) events.push({ date: b.eta, kind: 'ARRIVAL', booking: b });
    }
    return events.sort((a, b) => a.date.getTime() - b.date.getTime());
  }

  private async ensure(tenant: TenantContext, id: string) {
    const b = await this.prisma.freightBooking.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!b) throw new NotFoundException('Freight booking not found');
    return b;
  }
}
