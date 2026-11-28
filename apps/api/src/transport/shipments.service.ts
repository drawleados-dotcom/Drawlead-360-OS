import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Shipment, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { RoutingService } from './routing.service';
import { signedDocPath } from './documents.service';
import {
  AssignShipmentDto,
  CreateShipmentDto,
  FailDeliveryDto,
  InvoiceShipmentsDto,
  ListShipmentsQuery,
  PodDto,
  QuoteDto,
  ShipmentDto,
  ShipmentStatusDto,
} from './transport.dto';
import {
  DAY_MS,
  Db,
  DriverScope,
  TransportAudit,
  assertRefs,
  createWithCode,
  day,
  driverScope,
  loadSettings,
  newTrackingCode,
  optTime,
  quote,
  shipmentScope,
  userNames,
} from './tsp-common';

export const OPEN_STATUSES: ShipmentStatus[] = ['BOOKED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY'];
export const CLOSED_STATUSES: ShipmentStatus[] = ['DELIVERED', 'RETURNED', 'CANCELLED'];

export const STATUS_TITLE: Record<ShipmentStatus, string> = {
  BOOKED: 'Shipment booked',
  PICKUP_SCHEDULED: 'Pickup scheduled',
  PICKED_UP: 'Picked up',
  IN_TRANSIT: 'In transit',
  AT_HUB: 'Arrived at hub',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  FAILED: 'Delivery attempt failed',
  RETURNED: 'Returned to sender',
  CANCELLED: 'Cancelled',
};

/** Statuses a shipment may move to from each status (managers can still correct mistakes via Edit). */
const NEXT: Record<ShipmentStatus, ShipmentStatus[]> = {
  BOOKED: ['PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'CANCELLED'],
  PICKUP_SCHEDULED: ['BOOKED', 'PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  IN_TRANSIT: ['AT_HUB', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED'],
  AT_HUB: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED', 'AT_HUB'],
  DELIVERED: [],
  FAILED: ['OUT_FOR_DELIVERY', 'AT_HUB', 'IN_TRANSIT', 'RETURNED', 'DELIVERED'],
  RETURNED: [],
  CANCELLED: ['BOOKED'],
};

/** Adds a timeline event. */
export function shipmentEvent(
  db: Db,
  s: Pick<Shipment, 'id' | 'businessId'>,
  e: { status?: ShipmentStatus | null; title: string; note?: string | null; location?: string | null; lat?: number | null; lng?: number | null; isPublic?: boolean; byUserId?: string | null; at?: Date },
) {
  return db.shipmentEvent.create({
    data: {
      businessId: s.businessId, shipmentId: s.id, status: e.status ?? null, title: e.title, note: e.note ?? null,
      location: e.location ?? null, lat: e.lat ?? null, lng: e.lng ?? null, isPublic: e.isPublic ?? true, byUserId: e.byUserId ?? null, ...(e.at ? { at: e.at } : {}),
    },
  });
}

/** Keeps trip stops in step with a shipment's progress. */
export async function syncStopsForShipment(db: Db, shipmentId: string, status: ShipmentStatus) {
  const now = new Date();
  if (status === 'PICKED_UP' || status === 'IN_TRANSIT') {
    await db.tripStop.updateMany({ where: { shipmentId, type: 'PICKUP', status: { in: ['PENDING', 'ARRIVED'] } }, data: { status: 'DONE', completedAt: now } });
  } else if (status === 'DELIVERED') {
    await db.tripStop.updateMany({ where: { shipmentId, status: { in: ['PENDING', 'ARRIVED'] } }, data: { status: 'DONE', completedAt: now } });
  } else if (status === 'FAILED') {
    await db.tripStop.updateMany({ where: { shipmentId, type: 'DELIVERY', status: { in: ['PENDING', 'ARRIVED'] } }, data: { status: 'FAILED', completedAt: now } });
  } else if (status === 'CANCELLED' || status === 'RETURNED') {
    await db.tripStop.updateMany({ where: { shipmentId, status: { in: ['PENDING', 'ARRIVED'] } }, data: { status: 'SKIPPED', completedAt: now } });
  }
}

/** Shipments past their promised date and not yet delivered. */
export const delayedWhere = (now = new Date()): Prisma.ShipmentWhereInput => ({ status: { in: [...OPEN_STATUSES, 'FAILED'] }, expectedDelivery: { lt: now } });

@Injectable()
export class ShipmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
    private readonly notifications: NotificationsService,
    private readonly routing: RoutingService,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListShipmentsQuery) {
    const scope = await driverScope(this.prisma, tenant, user);
    const s = q.q?.trim();
    const now = new Date();
    const where: Prisma.ShipmentWhereInput = {
      businessId: tenant.businessId,
      AND: [
        shipmentScope(scope),
        q.mine && scope.driverId ? { OR: [{ driverId: scope.driverId }, { trip: { driverId: scope.driverId } }] } : {},
        s
          ? {
              OR: [
                { number: { contains: s, mode: 'insensitive' } },
                { trackingCode: { contains: s.toUpperCase() } },
                { receiverName: { contains: s, mode: 'insensitive' } },
                { senderName: { contains: s, mode: 'insensitive' } },
                { receiverPhone: { contains: s } },
                { receiverCity: { contains: s, mode: 'insensitive' } },
                { customer: { name: { contains: s, mode: 'insensitive' } } },
              ],
            }
          : {},
        q.view === 'active' ? { status: { in: OPEN_STATUSES } }
          : q.view === 'pending' ? { status: { in: ['BOOKED', 'PICKUP_SCHEDULED'] } }
          : q.view === 'delivered' ? { status: 'DELIVERED' }
          : q.view === 'exceptions' ? { OR: [{ status: { in: ['FAILED', 'RETURNED'] } }, delayedWhere(now)] }
          : q.view === 'uninvoiced' ? { invoiceId: null, customerId: { not: null }, status: { not: 'CANCELLED' }, totalCharge: { gt: 0 } }
          : {},
        q.hubId ? { OR: [{ originHubId: q.hubId }, { destHubId: q.hubId }, { currentHubId: q.hubId }] } : {},
      ],
      ...(q.status ? { status: q.status } : {}),
      ...(q.customerId ? { customerId: q.customerId } : {}),
      ...(q.driverId ? { driverId: q.driverId } : {}),
      ...(q.tripId ? { tripId: q.tripId } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + DAY_MS) } : {}) } } : {}),
    };
    const page = q.page ?? 1;
    const [rows, total] = await Promise.all([
      this.prisma.shipment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * 50,
        take: 50,
        include: {
          customer: { select: { id: true, name: true } },
          driver: { select: { id: true, name: true, phone: true } },
          trip: { select: { id: true, number: true, status: true, vehicle: { select: { registrationNo: true } } } },
          currentHub: { select: { id: true, name: true } },
          invoice: { select: { id: true, number: true, status: true } },
        },
      }),
      this.prisma.shipment.count({ where }),
    ]);
    return {
      total,
      page,
      pages: Math.max(1, Math.ceil(total / 50)),
      rows: rows.map((r) => ({ ...r, podSignature: undefined, hasSignature: !!r.podSignature, delayed: this.isDelayed(r, now) })),
    };
  }

  private isDelayed(s: Pick<Shipment, 'status' | 'expectedDelivery'>, now = new Date()) {
    return !!s.expectedDelivery && s.expectedDelivery < now && ![...CLOSED_STATUSES].includes(s.status);
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await driverScope(this.prisma, tenant, user);
    const s = await this.prisma.shipment.findFirst({
      where: { id, businessId: tenant.businessId, ...shipmentScope(scope) },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, company: true } },
        driver: { select: { id: true, name: true, phone: true } },
        trip: { select: { id: true, number: true, status: true, eta: true, lastLat: true, lastLng: true, lastPingAt: true, vehicle: { select: { id: true, registrationNo: true, type: true } }, driver: { select: { name: true, phone: true } } } },
        originHub: { select: { id: true, name: true, city: true } },
        destHub: { select: { id: true, name: true, city: true } },
        currentHub: { select: { id: true, name: true, city: true } },
        booking: { select: { id: true, number: true, status: true } },
        invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true, dueDate: true } },
        events: { orderBy: { at: 'desc' } },
        stops: { orderBy: { seq: 'asc' }, include: { trip: { select: { id: true, number: true } } } },
        enquiries: { orderBy: { createdAt: 'desc' }, select: { id: true, number: true, subject: true, status: true, createdAt: true } },
      },
    });
    if (!s) throw new NotFoundException('Shipment not found');
    const [documents, names] = await Promise.all([
      this.prisma.transportDocument.findMany({ where: { businessId: tenant.businessId, entityType: 'SHIPMENT', entityId: id }, orderBy: { createdAt: 'desc' } }),
      userNames(this.prisma, [s.createdByUserId, ...s.events.map((e) => e.byUserId)]),
    ]);
    return {
      ...s,
      delayed: this.isDelayed(s),
      createdBy: s.createdByUserId ? names.get(s.createdByUserId) ?? null : null,
      events: s.events.map((e) => ({ ...e, by: e.byUserId ? names.get(e.byUserId) ?? null : null })),
      documents: documents.map((d) => ({ ...d, url: d.storageKey ? signedDocPath(d.id) : null, downloadUrl: d.storageKey ? signedDocPath(d.id, true) : null })),
      podPhotoUrl: s.podPhotoId && documents.some((d) => d.id === s.podPhotoId) ? signedDocPath(s.podPhotoId) : null,
      canEdit: !CLOSED_STATUSES.includes(s.status),
    };
  }

  async quote(tenant: TenantContext, dto: QuoteDto) {
    const settings = await loadSettings(this.prisma, tenant.businessId);
    let distanceKm = dto.distanceKm ?? null;
    let source: string | null = distanceKm != null ? 'manual' : null;
    if (distanceKm == null && dto.fromLat != null && dto.fromLng != null && dto.toLat != null && dto.toLng != null) {
      const plan = await this.routing.plan([[dto.fromLat, dto.fromLng], [dto.toLat, dto.toLng]]);
      distanceKm = plan?.distanceKm ?? null;
      source = plan?.source ?? null;
    }
    return { ...quote(settings, { ...dto, distanceKm }), distanceKm, distanceSource: source };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateShipmentDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId, hubIds: [dto.originHubId, dto.destHubId], driverId: dto.driverId, bookingId: dto.freightBookingId });
    const businessId = tenant.businessId;
    const settings = await loadSettings(this.prisma, businessId);
    let distanceKm = dto.distanceKm ?? null;
    if (distanceKm == null && dto.pickupLat != null && dto.pickupLng != null && dto.deliveryLat != null && dto.deliveryLng != null) {
      distanceKm = (await this.routing.plan([[dto.pickupLat, dto.pickupLng], [dto.deliveryLat, dto.deliveryLng]]))?.distanceKm ?? null;
    }
    const q = quote(settings, { weightKg: dto.weightKg ?? 0, lengthCm: dto.lengthCm, widthCm: dto.widthCm, heightCm: dto.heightCm, packages: dto.packages, distanceKm, service: dto.service, codAmount: dto.codAmount });
    const freightCharge = dto.freightCharge ?? q.freightCharge;
    const fuelSurcharge = dto.fuelSurcharge ?? (dto.freightCharge != null ? Math.round((freightCharge * settings.rates.fuelSurchargePct) / 100) : q.fuelSurcharge);
    const otherCharges = dto.otherCharges ?? q.otherCharges;
    const taxRate = dto.taxRate ?? settings.taxRate;
    const taxAmount = Math.round(((freightCharge + fuelSurcharge + otherCharges) * taxRate) / 100);
    const pickupDate = dto.pickupDate ? new Date(dto.pickupDate) : null;
    const expectedDelivery = dto.expectedDelivery ? new Date(dto.expectedDelivery) : new Date((pickupDate ?? new Date()).getTime() + Math.max(q.transitDays, 0) * DAY_MS);

    const shipment = await this.prisma.$transaction(async (tx) => {
      let customerId = dto.customerId ?? null;
      if (!customerId && dto.newCustomerName?.trim()) {
        customerId = (await tx.customer.create({ data: { businessId, name: dto.newCustomerName.trim(), phone: dto.newCustomerPhone?.trim() || null } })).id;
      }
      const { newCustomerName: _n, newCustomerPhone: _p, pickupDate: _pd, expectedDelivery: _ed, driverId, ...rest } = dto;
      const s = await createWithCode(
        'SHP-', 5,
        () => tx.shipment.count({ where: { businessId } }),
        async (c) => !!(await tx.shipment.findFirst({ where: { businessId, number: c }, select: { id: true } })),
        (number) =>
          tx.shipment.create({
            data: {
              ...rest,
              businessId, number, trackingCode: newTrackingCode(), customerId,
              chargeableKg: q.chargeableKg, distanceKm, freightCharge, fuelSurcharge, otherCharges, taxRate, taxAmount,
              totalCharge: freightCharge + fuelSurcharge + otherCharges + taxAmount,
              pickupDate, expectedDelivery, driverId: driverId ?? null,
              status: driverId && pickupDate ? 'PICKUP_SCHEDULED' : 'BOOKED',
              createdByUserId: user.id,
            },
          }),
      );
      await shipmentEvent(tx, s, { status: 'BOOKED', title: STATUS_TITLE.BOOKED, location: dto.senderCity ?? null, byUserId: user.id });
      if (s.status === 'PICKUP_SCHEDULED') await shipmentEvent(tx, s, { status: 'PICKUP_SCHEDULED', title: STATUS_TITLE.PICKUP_SCHEDULED, byUserId: user.id });
      return s;
    });
    if (shipment.driverId) await this.notifyDriver(tenant, shipment.driverId, `New pickup ${shipment.number}`, `${shipment.senderName}, ${shipment.senderCity ?? shipment.senderAddress}`);
    await this.audit.log(tenant, user, 'Shipment', 'transport.shipment.created', shipment.id, meta, { number: shipment.number, total: shipment.totalCharge });
    return shipment;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: ShipmentDto, meta: RequestMeta) {
    const s = await this.ensure(tenant, id);
    if (CLOSED_STATUSES.includes(s.status)) throw new ConflictException(`This shipment is ${s.status.toLowerCase()}`);
    const money = ['freightCharge', 'fuelSurcharge', 'otherCharges', 'taxRate', 'customerId'].some((k) => (dto as Record<string, unknown>)[k] !== undefined);
    if (s.invoiceId && money) throw new ConflictException('This shipment is invoiced. Change charges on the invoice in Finance.');
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId, hubIds: [dto.originHubId, dto.destHubId], bookingId: dto.freightBookingId });
    const { pickupDate, expectedDelivery, ...rest } = dto;
    const f = dto.freightCharge ?? s.freightCharge;
    const fuel = dto.fuelSurcharge ?? s.fuelSurcharge;
    const other = dto.otherCharges ?? s.otherCharges;
    const rate = dto.taxRate ?? s.taxRate;
    const taxAmount = Math.round(((f + fuel + other) * rate) / 100);
    const row = await this.prisma.shipment.update({
      where: { id },
      data: { ...rest, pickupDate: optTime(pickupDate), expectedDelivery: optTime(expectedDelivery), taxAmount, totalCharge: f + fuel + other + taxAmount },
    });
    await this.audit.log(tenant, user, 'Shipment', 'transport.shipment.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: ShipmentStatusDto, meta: RequestMeta) {
    const s = await this.ensure(tenant, id);
    if (s.status === dto.status && dto.status !== 'AT_HUB') throw new BadRequestException(`Already ${dto.status.toLowerCase().replace(/_/g, ' ')}`);
    if (!NEXT[s.status].includes(dto.status)) throw new BadRequestException(`Can't move from ${s.status.toLowerCase().replace(/_/g, ' ')} to ${dto.status.toLowerCase().replace(/_/g, ' ')}`);
    if (dto.hubId) await assertRefs(this.prisma, tenant, { hubIds: [dto.hubId] });
    const settings = await loadSettings(this.prisma, tenant.businessId);
    const hub = dto.hubId ? await this.prisma.transportHub.findUnique({ where: { id: dto.hubId }, select: { name: true, city: true } }) : null;
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const attempts = dto.status === 'FAILED' ? s.attempts + 1 : s.attempts;
      const r = await tx.shipment.update({
        where: { id },
        data: {
          status: dto.status,
          ...(dto.status === 'PICKED_UP' && !s.pickedUpAt ? { pickedUpAt: now } : {}),
          ...(dto.status === 'DELIVERED' ? { deliveredAt: now, podAt: now, podNote: dto.note ?? s.podNote } : {}),
          ...(dto.status === 'FAILED' ? { attempts, failReason: dto.failReason ?? dto.note ?? null } : {}),
          ...(dto.status === 'AT_HUB' ? { currentHubId: dto.hubId ?? s.currentHubId } : {}),
          ...(dto.status === 'OUT_FOR_DELIVERY' && s.status === 'FAILED' ? { failReason: null } : {}),
        },
      });
      await shipmentEvent(tx, s, {
        status: dto.status,
        title: dto.status === 'AT_HUB' && hub ? `Arrived at ${hub.name}` : dto.status === 'FAILED' ? `${STATUS_TITLE.FAILED} (attempt ${attempts})` : STATUS_TITLE[dto.status],
        note: dto.status === 'FAILED' ? dto.failReason ?? dto.note ?? null : dto.note ?? null,
        location: dto.location ?? hub?.city ?? null,
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
        isPublic: !dto.internal,
        byUserId: user.id,
      });
      await syncStopsForShipment(tx, id, dto.status);
      return r;
    });
    if (dto.status === 'FAILED' && row.attempts >= settings.maxAttempts) {
      await this.notifications.notify({
        businessId: tenant.businessId, userIds: [s.createdByUserId], type: 'transport.shipment.rto',
        title: `${s.number}: ${row.attempts} failed attempts`, body: 'Return to sender or arrange a new delivery.', link: `/transport/shipments/${id}`,
        dedupeKey: `tsp-rto-${id}-${row.attempts}`,
      });
    }
    await this.notifyCustomer(tenant, row, settings.notify.shipmentUpdates);
    await this.audit.log(tenant, user, 'Shipment', 'transport.shipment.status', id, meta, { from: s.status, to: dto.status });
    return row;
  }

  async assign(tenant: TenantContext, user: AuthUser, id: string, dto: AssignShipmentDto, meta: RequestMeta) {
    const s = await this.ensure(tenant, id);
    if (CLOSED_STATUSES.includes(s.status)) throw new ConflictException(`This shipment is ${s.status.toLowerCase()}`);
    await assertRefs(this.prisma, tenant, { driverId: dto.driverId, tripId: dto.tripId });
    const trip = dto.tripId ? await this.prisma.trip.findUniqueOrThrow({ where: { id: dto.tripId }, select: { id: true, number: true, status: true, driverId: true } }) : null;
    if (trip && (trip.status === 'COMPLETED' || trip.status === 'CANCELLED')) throw new ConflictException(`Trip ${trip.number} is ${trip.status.toLowerCase()}`);
    const driverId = dto.driverId !== undefined ? dto.driverId : trip?.driverId ?? s.driverId;
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.shipment.update({
        where: { id },
        data: {
          driverId,
          ...(dto.tripId !== undefined ? { tripId: dto.tripId } : {}),
          ...(s.status === 'BOOKED' && driverId ? { status: 'PICKUP_SCHEDULED' } : {}),
        },
      });
      if (trip && trip.id !== s.tripId) await addShipmentStops(tx, trip.id, [r]);
      if (dto.tripId === null && s.tripId) await tx.tripStop.deleteMany({ where: { tripId: s.tripId, shipmentId: id, status: 'PENDING' } });
      if (s.status === 'BOOKED' && driverId) await shipmentEvent(tx, s, { status: 'PICKUP_SCHEDULED', title: STATUS_TITLE.PICKUP_SCHEDULED, byUserId: user.id });
      return r;
    });
    if (driverId && driverId !== s.driverId) await this.notifyDriver(tenant, driverId, `Assigned: ${s.number}`, `${s.receiverName}, ${s.receiverCity ?? s.receiverAddress}`);
    await this.audit.log(tenant, user, 'Shipment', 'transport.shipment.assigned', id, meta, { driverId, tripId: dto.tripId });
    return row;
  }

  /** Proof of delivery (driver app or office). Drivers only for their own shipments. */
  async deliver(tenant: TenantContext, user: AuthUser, id: string, dto: PodDto, meta: RequestMeta) {
    const scope = await driverScope(this.prisma, tenant, user);
    const s = await this.ensureFor(tenant, scope, id);
    if (!['PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'FAILED'].includes(s.status)) throw new ConflictException(`Can't deliver a shipment that is ${s.status.toLowerCase().replace(/_/g, ' ')}`);
    const settings = await loadSettings(this.prisma, tenant.businessId);
    // The office may record a paper POD; the driver app must capture what the settings require.
    const office = user.isSuperAdmin || tenant.permissions.has('transport.shipment.manage');
    if (!office && settings.podRequireSignature && !dto.podSignature) throw new BadRequestException('Get the receiver to sign');
    if (dto.podPhotoId) {
      const doc = await this.prisma.transportDocument.findFirst({ where: { id: dto.podPhotoId, businessId: tenant.businessId, entityType: 'SHIPMENT', entityId: id }, select: { id: true } });
      if (!doc) throw new BadRequestException('Photo not found for this shipment');
    } else if (!office && settings.podRequirePhoto) throw new BadRequestException('Take a delivery photo');
    if (s.codAmount > 0 && !dto.codCollected) throw new BadRequestException(`Collect the cash on delivery (₹${s.codAmount.toLocaleString('en-IN')}) first`);
    const now = new Date();
    const row = await this.prisma.$transaction(async (tx) => {
      const r = await tx.shipment.update({
        where: { id },
        data: {
          status: 'DELIVERED', deliveredAt: now, podAt: now, podName: dto.podName, podSignature: dto.podSignature ?? null,
          podPhotoId: dto.podPhotoId ?? null, podNote: dto.podNote ?? null, podLat: dto.lat ?? null, podLng: dto.lng ?? null,
          attempts: s.attempts + 1, failReason: null,
          ...(dto.codCollected && s.codAmount > 0 ? { codCollectedAt: now } : {}),
        },
      });
      await shipmentEvent(tx, s, { status: 'DELIVERED', title: `Delivered, received by ${dto.podName}`, note: dto.podNote ?? null, lat: dto.lat, lng: dto.lng, byUserId: user.id });
      await syncStopsForShipment(tx, id, 'DELIVERED');
      return r;
    });
    await this.notifyCustomer(tenant, row, settings.notify.shipmentUpdates);
    await this.audit.log(tenant, user, 'Shipment', 'transport.shipment.delivered', id, meta, { podName: dto.podName, cod: row.codCollectedAt ? s.codAmount : 0 });
    return { ...row, podSignature: undefined };
  }

  async fail(tenant: TenantContext, user: AuthUser, id: string, dto: FailDeliveryDto, meta: RequestMeta) {
    const scope = await driverScope(this.prisma, tenant, user);
    const s = await this.ensureFor(tenant, scope, id);
    if (!['PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY'].includes(s.status)) throw new ConflictException('Only shipments out for delivery can fail');
    return this.setStatus(tenant, user, id, { status: 'FAILED', failReason: dto.reason, lat: dto.lat, lng: dto.lng }, meta);
  }

  /** Driver app: picked up / out for delivery for own shipments. */
  async driverStatus(tenant: TenantContext, user: AuthUser, id: string, status: 'PICKED_UP' | 'OUT_FOR_DELIVERY', lat: number | undefined, lng: number | undefined, meta: RequestMeta) {
    const scope = await driverScope(this.prisma, tenant, user);
    await this.ensureFor(tenant, scope, id);
    return this.setStatus(tenant, user, id, { status, lat, lng }, meta);
  }

  /** One invoice for several shipments of one customer. */
  async invoice(tenant: TenantContext, user: AuthUser, dto: InvoiceShipmentsDto, meta: RequestMeta) {
    const businessId = tenant.businessId;
    const rows = await this.prisma.shipment.findMany({ where: { id: { in: dto.shipmentIds }, businessId }, orderBy: { createdAt: 'asc' } });
    if (rows.length !== new Set(dto.shipmentIds).size) throw new BadRequestException('Shipment does not belong to this business');
    if (rows.some((r) => r.invoiceId)) throw new ConflictException('Some of these shipments are already invoiced');
    if (rows.some((r) => r.status === 'CANCELLED')) throw new BadRequestException('Cancelled shipments are not billed');
    const customers = new Set(rows.map((r) => r.customerId));
    if (customers.size !== 1 || !rows[0].customerId) throw new BadRequestException('Choose shipments of one customer (with a bill-to customer)');
    const settings = await loadSettings(this.prisma, businessId);
    const subtotal = rows.reduce((n, r) => n + r.freightCharge + r.fuelSurcharge + r.otherCharges, 0);
    const taxAmount = rows.reduce((n, r) => n + r.taxAmount, 0);
    const total = subtotal + taxAmount;
    const paid = Math.min(dto.paidNow ?? 0, total);
    const issue = new Date();
    const invoice = await this.prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.create({
        data: {
          businessId,
          number: await nextInvoiceNumber(tx, businessId),
          customerId: rows[0].customerId!,
          issueDate: issue,
          dueDate: new Date(issue.getTime() + settings.invoiceDueDays * DAY_MS),
          status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT',
          category: 'FREIGHT',
          items: rows.map((r) => ({
            description: `${r.number}: ${r.senderCity ?? 'pickup'} → ${r.receiverCity ?? r.receiverName}, ${r.chargeableKg} kg ${r.service}${r.fuelSurcharge ? ' (incl. fuel surcharge)' : ''}`,
            quantity: 1,
            rate: r.freightCharge + r.fuelSurcharge + r.otherCharges,
          })) as unknown as Prisma.InputJsonValue,
          subtotal,
          taxRate: subtotal > 0 ? Math.round((taxAmount / subtotal) * 10000) / 100 : 0,
          taxAmount,
          total,
          amountPaid: paid,
          notes: settings.paymentInstructions || null,
        },
      });
      if (paid > 0) await tx.payment.create({ data: { businessId, invoiceId: inv.id, customerId: inv.customerId, amount: paid, date: issue, method: dto.paymentMethod || 'Bank transfer', createdByUserId: user.id } });
      await tx.shipment.updateMany({ where: { id: { in: rows.map((r) => r.id) }, invoiceId: null }, data: { invoiceId: inv.id } });
      return inv;
    });
    await this.audit.log(tenant, user, 'Invoice', 'transport.shipment.invoiced', invoice.id, meta, { number: invoice.number, shipments: rows.length, total });
    return invoice;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const s = await this.ensure(tenant, id);
    if (!['BOOKED', 'CANCELLED', 'PICKUP_SCHEDULED'].includes(s.status)) throw new ConflictException('Only shipments not yet picked up can be deleted. Cancel or return it instead.');
    if (s.invoiceId) throw new ConflictException('This shipment is invoiced');
    await this.prisma.$transaction(async (tx) => {
      await tx.tripStop.deleteMany({ where: { shipmentId: id } });
      await tx.shipment.delete({ where: { id } });
    });
    await this.audit.log(tenant, user, 'Shipment', 'transport.shipment.deleted', id, meta, { number: s.number });
    return { ok: true };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const s = await this.prisma.shipment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Shipment not found');
    return s;
  }

  private async ensureFor(tenant: TenantContext, scope: DriverScope, id: string) {
    const s = await this.prisma.shipment.findFirst({ where: { id, businessId: tenant.businessId, ...shipmentScope(scope) } });
    if (!s) throw scope.all ? new NotFoundException('Shipment not found') : new ForbiddenException('This shipment is not assigned to you');
    return s;
  }

  private async notifyDriver(tenant: TenantContext, driverId: string, title: string, body: string) {
    const settings = await loadSettings(this.prisma, tenant.businessId);
    if (!settings.notify.driverAssignment) return;
    const d = await this.prisma.driver.findUnique({ where: { id: driverId }, select: { userId: true } });
    if (d?.userId) await this.notifications.notify({ businessId: tenant.businessId, userIds: [d.userId], type: 'transport.driver.assigned', title, body, link: '/transport/driver' });
  }

  /** Portal login of the bill-to customer gets status updates. */
  private async notifyCustomer(tenant: TenantContext, s: Shipment, enabled: boolean) {
    if (!enabled || !s.customerId) return;
    if (!['PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED'].includes(s.status)) return;
    const c = await this.prisma.customer.findUnique({ where: { id: s.customerId }, select: { userId: true } });
    if (!c?.userId) return;
    await this.notifications.notify({
      businessId: tenant.businessId, userIds: [c.userId], type: 'transport.shipment.update',
      title: `${s.number}: ${STATUS_TITLE[s.status].toLowerCase()}`, body: `To ${s.receiverName}, ${s.receiverCity ?? ''}`.trim(), link: '/portal',
      dedupeKey: `tsp-cust-${s.id}-${s.status}-${s.attempts}`,
    });
  }
}

/** Pickup + delivery stops for shipments joining a trip (appended in order). */
export async function addShipmentStops(db: Db, tripId: string, shipments: Pick<Shipment, 'id' | 'businessId' | 'status' | 'senderName' | 'senderAddress' | 'pickupLat' | 'pickupLng' | 'receiverName' | 'receiverAddress' | 'deliveryLat' | 'deliveryLng'>[]) {
  const last = await db.tripStop.findFirst({ where: { tripId }, orderBy: { seq: 'desc' }, select: { seq: true } });
  let seq = last?.seq ?? 0;
  const existing = new Set((await db.tripStop.findMany({ where: { tripId, shipmentId: { in: shipments.map((s) => s.id) } }, select: { shipmentId: true, type: true } })).map((x) => `${x.shipmentId}:${x.type}`));
  const pickups = shipments.filter((s) => ['BOOKED', 'PICKUP_SCHEDULED'].includes(s.status) && !existing.has(`${s.id}:PICKUP`));
  const deliveries = shipments.filter((s) => !existing.has(`${s.id}:DELIVERY`));
  const data: Prisma.TripStopCreateManyInput[] = [
    ...pickups.map((s) => ({ businessId: s.businessId, tripId, seq: ++seq, type: 'PICKUP' as const, shipmentId: s.id, name: s.senderName, address: s.senderAddress, lat: s.pickupLat, lng: s.pickupLng })),
    ...deliveries.map((s) => ({ businessId: s.businessId, tripId, seq: ++seq, type: 'DELIVERY' as const, shipmentId: s.id, name: s.receiverName, address: s.receiverAddress, lat: s.deliveryLat, lng: s.deliveryLng })),
  ];
  if (data.length) await db.tripStop.createMany({ data });
}
