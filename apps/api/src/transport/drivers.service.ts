import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { AttendanceDto, CreateDriverDto, DriverDto, DriverPaymentDto, RangeQuery } from './transport.dto';
import { financeExpense } from './fleet.service';
import { DAY_MS, Db, TransportAudit, assertRefs, createWithCode, day, isoDay, optDay, round, todayUtc } from './tsp-common';

const PAY_CATEGORY: Record<string, string> = {
  SALARY: 'Driver salaries',
  TRIP_ALLOWANCE: 'Driver allowance',
  BATTA: 'Driver allowance',
  ADVANCE: 'Driver advances',
  BONUS: 'Driver salaries',
};

/** Delivery & trip performance for a set of drivers over a window. */
export async function driverPerformance(db: Db, businessId: string, driverIds: string[], since: Date) {
  if (!driverIds.length) return new Map<string, ReturnType<typeof empty>>();
  const [trips, shipments] = await Promise.all([
    db.trip.findMany({
      where: { businessId, driverId: { in: driverIds }, status: 'COMPLETED', completedAt: { gte: since } },
      select: { driverId: true, actualDistanceKm: true, plannedDistanceKm: true, plannedEnd: true, completedAt: true },
    }),
    db.shipment.findMany({
      where: { businessId, driverId: { in: driverIds }, OR: [{ deliveredAt: { gte: since } }, { status: { in: ['FAILED', 'RETURNED'] }, updatedAt: { gte: since } }] },
      select: { driverId: true, status: true, deliveredAt: true, expectedDelivery: true, attempts: true },
    }),
  ]);
  const out = new Map(driverIds.map((id) => [id, empty()]));
  for (const t of trips) {
    const p = out.get(t.driverId!)!;
    p.trips += 1;
    p.km += t.actualDistanceKm ?? t.plannedDistanceKm ?? 0;
    if (t.plannedEnd && t.completedAt) {
      p.timedTrips += 1;
      if (t.completedAt.getTime() <= t.plannedEnd.getTime() + 30 * 60_000) p.onTimeTrips += 1;
    }
  }
  for (const s of shipments) {
    const p = out.get(s.driverId!)!;
    if (s.status === 'DELIVERED') {
      p.delivered += 1;
      if (s.attempts <= 1) p.firstAttempt += 1;
      if (s.expectedDelivery && s.deliveredAt) {
        p.timedDeliveries += 1;
        if (s.deliveredAt <= new Date(s.expectedDelivery.getTime() + DAY_MS - 1)) p.onTimeDeliveries += 1;
      }
    } else p.failed += 1;
  }
  for (const p of out.values()) {
    p.km = round(p.km, 0);
    const done = p.delivered + p.failed;
    p.successPct = done ? Math.round((p.delivered / done) * 100) : null;
    p.onTimePct = p.timedDeliveries + p.timedTrips ? Math.round(((p.onTimeDeliveries + p.onTimeTrips) / (p.timedDeliveries + p.timedTrips)) * 100) : null;
    // 5-star score from success and punctuality (what there is of them).
    const parts = [p.successPct, p.onTimePct].filter((x): x is number => x != null);
    p.score = parts.length ? round((parts.reduce((n, x) => n + x, 0) / parts.length / 100) * 5, 1) : null;
  }
  return out;
}

function empty() {
  return {
    trips: 0, km: 0, delivered: 0, failed: 0, firstAttempt: 0,
    timedDeliveries: 0, onTimeDeliveries: 0, timedTrips: 0, onTimeTrips: 0,
    successPct: null as number | null, onTimePct: null as number | null, score: null as number | null,
  };
}

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const today = todayUtc();
    const [drivers, active] = await Promise.all([
      this.prisma.driver.findMany({
        where: { businessId },
        orderBy: [{ status: 'asc' }, { name: 'asc' }],
        include: { vehicle: { select: { id: true, registrationNo: true, type: true } }, hub: { select: { id: true, name: true } } },
      }),
      this.prisma.trip.findMany({
        where: { businessId, status: { in: ['DISPATCHED', 'IN_PROGRESS'] }, driverId: { not: null } },
        select: { id: true, number: true, status: true, driverId: true, vehicle: { select: { registrationNo: true } } },
      }),
    ]);
    const empIds = drivers.map((d) => d.employeeId).filter((x): x is string => !!x);
    const [att, perf] = await Promise.all([
      this.prisma.attendance.findMany({ where: { businessId, employeeId: { in: empIds }, date: today }, select: { employeeId: true, status: true } }),
      driverPerformance(this.prisma, businessId, drivers.map((d) => d.id), new Date(Date.now() - 90 * DAY_MS)),
    ]);
    const attBy = new Map(att.map((a) => [a.employeeId, a.status]));
    const tripBy = new Map(active.map((t) => [t.driverId!, t]));
    return drivers.map((d) => ({
      ...d,
      trip: tripBy.get(d.id) ?? null,
      today: d.employeeId ? attBy.get(d.employeeId) ?? null : null,
      licenceDaysLeft: d.licenceExpiry ? Math.round((d.licenceExpiry.getTime() - today.getTime()) / DAY_MS) : null,
      hasLogin: !!d.userId,
      performance: perf.get(d.id) ?? null,
    }));
  }

  async get(tenant: TenantContext, id: string) {
    const businessId = tenant.businessId;
    const d = await this.prisma.driver.findFirst({
      where: { id, businessId },
      include: { vehicle: { select: { id: true, registrationNo: true, type: true } }, hub: { select: { id: true, name: true } } },
    });
    if (!d) throw new NotFoundException('Driver not found');
    const since = new Date(Date.now() - 60 * DAY_MS);
    const [trips, payments, attendance, documents, perf, user] = await Promise.all([
      this.prisma.trip.findMany({
        where: { businessId, driverId: id },
        orderBy: [{ plannedStart: 'desc' }, { createdAt: 'desc' }],
        take: 30,
        select: { id: true, number: true, status: true, plannedStart: true, completedAt: true, actualDistanceKm: true, plannedDistanceKm: true, vehicle: { select: { registrationNo: true } }, route: { select: { name: true } }, _count: { select: { stops: true } } },
      }),
      this.prisma.driverPayment.findMany({ where: { businessId, driverId: id }, orderBy: { date: 'desc' }, take: 100, include: { trip: { select: { id: true, number: true } } } }),
      d.employeeId ? this.prisma.attendance.findMany({ where: { businessId, employeeId: d.employeeId, date: { gte: since } }, orderBy: { date: 'desc' }, select: { date: true, status: true, note: true } }) : [],
      this.prisma.transportDocument.findMany({ where: { businessId, entityType: 'DRIVER', entityId: id }, orderBy: { createdAt: 'desc' } }),
      driverPerformance(this.prisma, businessId, [id], new Date(Date.now() - 90 * DAY_MS)),
      d.userId ? this.prisma.user.findUnique({ where: { id: d.userId }, select: { email: true } }) : null,
    ]);
    return {
      ...d,
      loginEmail: user?.email ?? null,
      licenceDaysLeft: d.licenceExpiry ? Math.round((d.licenceExpiry.getTime() - todayUtc().getTime()) / DAY_MS) : null,
      trips,
      payments,
      attendance,
      documents,
      performance: perf.get(id) ?? null,
      paidThisMonth: payments.filter((p) => isoDay(p.date).slice(0, 7) === isoDay(todayUtc()).slice(0, 7)).reduce((n, p) => n + p.amount, 0),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateDriverDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { vehicleId: dto.vehicleId, hubIds: [dto.hubId], userIds: [dto.userId] });
    const businessId = tenant.businessId;
    const driver = await this.prisma.$transaction(async (tx) => {
      // HR record so attendance & payroll work like every other employee.
      const emp = await tx.employee.create({
        data: {
          businessId, name: dto.name, phone: dto.phone, email: dto.email ?? null, designation: 'Driver', department: 'Transport',
          wageType: dto.payType === 'MONTHLY' || !dto.payType ? 'MONTHLY' : 'DAILY', wageRate: dto.payRate ?? 0,
          joinDate: dto.joinDate ? day(dto.joinDate) : null, userId: dto.userId ?? null,
        },
      });
      return createWithCode(
        'DRV-', 4,
        () => tx.driver.count({ where: { businessId } }),
        async (c) => !!(await tx.driver.findFirst({ where: { businessId, code: c }, select: { id: true } })),
        (code) => tx.driver.create({ data: { ...this.data(dto), businessId, code, name: dto.name, phone: dto.phone, employeeId: emp.id } }),
      );
    }).catch((e) => {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('That login is already linked to another driver');
      throw e;
    });
    await this.audit.log(tenant, user, 'Driver', 'transport.driver.created', driver.id, meta, { code: driver.code });
    return driver;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: DriverDto, meta: RequestMeta) {
    const d = await this.ensure(tenant, id);
    await assertRefs(this.prisma, tenant, { vehicleId: dto.vehicleId, hubIds: [dto.hubId], userIds: [dto.userId] });
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.driver.update({ where: { id }, data: { ...this.data(dto), ...(dto.name ? { name: dto.name } : {}), ...(dto.phone ? { phone: dto.phone } : {}) } });
      if (d.employeeId) {
        await tx.employee.update({
          where: { id: d.employeeId },
          data: {
            name: r.name, phone: r.phone, email: r.email,
            ...(dto.userId !== undefined ? { userId: dto.userId } : {}),
            ...(dto.payRate !== undefined ? { wageRate: dto.payRate } : {}),
            ...(dto.status ? { status: dto.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE' } : {}),
          },
        });
      }
      return r;
    }).catch((e) => {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('That login is already linked to another driver');
      throw e;
    });
    if (dto.vehicleId && dto.vehicleId !== d.vehicleId && row.userId) {
      const v = await this.prisma.vehicle.findUnique({ where: { id: dto.vehicleId }, select: { registrationNo: true } });
      await this.notifications.notify({
        businessId: tenant.businessId, userIds: [row.userId], type: 'transport.driver.vehicle',
        title: `You are assigned to vehicle ${v?.registrationNo ?? ''}`, link: '/transport/driver',
      });
    }
    await this.audit.log(tenant, user, 'Driver', 'transport.driver.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const d = await this.ensure(tenant, id);
    if (await this.prisma.trip.count({ where: { driverId: id } })) throw new ConflictException('This driver has trips. Mark them Inactive instead so the history is kept.');
    await this.prisma.$transaction(async (tx) => {
      await tx.driver.delete({ where: { id } });
      if (d.employeeId) await tx.employee.updateMany({ where: { id: d.employeeId, businessId: tenant.businessId }, data: { status: 'INACTIVE' } });
    });
    await this.audit.log(tenant, user, 'Driver', 'transport.driver.deleted', id, meta);
    return { ok: true };
  }

  private data(dto: DriverDto) {
    const { name: _n, phone: _p, licenceExpiry, joinDate, ...rest } = dto;
    return { ...rest, licenceExpiry: optDay(licenceExpiry), joinDate: optDay(joinDate) };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const d = await this.prisma.driver.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!d) throw new NotFoundException('Driver not found');
    return d;
  }

  // ── Attendance (HR attendance of the driver's employee record) ──────────────
  async attendance(tenant: TenantContext, date: string) {
    const businessId = tenant.businessId;
    const drivers = await this.prisma.driver.findMany({
      where: { businessId, status: { not: 'INACTIVE' } },
      orderBy: { name: 'asc' },
      select: { id: true, code: true, name: true, phone: true, status: true, employeeId: true, vehicle: { select: { registrationNo: true } } },
    });
    const marks = await this.prisma.attendance.findMany({
      where: { businessId, date: day(date), employeeId: { in: drivers.map((d) => d.employeeId).filter((x): x is string => !!x) } },
      select: { employeeId: true, status: true, note: true },
    });
    const by = new Map(marks.map((m) => [m.employeeId, m]));
    const trips = await this.prisma.trip.groupBy({
      by: ['driverId'],
      where: { businessId, driverId: { in: drivers.map((d) => d.id) }, OR: [{ plannedStart: { gte: day(date), lt: new Date(day(date).getTime() + DAY_MS) } }, { startedAt: { gte: day(date), lt: new Date(day(date).getTime() + DAY_MS) } }] },
      _count: true,
    });
    const tripsBy = new Map(trips.map((t) => [t.driverId, t._count]));
    return drivers.map((d) => ({ ...d, mark: d.employeeId ? by.get(d.employeeId) ?? null : null, trips: tripsBy.get(d.id) ?? 0 }));
  }

  async markAttendance(tenant: TenantContext, user: AuthUser, dto: AttendanceDto, meta: RequestMeta) {
    const businessId = tenant.businessId;
    const ids = [...new Set(dto.entries.map((e) => e.driverId))];
    const drivers = await this.prisma.driver.findMany({ where: { id: { in: ids }, businessId }, select: { id: true, name: true, phone: true, employeeId: true } });
    if (drivers.length !== ids.length) throw new BadRequestException('Driver does not belong to this business');
    const date = day(dto.date);
    await this.prisma.$transaction(async (tx) => {
      for (const e of dto.entries) {
        const d = drivers.find((x) => x.id === e.driverId)!;
        let employeeId = d.employeeId;
        if (!employeeId) {
          employeeId = (await tx.employee.create({ data: { businessId, name: d.name, phone: d.phone, designation: 'Driver', department: 'Transport' } })).id;
          await tx.driver.update({ where: { id: d.id }, data: { employeeId } });
        }
        await tx.attendance.upsert({
          where: { employeeId_date: { employeeId, date } },
          create: { businessId, employeeId, date, status: e.status, note: e.note ?? null, markedByUserId: user.id },
          update: { status: e.status, note: e.note ?? null, markedByUserId: user.id },
        });
        // Today's absentees / leave are off duty for dispatch.
        if (date.getTime() === todayUtc().getTime()) {
          if (e.status === 'LEAVE' || e.status === 'ABSENT') await tx.driver.updateMany({ where: { id: d.id, status: 'AVAILABLE' }, data: { status: e.status === 'LEAVE' ? 'ON_LEAVE' : 'OFF_DUTY' } });
          else await tx.driver.updateMany({ where: { id: d.id, status: { in: ['ON_LEAVE', 'OFF_DUTY'] } }, data: { status: 'AVAILABLE' } });
        }
      }
    });
    await this.audit.log(tenant, user, 'Driver', 'transport.driver.attendance', ids[0], meta, { date: dto.date, count: dto.entries.length });
    return { ok: true, count: dto.entries.length };
  }

  // ── Driver payments ─────────────────────────────────────────────────────────
  async listPayments(tenant: TenantContext, q: RangeQuery & { driverId?: string }) {
    return this.prisma.driverPayment.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.driverId ? { driverId: q.driverId } : {}),
        ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 500,
      include: { driver: { select: { id: true, code: true, name: true } }, trip: { select: { id: true, number: true } } },
    });
  }

  /** Pay due per driver this month: monthly salary, or per-trip / per-km rates, less what was paid. */
  async payDue(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const today = todayUtc();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const drivers = await this.prisma.driver.findMany({ where: { businessId, status: { not: 'INACTIVE' } }, select: { id: true, code: true, name: true, payType: true, payRate: true } });
    const [trips, paid] = await Promise.all([
      this.prisma.trip.findMany({ where: { businessId, status: 'COMPLETED', completedAt: { gte: monthStart }, driverId: { in: drivers.map((d) => d.id) } }, select: { driverId: true, actualDistanceKm: true, plannedDistanceKm: true } }),
      this.prisma.driverPayment.groupBy({ by: ['driverId'], where: { businessId, date: { gte: monthStart }, type: { not: 'ADVANCE' } }, _sum: { amount: true } }),
    ]);
    const paidBy = new Map(paid.map((p) => [p.driverId, p._sum.amount ?? 0]));
    return drivers.map((d) => {
      const mine = trips.filter((t) => t.driverId === d.id);
      const km = mine.reduce((n, t) => n + (t.actualDistanceKm ?? t.plannedDistanceKm ?? 0), 0);
      const earned = d.payType === 'PER_TRIP' ? mine.length * d.payRate : d.payType === 'PER_KM' ? Math.round(km * d.payRate) : d.payRate;
      const paidAmt = paidBy.get(d.id) ?? 0;
      return { ...d, trips: mine.length, km: round(km, 0), earned, paid: paidAmt, due: Math.max(0, earned - paidAmt) };
    });
  }

  async createPayment(tenant: TenantContext, user: AuthUser, dto: DriverPaymentDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { driverId: dto.driverId, tripId: dto.tripId });
    const businessId = tenant.businessId;
    const row = await this.prisma.$transaction(async (tx) => {
      const d = await tx.driver.findUniqueOrThrow({ where: { id: dto.driverId }, select: { name: true } });
      const expenseId = await financeExpense(tx, businessId, user.id, {
        category: PAY_CATEGORY[dto.type] ?? 'Driver salaries',
        amount: dto.amount,
        date: day(dto.date),
        vendor: d.name,
        description: `${d.name}: ${dto.type.replace('_', ' ').toLowerCase()}${dto.note ? ` · ${dto.note}` : ''}`,
        paymentMethod: dto.method,
      });
      return tx.driverPayment.create({
        data: {
          businessId, driverId: dto.driverId, tripId: dto.tripId ?? null, type: dto.type, amount: dto.amount, date: day(dto.date),
          periodFrom: optDay(dto.periodFrom) ?? null, periodTo: optDay(dto.periodTo) ?? null, method: dto.method ?? null,
          reference: dto.reference ?? null, note: dto.note ?? null, expenseId, createdByUserId: user.id,
        },
      });
    });
    await this.audit.log(tenant, user, 'DriverPayment', 'transport.driver.paid', row.id, meta, { amount: row.amount, type: row.type });
    return row;
  }

  async removePayment(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.prisma.driverPayment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!p) throw new NotFoundException('Payment not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.driverPayment.delete({ where: { id } });
      if (p.expenseId) await tx.expense.deleteMany({ where: { id: p.expenseId, businessId: tenant.businessId } });
    });
    await this.audit.log(tenant, user, 'DriverPayment', 'transport.driver.payment_deleted', id, meta);
    return { ok: true };
  }
}
