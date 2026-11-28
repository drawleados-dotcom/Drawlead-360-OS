import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TripStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { RoutingService } from './routing.service';
import { STATUS_TITLE, addShipmentStops, shipmentEvent } from './shipments.service';
import { withUrls } from './documents.service';
import { CreateRouteDto, CreateTripDto, ListTripsQuery, LocationDto, RouteDto, StopStatusDto, TripDto, TripStatusDto } from './transport.dto';
import {
  DriverScope,
  LatLng,
  TransportAudit,
  asPath,
  assertRefs,
  createWithCode,
  day,
  distanceToPathKm,
  driverScope,
  haversineKm,
  loadSettings,
  optTime,
  remainingAlongPathKm,
  round,
  tripScope,
} from './tsp-common';

/** Within this distance of a stop the driver is treated as arrived. */
const ARRIVAL_KM = 0.3;
const DEFAULT_SPEED = 40;
export const DISPATCH_ROLES = ['owner', 'admin', 'operations-manager', 'logistics-manager', 'dispatcher'];

@Injectable()
export class TripsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
    private readonly notifications: NotificationsService,
    private readonly routing: RoutingService,
  ) {}

  // ── Routes (lanes) ──────────────────────────────────────────────────────────
  async listRoutes(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [routes, counts] = await Promise.all([
      this.prisma.transportRoute.findMany({ where: { businessId }, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] }),
      this.prisma.trip.groupBy({ by: ['routeId'], where: { businessId, routeId: { not: null } }, _count: true }),
    ]);
    const by = new Map(counts.map((c) => [c.routeId, c._count]));
    return routes.map((r) => ({ ...r, trips: by.get(r.id) ?? 0 }));
  }

  async getRoute(tenant: TenantContext, id: string) {
    const r = await this.prisma.transportRoute.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!r) throw new NotFoundException('Route not found');
    const trips = await this.prisma.trip.findMany({
      where: { businessId: tenant.businessId, routeId: id },
      orderBy: { createdAt: 'desc' },
      take: 30,
      select: { id: true, number: true, status: true, plannedStart: true, startedAt: true, completedAt: true, actualDistanceKm: true, vehicle: { select: { registrationNo: true } }, driver: { select: { name: true } } },
    });
    const done = trips.filter((t) => t.startedAt && t.completedAt);
    const avgMin = done.length ? Math.round(done.reduce((n, t) => n + (t.completedAt!.getTime() - t.startedAt!.getTime()) / 60_000, 0) / done.length) : null;
    return { ...r, trips, avgActualMin: avgMin };
  }

  async createRoute(tenant: TenantContext, user: AuthUser, dto: CreateRouteDto, meta: RequestMeta) {
    const businessId = tenant.businessId;
    const plan = await this.planRoute(dto);
    const route = await createWithCode(
      'RT-', 3,
      () => this.prisma.transportRoute.count({ where: { businessId } }),
      async (c) => !!(await this.prisma.transportRoute.findFirst({ where: { businessId, code: c }, select: { id: true } })),
      (code) =>
        this.prisma.transportRoute.create({
          data: {
            businessId, code, name: dto.name, originName: dto.originName, originLat: dto.originLat ?? null, originLng: dto.originLng ?? null,
            destName: dto.destName, destLat: dto.destLat ?? null, destLng: dto.destLng ?? null,
            stops: (dto.stops ?? []) as unknown as Prisma.InputJsonValue,
            standardRate: dto.standardRate ?? 0, notes: dto.notes ?? null, ...plan,
          },
        }),
    );
    await this.audit.log(tenant, user, 'TransportRoute', 'transport.route.created', route.id, meta, { name: route.name, km: route.distanceKm });
    return route;
  }

  async updateRoute(tenant: TenantContext, user: AuthUser, id: string, dto: RouteDto, meta: RequestMeta) {
    const r = await this.prisma.transportRoute.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!r) throw new NotFoundException('Route not found');
    const merged = {
      originLat: dto.originLat !== undefined ? dto.originLat : r.originLat,
      originLng: dto.originLng !== undefined ? dto.originLng : r.originLng,
      destLat: dto.destLat !== undefined ? dto.destLat : r.destLat,
      destLng: dto.destLng !== undefined ? dto.destLng : r.destLng,
      stops: dto.stops ?? (r.stops as unknown as { name: string; lat?: number | null; lng?: number | null }[]),
      distanceKm: dto.distanceKm !== undefined ? dto.distanceKm : r.distanceSource === 'manual' ? r.distanceKm : null,
      durationMin: dto.durationMin !== undefined ? dto.durationMin : r.distanceSource === 'manual' ? r.durationMin : null,
    };
    const pointsChanged = ['originLat', 'originLng', 'destLat', 'destLng', 'stops', 'distanceKm', 'durationMin'].some((k) => (dto as Record<string, unknown>)[k] !== undefined);
    const plan = pointsChanged ? await this.planRoute(merged) : {};
    const { stops, ...rest } = dto;
    const row = await this.prisma.transportRoute.update({
      where: { id },
      data: { ...rest, ...(stops ? { stops: stops as unknown as Prisma.InputJsonValue } : {}), ...plan },
    });
    await this.audit.log(tenant, user, 'TransportRoute', 'transport.route.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async removeRoute(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const r = await this.prisma.transportRoute.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!r) throw new NotFoundException('Route not found');
    await this.prisma.transportRoute.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TransportRoute', 'transport.route.deleted', id, meta);
    return { ok: true };
  }

  private async planRoute(p: { originLat?: number | null; originLng?: number | null; destLat?: number | null; destLng?: number | null; stops?: { lat?: number | null; lng?: number | null }[]; distanceKm?: number | null; durationMin?: number | null }) {
    const pts: LatLng[] = [];
    if (p.originLat != null && p.originLng != null) pts.push([p.originLat, p.originLng]);
    for (const s of p.stops ?? []) if (s.lat != null && s.lng != null) pts.push([s.lat, s.lng]);
    if (p.destLat != null && p.destLng != null) pts.push([p.destLat, p.destLng]);
    if (p.distanceKm != null) {
      return { distanceKm: p.distanceKm, durationMin: p.durationMin ?? Math.round((p.distanceKm / DEFAULT_SPEED) * 60), geometry: pts.length >= 2 ? (pts as unknown as Prisma.InputJsonValue) : Prisma.DbNull, distanceSource: 'manual' };
    }
    const plan = await this.routing.plan(pts);
    if (!plan) return { distanceKm: null, durationMin: null, geometry: Prisma.DbNull, distanceSource: null };
    return { distanceKm: plan.distanceKm, durationMin: plan.durationMin, geometry: plan.geometry as unknown as Prisma.InputJsonValue, distanceSource: plan.source };
  }

  // ── Trips ───────────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: ListTripsQuery) {
    const scope = await driverScope(this.prisma, tenant, user);
    const rows = await this.prisma.trip.findMany({
      where: {
        businessId: tenant.businessId,
        ...tripScope(scope),
        ...(q.mine && scope.driverId ? { driverId: scope.driverId } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.view === 'active' ? { status: { in: ['DISPATCHED', 'IN_PROGRESS'] } } : q.view === 'planned' ? { status: 'PLANNED' } : q.view === 'completed' ? { status: { in: ['COMPLETED', 'CANCELLED'] } } : {}),
        ...(q.vehicleId ? { vehicleId: q.vehicleId } : {}),
        ...(q.driverId ? { driverId: q.driverId } : {}),
        ...(q.from || q.to ? { OR: [{ plannedStart: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: new Date(day(q.to).getTime() + 86_399_999) } : {}) } }, { plannedStart: null, createdAt: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: new Date(day(q.to).getTime() + 86_399_999) } : {}) } }] } : {}),
      },
      orderBy: [{ plannedStart: 'desc' }, { createdAt: 'desc' }],
      take: 200,
      include: {
        vehicle: { select: { id: true, registrationNo: true, type: true, capacityKg: true } },
        driver: { select: { id: true, name: true, phone: true } },
        route: { select: { id: true, name: true } },
        stops: { select: { status: true, type: true } },
        _count: { select: { shipments: true } },
      },
    });
    const costs = await this.prisma.vehicleExpense.groupBy({ by: ['tripId'], where: { businessId: tenant.businessId, tripId: { in: rows.map((r) => r.id) } }, _sum: { amount: true } });
    const costBy = new Map(costs.map((c) => [c.tripId, c._sum.amount ?? 0]));
    return rows.map(({ stops, geometry: _g, ...t }) => ({
      ...t,
      stopsTotal: stops.length,
      stopsDone: stops.filter((s) => s.status !== 'PENDING' && s.status !== 'ARRIVED').length,
      cost: costBy.get(t.id) ?? 0,
      loadPct: t.vehicle?.capacityKg ? Math.round((t.loadKg / t.vehicle.capacityKg) * 100) : null,
    }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await driverScope(this.prisma, tenant, user);
    const businessId = tenant.businessId;
    const t = await this.prisma.trip.findFirst({
      where: { id, businessId, ...tripScope(scope) },
      include: {
        vehicle: { select: { id: true, registrationNo: true, type: true, capacityKg: true, odometerKm: true } },
        driver: { select: { id: true, name: true, phone: true, userId: true } },
        route: { select: { id: true, code: true, name: true, distanceKm: true } },
        stops: {
          orderBy: { seq: 'asc' },
          include: { shipment: { select: { id: true, number: true, status: true, receiverPhone: true, senderPhone: true, packages: true, weightKg: true, codAmount: true, codCollectedAt: true, instructions: true } } },
        },
        shipments: { select: { id: true, number: true, status: true, receiverName: true, receiverCity: true, weightKg: true, packages: true, totalCharge: true, codAmount: true } },
        expenses: { orderBy: { date: 'desc' } },
        payments: { orderBy: { date: 'desc' } },
      },
    });
    if (!t) throw new NotFoundException('Trip not found');
    const [track, documents] = await Promise.all([
      this.prisma.vehicleLocation.findMany({ where: { businessId, tripId: id }, orderBy: { at: 'asc' }, take: 2000, select: { lat: true, lng: true, at: true, speedKmh: true } }),
      this.prisma.transportDocument.findMany({ where: { businessId, entityType: 'TRIP', entityId: id }, orderBy: { createdAt: 'desc' } }),
    ]);
    const cost = t.expenses.reduce((n, e) => n + e.amount, 0) + t.payments.reduce((n, p) => n + p.amount, 0);
    const revenue = t.freightAmount + t.shipments.reduce((n, s) => n + s.totalCharge, 0);
    return {
      ...t,
      geometry: asPath(t.geometry),
      track: thinTrack(track),
      documents: documents.map(withUrls),
      money: { revenue, cost, profit: revenue - cost },
      loadPct: t.vehicle?.capacityKg ? Math.round((t.loadKg / t.vehicle.capacityKg) * 100) : null,
      isMine: !!scope.driverId && t.driverId === scope.driverId,
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateTripDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { routeId: dto.routeId, vehicleId: dto.vehicleId, driverId: dto.driverId, shipmentIds: dto.shipmentIds });
    const businessId = tenant.businessId;
    await this.checkAvailability(tenant, dto.vehicleId, dto.driverId, null);
    const route = dto.routeId ? await this.prisma.transportRoute.findUnique({ where: { id: dto.routeId } }) : null;
    const shipments = dto.shipmentIds?.length
      ? await this.prisma.shipment.findMany({ where: { id: { in: dto.shipmentIds }, businessId }, orderBy: { createdAt: 'asc' } })
      : [];
    const closed = shipments.find((s) => ['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status));
    if (closed) throw new BadRequestException(`${closed.number} is ${closed.status.toLowerCase()}`);
    const loadKg = dto.loadKg ?? round(shipments.reduce((n, s) => n + Math.max(s.weightKg, s.chargeableKg), 0), 1);

    const trip = await this.prisma.$transaction(async (tx) => {
      const t = await createWithCode(
        'TRP-', 4,
        () => tx.trip.count({ where: { businessId } }),
        async (c) => !!(await tx.trip.findFirst({ where: { businessId, number: c }, select: { id: true } })),
        (number) =>
          tx.trip.create({
            data: {
              businessId, number, routeId: dto.routeId ?? null, vehicleId: dto.vehicleId ?? null, driverId: dto.driverId ?? null,
              plannedStart: dto.plannedStart ? new Date(dto.plannedStart) : null, plannedEnd: dto.plannedEnd ? new Date(dto.plannedEnd) : null,
              loadKg, freightAmount: dto.freightAmount ?? route?.standardRate ?? 0, notes: dto.notes ?? null, createdByUserId: user.id,
            },
          }),
      );
      let seq = 0;
      const stops: Prisma.TripStopCreateManyInput[] = [];
      if (route) stops.push({ businessId, tripId: t.id, seq: ++seq, type: 'HUB', name: route.originName, lat: route.originLat, lng: route.originLng, plannedAt: t.plannedStart });
      for (const s of dto.stops ?? []) stops.push({ businessId, tripId: t.id, seq: ++seq, type: s.type, name: s.name, address: s.address ?? null, lat: s.lat ?? null, lng: s.lng ?? null, plannedAt: s.plannedAt ? new Date(s.plannedAt) : null });
      if (route && !shipments.length) {
        for (const s of (route.stops as unknown as { name: string; lat?: number; lng?: number }[]) ?? []) stops.push({ businessId, tripId: t.id, seq: ++seq, type: 'WAYPOINT', name: s.name, lat: s.lat ?? null, lng: s.lng ?? null });
      }
      if (stops.length) await tx.tripStop.createMany({ data: stops });
      if (shipments.length) {
        await addShipmentStops(tx, t.id, shipments);
        await tx.shipment.updateMany({ where: { id: { in: shipments.map((s) => s.id) } }, data: { tripId: t.id, ...(dto.driverId ? { driverId: dto.driverId } : {}) } });
      }
      if (route) {
        const last = await tx.tripStop.findFirst({ where: { tripId: t.id }, orderBy: { seq: 'desc' }, select: { seq: true } });
        await tx.tripStop.create({ data: { businessId, tripId: t.id, seq: (last?.seq ?? 0) + 1, type: 'HUB', name: route.destName, lat: route.destLat, lng: route.destLng, plannedAt: t.plannedEnd } });
      }
      return t;
    });
    await this.replan(trip.id, route && !shipments.length && !dto.stops?.length ? route : null);
    if (trip.driverId) await this.notifyDriver(tenant, trip.driverId, `New trip ${trip.number}`, route ? route.name : `${shipments.length} shipment(s)`, trip.id);
    await this.audit.log(tenant, user, 'Trip', 'transport.trip.created', trip.id, meta, { number: trip.number, shipments: shipments.length });
    return this.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } });
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: TripDto, meta: RequestMeta) {
    const t = await this.ensure(tenant, id);
    if (t.status === 'COMPLETED' || t.status === 'CANCELLED') throw new ConflictException(`Trip is ${t.status.toLowerCase()}`);
    await assertRefs(this.prisma, tenant, { routeId: dto.routeId, vehicleId: dto.vehicleId, driverId: dto.driverId });
    if ((dto.vehicleId && dto.vehicleId !== t.vehicleId) || (dto.driverId && dto.driverId !== t.driverId)) {
      await this.checkAvailability(tenant, dto.vehicleId !== t.vehicleId ? dto.vehicleId : null, dto.driverId !== t.driverId ? dto.driverId : null, id);
    }
    const { plannedStart, plannedEnd, ...rest } = dto;
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.trip.update({ where: { id }, data: { ...rest, plannedStart: optTime(plannedStart), plannedEnd: optTime(plannedEnd) } });
      if (dto.driverId !== undefined && dto.driverId !== t.driverId) {
        await tx.shipment.updateMany({ where: { tripId: id, status: { notIn: ['DELIVERED', 'CANCELLED', 'RETURNED'] } }, data: { driverId: dto.driverId } });
        if (t.status === 'IN_PROGRESS') {
          if (t.driverId) await tx.driver.updateMany({ where: { id: t.driverId, status: 'ON_TRIP' }, data: { status: 'AVAILABLE' } });
          if (dto.driverId) await tx.driver.update({ where: { id: dto.driverId }, data: { status: 'ON_TRIP' } });
        }
      }
      if (t.status === 'IN_PROGRESS' && dto.vehicleId !== undefined && dto.vehicleId !== t.vehicleId) {
        if (t.vehicleId) await tx.vehicle.updateMany({ where: { id: t.vehicleId, status: 'ON_TRIP' }, data: { status: 'AVAILABLE' } });
        if (dto.vehicleId) await tx.vehicle.update({ where: { id: dto.vehicleId }, data: { status: 'ON_TRIP' } });
      }
      return r;
    });
    if (dto.driverId && dto.driverId !== t.driverId) await this.notifyDriver(tenant, dto.driverId, `Trip ${t.number} assigned to you`, '', id);
    await this.audit.log(tenant, user, 'Trip', 'transport.trip.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async addShipments(tenant: TenantContext, user: AuthUser, id: string, shipmentIds: string[], meta: RequestMeta) {
    const t = await this.ensure(tenant, id);
    if (t.status === 'COMPLETED' || t.status === 'CANCELLED') throw new ConflictException(`Trip is ${t.status.toLowerCase()}`);
    await assertRefs(this.prisma, tenant, { shipmentIds });
    const shipments = await this.prisma.shipment.findMany({ where: { id: { in: shipmentIds }, businessId: tenant.businessId } });
    const closed = shipments.find((s) => ['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status));
    if (closed) throw new BadRequestException(`${closed.number} is ${closed.status.toLowerCase()}`);
    await this.prisma.$transaction(async (tx) => {
      // Moving from another open trip: drop its pending stops there.
      await tx.tripStop.deleteMany({ where: { shipmentId: { in: shipmentIds }, tripId: { not: id }, status: 'PENDING' } });
      await addShipmentStops(tx, id, shipments);
      await tx.shipment.updateMany({ where: { id: { in: shipmentIds } }, data: { tripId: id, ...(t.driverId ? { driverId: t.driverId } : {}) } });
      await tx.shipment.updateMany({ where: { id: { in: shipmentIds }, status: 'BOOKED' }, data: { status: 'PICKUP_SCHEDULED' } });
      const load = await tx.shipment.aggregate({ where: { tripId: id }, _sum: { weightKg: true } });
      await tx.trip.update({ where: { id }, data: { loadKg: round(load._sum.weightKg ?? 0, 1) } });
    });
    await this.replan(id, null);
    await this.audit.log(tenant, user, 'Trip', 'transport.trip.shipments_added', id, meta, { count: shipmentIds.length });
    return { ok: true };
  }

  async removeShipment(tenant: TenantContext, user: AuthUser, id: string, shipmentId: string, meta: RequestMeta) {
    await this.ensure(tenant, id);
    const s = await this.prisma.shipment.findFirst({ where: { id: shipmentId, tripId: id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Shipment is not on this trip');
    if (s.status === 'DELIVERED') throw new ConflictException('Delivered shipments stay on the trip');
    await this.prisma.$transaction(async (tx) => {
      await tx.tripStop.deleteMany({ where: { tripId: id, shipmentId, status: 'PENDING' } });
      await tx.shipment.update({ where: { id: shipmentId }, data: { tripId: null } });
      const load = await tx.shipment.aggregate({ where: { tripId: id }, _sum: { weightKg: true } });
      await tx.trip.update({ where: { id }, data: { loadKg: round(load._sum.weightKg ?? 0, 1) } });
    });
    await this.replan(id, null);
    await this.audit.log(tenant, user, 'Trip', 'transport.trip.shipment_removed', id, meta, { shipmentId });
    return { ok: true };
  }

  /** Recomputes the planned road path & distance from the stops (or the route lane). */
  async replan(tripId: string, route: { geometry: Prisma.JsonValue; distanceKm: number | null; durationMin: number | null } | null) {
    if (route?.geometry) {
      await this.prisma.trip.update({ where: { id: tripId }, data: { geometry: route.geometry as Prisma.InputJsonValue, plannedDistanceKm: route.distanceKm, plannedDurationMin: route.durationMin } });
      return;
    }
    const stops = await this.prisma.tripStop.findMany({ where: { tripId }, orderBy: { seq: 'asc' }, select: { lat: true, lng: true } });
    const pts = stops.filter((s) => s.lat != null && s.lng != null).map((s) => [s.lat!, s.lng!] as LatLng);
    const plan = await this.routing.plan(pts);
    await this.prisma.trip.update({
      where: { id: tripId },
      data: plan
        ? { geometry: plan.geometry as unknown as Prisma.InputJsonValue, plannedDistanceKm: plan.distanceKm, plannedDurationMin: plan.durationMin }
        : { geometry: Prisma.DbNull, plannedDistanceKm: null, plannedDurationMin: null },
    });
  }

  /** Dispatch / start / complete / cancel. Drivers may start and complete their own trips. */
  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: TripStatusDto, meta: RequestMeta, asDriver = false) {
    const scope = await driverScope(this.prisma, tenant, user);
    const t = await this.ensureFor(tenant, scope, id, asDriver);
    if (asDriver && !['IN_PROGRESS', 'COMPLETED'].includes(dto.status)) throw new ForbiddenException('Drivers can start and complete trips only');
    const allowed: Record<TripStatus, TripStatus[]> = {
      PLANNED: ['DISPATCHED', 'IN_PROGRESS', 'CANCELLED'],
      DISPATCHED: ['PLANNED', 'IN_PROGRESS', 'CANCELLED'],
      IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
      COMPLETED: [],
      CANCELLED: ['PLANNED'],
    };
    if (!allowed[t.status].includes(dto.status)) throw new BadRequestException(`Can't move a ${t.status.toLowerCase()} trip to ${dto.status.toLowerCase()}`);
    if ((dto.status === 'DISPATCHED' || dto.status === 'IN_PROGRESS') && (!t.vehicleId || !t.driverId)) throw new BadRequestException('Assign a vehicle and a driver first');
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.TripUpdateInput = { status: dto.status };
      if (dto.status === 'IN_PROGRESS') {
        data.startedAt = now;
        const v = t.vehicleId ? await tx.vehicle.findUnique({ where: { id: t.vehicleId }, select: { odometerKm: true } }) : null;
        data.startOdometer = dto.odometerKm ?? v?.odometerKm ?? null;
        if (t.vehicleId) await tx.vehicle.update({ where: { id: t.vehicleId }, data: { status: 'ON_TRIP' } });
        if (t.driverId) await tx.driver.update({ where: { id: t.driverId }, data: { status: 'ON_TRIP' } });
        // Picked-up cargo is now on the road.
        const moving = await tx.shipment.findMany({ where: { tripId: id, status: { in: ['PICKED_UP', 'AT_HUB'] } }, select: { id: true, businessId: true } });
        for (const s of moving) await shipmentEvent(tx, s, { status: 'IN_TRANSIT', title: STATUS_TITLE.IN_TRANSIT, byUserId: user.id });
        await tx.shipment.updateMany({ where: { id: { in: moving.map((s) => s.id) } }, data: { status: 'IN_TRANSIT' } });
      }
      if (dto.status === 'COMPLETED') {
        data.completedAt = now;
        data.offRoute = false;
        const endOdo = dto.odometerKm ?? null;
        data.endOdometer = endOdo;
        const track = await tx.vehicleLocation.findMany({ where: { tripId: id }, orderBy: { at: 'asc' }, select: { lat: true, lng: true } });
        let gpsKm = 0;
        for (let i = 1; i < track.length; i++) gpsKm += haversineKm([track[i - 1].lat, track[i - 1].lng], [track[i].lat, track[i].lng]);
        data.actualDistanceKm = endOdo != null && t.startOdometer != null && endOdo >= t.startOdometer ? endOdo - t.startOdometer : gpsKm > 0 ? round(gpsKm, 1) : t.plannedDistanceKm;
        await tx.tripStop.updateMany({ where: { tripId: id, status: { in: ['PENDING', 'ARRIVED'] }, shipmentId: null }, data: { status: 'DONE', completedAt: now } });
        if (t.vehicleId) {
          const v = await tx.vehicle.findUnique({ where: { id: t.vehicleId }, select: { odometerKm: true } });
          const odo = endOdo ?? (v && data.actualDistanceKm ? v.odometerKm + Math.round(Number(data.actualDistanceKm)) : null);
          await tx.vehicle.updateMany({ where: { id: t.vehicleId, status: 'ON_TRIP' }, data: { status: 'AVAILABLE' } });
          if (odo && v && odo > v.odometerKm) await tx.vehicle.update({ where: { id: t.vehicleId }, data: { odometerKm: odo } });
        }
        if (t.driverId) await tx.driver.updateMany({ where: { id: t.driverId, status: 'ON_TRIP' }, data: { status: 'AVAILABLE' } });
      }
      if (dto.status === 'CANCELLED') {
        await tx.tripStop.updateMany({ where: { tripId: id, status: { in: ['PENDING', 'ARRIVED'] } }, data: { status: 'SKIPPED' } });
        await tx.shipment.updateMany({ where: { tripId: id, status: { in: ['BOOKED', 'PICKUP_SCHEDULED'] } }, data: { tripId: null, status: 'BOOKED', driverId: null } });
        if (t.vehicleId) await tx.vehicle.updateMany({ where: { id: t.vehicleId, status: 'ON_TRIP' }, data: { status: 'AVAILABLE' } });
        if (t.driverId) await tx.driver.updateMany({ where: { id: t.driverId, status: 'ON_TRIP' }, data: { status: 'AVAILABLE' } });
      }
      if (dto.note) data.notes = [t.notes, dto.note].filter(Boolean).join('\n');
      return tx.trip.update({ where: { id }, data });
    });
    if (dto.status === 'DISPATCHED' && t.driverId) await this.notifyDriver(tenant, t.driverId, `Trip ${t.number} dispatched`, 'Open the driver app to start the trip and share your location.', id);
    if (dto.status === 'COMPLETED') {
      const open = await this.prisma.shipment.count({ where: { tripId: id, status: { notIn: ['DELIVERED', 'CANCELLED', 'RETURNED'] } } });
      if (open) {
        await this.notifications.notify({
          businessId: tenant.businessId, userIds: [t.createdByUserId], type: 'transport.trip.open_shipments',
          title: `Trip ${t.number} closed with ${open} undelivered shipment(s)`, body: 'Re-plan them on another trip.', link: `/transport/trips/${id}`,
        });
      }
    }
    await this.audit.log(tenant, user, 'Trip', 'transport.trip.status', id, meta, { from: t.status, to: dto.status });
    return row;
  }

  /** Stops without a shipment (hubs, waypoints) and pickups. Deliveries close through proof of delivery. */
  async setStopStatus(tenant: TenantContext, user: AuthUser, tripId: string, stopId: string, dto: StopStatusDto, meta: RequestMeta) {
    const scope = await driverScope(this.prisma, tenant, user);
    const t = await this.ensureFor(tenant, scope, tripId, !scope.all);
    const stop = await this.prisma.tripStop.findFirst({ where: { id: stopId, tripId }, include: { shipment: true } });
    if (!stop) throw new NotFoundException('Stop not found');
    if (stop.type === 'DELIVERY' && stop.shipment && (dto.status === 'DONE' || dto.status === 'FAILED')) {
      throw new BadRequestException('Close a delivery with proof of delivery (or mark the attempt failed) from the shipment');
    }
    if (t.status !== 'IN_PROGRESS' && dto.status !== 'SKIPPED') throw new ConflictException('Start the trip first');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.tripStop.update({
        where: { id: stopId },
        data: { status: dto.status, note: dto.note ?? stop.note, ...(dto.status === 'ARRIVED' ? { arrivedAt: now } : { completedAt: now, ...(stop.arrivedAt ? {} : { arrivedAt: now }) }) },
      });
      const s = stop.shipment;
      if (s && stop.type === 'PICKUP' && dto.status === 'DONE' && ['BOOKED', 'PICKUP_SCHEDULED'].includes(s.status)) {
        await tx.shipment.update({ where: { id: s.id }, data: { status: 'IN_TRANSIT', pickedUpAt: now } });
        await shipmentEvent(tx, s, { status: 'PICKED_UP', title: STATUS_TITLE.PICKED_UP, lat: dto.lat, lng: dto.lng, byUserId: user.id, at: now });
        await shipmentEvent(tx, s, { status: 'IN_TRANSIT', title: STATUS_TITLE.IN_TRANSIT, byUserId: user.id, at: new Date(now.getTime() + 1000) });
      }
      if (s && stop.type === 'DELIVERY' && dto.status === 'ARRIVED' && ['IN_TRANSIT', 'AT_HUB', 'PICKED_UP', 'FAILED'].includes(s.status)) {
        await tx.shipment.update({ where: { id: s.id }, data: { status: 'OUT_FOR_DELIVERY' } });
        await shipmentEvent(tx, s, { status: 'OUT_FOR_DELIVERY', title: STATUS_TITLE.OUT_FOR_DELIVERY, byUserId: user.id });
      }
    });
    await this.audit.log(tenant, user, 'Trip', 'transport.trip.stop', tripId, meta, { stopId, status: dto.status });
    return { ok: true };
  }

  /** GPS pings from the driver's phone: trail, ETA, arrival at stops and route-deviation alerts. */
  async ping(tenant: TenantContext, user: AuthUser, tripId: string, dto: LocationDto) {
    const scope = await driverScope(this.prisma, tenant, user);
    const t = await this.ensureFor(tenant, scope, tripId, true);
    if (t.status !== 'IN_PROGRESS' && t.status !== 'DISPATCHED') throw new ConflictException('Location is shared only during a trip');
    const businessId = tenant.businessId;
    const now = Date.now();
    // Phones can send buffered points; ignore anything from the future or before the trip.
    const pts = dto.points
      .map((p) => ({ ...p, at: p.at ? new Date(p.at) : new Date() }))
      .filter((p) => p.at.getTime() <= now + 60_000 && p.at.getTime() >= now - 6 * 3600_000)
      .sort((a, b) => a.at.getTime() - b.at.getTime());
    if (!pts.length) return { ok: true, eta: t.eta, offRoute: t.offRoute };
    await this.prisma.vehicleLocation.createMany({
      data: pts.map((p) => ({ businessId, vehicleId: t.vehicleId, tripId, lat: p.lat, lng: p.lng, speedKmh: p.speedKmh ?? null, heading: p.heading ?? null, accuracyM: p.accuracyM ?? null, at: p.at })),
    });
    const last = pts[pts.length - 1];
    const here: LatLng = [last.lat, last.lng];
    const settings = await loadSettings(this.prisma, businessId);
    const path = asPath(t.geometry);
    const offKm = path.length >= 2 ? round(distanceToPathKm(here, path), 2) : null;
    const offRoute = offKm != null && offKm > settings.deviationKm;

    // ETA from what's left of the planned path at the recent average speed.
    const recent = await this.prisma.vehicleLocation.findMany({ where: { tripId, at: { gte: new Date(now - 20 * 60_000) }, speedKmh: { not: null } }, select: { speedKmh: true } });
    const moving = recent.map((r) => r.speedKmh!).filter((s) => s > 5);
    const speed = moving.length ? Math.max(15, moving.reduce((n, s) => n + s, 0) / moving.length) : DEFAULT_SPEED;
    const remaining = path.length >= 2 ? remainingAlongPathKm(here, path) : null;
    const eta = remaining != null ? new Date(now + (remaining / speed) * 3600_000) : t.eta;

    await this.prisma.$transaction(async (tx) => {
      await tx.trip.update({ where: { id: tripId }, data: { lastLat: last.lat, lastLng: last.lng, lastPingAt: last.at, offRoute, offRouteKm: offKm, eta } });
      if (t.vehicleId) await tx.vehicle.update({ where: { id: t.vehicleId }, data: { lastLat: last.lat, lastLng: last.lng, lastSpeedKmh: last.speedKmh ?? null, lastSeenAt: last.at } });
      // Geofenced arrival at the next stop.
      if (t.status === 'IN_PROGRESS') {
        const next = await tx.tripStop.findFirst({ where: { tripId, status: 'PENDING', lat: { not: null }, lng: { not: null } }, orderBy: { seq: 'asc' } });
        if (next && haversineKm(here, [next.lat!, next.lng!]) <= ARRIVAL_KM) await tx.tripStop.update({ where: { id: next.id }, data: { status: 'ARRIVED', arrivedAt: last.at } });
      }
    });

    if (offRoute && !t.offRoute) {
      const hour = new Date().toISOString().slice(0, 13);
      const watchers = [...(await this.notifications.usersWithRole(businessId, DISPATCH_ROLES)), t.createdByUserId];
      await this.notifications.notify({
        businessId, userIds: watchers, type: 'transport.trip.deviation',
        title: `Route deviation: trip ${t.number} is ${offKm} km off its route`, body: 'Call the driver to check.', link: `/transport/trips/${tripId}`,
        dedupeKey: `tsp-dev-${tripId}-${hour}`,
      });
    }
    return { ok: true, eta, offRoute, offRouteKm: offKm };
  }

  /** Live map: vehicles on trips (last fix, ETA, deviation, next stop), others' last known position, hubs. */
  async live(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [trips, vehicles, hubs] = await Promise.all([
      this.prisma.trip.findMany({
        where: { businessId, status: { in: ['DISPATCHED', 'IN_PROGRESS'] } },
        orderBy: { startedAt: 'asc' },
        include: {
          vehicle: { select: { id: true, registrationNo: true, type: true } },
          driver: { select: { id: true, name: true, phone: true } },
          route: { select: { name: true } },
          stops: { orderBy: { seq: 'asc' }, select: { id: true, seq: true, type: true, name: true, lat: true, lng: true, status: true, plannedAt: true } },
        },
      }),
      this.prisma.vehicle.findMany({ where: { businessId, status: { not: 'INACTIVE' } }, select: { id: true, registrationNo: true, type: true, status: true, lastLat: true, lastLng: true, lastSeenAt: true, lastSpeedKmh: true } }),
      this.prisma.transportHub.findMany({ where: { businessId, isActive: true }, select: { id: true, name: true, type: true, latitude: true, longitude: true } }),
    ]);
    const now = Date.now();
    return {
      trips: trips.map((t) => {
        const next = t.stops.find((s) => s.status === 'PENDING' || s.status === 'ARRIVED') ?? null;
        const done = t.stops.filter((s) => s.status !== 'PENDING' && s.status !== 'ARRIVED').length;
        return {
          id: t.id, number: t.number, status: t.status, vehicle: t.vehicle, driver: t.driver, route: t.route?.name ?? null,
          lastLat: t.lastLat, lastLng: t.lastLng, lastPingAt: t.lastPingAt, eta: t.eta, offRoute: t.offRoute, offRouteKm: t.offRouteKm,
          plannedEnd: t.plannedEnd, late: !!t.eta && !!t.plannedEnd && t.eta.getTime() > t.plannedEnd.getTime() + 15 * 60_000,
          stale: t.status === 'IN_PROGRESS' && (!t.lastPingAt || now - t.lastPingAt.getTime() > 15 * 60_000),
          progressPct: t.stops.length ? Math.round((done / t.stops.length) * 100) : null,
          nextStop: next, stops: t.stops, geometry: asPath(t.geometry),
        };
      }),
      vehicles: vehicles.filter((v) => v.lastLat != null && v.lastLng != null),
      hubs,
    };
  }

  /** Driver app home: my profile, the trip in progress, upcoming trips and loose assignments. */
  async driverHome(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const driver = await this.prisma.driver.findFirst({
      where: { businessId, userId: user.id },
      include: { vehicle: { select: { id: true, registrationNo: true, type: true, odometerKm: true } } },
    });
    if (!driver) return { driver: null, active: null, upcoming: [], shipments: [], recent: [] };
    const [trips, loose, recent, settings] = await Promise.all([
      this.prisma.trip.findMany({
        where: { businessId, driverId: driver.id, status: { in: ['PLANNED', 'DISPATCHED', 'IN_PROGRESS'] } },
        orderBy: [{ status: 'desc' }, { plannedStart: 'asc' }],
        take: 20,
        include: {
          vehicle: { select: { id: true, registrationNo: true, type: true, odometerKm: true } },
          route: { select: { name: true } },
          stops: {
            orderBy: { seq: 'asc' },
            include: { shipment: { select: { id: true, number: true, status: true, senderPhone: true, receiverPhone: true, packages: true, weightKg: true, codAmount: true, codCollectedAt: true, instructions: true, contents: true } } },
          },
        },
      }),
      this.prisma.shipment.findMany({
        where: { businessId, driverId: driver.id, tripId: null, status: { in: ['BOOKED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'FAILED'] } },
        orderBy: [{ pickupDate: 'asc' }, { createdAt: 'asc' }],
        take: 50,
        select: { id: true, number: true, status: true, senderName: true, senderPhone: true, senderAddress: true, pickupLat: true, pickupLng: true, receiverName: true, receiverPhone: true, receiverAddress: true, deliveryLat: true, deliveryLng: true, packages: true, weightKg: true, codAmount: true, codCollectedAt: true, instructions: true, pickupDate: true, expectedDelivery: true, attempts: true },
      }),
      this.prisma.trip.findMany({ where: { businessId, driverId: driver.id, status: 'COMPLETED' }, orderBy: { completedAt: 'desc' }, take: 5, select: { id: true, number: true, completedAt: true, actualDistanceKm: true, route: { select: { name: true } } } }),
      loadSettings(this.prisma, businessId),
    ]);
    const active = trips.find((t) => t.status === 'IN_PROGRESS') ?? null;
    const strip = ({ geometry, ...t }: (typeof trips)[number]) => ({ ...t, geometry: asPath(geometry) });
    return {
      driver,
      active: active ? strip(active) : null,
      upcoming: trips.filter((t) => t.id !== active?.id).map(strip),
      shipments: loose,
      recent,
      pod: { requireSignature: settings.podRequireSignature, requirePhoto: settings.podRequirePhoto },
    };
  }

  private async checkAvailability(tenant: TenantContext, vehicleId: string | null | undefined, driverId: string | null | undefined, exceptTripId: string | null) {
    if (vehicleId) {
      const v = await this.prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId }, select: { registrationNo: true, status: true } });
      if (v.status === 'MAINTENANCE' || v.status === 'INACTIVE') throw new ConflictException(`${v.registrationNo} is ${v.status.toLowerCase()}`);
      const busy = await this.prisma.trip.findFirst({ where: { businessId: tenant.businessId, vehicleId, status: 'IN_PROGRESS', ...(exceptTripId ? { id: { not: exceptTripId } } : {}) }, select: { number: true } });
      if (busy) throw new ConflictException(`${v.registrationNo} is on trip ${busy.number}`);
    }
    if (driverId) {
      const d = await this.prisma.driver.findUniqueOrThrow({ where: { id: driverId }, select: { name: true, status: true, licenceExpiry: true } });
      if (d.status === 'INACTIVE' || d.status === 'ON_LEAVE') throw new ConflictException(`${d.name} is ${d.status === 'ON_LEAVE' ? 'on leave' : 'inactive'}`);
      if (d.licenceExpiry && d.licenceExpiry < new Date()) throw new ConflictException(`${d.name}'s driving licence has expired`);
    }
  }

  private async ensure(tenant: TenantContext, id: string) {
    const t = await this.prisma.trip.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!t) throw new NotFoundException('Trip not found');
    return t;
  }

  /** `driverOnly`: even with data.all, the action must be on your own trip unless you dispatch. */
  private async ensureFor(tenant: TenantContext, scope: DriverScope, id: string, driverOnly: boolean) {
    const t = await this.prisma.trip.findFirst({ where: { id, businessId: tenant.businessId, ...tripScope(scope) } });
    if (!t) throw new NotFoundException('Trip not found');
    if (driverOnly && !tenant.permissions.has('transport.trip.manage') && t.driverId !== scope.driverId) throw new ForbiddenException('This trip is not assigned to you');
    return t;
  }

  private async notifyDriver(tenant: TenantContext, driverId: string, title: string, body: string, tripId: string) {
    const settings = await loadSettings(this.prisma, tenant.businessId);
    if (!settings.notify.driverAssignment) return;
    const d = await this.prisma.driver.findUnique({ where: { id: driverId }, select: { userId: true } });
    if (d?.userId) await this.notifications.notify({ businessId: tenant.businessId, userIds: [d.userId], type: 'transport.trip.assigned', title, body: body || undefined, link: '/transport/driver', dedupeKey: `tsp-trip-${tripId}-${title}` });
  }
}

/** Keeps a GPS trail light for the map (~1 point per 50 m). */
function thinTrack(track: { lat: number; lng: number; at: Date; speedKmh: number | null }[]) {
  const out: typeof track = [];
  for (const p of track) {
    const prev = out[out.length - 1];
    if (!prev || haversineKm([prev.lat, prev.lng], [p.lat, p.lng]) >= 0.05) out.push(p);
  }
  if (track.length && out[out.length - 1] !== track[track.length - 1]) out.push(track[track.length - 1]);
  return out;
}
