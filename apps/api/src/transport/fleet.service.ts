import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Vehicle } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { CompleteMaintenanceDto, CreateMaintenanceDto, CreateVehicleDto, ListExpensesQuery, MaintenanceDto, VehicleDto, VehicleExpenseDto } from './transport.dto';
import { DAY_MS, Db, TransportAudit, assertRefs, day, isoDay, normaliseReg, optDay, round, todayUtc, userNames } from './tsp-common';

/** Finance expense category for each vehicle expense type. */
export const EXPENSE_CATEGORY: Record<string, string> = {
  FUEL: 'Fuel',
  TOLL: 'Tolls',
  PARKING: 'Parking',
  LOADING: 'Loading & unloading',
  FOOD: 'Driver allowance',
  REPAIR: 'Vehicle repairs',
  PERMIT: 'Permits & taxes',
  FINE: 'Fines',
  OTHER: 'Transport - other',
};

const PAPERS: [keyof Vehicle, string][] = [
  ['registrationExpiry', 'Registration'],
  ['insuranceExpiry', 'Insurance'],
  ['permitExpiry', 'Permit'],
  ['fitnessExpiry', 'Fitness'],
  ['pollutionExpiry', 'Pollution (PUC)'],
];

/** Vehicle papers with days left (negative = expired). */
export function vehiclePapers(v: Pick<Vehicle, 'registrationExpiry' | 'insuranceExpiry' | 'permitExpiry' | 'fitnessExpiry' | 'pollutionExpiry'>) {
  const today = todayUtc().getTime();
  return PAPERS.flatMap(([key, label]) => {
    const d = v[key as keyof typeof v] as Date | null;
    return d ? [{ key, label, date: isoDay(d), daysLeft: Math.round((d.getTime() - today) / DAY_MS) }] : [];
  });
}

/** Mirrors a running cost into Finance → Expenses; returns its id. */
export async function financeExpense(db: Db, businessId: string, userId: string, e: { category: string; amount: number; date: Date; vendor?: string | null; description: string; paymentMethod?: string | null }) {
  const row = await db.expense.create({
    data: { businessId, category: e.category, amount: e.amount, date: e.date, vendor: e.vendor ?? null, description: e.description, paymentMethod: e.paymentMethod ?? null, createdByUserId: userId },
  });
  return row.id;
}

@Injectable()
export class FleetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
  ) {}

  // ── Vehicles ────────────────────────────────────────────────────────────────
  async list(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [vehicles, active, due] = await Promise.all([
      this.prisma.vehicle.findMany({
        where: { businessId },
        orderBy: [{ status: 'asc' }, { registrationNo: 'asc' }],
        include: { hub: { select: { id: true, name: true } }, drivers: { select: { id: true, name: true, phone: true } } },
      }),
      this.prisma.trip.findMany({
        where: { businessId, status: { in: ['DISPATCHED', 'IN_PROGRESS'] }, vehicleId: { not: null } },
        select: { id: true, number: true, vehicleId: true, status: true, driver: { select: { name: true } }, route: { select: { name: true } } },
      }),
      this.prisma.vehicleMaintenance.findMany({
        where: { businessId, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } },
        orderBy: { dueDate: 'asc' },
        select: { id: true, vehicleId: true, title: true, dueDate: true, dueOdometerKm: true, status: true },
      }),
    ]);
    const tripBy = new Map(active.map((t) => [t.vehicleId!, t]));
    const today = todayUtc();
    return vehicles.map((v) => {
      const next = due.find((m) => m.vehicleId === v.id) ?? null;
      const papers = vehiclePapers(v);
      return {
        ...v,
        trip: tripBy.get(v.id) ?? null,
        nextService: next,
        serviceOverdue: !!next && ((next.dueDate != null && next.dueDate < today) || (next.dueOdometerKm != null && v.odometerKm >= next.dueOdometerKm)),
        papers,
        papersExpiring: papers.filter((p) => p.daysLeft <= 30).length,
        online: !!v.lastSeenAt && Date.now() - v.lastSeenAt.getTime() < 10 * 60_000,
      };
    });
  }

  async get(tenant: TenantContext, id: string) {
    const businessId = tenant.businessId;
    const v = await this.prisma.vehicle.findFirst({
      where: { id, businessId },
      include: { hub: { select: { id: true, name: true } }, drivers: { select: { id: true, name: true, phone: true, status: true } } },
    });
    if (!v) throw new NotFoundException('Vehicle not found');
    const since = new Date(Date.now() - 365 * DAY_MS);
    const [trips, expenses, maintenance, documents] = await Promise.all([
      this.prisma.trip.findMany({
        where: { businessId, vehicleId: id },
        orderBy: [{ plannedStart: 'desc' }, { createdAt: 'desc' }],
        take: 30,
        select: { id: true, number: true, status: true, plannedStart: true, startedAt: true, completedAt: true, plannedDistanceKm: true, actualDistanceKm: true, freightAmount: true, driver: { select: { id: true, name: true } }, route: { select: { name: true } } },
      }),
      this.prisma.vehicleExpense.findMany({ where: { businessId, vehicleId: id, date: { gte: since } }, orderBy: { date: 'desc' }, take: 200, include: { trip: { select: { id: true, number: true } }, driver: { select: { name: true } } } }),
      this.prisma.vehicleMaintenance.findMany({ where: { businessId, vehicleId: id }, orderBy: [{ status: 'asc' }, { dueDate: 'desc' }], take: 100 }),
      this.prisma.transportDocument.findMany({ where: { businessId, entityType: 'VEHICLE', entityId: id }, orderBy: { createdAt: 'desc' } }),
    ]);
    const fuel = expenses.filter((e) => e.type === 'FUEL');
    const litres = fuel.reduce((n, e) => n + (e.litres ?? 0), 0);
    const odo = fuel.map((e) => e.odometerKm).filter((x): x is number => x != null);
    const fuelKm = odo.length >= 2 ? Math.max(...odo) - Math.min(...odo) : null;
    // Litres of the first fill are burnt before the window starts: leave them out.
    const lastFill = fuel.length ? fuel[fuel.length - 1].litres ?? 0 : 0;
    const kmpl = fuelKm && litres - lastFill > 0 ? round(fuelKm / (litres - lastFill), 2) : null;
    const tripKm = trips.reduce((n, t) => n + (t.actualDistanceKm ?? 0), 0);
    return {
      ...v,
      papers: vehiclePapers(v),
      trips,
      expenses,
      maintenance,
      documents,
      stats: {
        fuelSpend: fuel.reduce((n, e) => n + e.amount, 0),
        litres: round(litres, 1),
        kmpl,
        runningCost: expenses.reduce((n, e) => n + e.amount, 0),
        maintenanceCost: maintenance.filter((m) => m.status === 'DONE').reduce((n, m) => n + m.cost, 0),
        trips: trips.length,
        tripKm: round(tripKm, 1),
        revenue: trips.reduce((n, t) => n + t.freightAmount, 0),
        costPerKm: tripKm > 0 ? round(expenses.reduce((n, e) => n + e.amount, 0) / tripKm, 2) : null,
      },
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateVehicleDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { hubIds: [dto.hubId] });
    const registrationNo = normaliseReg(dto.registrationNo);
    if (registrationNo.length < 4) throw new BadRequestException('Enter a valid registration number');
    try {
      const v = await this.prisma.vehicle.create({ data: { ...this.data(dto), businessId: tenant.businessId, registrationNo, type: dto.type } });
      await this.audit.log(tenant, user, 'Vehicle', 'transport.vehicle.created', v.id, meta, { registrationNo });
      return v;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException(`${registrationNo} is already registered`);
      throw e;
    }
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: VehicleDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    await assertRefs(this.prisma, tenant, { hubIds: [dto.hubId] });
    try {
      const v = await this.prisma.vehicle.update({
        where: { id },
        data: { ...this.data(dto), ...(dto.registrationNo ? { registrationNo: normaliseReg(dto.registrationNo) } : {}), ...(dto.type ? { type: dto.type } : {}) },
      });
      await this.audit.log(tenant, user, 'Vehicle', 'transport.vehicle.updated', id, meta, { fields: Object.keys(dto) });
      return v;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('That registration number is already registered');
      throw e;
    }
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    await this.ensure(tenant, id);
    if (await this.prisma.trip.count({ where: { vehicleId: id } })) {
      throw new ConflictException('This vehicle has trips. Mark it Inactive instead so its history is kept.');
    }
    await this.prisma.vehicle.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Vehicle', 'transport.vehicle.deleted', id, meta);
    return { ok: true };
  }

  private data(dto: VehicleDto) {
    const { registrationNo: _r, type: _t, registrationExpiry, insuranceExpiry, permitExpiry, fitnessExpiry, pollutionExpiry, ...rest } = dto;
    return {
      ...rest,
      registrationExpiry: optDay(registrationExpiry),
      insuranceExpiry: optDay(insuranceExpiry),
      permitExpiry: optDay(permitExpiry),
      fitnessExpiry: optDay(fitnessExpiry),
      pollutionExpiry: optDay(pollutionExpiry),
    };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const v = await this.prisma.vehicle.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!v) throw new NotFoundException('Vehicle not found');
    return v;
  }

  // ── Maintenance ─────────────────────────────────────────────────────────────
  async listMaintenance(tenant: TenantContext, view?: string, vehicleId?: string) {
    const today = todayUtc();
    const rows = await this.prisma.vehicleMaintenance.findMany({
      where: {
        businessId: tenant.businessId,
        ...(vehicleId ? { vehicleId } : {}),
        ...(view === 'done' ? { status: 'DONE' } : view === 'all' ? {} : { status: { in: ['SCHEDULED', 'IN_PROGRESS'] } }),
      },
      orderBy: view === 'done' ? [{ completedDate: 'desc' }] : [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      take: 300,
      include: { vehicle: { select: { id: true, registrationNo: true, type: true, odometerKm: true, status: true } } },
    });
    return rows.map((m) => {
      const kmLeft = m.dueOdometerKm != null ? m.dueOdometerKm - m.vehicle.odometerKm : null;
      const daysLeft = m.dueDate ? Math.round((m.dueDate.getTime() - today.getTime()) / DAY_MS) : null;
      const open = m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS';
      return { ...m, kmLeft, daysLeft, overdue: open && ((daysLeft != null && daysLeft < 0) || (kmLeft != null && kmLeft < 0)) };
    });
  }

  async createMaintenance(tenant: TenantContext, user: AuthUser, dto: CreateMaintenanceDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { vehicleId: dto.vehicleId });
    const { dueDate, ...rest } = dto;
    const m = await this.prisma.vehicleMaintenance.create({
      data: { ...rest, businessId: tenant.businessId, dueDate: optDay(dueDate), createdByUserId: user.id },
    });
    if (m.status === 'IN_PROGRESS') await this.prisma.vehicle.update({ where: { id: m.vehicleId }, data: { status: 'MAINTENANCE' } });
    await this.audit.log(tenant, user, 'VehicleMaintenance', 'transport.maintenance.scheduled', m.id, meta, { title: m.title });
    return m;
  }

  async updateMaintenance(tenant: TenantContext, user: AuthUser, id: string, dto: MaintenanceDto, meta: RequestMeta) {
    const m = await this.ensureMaintenance(tenant, id);
    if (m.status === 'DONE') throw new ConflictException('This job is complete');
    await assertRefs(this.prisma, tenant, { vehicleId: dto.vehicleId });
    if (dto.status === 'DONE') throw new BadRequestException('Use Complete to close a maintenance job');
    const { dueDate, ...rest } = dto;
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.vehicleMaintenance.update({ where: { id }, data: { ...rest, dueDate: optDay(dueDate) } });
      // Into the workshop / back on the road.
      if (dto.status === 'IN_PROGRESS') await tx.vehicle.updateMany({ where: { id: r.vehicleId, status: 'AVAILABLE' }, data: { status: 'MAINTENANCE' } });
      if (dto.status === 'CANCELLED' || dto.status === 'SCHEDULED') await this.releaseVehicle(tx, r.vehicleId, id);
      return r;
    });
    await this.audit.log(tenant, user, 'VehicleMaintenance', 'transport.maintenance.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async completeMaintenance(tenant: TenantContext, user: AuthUser, id: string, dto: CompleteMaintenanceDto, meta: RequestMeta) {
    const m = await this.ensureMaintenance(tenant, id);
    if (m.status === 'DONE' || m.status === 'CANCELLED') throw new ConflictException('This job is already closed');
    const businessId = tenant.businessId;
    const done = await this.prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUniqueOrThrow({ where: { id: m.vehicleId } });
      let expenseId: string | null = null;
      if (dto.recordExpense && dto.cost > 0) {
        expenseId = await financeExpense(tx, businessId, user.id, {
          category: m.type === 'SERVICE' ? 'Vehicle servicing' : 'Vehicle repairs',
          amount: dto.cost,
          date: day(dto.completedDate),
          vendor: dto.vendor ?? m.vendor,
          description: `${vehicle.registrationNo}: ${m.title}`,
        });
      }
      const row = await tx.vehicleMaintenance.update({
        where: { id },
        data: {
          status: 'DONE',
          completedDate: day(dto.completedDate),
          odometerKm: dto.odometerKm ?? null,
          cost: dto.cost,
          vendor: dto.vendor ?? m.vendor,
          notes: dto.notes ?? m.notes,
          expenseId,
        },
      });
      if (dto.odometerKm && dto.odometerKm > vehicle.odometerKm) await tx.vehicle.update({ where: { id: vehicle.id }, data: { odometerKm: dto.odometerKm } });
      await this.releaseVehicle(tx, vehicle.id, id);
      if (dto.scheduleNext && m.type === 'SERVICE') {
        const at = Math.max(dto.odometerKm ?? 0, vehicle.odometerKm);
        await tx.vehicleMaintenance.create({
          data: {
            businessId, vehicleId: vehicle.id, type: 'SERVICE', title: 'Periodic service',
            dueOdometerKm: at + vehicle.serviceIntervalKm,
            dueDate: new Date(day(dto.completedDate).getTime() + 180 * DAY_MS),
            vendor: dto.vendor ?? m.vendor, createdByUserId: user.id,
          },
        });
      }
      return row;
    });
    await this.audit.log(tenant, user, 'VehicleMaintenance', 'transport.maintenance.completed', id, meta, { cost: dto.cost });
    return done;
  }

  async removeMaintenance(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const m = await this.ensureMaintenance(tenant, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.vehicleMaintenance.delete({ where: { id } });
      if (m.expenseId) await tx.expense.deleteMany({ where: { id: m.expenseId, businessId: tenant.businessId } });
      await this.releaseVehicle(tx, m.vehicleId, id);
    });
    await this.audit.log(tenant, user, 'VehicleMaintenance', 'transport.maintenance.deleted', id, meta);
    return { ok: true };
  }

  /** A vehicle in the workshop goes back to Available when no other job holds it. */
  private async releaseVehicle(tx: Db, vehicleId: string, exceptId: string) {
    const other = await tx.vehicleMaintenance.count({ where: { vehicleId, status: 'IN_PROGRESS', id: { not: exceptId } } });
    if (!other) await tx.vehicle.updateMany({ where: { id: vehicleId, status: 'MAINTENANCE' }, data: { status: 'AVAILABLE' } });
  }

  private async ensureMaintenance(tenant: TenantContext, id: string) {
    const m = await this.prisma.vehicleMaintenance.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Maintenance job not found');
    return m;
  }

  // ── Running costs: fuel, tolls… ─────────────────────────────────────────────
  async listExpenses(tenant: TenantContext, q: ListExpensesQuery, driverOnly?: string | null) {
    const rows = await this.prisma.vehicleExpense.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.vehicleId ? { vehicleId: q.vehicleId } : {}),
        ...(q.tripId ? { tripId: q.tripId } : {}),
        ...(q.driverId ? { driverId: q.driverId } : {}),
        ...(driverOnly !== undefined ? { driverId: driverOnly ?? '00000000-0000-0000-0000-000000000000' } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 500,
      include: { vehicle: { select: { id: true, registrationNo: true } }, trip: { select: { id: true, number: true } }, driver: { select: { id: true, name: true } } },
    });
    const names = await userNames(this.prisma, rows.map((r) => r.createdByUserId));
    return rows.map((r) => ({ ...r, recordedBy: r.createdByUserId ? names.get(r.createdByUserId) ?? null : null }));
  }

  /** Records a running cost; `asDriver` limits a driver to their own trips. */
  async createExpense(tenant: TenantContext, user: AuthUser, dto: VehicleExpenseDto, meta: RequestMeta, asDriver?: string | null) {
    await assertRefs(this.prisma, tenant, { vehicleId: dto.vehicleId, tripId: dto.tripId, driverId: dto.driverId });
    const businessId = tenant.businessId;
    let vehicleId = dto.vehicleId ?? null;
    let driverId = dto.driverId ?? null;
    if (dto.tripId) {
      const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: dto.tripId }, select: { vehicleId: true, driverId: true, number: true } });
      if (asDriver !== undefined && trip.driverId !== asDriver) throw new NotFoundException('Trip not found');
      vehicleId ??= trip.vehicleId;
      driverId ??= trip.driverId;
    } else if (asDriver !== undefined) {
      throw new BadRequestException('Choose the trip this expense belongs to');
    }
    if (!vehicleId && !dto.tripId) throw new BadRequestException('Choose a vehicle or trip');
    if (dto.type === 'FUEL' && !dto.litres) throw new BadRequestException('Enter the litres filled');
    const row = await this.prisma.$transaction(async (tx) => {
      const reg = vehicleId ? (await tx.vehicle.findUnique({ where: { id: vehicleId }, select: { registrationNo: true, odometerKm: true } })) : null;
      const expenseId = await financeExpense(tx, businessId, user.id, {
        category: EXPENSE_CATEGORY[dto.type] ?? 'Transport - other',
        amount: dto.amount,
        date: day(dto.date),
        vendor: dto.vendor,
        description: [reg?.registrationNo, dto.type === 'FUEL' ? `${dto.litres} L` : dto.type.toLowerCase(), dto.note].filter(Boolean).join(' · '),
        paymentMethod: dto.paymentMethod,
      });
      const e = await tx.vehicleExpense.create({
        data: {
          businessId, vehicleId, tripId: dto.tripId ?? null, driverId: asDriver ?? driverId, type: dto.type, amount: dto.amount,
          litres: dto.litres ?? null, odometerKm: dto.odometerKm ?? null, date: day(dto.date), vendor: dto.vendor ?? null,
          note: dto.note ?? null, paymentMethod: dto.paymentMethod ?? null, expenseId, createdByUserId: user.id,
        },
      });
      if (vehicleId && dto.odometerKm && reg && dto.odometerKm > reg.odometerKm) await tx.vehicle.update({ where: { id: vehicleId }, data: { odometerKm: dto.odometerKm } });
      return e;
    });
    await this.audit.log(tenant, user, 'VehicleExpense', 'transport.expense.recorded', row.id, meta, { type: row.type, amount: row.amount });
    return row;
  }

  async removeExpense(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const e = await this.prisma.vehicleExpense.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!e) throw new NotFoundException('Expense not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.vehicleExpense.delete({ where: { id } });
      if (e.expenseId) await tx.expense.deleteMany({ where: { id: e.expenseId, businessId: tenant.businessId } });
    });
    await this.audit.log(tenant, user, 'VehicleExpense', 'transport.expense.deleted', id, meta);
    return { ok: true };
  }
}
