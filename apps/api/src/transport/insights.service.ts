import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DriversService, driverPerformance } from './drivers.service';
import { vehiclePapers } from './fleet.service';
import { OPEN_STATUSES, delayedWhere } from './shipments.service';
import { RangeQuery, TransportSettingsDto } from './transport.dto';
import { DAY_MS, DEFAULT_SETTINGS, TransportAudit, day, driverScope, isoDay, loadSettings, readSettings, round, todayUtc, userNames } from './tsp-common';

const monthKey = (d: Date) => d.toISOString().slice(0, 7);
function lastMonths(n: number): string[] {
  const t = todayUtc();
  return Array.from({ length: n }, (_, i) => monthKey(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - (n - 1 - i), 1))));
}
const MONTH_LABEL = (k: string) => new Date(`${k}-01T00:00:00Z`).toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' });

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
    private readonly drivers: DriversService,
  ) {}

  // ── Dropdown sources for every form ─────────────────────────────────────────
  async options(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [hubs, vehicles, drivers, routes, customers, members, biz] = await Promise.all([
      this.prisma.transportHub.findMany({ where: { businessId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true, type: true, city: true, latitude: true, longitude: true, address: true } }),
      this.prisma.vehicle.findMany({ where: { businessId, status: { not: 'INACTIVE' } }, orderBy: { registrationNo: 'asc' }, select: { id: true, registrationNo: true, type: true, status: true, capacityKg: true, odometerKm: true } }),
      this.prisma.driver.findMany({ where: { businessId, status: { not: 'INACTIVE' } }, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true, phone: true, status: true, vehicleId: true } }),
      this.prisma.transportRoute.findMany({ where: { businessId, isActive: true }, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true, distanceKm: true, durationMin: true, standardRate: true } }),
      this.prisma.customer.findMany({ where: { businessId }, orderBy: { name: 'asc' }, take: 1000, select: { id: true, name: true, phone: true, company: true, address: true } }),
      this.prisma.membership.findMany({
        where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId }, { businessId: null }], role: { slug: { not: 'client' } } },
        select: { userId: true, role: { select: { name: true, slug: true } } },
      }),
      this.prisma.business.findUnique({ where: { id: businessId }, select: { settings: true } }),
    ]);
    const names = await userNames(this.prisma, members.map((m) => m.userId));
    const people = [...new Map(members.map((m) => [m.userId, { id: m.userId, name: names.get(m.userId) ?? 'User', role: m.role?.name ?? null, roleSlug: m.role?.slug ?? null }])).values()].sort((a, b) => a.name.localeCompare(b.name));
    return { hubs, vehicles, drivers, routes, customers, people, settings: readSettings(biz?.settings) };
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────
  async dashboard(tenant: TenantContext, user: AuthUser) {
    const scope = await driverScope(this.prisma, tenant, user);
    if (!scope.all) return { driverMode: true as const };
    const businessId = tenant.businessId;
    const now = new Date();
    const today = todayUtc();
    const d30 = new Date(today.getTime() - 30 * DAY_MS);
    const months = lastMonths(6);
    const sinceMonths = new Date(`${months[0]}-01T00:00:00Z`);
    const where = { businessId };

    const [
      byStatus, total, delayed, vehicles, driverRows, customersWithShipments, presentToday,
      delivered30, failed30, shipMoney, freightMoney, tripMoney, expenses, maint, pay, recent, liveTrips, enquiries, departures, lowStock,
    ] = await Promise.all([
      this.prisma.shipment.groupBy({ by: ['status'], where, _count: true }),
      this.prisma.shipment.count({ where }),
      this.prisma.shipment.count({ where: { ...where, ...delayedWhere(now) } }),
      this.prisma.vehicle.findMany({ where, select: { id: true, status: true, registrationNo: true, registrationExpiry: true, insuranceExpiry: true, permitExpiry: true, fitnessExpiry: true, pollutionExpiry: true } }),
      this.prisma.driver.findMany({ where: { ...where, status: { not: 'INACTIVE' } }, select: { id: true, name: true, status: true, licenceExpiry: true, employeeId: true } }),
      this.prisma.shipment.groupBy({ by: ['customerId'], where: { ...where, customerId: { not: null } } }).then((r) => r.length),
      this.prisma.attendance.findMany({ where: { businessId, date: today, status: { in: ['PRESENT', 'HALF_DAY'] } }, select: { employeeId: true } }),
      this.prisma.shipment.findMany({ where: { ...where, status: 'DELIVERED', deliveredAt: { gte: d30 } }, select: { deliveredAt: true, expectedDelivery: true, attempts: true, createdAt: true, pickedUpAt: true } }),
      this.prisma.shipment.count({ where: { ...where, status: { in: ['FAILED', 'RETURNED'] }, updatedAt: { gte: d30 } } }),
      this.prisma.shipment.findMany({ where: { ...where, status: { not: 'CANCELLED' }, createdAt: { gte: sinceMonths } }, select: { createdAt: true, totalCharge: true, taxAmount: true } }),
      this.prisma.freightBooking.findMany({ where: { ...where, status: { not: 'CANCELLED' }, createdAt: { gte: sinceMonths } }, select: { createdAt: true, freightCharge: true, otherCharges: true, costAmount: true } }),
      this.prisma.trip.findMany({ where: { ...where, status: 'COMPLETED', completedAt: { gte: sinceMonths }, freightAmount: { gt: 0 } }, select: { completedAt: true, freightAmount: true } }),
      this.prisma.vehicleExpense.findMany({ where: { ...where, date: { gte: sinceMonths } }, select: { date: true, amount: true, type: true } }),
      this.prisma.vehicleMaintenance.findMany({ where: { ...where, status: 'DONE', completedDate: { gte: sinceMonths } }, select: { completedDate: true, cost: true } }),
      this.prisma.driverPayment.findMany({ where: { ...where, date: { gte: sinceMonths } }, select: { date: true, amount: true } }),
      this.prisma.shipment.findMany({ where, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, number: true, status: true, receiverName: true, receiverCity: true, senderCity: true, createdAt: true, expectedDelivery: true, totalCharge: true, customer: { select: { name: true } } } }),
      this.prisma.trip.findMany({ where: { ...where, status: { in: ['DISPATCHED', 'IN_PROGRESS'] } }, select: { id: true, number: true, status: true, offRoute: true, eta: true, plannedEnd: true, lastPingAt: true, vehicle: { select: { registrationNo: true } }, driver: { select: { name: true } }, route: { select: { name: true } } } }),
      this.prisma.transportEnquiry.count({ where: { ...where, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      this.prisma.freightBooking.findMany({ where: { ...where, status: { in: ['BOOKED', 'CARGO_RECEIVED'] }, etd: { gte: new Date(now.getTime() - DAY_MS) } }, orderBy: { etd: 'asc' }, take: 5, select: { id: true, number: true, mode: true, originPort: true, destinationPort: true, etd: true, carrier: true, vesselFlight: true } }),
      this.prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM warehouse_items WHERE "businessId" = ${businessId}::uuid AND "reorderLevel" > 0 AND quantity <= "reorderLevel"`,
    ]);

    const count = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;
    const active = OPEN_STATUSES.reduce((n, s) => n + count(s), 0);
    const onTime = delivered30.filter((s) => s.expectedDelivery && s.deliveredAt && s.deliveredAt.getTime() <= s.expectedDelivery.getTime() + DAY_MS - 1).length;
    const timed = delivered30.filter((s) => s.expectedDelivery).length;
    const hours = delivered30.filter((s) => s.deliveredAt).map((s) => (s.deliveredAt!.getTime() - (s.pickedUpAt ?? s.createdAt).getTime()) / 3600_000);

    const money = months.map((k) => ({ label: MONTH_LABEL(k), key: k, revenue: 0, expenses: 0 }));
    const add = (d: Date | null, field: 'revenue' | 'expenses', v: number) => {
      if (!d) return;
      const m = money.find((x) => x.key === monthKey(d));
      if (m) m[field] += v;
    };
    shipMoney.forEach((s) => add(s.createdAt, 'revenue', s.totalCharge - s.taxAmount));
    freightMoney.forEach((f) => { add(f.createdAt, 'revenue', f.freightCharge + f.otherCharges); add(f.createdAt, 'expenses', f.costAmount); });
    tripMoney.forEach((t) => add(t.completedAt, 'revenue', t.freightAmount));
    expenses.forEach((e) => add(e.date, 'expenses', e.amount));
    maint.forEach((m) => add(m.completedDate, 'expenses', m.cost));
    pay.forEach((p) => add(p.date, 'expenses', p.amount));
    const thisMonth = money[money.length - 1];

    const settings = await loadSettings(this.prisma, businessId);
    const papers = vehicles.flatMap((v) => vehiclePapers(v).filter((p) => p.daysLeft <= settings.expiryReminderDays).map((p) => ({ kind: 'vehicle' as const, id: v.id, name: v.registrationNo, label: p.label, date: p.date, daysLeft: p.daysLeft })));
    const licences = driverRows
      .filter((d) => d.licenceExpiry && (d.licenceExpiry.getTime() - today.getTime()) / DAY_MS <= settings.expiryReminderDays)
      .map((d) => ({ kind: 'driver' as const, id: d.id, name: d.name, label: 'Driving licence', date: isoDay(d.licenceExpiry!), daysLeft: Math.round((d.licenceExpiry!.getTime() - today.getTime()) / DAY_MS) }));
    const maintenanceDue = await this.prisma.vehicleMaintenance.count({ where: { businessId, status: { in: ['SCHEDULED', 'IN_PROGRESS'] }, dueDate: { lte: new Date(today.getTime() + 7 * DAY_MS) } } });
    const present = new Set(presentToday.map((a) => a.employeeId));

    return {
      driverMode: false as const,
      shipments: {
        total, active, pending: count('BOOKED') + count('PICKUP_SCHEDULED'), inTransit: count('PICKED_UP') + count('IN_TRANSIT') + count('AT_HUB'),
        outForDelivery: count('OUT_FOR_DELIVERY'), delivered: count('DELIVERED'), failed: count('FAILED'), returned: count('RETURNED'), delayed,
        byStatus: byStatus.map((b) => ({ status: b.status, count: b._count })),
      },
      fleet: {
        total: vehicles.filter((v) => v.status !== 'INACTIVE').length,
        available: vehicles.filter((v) => v.status === 'AVAILABLE').length,
        onTrip: vehicles.filter((v) => v.status === 'ON_TRIP').length,
        maintenance: vehicles.filter((v) => v.status === 'MAINTENANCE').length,
      },
      drivers: {
        total: driverRows.length,
        active: driverRows.filter((d) => d.status === 'AVAILABLE' || d.status === 'ON_TRIP').length,
        onTrip: driverRows.filter((d) => d.status === 'ON_TRIP').length,
        presentToday: driverRows.filter((d) => d.employeeId && present.has(d.employeeId)).length,
      },
      customers: customersWithShipments,
      performance: {
        delivered30: delivered30.length,
        successPct: delivered30.length + failed30 ? Math.round((delivered30.length / (delivered30.length + failed30)) * 100) : null,
        onTimePct: timed ? Math.round((onTime / timed) * 100) : null,
        firstAttemptPct: delivered30.length ? Math.round((delivered30.filter((s) => s.attempts <= 1).length / delivered30.length) * 100) : null,
        avgDeliveryHours: hours.length ? round(hours.reduce((n, h) => n + h, 0) / hours.length, 1) : null,
      },
      money: { months: money, revenueThisMonth: thisMonth.revenue, expensesThisMonth: thisMonth.expenses },
      live: {
        inProgress: liveTrips.filter((t) => t.status === 'IN_PROGRESS').length,
        dispatched: liveTrips.filter((t) => t.status === 'DISPATCHED').length,
        offRoute: liveTrips.filter((t) => t.offRoute).length,
        trips: liveTrips.map((t) => ({ ...t, late: !!t.eta && !!t.plannedEnd && t.eta > t.plannedEnd })),
      },
      alerts: {
        expiring: [...papers, ...licences].sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 12),
        maintenanceDue,
        delayed,
        offRoute: liveTrips.filter((t) => t.offRoute).length,
        lowStock: Number(lowStock[0]?.n ?? 0),
        openEnquiries: enquiries,
      },
      recent,
      departures,
    };
  }

  // ── Billing overview ────────────────────────────────────────────────────────
  async billing(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const today = todayUtc();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const [uninvoiced, freight, invoices, cod, costs, payDue] = await Promise.all([
      this.prisma.shipment.findMany({
        where: { businessId, invoiceId: null, customerId: { not: null }, status: { not: 'CANCELLED' }, totalCharge: { gt: 0 } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, number: true, status: true, createdAt: true, receiverCity: true, totalCharge: true, customerId: true, customer: { select: { id: true, name: true } } },
      }),
      this.prisma.freightBooking.findMany({ where: { businessId, invoiceId: null, status: { not: 'CANCELLED' }, freightCharge: { gt: 0 } }, select: { id: true, number: true, status: true, freightCharge: true, otherCharges: true, taxRate: true, customer: { select: { id: true, name: true } } } }),
      this.prisma.invoice.findMany({
        where: { businessId, category: 'FREIGHT', status: { not: 'DRAFT' } },
        orderBy: { issueDate: 'desc' },
        take: 100,
        select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true, customer: { select: { id: true, name: true } } },
      }),
      this.prisma.shipment.findMany({ where: { businessId, codAmount: { gt: 0 }, status: { not: 'CANCELLED' } }, select: { codAmount: true, codCollectedAt: true, status: true } }),
      this.prisma.vehicleExpense.groupBy({ by: ['type'], where: { businessId, date: { gte: monthStart } }, _sum: { amount: true } }),
      this.drivers.payDue(tenant),
    ]);
    const byCustomer = new Map<string, { customerId: string; name: string; count: number; amount: number; shipmentIds: string[]; oldest: Date }>();
    for (const s of uninvoiced) {
      const e = byCustomer.get(s.customerId!) ?? { customerId: s.customerId!, name: s.customer?.name ?? '—', count: 0, amount: 0, shipmentIds: [], oldest: s.createdAt };
      e.count += 1;
      e.amount += s.totalCharge;
      e.shipmentIds.push(s.id);
      byCustomer.set(s.customerId!, e);
    }
    const open = invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL');
    return {
      uninvoiced: [...byCustomer.values()].sort((a, b) => b.amount - a.amount),
      uninvoicedFreight: freight.map((f) => ({ ...f, total: Math.round((f.freightCharge + f.otherCharges) * (1 + f.taxRate / 100)) })),
      invoices: invoices.map((i) => ({ ...i, outstanding: Math.max(0, i.total - i.amountPaid), overdue: (i.status === 'SENT' || i.status === 'PARTIAL') && !!i.dueDate && i.dueDate < today })),
      summary: {
        toInvoice: uninvoiced.reduce((n, s) => n + s.totalCharge, 0),
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        overdue: open.filter((i) => i.dueDate && i.dueDate < today).reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        codCollected: cod.filter((c) => c.codCollectedAt).reduce((n, c) => n + c.codAmount, 0),
        codPending: cod.filter((c) => !c.codCollectedAt && c.status !== 'RETURNED').reduce((n, c) => n + c.codAmount, 0),
        runningCostMonth: costs.reduce((n, c) => n + (c._sum.amount ?? 0), 0),
        driverPayDue: payDue.reduce((n, d) => n + d.due, 0),
      },
      costsByType: costs.map((c) => ({ type: c.type, amount: c._sum.amount ?? 0 })).sort((a, b) => b.amount - a.amount),
      payDue,
    };
  }

  // ── Expiring papers (for the documents page & reminders) ────────────────────
  async expiries(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const settings = await loadSettings(this.prisma, businessId);
    const today = todayUtc();
    const horizon = new Date(today.getTime() + settings.expiryReminderDays * DAY_MS);
    const [vehicles, drivers, docs] = await Promise.all([
      this.prisma.vehicle.findMany({ where: { businessId, status: { not: 'INACTIVE' } }, select: { id: true, registrationNo: true, registrationExpiry: true, insuranceExpiry: true, permitExpiry: true, fitnessExpiry: true, pollutionExpiry: true } }),
      this.prisma.driver.findMany({ where: { businessId, status: { not: 'INACTIVE' }, licenceExpiry: { lte: horizon } }, select: { id: true, name: true, licenceExpiry: true, licenceNo: true } }),
      this.prisma.transportDocument.findMany({ where: { businessId, expiresOn: { lte: horizon }, entityType: { in: ['SHIPMENT', 'FREIGHT', 'TRIP'] } }, select: { id: true, name: true, docType: true, expiresOn: true, entityType: true, entityId: true } }),
    ]);
    const rows = [
      ...vehicles.flatMap((v) => vehiclePapers(v).filter((p) => p.daysLeft <= settings.expiryReminderDays).map((p) => ({ kind: 'VEHICLE', id: v.id, name: v.registrationNo, label: p.label, date: p.date, daysLeft: p.daysLeft, href: `/transport/fleet/${v.id}` }))),
      ...drivers.map((d) => ({ kind: 'DRIVER', id: d.id, name: d.name, label: `Driving licence${d.licenceNo ? ` ${d.licenceNo}` : ''}`, date: isoDay(d.licenceExpiry!), daysLeft: Math.round((d.licenceExpiry!.getTime() - today.getTime()) / DAY_MS), href: `/transport/drivers/${d.id}` })),
      ...docs.map((d) => ({ kind: d.entityType, id: d.entityId, name: d.name, label: d.docType, date: isoDay(d.expiresOn!), daysLeft: Math.round((d.expiresOn!.getTime() - today.getTime()) / DAY_MS), href: null as string | null })),
    ];
    return rows.sort((a, b) => a.daysLeft - b.daysLeft);
  }

  // ── Reports ─────────────────────────────────────────────────────────────────
  async reports(tenant: TenantContext, q: RangeQuery) {
    const businessId = tenant.businessId;
    const to = q.to ? new Date(day(q.to).getTime() + DAY_MS) : new Date(todayUtc().getTime() + DAY_MS);
    const from = q.from ? day(q.from) : new Date(to.getTime() - 91 * DAY_MS);
    const range = { gte: from, lt: to };
    const days = Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY_MS));

    const [shipments, trips, expenses, maint, pay, freight, vehicles, drivers, moves, hubs, items] = await Promise.all([
      this.prisma.shipment.findMany({
        where: { businessId, createdAt: range },
        select: { id: true, status: true, service: true, type: true, mode: true, createdAt: true, deliveredAt: true, expectedDelivery: true, attempts: true, totalCharge: true, taxAmount: true, chargeableKg: true, customerId: true, failReason: true, customer: { select: { name: true } } },
      }),
      this.prisma.trip.findMany({ where: { businessId, status: 'COMPLETED', completedAt: range }, select: { id: true, vehicleId: true, driverId: true, startedAt: true, completedAt: true, actualDistanceKm: true, plannedDistanceKm: true, freightAmount: true, loadKg: true } }),
      this.prisma.vehicleExpense.findMany({ where: { businessId, date: range }, select: { vehicleId: true, type: true, amount: true, litres: true, odometerKm: true, date: true } }),
      this.prisma.vehicleMaintenance.findMany({ where: { businessId, status: 'DONE', completedDate: range }, select: { vehicleId: true, cost: true, completedDate: true, type: true } }),
      this.prisma.driverPayment.findMany({ where: { businessId, date: range }, select: { amount: true, date: true } }),
      this.prisma.freightBooking.findMany({ where: { businessId, createdAt: range, status: { not: 'CANCELLED' } }, select: { mode: true, freightCharge: true, otherCharges: true, costAmount: true, createdAt: true, status: true } }),
      this.prisma.vehicle.findMany({ where: { businessId }, select: { id: true, registrationNo: true, type: true, capacityKg: true, expectedKmpl: true } }),
      this.prisma.driver.findMany({ where: { businessId }, select: { id: true, name: true, code: true } }),
      this.prisma.warehouseMovement.groupBy({ by: ['hubId', 'type'], where: { businessId, date: range }, _count: true, _sum: { quantity: true } }),
      this.prisma.transportHub.findMany({ where: { businessId }, select: { id: true, name: true, type: true } }),
      this.prisma.warehouseItem.groupBy({ by: ['hubId'], where: { businessId }, _count: true, _sum: { quantity: true } }),
    ]);

    // Shipments & delivery success
    const statusCount = (s: string) => shipments.filter((x) => x.status === s).length;
    const delivered = shipments.filter((s) => s.status === 'DELIVERED');
    const closedFail = shipments.filter((s) => s.status === 'FAILED' || s.status === 'RETURNED').length;
    const timed = delivered.filter((s) => s.expectedDelivery);
    const onTime = timed.filter((s) => s.deliveredAt!.getTime() <= s.expectedDelivery!.getTime() + DAY_MS - 1).length;
    const group = <T,>(rows: T[], key: (r: T) => string, val: (r: T) => number = () => 1) => {
      const m = new Map<string, number>();
      for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const weekly = new Map<string, { label: string; booked: number; delivered: number }>();
    for (const s of shipments) {
      const wk = new Date(s.createdAt.getTime() - ((s.createdAt.getUTCDay() + 6) % 7) * DAY_MS);
      const k = isoDay(wk);
      const e = weekly.get(k) ?? { label: new Date(k).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }), booked: 0, delivered: 0 };
      e.booked += 1;
      if (s.status === 'DELIVERED') e.delivered += 1;
      weekly.set(k, e);
    }

    // Vehicle utilisation & fuel
    const vehicleRows = vehicles.map((v) => {
      const vt = trips.filter((t) => t.vehicleId === v.id);
      const ve = expenses.filter((e) => e.vehicleId === v.id);
      const fuel = ve.filter((e) => e.type === 'FUEL');
      const km = vt.reduce((n, t) => n + (t.actualDistanceKm ?? t.plannedDistanceKm ?? 0), 0);
      const litres = fuel.reduce((n, e) => n + (e.litres ?? 0), 0);
      const busyDays = new Set(vt.flatMap((t) => {
        const out: string[] = [];
        if (!t.startedAt || !t.completedAt) return out;
        for (let d = day(isoDay(t.startedAt)).getTime(); d <= t.completedAt.getTime(); d += DAY_MS) out.push(isoDay(new Date(d)));
        return out;
      })).size;
      const cost = ve.reduce((n, e) => n + e.amount, 0) + maint.filter((m) => m.vehicleId === v.id).reduce((n, m) => n + m.cost, 0);
      const revenue = vt.reduce((n, t) => n + t.freightAmount, 0);
      const loads = vt.filter((t) => v.capacityKg > 0 && t.loadKg > 0).map((t) => t.loadKg / v.capacityKg);
      return {
        id: v.id, registrationNo: v.registrationNo, type: v.type, trips: vt.length, km: round(km, 0),
        utilisationPct: Math.min(100, Math.round((busyDays / days) * 100)), avgLoadPct: loads.length ? Math.round((loads.reduce((n, x) => n + x, 0) / loads.length) * 100) : null,
        litres: round(litres, 1), fuelSpend: fuel.reduce((n, e) => n + e.amount, 0), kmpl: litres > 0 && km > 0 ? round(km / litres, 2) : null, expectedKmpl: v.expectedKmpl,
        cost, revenue, costPerKm: km > 0 ? round(cost / km, 2) : null,
      };
    }).sort((a, b) => b.km - a.km);

    // Drivers
    const perf = await driverPerformance(this.prisma, businessId, drivers.map((d) => d.id), from);
    const driverRows = drivers.map((d) => ({ ...d, ...perf.get(d.id)! })).filter((d) => d.trips || d.delivered || d.failed).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

    // Warehouse
    const warehouseRows = hubs.map((h) => {
      const m = moves.filter((x) => x.hubId === h.id);
      const it = items.find((x) => x.hubId === h.id);
      return {
        id: h.id, name: h.name, type: h.type,
        inbound: m.filter((x) => x.type === 'IN').reduce((n, x) => n + x._count, 0),
        outbound: m.filter((x) => x.type === 'OUT').reduce((n, x) => n + x._count, 0),
        unitsIn: round(m.filter((x) => x.type === 'IN').reduce((n, x) => n + (x._sum.quantity ?? 0), 0), 1),
        unitsOut: round(m.filter((x) => x.type === 'OUT').reduce((n, x) => n + (x._sum.quantity ?? 0), 0), 1),
        skus: it?._count ?? 0, units: round(it?._sum.quantity ?? 0, 1),
      };
    }).filter((w) => w.inbound || w.outbound || w.skus);

    // Money by month
    const monthKeys: string[] = [];
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)); d < to; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) monthKeys.push(monthKey(d));
    const money = monthKeys.map((k) => ({ label: MONTH_LABEL(k), key: k, revenue: 0, expenses: 0 }));
    const add = (d: Date | null, f: 'revenue' | 'expenses', v: number) => { if (d) { const m = money.find((x) => x.key === monthKey(d)); if (m) m[f] += v; } };
    shipments.filter((s) => s.status !== 'CANCELLED').forEach((s) => add(s.createdAt, 'revenue', s.totalCharge - s.taxAmount));
    freight.forEach((f) => { add(f.createdAt, 'revenue', f.freightCharge + f.otherCharges); add(f.createdAt, 'expenses', f.costAmount); });
    trips.forEach((t) => add(t.completedAt, 'revenue', t.freightAmount));
    expenses.forEach((e) => add(e.date, 'expenses', e.amount));
    maint.forEach((m) => add(m.completedDate, 'expenses', m.cost));
    pay.forEach((p) => add(p.date, 'expenses', p.amount));
    const revenue = money.reduce((n, m) => n + m.revenue, 0);
    const spend = money.reduce((n, m) => n + m.expenses, 0);
    const costBreakdown: [string, number][] = [
      ...group(expenses, (e) => e.type, (e) => e.amount),
      ['MAINTENANCE', maint.reduce((n, m) => n + m.cost, 0)],
      ['DRIVER_PAY', pay.reduce((n, p) => n + p.amount, 0)],
      ['FREIGHT_CARRIER', freight.reduce((n, f) => n + f.costAmount, 0)],
    ].filter(([, v]) => (v as number) > 0) as [string, number][];

    // Customers
    const custMap = new Map<string, { name: string; shipments: number; delivered: number; revenue: number }>();
    for (const s of shipments) {
      if (!s.customerId || s.status === 'CANCELLED') continue;
      const e = custMap.get(s.customerId) ?? { name: s.customer?.name ?? '—', shipments: 0, delivered: 0, revenue: 0 };
      e.shipments += 1;
      if (s.status === 'DELIVERED') e.delivered += 1;
      e.revenue += s.totalCharge - s.taxAmount;
      custMap.set(s.customerId, e);
    }

    return {
      range: { from: isoDay(from), to: isoDay(new Date(to.getTime() - DAY_MS)), days },
      shipments: {
        total: shipments.length, delivered: delivered.length, failed: statusCount('FAILED'), returned: statusCount('RETURNED'), cancelled: statusCount('CANCELLED'),
        successPct: delivered.length + closedFail ? Math.round((delivered.length / (delivered.length + closedFail)) * 100) : null,
        onTimePct: timed.length ? Math.round((onTime / timed.length) * 100) : null,
        firstAttemptPct: delivered.length ? Math.round((delivered.filter((s) => s.attempts <= 1).length / delivered.length) * 100) : null,
        byService: group(shipments, (s) => s.service), byType: group(shipments, (s) => s.type), byMode: group(shipments, (s) => s.mode),
        failReasons: group(shipments.filter((s) => s.failReason), (s) => s.failReason!).slice(0, 8),
        weekly: [...weekly.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => v),
        kg: round(shipments.reduce((n, s) => n + s.chargeableKg, 0), 0),
      },
      vehicles: vehicleRows,
      fuel: {
        litres: round(expenses.filter((e) => e.type === 'FUEL').reduce((n, e) => n + (e.litres ?? 0), 0), 1),
        spend: expenses.filter((e) => e.type === 'FUEL').reduce((n, e) => n + e.amount, 0),
        km: round(trips.reduce((n, t) => n + (t.actualDistanceKm ?? t.plannedDistanceKm ?? 0), 0), 0),
      },
      drivers: driverRows,
      warehouses: warehouseRows,
      money: { months: money, revenue, expenses: spend, profit: revenue - spend, marginPct: revenue > 0 ? Math.round(((revenue - spend) / revenue) * 100) : null, costBreakdown },
      freight: { bookings: freight.length, revenue: freight.reduce((n, f) => n + f.freightCharge + f.otherCharges, 0), cost: freight.reduce((n, f) => n + f.costAmount, 0), byMode: group(freight, (f) => f.mode) },
      customers: [...custMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 15),
    };
  }

  // ── Settings ────────────────────────────────────────────────────────────────
  async getSettings(tenant: TenantContext) {
    return loadSettings(this.prisma, tenant.businessId);
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: TransportSettingsDto, meta: RequestMeta) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const current = (biz.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings) ? biz.settings : {}) as Record<string, unknown>;
    const prev = readSettings(biz.settings);
    const notify = { ...prev.notify };
    for (const k of Object.keys(DEFAULT_SETTINGS.notify) as (keyof typeof notify)[]) {
      if (typeof dto.notify?.[k] === 'boolean') notify[k] = dto.notify[k];
    }
    const next = { ...prev, ...dto, notify, rates: { ...prev.rates, ...(dto.rates ?? {}) } };
    await this.prisma.business.update({ where: { id: tenant.businessId }, data: { settings: { ...current, transport: next } as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'Business', 'transport.settings.updated', tenant.businessId, meta, { fields: Object.keys(dto) });
    return next;
  }
}
