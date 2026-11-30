import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import {
  AutoAudit,
  AutoSettings,
  Db,
  assertAutoRefs,
  day,
  jobScope,
  normReg,
  optDay,
  q3,
  readSettings,
  startOfTodayIst,
  userNames,
} from './auto-common';
import {
  AppointmentDto,
  AutoSettingsDto,
  CreateAppointmentDto,
  CreateCustomerDto,
  CreatePartDto,
  CreateVehicleDto,
  CustomerDto,
  DayQuery,
  PartDto,
  SearchQuery,
  StockDto,
  VehicleDto,
} from './auto.dto';

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;
const OPEN_JOB = ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'WAITING_PARTS', 'QUALITY_CHECK', 'READY'] as const;
const ACTIVE_APPT = ['BOOKED', 'CONFIRMED', 'CHECKED_IN'];

/** IST wall-clock day + minutes → UTC instant. */
const istInstant = (isoDay: string, minutes: number) => new Date(day(isoDay).getTime() + minutes * 60_000 - IST_MS);
const istDayOf = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const istMinutesOf = (d: Date) => {
  const x = new Date(d.getTime() + IST_MS);
  return x.getUTCHours() * 60 + x.getUTCMinutes();
};

function vehicleData(dto: VehicleDto) {
  const { insuranceExpiry, nextServiceDate, regNumber, customerId: _c, ...rest } = dto;
  return {
    ...rest,
    ...(regNumber !== undefined ? { regNumber: normReg(regNumber) } : {}),
    ...(insuranceExpiry !== undefined ? { insuranceExpiry: optDay(insuranceExpiry) } : {}),
    ...(nextServiceDate !== undefined ? { nextServiceDate: optDay(nextServiceDate) } : {}),
  };
}

function uniqueReg(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
    throw new ConflictException('A vehicle with this registration number is already registered');
  throw e;
}

@Injectable()
export class WorkshopService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AutoAudit,
  ) {}

  // ── Settings & pickers ──────────────────────────────────────────────────────
  async settings(tenant: TenantContext): Promise<AutoSettings> {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    return readSettings(biz.settings);
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: AutoSettingsDto, meta: RequestMeta) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const raw = (biz.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings) ? biz.settings : {}) as Record<string, unknown>;
    const next = { ...readSettings(biz.settings), ...dto };
    if (next.closeHour <= next.openHour) throw new BadRequestException('Closing time must be after opening time');
    await this.prisma.business.update({ where: { id: tenant.businessId }, data: { settings: { ...raw, automotive: next } as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'Business', 'auto.settings.updated', tenant.businessId, meta);
    return next;
  }

  /** Staff for advisor / mechanic pickers (portal logins excluded). */
  async people(tenant: TenantContext) {
    const memberships = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], NOT: { role: { slug: { in: ['client', 'patient'] } } } },
      select: { user: { select: { id: true, firstName: true, lastName: true } }, role: { select: { name: true, slug: true } } },
    });
    const open = await this.prisma.autoJobCard.groupBy({
      by: ['mechanicUserId'],
      where: { businessId: tenant.businessId, status: { in: [...OPEN_JOB] }, mechanicUserId: { not: null } },
      _count: true,
    });
    const load = new Map(open.map((o) => [o.mechanicUserId, o._count]));
    const seen = new Map<string, { id: string; name: string; role: string; roleSlug: string; openJobs: number }>();
    for (const m of memberships) {
      if (!seen.has(m.user.id))
        seen.set(m.user.id, {
          id: m.user.id,
          name: `${m.user.firstName} ${m.user.lastName === '-' ? '' : m.user.lastName}`.trim(),
          role: m.role.name,
          roleSlug: m.role.slug,
          openJobs: load.get(m.user.id) ?? 0,
        });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  // ── Customers ───────────────────────────────────────────────────────────────
  async listCustomers(tenant: TenantContext, q: SearchQuery) {
    const term = q.q?.trim();
    const reg = term ? normReg(term) : '';
    const rows = await this.prisma.customer.findMany({
      where: {
        businessId: tenant.businessId,
        ...(term
          ? {
              OR: [
                { name: { contains: term, mode: 'insensitive' } },
                { phone: { contains: term } },
                { email: { contains: term, mode: 'insensitive' } },
                ...(reg ? [{ autoVehicles: { some: { regNumber: { contains: reg } } } }] : []),
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      select: {
        id: true, name: true, phone: true, email: true, address: true, createdAt: true, userId: true,
        autoVehicles: { where: { isActive: true }, select: { id: true, regNumber: true, type: true, make: true, model: true } },
        invoices: { where: { status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true } },
        _count: { select: { autoJobCards: true } },
      },
    });
    const last = await this.prisma.autoJobCard.groupBy({ by: ['customerId'], where: { businessId: tenant.businessId, customerId: { in: rows.map((r) => r.id) } }, _max: { createdAt: true } });
    const lastMap = new Map(last.map((l) => [l.customerId, l._max.createdAt]));
    return rows.map(({ invoices, _count, ...c }) => ({
      ...c,
      jobCards: _count.autoJobCards,
      lastVisit: lastMap.get(c.id) ?? null,
      outstanding: invoices.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      hasPortal: !!c.userId,
    }));
  }

  async getCustomer(tenant: TenantContext, id: string) {
    const c = await this.prisma.customer.findFirst({
      where: { id, businessId: tenant.businessId },
      select: {
        id: true, name: true, phone: true, email: true, address: true, notes: true, createdAt: true, userId: true,
        autoVehicles: { orderBy: { createdAt: 'asc' } },
        autoJobCards: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, status: true, total: true, createdAt: true, deliveredAt: true, complaints: true, vehicle: { select: { regNumber: true, make: true, model: true } } } },
        autoAppointments: { orderBy: { scheduledAt: 'desc' }, take: 20, select: { id: true, scheduledAt: true, service: true, status: true, vehicle: { select: { regNumber: true } } } },
        invoices: { orderBy: { issueDate: 'desc' }, take: 50, select: { id: true, number: true, issueDate: true, status: true, total: true, amountPaid: true } },
        payments: { orderBy: { date: 'desc' }, take: 50, select: { id: true, date: true, amount: true, method: true, invoice: { select: { number: true } } } },
      },
    });
    if (!c) throw new NotFoundException('Customer not found');
    const outstanding = c.invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL').reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0);
    const spent = c.payments.reduce((n, p) => n + p.amount, 0);
    return { ...c, outstanding, spent, hasPortal: !!c.userId };
  }

  async createCustomer(tenant: TenantContext, user: AuthUser, dto: CreateCustomerDto, meta: RequestMeta) {
    const { vehicle, ...data } = dto;
    const customer = await this.prisma
      .$transaction(async (tx) => {
        const c = await tx.customer.create({ data: { businessId: tenant.businessId, name: data.name.trim(), phone: data.phone ?? null, email: data.email ?? null, address: data.address ?? null, notes: data.notes ?? null } });
        if (vehicle) await tx.autoVehicle.create({ data: { ...vehicleData(vehicle), businessId: tenant.businessId, customerId: c.id } as Prisma.AutoVehicleUncheckedCreateInput });
        return c;
      })
      .catch(uniqueReg);
    await this.audit.log(tenant, user, 'Customer', 'auto.customer.created', customer.id, meta);
    return customer;
  }

  async updateCustomer(tenant: TenantContext, user: AuthUser, id: string, dto: CustomerDto, meta: RequestMeta) {
    const existing = await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!existing) throw new NotFoundException('Customer not found');
    const c = await this.prisma.customer.update({ where: { id }, data: dto });
    await this.audit.log(tenant, user, 'Customer', 'auto.customer.updated', id, meta);
    return c;
  }

  // ── Vehicles ────────────────────────────────────────────────────────────────
  async listVehicles(tenant: TenantContext, q: SearchQuery) {
    const term = q.q?.trim();
    const rows = await this.prisma.autoVehicle.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.type ? { type: q.type } : {}),
        ...(term
          ? {
              OR: [
                { regNumber: { contains: normReg(term) || term } },
                { make: { contains: term, mode: 'insensitive' } },
                { model: { contains: term, mode: 'insensitive' } },
                { customer: { name: { contains: term, mode: 'insensitive' } } },
                { customer: { phone: { contains: term } } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        jobCards: { where: { status: { in: [...OPEN_JOB] } }, select: { id: true, number: true, status: true }, take: 1 },
        _count: { select: { jobCards: true } },
      },
    });
    return rows.map(({ jobCards, _count, ...v }) => ({ ...v, openJob: jobCards[0] ?? null, visits: _count.jobCards }));
  }

  async getVehicle(tenant: TenantContext, id: string) {
    const v = await this.prisma.autoVehicle.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        appointments: { orderBy: { scheduledAt: 'desc' }, take: 20, select: { id: true, scheduledAt: true, service: true, status: true } },
        jobCards: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true, number: true, status: true, createdAt: true, deliveredAt: true, odometerIn: true, complaints: true, total: true,
            lines: { select: { kind: true, description: true, quantity: true } },
          },
        },
      },
    });
    if (!v) throw new NotFoundException('Vehicle not found');
    return v;
  }

  async createVehicle(tenant: TenantContext, user: AuthUser, dto: CreateVehicleDto, meta: RequestMeta) {
    await assertAutoRefs(this.prisma, tenant, { customerId: dto.customerId });
    const v = await this.prisma.autoVehicle
      .create({ data: { ...vehicleData(dto), businessId: tenant.businessId, customerId: dto.customerId } as Prisma.AutoVehicleUncheckedCreateInput })
      .catch(uniqueReg);
    await this.audit.log(tenant, user, 'Vehicle', 'auto.vehicle.created', v.id, meta, { regNumber: v.regNumber });
    return v;
  }

  async updateVehicle(tenant: TenantContext, user: AuthUser, id: string, dto: VehicleDto, meta: RequestMeta) {
    const existing = await this.prisma.autoVehicle.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!existing) throw new NotFoundException('Vehicle not found');
    if (dto.customerId && dto.customerId !== existing.customerId) await assertAutoRefs(this.prisma, tenant, { customerId: dto.customerId });
    const v = await this.prisma.autoVehicle
      .update({ where: { id }, data: { ...vehicleData(dto), ...(dto.customerId ? { customerId: dto.customerId } : {}) } })
      .catch(uniqueReg);
    const action = dto.customerId && dto.customerId !== existing.customerId ? 'auto.vehicle.ownership_transferred' : 'auto.vehicle.updated';
    await this.audit.log(tenant, user, 'Vehicle', action, id, meta, dto.customerId ? { from: existing.customerId, to: dto.customerId } : undefined);
    return v;
  }

  // ── Appointments ────────────────────────────────────────────────────────────
  async listAppointments(tenant: TenantContext, q: DayQuery) {
    const from = q.from ?? q.date ?? istDayOf(new Date());
    const to = q.to ?? q.date ?? from;
    const rows = await this.prisma.autoAppointment.findMany({
      where: { businessId: tenant.businessId, scheduledAt: { gte: istInstant(from, 0), lt: istInstant(to, 24 * 60) } },
      orderBy: { scheduledAt: 'asc' },
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        vehicle: { select: { id: true, regNumber: true, type: true, make: true, model: true } },
        jobCard: { select: { id: true, number: true, status: true } },
      },
    });
    const names = await userNames(this.prisma, rows.map((r) => r.advisorUserId));
    return rows.map((r) => ({ ...r, advisor: r.advisorUserId ? names.get(r.advisorUserId) ?? null : null }));
  }

  /** Free capacity per slot for one day. */
  async slots(tenant: TenantContext, isoDay: string, db: Db = this.prisma) {
    const s = await this.settings(tenant);
    const booked = await db.autoAppointment.findMany({
      where: { businessId: tenant.businessId, status: { in: ACTIVE_APPT }, scheduledAt: { gte: istInstant(isoDay, 0), lt: istInstant(isoDay, 24 * 60) } },
      select: { scheduledAt: true },
    });
    const now = Date.now();
    const out: { time: string; at: string; booked: number; free: number; past: boolean }[] = [];
    for (let m = s.openHour * 60; m + s.slotMinutes <= s.closeHour * 60; m += s.slotMinutes) {
      const n = booked.filter((b) => {
        const bm = istMinutesOf(b.scheduledAt);
        return bm >= m && bm < m + s.slotMinutes;
      }).length;
      const at = istInstant(isoDay, m);
      out.push({ time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, at: at.toISOString(), booked: n, free: Math.max(0, s.bays - n), past: at.getTime() < now });
    }
    return { date: isoDay, bays: s.bays, slotMinutes: s.slotMinutes, slots: out };
  }

  /** Books a slot. Serialised per business so two bookings can't overbook the last bay. */
  async bookAppointment(
    tenant: TenantContext,
    user: AuthUser | null,
    dto: { vehicleId: string; scheduledAt: string; service: string; notes?: string | null; advisorUserId?: string | null },
    source: 'STAFF' | 'PORTAL',
    meta?: RequestMeta,
    excludeId?: string,
  ) {
    const at = new Date(dto.scheduledAt);
    if (Number.isNaN(at.getTime())) throw new BadRequestException('Invalid date');
    if (at.getTime() < Date.now() - 15 * 60_000) throw new BadRequestException('Pick a time in the future');
    const s = await this.settings(tenant);
    const minutes = istMinutesOf(at);
    if (minutes < s.openHour * 60 || minutes + s.slotMinutes > s.closeHour * 60) throw new BadRequestException(`The workshop takes bookings between ${s.openHour}:00 and ${s.closeHour}:00`);
    const vehicle = await this.prisma.autoVehicle.findFirst({ where: { id: dto.vehicleId, businessId: tenant.businessId }, select: { id: true, customerId: true } });
    if (!vehicle) throw new BadRequestException('Vehicle does not belong to this business');
    if (dto.advisorUserId) await assertAutoRefs(this.prisma, tenant, { userIds: [dto.advisorUserId] });

    const slotStart = s.openHour * 60 + Math.floor((minutes - s.openHour * 60) / s.slotMinutes) * s.slotMinutes;
    const isoDay = istDayOf(at);
    const appt = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `auto-slots:${tenant.businessId}`);
      const taken = await tx.autoAppointment.count({
        where: {
          businessId: tenant.businessId,
          status: { in: ACTIVE_APPT },
          scheduledAt: { gte: istInstant(isoDay, slotStart), lt: istInstant(isoDay, slotStart + s.slotMinutes) },
          ...(excludeId ? { id: { not: excludeId } } : {}),
        },
      });
      if (taken >= s.bays) throw new ConflictException('That slot is full, every service bay is booked. Pick another time.');
      const clash = await tx.autoAppointment.findFirst({
        where: { businessId: tenant.businessId, vehicleId: vehicle.id, status: { in: ACTIVE_APPT }, scheduledAt: { gte: istInstant(isoDay, 0), lt: istInstant(isoDay, 24 * 60) }, ...(excludeId ? { id: { not: excludeId } } : {}) },
        select: { id: true },
      });
      if (clash) throw new ConflictException('This vehicle already has a booking that day');
      if (excludeId)
        return tx.autoAppointment.update({ where: { id: excludeId }, data: { scheduledAt: at, service: dto.service, notes: dto.notes ?? null, ...(dto.advisorUserId !== undefined ? { advisorUserId: dto.advisorUserId } : {}) } });
      return tx.autoAppointment.create({
        data: { businessId: tenant.businessId, customerId: vehicle.customerId, vehicleId: vehicle.id, scheduledAt: at, service: dto.service, notes: dto.notes ?? null, source, advisorUserId: dto.advisorUserId ?? null },
      });
    });
    await this.audit.log(tenant, user, 'AutoAppointment', excludeId ? 'auto.appointment.rescheduled' : 'auto.appointment.booked', appt.id, meta, { source });
    return appt;
  }

  createAppointment(tenant: TenantContext, user: AuthUser, dto: CreateAppointmentDto, meta: RequestMeta) {
    return this.bookAppointment(tenant, user, dto, 'STAFF', meta);
  }

  async updateAppointment(tenant: TenantContext, user: AuthUser, id: string, dto: AppointmentDto, meta: RequestMeta) {
    const a = await this.prisma.autoAppointment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Booking not found');
    if (dto.scheduledAt || dto.service || dto.vehicleId) {
      if (!ACTIVE_APPT.includes(a.status)) throw new BadRequestException('Only open bookings can be rescheduled');
      if (dto.vehicleId && dto.vehicleId !== a.vehicleId) throw new BadRequestException('Book a new appointment for a different vehicle');
      await this.bookAppointment(
        tenant,
        user,
        { vehicleId: a.vehicleId, scheduledAt: dto.scheduledAt ?? a.scheduledAt.toISOString(), service: dto.service ?? a.service, notes: dto.notes !== undefined ? dto.notes : a.notes, advisorUserId: dto.advisorUserId },
        a.source as 'STAFF' | 'PORTAL',
        meta,
        id,
      );
    } else if (dto.advisorUserId !== undefined || dto.notes !== undefined) {
      if (dto.advisorUserId) await assertAutoRefs(this.prisma, tenant, { userIds: [dto.advisorUserId] });
      await this.prisma.autoAppointment.update({ where: { id }, data: { ...(dto.advisorUserId !== undefined ? { advisorUserId: dto.advisorUserId } : {}), ...(dto.notes !== undefined ? { notes: dto.notes } : {}) } });
    }
    if (dto.status && dto.status !== a.status) {
      if (dto.status === 'CHECKED_IN') throw new BadRequestException('Open a job card to check the vehicle in');
      await this.prisma.autoAppointment.update({ where: { id }, data: { status: dto.status } });
      await this.audit.log(tenant, user, 'AutoAppointment', `auto.appointment.${dto.status.toLowerCase()}`, id, meta);
    }
    return this.prisma.autoAppointment.findUniqueOrThrow({ where: { id } });
  }

  // ── Spare parts (Operations inventory items) ────────────────────────────────
  async listParts(tenant: TenantContext, q: SearchQuery) {
    const term = q.q?.trim();
    const items = await this.prisma.inventoryItem.findMany({
      where: {
        businessId: tenant.businessId,
        ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { sku: { contains: term, mode: 'insensitive' } }, { category: { contains: term, mode: 'insensitive' } }] } : {}),
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      take: 500,
    });
    const since = new Date(Date.now() - 30 * DAY_MS);
    const used = await this.prisma.stockMovement.groupBy({ by: ['itemId'], where: { businessId: tenant.businessId, type: 'OUT', date: { gte: since } }, _sum: { quantity: true } });
    const usedMap = new Map(used.map((u) => [u.itemId, u._sum.quantity ?? 0]));
    return items.map((i) => ({
      ...i,
      value: Math.round(i.quantity * i.unitCost),
      lowStock: i.isActive && i.quantity <= i.reorderLevel,
      outOfStock: i.isActive && i.quantity <= 0,
      used30d: q3(usedMap.get(i.id) ?? 0),
    }));
  }

  async partMovements(tenant: TenantContext, id: string) {
    const item = await this.prisma.inventoryItem.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!item) throw new NotFoundException('Part not found');
    const rows = await this.prisma.stockMovement.findMany({ where: { businessId: tenant.businessId, itemId: id }, orderBy: { date: 'desc' }, take: 100 });
    const names = await userNames(this.prisma, rows.map((r) => r.actorUserId));
    return rows.map((r) => ({ ...r, actor: r.actorUserId ? names.get(r.actorUserId) ?? null : null }));
  }

  async createPart(tenant: TenantContext, user: AuthUser, dto: CreatePartDto, meta: RequestMeta) {
    const { openingQty, ...data } = dto;
    const item = await this.prisma
      .$transaction(async (tx) => {
        const it = await tx.inventoryItem.create({ data: { ...data, sku: data.sku?.trim() || null, unit: data.unit ?? 'pcs', businessId: tenant.businessId, quantity: q3(openingQty ?? 0) } });
        if (openingQty)
          await tx.stockMovement.create({ data: { businessId: tenant.businessId, itemId: it.id, type: 'IN', quantity: q3(openingQty), unitCost: it.unitCost, totalCost: Math.round(openingQty * it.unitCost), note: 'Opening stock', actorUserId: user.id } });
        return it;
      })
      .catch((e) => {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Another part already uses this part number');
        throw e;
      });
    await this.audit.log(tenant, user, 'InventoryItem', 'auto.part.created', item.id, meta);
    return item;
  }

  async updatePart(tenant: TenantContext, user: AuthUser, id: string, dto: PartDto, meta: RequestMeta) {
    const existing = await this.prisma.inventoryItem.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!existing) throw new NotFoundException('Part not found');
    const item = await this.prisma.inventoryItem
      .update({ where: { id }, data: { ...dto, ...(dto.sku !== undefined ? { sku: dto.sku?.trim() || null } : {}) } })
      .catch((e) => {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Another part already uses this part number');
        throw e;
      });
    await this.audit.log(tenant, user, 'InventoryItem', 'auto.part.updated', id, meta);
    return item;
  }

  /** Stock in or count correction; never lets stock go below zero. */
  async moveStock(tenant: TenantContext, user: AuthUser, id: string, dto: StockDto, meta: RequestMeta) {
    if (dto.type === 'IN' && dto.quantity <= 0) throw new BadRequestException('Quantity received must be more than zero');
    if (dto.type === 'ADJUST' && dto.quantity === 0) throw new BadRequestException('Enter the correction (+ or −)');
    const item = await this.prisma.$transaction(async (tx) => {
      const it = await tx.inventoryItem.findFirst({ where: { id, businessId: tenant.businessId } });
      if (!it) throw new NotFoundException('Part not found');
      const next = q3(it.quantity + dto.quantity);
      if (next < 0) throw new BadRequestException(`Stock can’t go below zero (${it.quantity} ${it.unit} on hand)`);
      const unitCost = dto.type === 'IN' && dto.unitCost != null ? dto.unitCost : it.unitCost;
      const updated = await tx.inventoryItem.updateMany({ where: { id, quantity: it.quantity }, data: { quantity: next, unitCost } });
      if (!updated.count) throw new ConflictException('Stock changed while saving, please retry');
      await tx.stockMovement.create({
        data: { businessId: tenant.businessId, itemId: id, type: dto.type, quantity: q3(dto.quantity), unitCost, totalCost: Math.round(Math.abs(dto.quantity) * unitCost), supplier: dto.supplier ?? null, note: dto.note ?? null, actorUserId: user.id },
      });
      return tx.inventoryItem.findUniqueOrThrow({ where: { id } });
    });
    await this.audit.log(tenant, user, 'InventoryItem', dto.type === 'IN' ? 'auto.part.stock_in' : 'auto.part.adjusted', id, meta, { quantity: dto.quantity });
    return item;
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────
  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const scope = jobScope(tenant, user);
    const today = startOfTodayIst();
    const tomorrow = new Date(today.getTime() + DAY_MS);
    const monthStart = (() => {
      const ist = new Date(Date.now() + IST_MS);
      return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_MS);
    })();
    const sixMonthsAgo = (() => {
      const ist = new Date(Date.now() + IST_MS);
      return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 5, 1) - IST_MS);
    })();
    const canMoney = user.isSuperAdmin || tenant.permissions.has('auto.billing.read');

    const [customers, vehicleTypes, apptsToday, upcoming, open, deliveredMonth, parts, recent, payments, me] = await Promise.all([
      this.prisma.customer.count({ where: { businessId } }),
      this.prisma.autoVehicle.groupBy({ by: ['type'], where: { businessId, isActive: true }, _count: true }),
      this.prisma.autoAppointment.findMany({
        where: { businessId, scheduledAt: { gte: today, lt: tomorrow } },
        orderBy: { scheduledAt: 'asc' },
        include: { customer: { select: { name: true, phone: true } }, vehicle: { select: { id: true, regNumber: true, type: true, make: true, model: true } }, jobCard: { select: { id: true, number: true } } },
      }),
      this.prisma.autoAppointment.count({ where: { businessId, status: { in: ['BOOKED', 'CONFIRMED'] }, scheduledAt: { gte: tomorrow } } }),
      this.prisma.autoJobCard.findMany({
        where: { businessId, ...scope, status: { in: [...OPEN_JOB] } },
        select: { id: true, number: true, status: true, mechanicUserId: true, promisedAt: true, total: true, createdAt: true, vehicle: { select: { regNumber: true, type: true, make: true, model: true } }, customer: { select: { name: true } } },
      }),
      this.prisma.autoJobCard.count({ where: { businessId, ...scope, status: 'DELIVERED', deliveredAt: { gte: monthStart } } }),
      this.prisma.inventoryItem.findMany({ where: { businessId, isActive: true }, select: { id: true, name: true, sku: true, quantity: true, reorderLevel: true, unit: true, unitCost: true } }),
      this.prisma.autoJobCard.findMany({
        where: { businessId, ...scope },
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: { id: true, number: true, status: true, updatedAt: true, total: true, vehicle: { select: { regNumber: true, make: true, model: true, type: true } }, customer: { select: { name: true } } },
      }),
      canMoney
        ? this.prisma.payment.findMany({ where: { businessId, date: { gte: sixMonthsAgo }, invoice: { category: 'AUTO_SERVICE' } }, select: { amount: true, date: true } })
        : Promise.resolve([]),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { firstName: true } }),
    ]);

    const invoices = canMoney
      ? await this.prisma.invoice.findMany({ where: { businessId, category: 'AUTO_SERVICE', status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true } })
      : [];

    const names = await userNames(this.prisma, open.map((j) => j.mechanicUserId));
    const byMechanic = new Map<string, { name: string; open: number; inProgress: number }>();
    for (const j of open) {
      if (!j.mechanicUserId) continue;
      const e = byMechanic.get(j.mechanicUserId) ?? { name: names.get(j.mechanicUserId) ?? 'Staff', open: 0, inProgress: 0 };
      e.open++;
      if (j.status === 'IN_PROGRESS') e.inProgress++;
      byMechanic.set(j.mechanicUserId, e);
    }

    const months: { label: string; key: string; revenue: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const ist = new Date(Date.now() + IST_MS);
      const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - i, 1));
      months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), revenue: 0 });
    }
    for (const p of payments) {
      const k = new Date(p.date.getTime() + IST_MS).toISOString().slice(0, 7);
      const m = months.find((x) => x.key === k);
      if (m) m.revenue += p.amount;
    }
    const count = (s: string) => open.filter((j) => j.status === s).length;
    const typeCount = (t: string) => vehicleTypes.find((v) => v.type === t)?._count ?? 0;
    const low = parts.filter((p) => p.quantity <= p.reorderLevel);

    return {
      me: me ? { name: me.firstName } : null,
      seeAll: user.isSuperAdmin || tenant.permissions.has('auto.data.all'),
      canMoney,
      customers,
      vehicles: { total: vehicleTypes.reduce((n, v) => n + v._count, 0), cars: typeCount('CAR') + typeCount('COMMERCIAL'), bikes: typeCount('MOTORCYCLE') + typeCount('SCOOTER') },
      appointments: { today: apptsToday.filter((a) => a.status !== 'CANCELLED').length, upcoming, list: apptsToday },
      jobs: {
        open: open.length,
        inWorkshop: open.filter((j) => j.status !== 'READY').length,
        awaitingApproval: count('ESTIMATE_SENT'),
        inProgress: count('IN_PROGRESS'),
        waitingParts: count('WAITING_PARTS'),
        qc: count('QUALITY_CHECK'),
        ready: count('READY'),
        deliveredThisMonth: deliveredMonth,
        overdue: open.filter((j) => j.promisedAt && j.promisedAt.getTime() < Date.now() && j.status !== 'READY').length,
        byStatus: OPEN_JOB.map((s) => ({ status: s, count: count(s) })),
      },
      mechanics: [...byMechanic.values()].sort((a, b) => b.open - a.open),
      parts: { total: parts.length, low: low.length, out: parts.filter((p) => p.quantity <= 0).length, value: Math.round(parts.reduce((n, p) => n + p.quantity * p.unitCost, 0)), lowList: low.slice(0, 6) },
      money: canMoney
        ? {
            thisMonth: months[months.length - 1].revenue,
            outstanding: invoices.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
            months: months.map(({ label, revenue }) => ({ label, revenue })),
          }
        : null,
      recent,
    };
  }
}
