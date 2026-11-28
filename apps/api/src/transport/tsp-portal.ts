import { Body, Controller, Get, HttpException, HttpStatus, Injectable, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext } from '../common/types';
import { TRANSPORT, productsForIndustry } from '../common/products';
import { NotificationsService } from '../notifications/notifications.module';
import { withUrls } from './documents.service';
import { STATUS_TITLE } from './shipments.service';
import { DISPATCH_ROLES } from './trips.service';
import { createWithCode, readSettings } from './tsp-common';

export class PortalRequestDto {
  @IsIn(['PICKUP_REQUEST', 'QUOTE', 'TRACKING', 'COMPLAINT', 'OTHER']) type!: string;
  @IsString() @Length(1, 200) subject!: string;
  @IsOptional() @IsString() @MaxLength(4000) message?: string;
  @IsOptional() @IsUUID() shipmentId?: string;
}

/**
 * Transport & Shipping OS client portal. A client login sees ONLY the
 * customers linked to it (Customer.userId): their shipments with the public
 * tracking timeline and proof of delivery, freight bookings, shared documents,
 * invoices and payments. Driver details, costs and other customers never
 * leave this service.
 */
@Injectable()
export class TransportPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async customerIds(tenant: TenantContext, user: AuthUser) {
    const customers = await this.prisma.customer.findMany({ where: { businessId: tenant.businessId, userId: user.id }, select: { id: true, name: true, phone: true } });
    return { customers, ids: customers.map((c) => c.id) };
  }

  async view(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const { customers, ids } = await this.customerIds(tenant, user);
    const [business, shipments, bookings, invoices, payments, enquiries] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, currency: true, settings: true } }),
      this.prisma.shipment.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: {
          id: true, number: true, trackingCode: true, status: true, service: true, type: true, createdAt: true, expectedDelivery: true, deliveredAt: true,
          senderCity: true, receiverName: true, receiverCity: true, packages: true, chargeableKg: true, totalCharge: true, codAmount: true, podName: true, podAt: true,
          trip: { select: { eta: true } },
          invoice: { select: { number: true, status: true } },
          events: { where: { isPublic: true }, orderBy: { at: 'desc' }, take: 8, select: { title: true, location: true, at: true, status: true } },
        },
      }),
      this.prisma.freightBooking.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true, number: true, mode: true, status: true, originPort: true, destinationPort: true, etd: true, eta: true, atd: true, ata: true, carrier: true, vesselFlight: true, blAwbNo: true,
          containers: { select: { number: true, type: true, status: true } },
          milestones: { orderBy: { seq: 'asc' }, select: { title: true, plannedAt: true, actualAt: true, location: true } },
        },
      }),
      this.prisma.invoice.findMany({
        where: { businessId, customerId: { in: ids }, status: { not: 'DRAFT' } },
        orderBy: { issueDate: 'desc' },
        take: 100,
        select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true },
      }),
      this.prisma.payment.findMany({
        where: { businessId, customerId: { in: ids } },
        orderBy: { date: 'desc' },
        take: 100,
        select: { id: true, date: true, amount: true, method: true, reference: true, invoice: { select: { number: true } } },
      }),
      this.prisma.transportEnquiry.findMany({ where: { businessId, customerId: { in: ids } }, orderBy: { createdAt: 'desc' }, take: 30, select: { id: true, number: true, type: true, subject: true, status: true, createdAt: true } }),
    ]);
    const shipmentIds = shipments.map((s) => s.id);
    const bookingIds = bookings.map((b) => b.id);
    const documents = await this.prisma.transportDocument.findMany({
      where: { businessId, sharedWithClient: true, OR: [{ entityType: 'SHIPMENT', entityId: { in: shipmentIds } }, { entityType: 'FREIGHT', entityId: { in: bookingIds } }] },
      orderBy: { createdAt: 'desc' },
    });
    const today = new Date();
    const open = invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL');
    return {
      business: { name: business?.name ?? '', currency: business?.currency ?? 'INR', paymentInstructions: readSettings(business?.settings).paymentInstructions },
      customers,
      summary: {
        shipments: shipments.length,
        inTransit: shipments.filter((s) => !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status)).length,
        delivered: shipments.filter((s) => s.status === 'DELIVERED').length,
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        overdue: open.filter((i) => i.dueDate && i.dueDate < today).reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      },
      shipments: shipments.map(({ trip, ...s }) => ({ ...s, eta: trip?.eta ?? null })),
      bookings,
      documents: documents.map(withUrls),
      invoices: invoices.map((i) => ({ ...i, outstanding: Math.max(0, i.total - i.amountPaid), overdue: (i.status === 'SENT' || i.status === 'PARTIAL') && !!i.dueDate && i.dueDate < today })),
      payments,
      enquiries,
    };
  }

  /** Pickup requests, quote requests and complaints from the portal. */
  async request(tenant: TenantContext, user: AuthUser, dto: PortalRequestDto) {
    const businessId = tenant.businessId;
    const { customers, ids } = await this.customerIds(tenant, user);
    if (!customers.length) throw new NotFoundException('Your login is not linked to a customer account yet');
    if (dto.shipmentId && !(await this.prisma.shipment.findFirst({ where: { id: dto.shipmentId, businessId, customerId: { in: ids } }, select: { id: true } }))) {
      throw new NotFoundException('Shipment not found');
    }
    const c = customers[0];
    const e = await createWithCode(
      'ENQ-', 4,
      () => this.prisma.transportEnquiry.count({ where: { businessId } }),
      async (n) => !!(await this.prisma.transportEnquiry.findFirst({ where: { businessId, number: n }, select: { id: true } })),
      (number) =>
        this.prisma.transportEnquiry.create({
          data: { businessId, number, customerId: c.id, shipmentId: dto.shipmentId ?? null, name: c.name, phone: c.phone, channel: 'PORTAL', type: dto.type, subject: dto.subject, message: dto.message ?? null, priority: dto.type === 'COMPLAINT' ? 'HIGH' : 'NORMAL', createdByUserId: user.id },
        }),
    );
    const staff = await this.notifications.usersWithRole(businessId, [...DISPATCH_ROLES, 'customer-support']);
    await this.notifications.notify({ businessId, userIds: staff, type: 'transport.enquiry.portal', title: `${c.name}: ${dto.subject}`, body: dto.type.replace('_', ' ').toLowerCase(), link: `/transport/enquiries?id=${e.id}` });
    return { id: e.id, number: e.number };
  }
}

@ApiTags('transport')
@ApiBearerAuth()
@Controller('transport/portal')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TRANSPORT)
export class TransportPortalController {
  constructor(private readonly portal: TransportPortalService) {}

  @Get()
  @RequirePermissions('portal.view')
  view(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.portal.view(t, u);
  }

  @Post('requests')
  @RequirePermissions('portal.view')
  request(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PortalRequestDto) {
    return this.portal.request(t, u, dto);
  }
}

// ── Public tracking link (no login) ───────────────────────────────────────────
const hits = new Map<string, { n: number; at: number }>();
function rateLimit(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.at > 60_000) {
    if (hits.size > 10_000) hits.clear();
    hits.set(ip, { n: 1, at: now });
    return;
  }
  h.n += 1;
  if (h.n > 30) throw new HttpException('Too many tracking requests. Try again in a minute.', HttpStatus.TOO_MANY_REQUESTS);
}

/** "Ravi Kumar" → "Ravi K." */
const maskName = (s: string) => {
  const [first, ...rest] = s.trim().split(/\s+/);
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

/**
 * Public tracking by the shipment's secret tracking code: status timeline,
 * route cities and ETA only. No prices, phone numbers, addresses or other
 * shipments; the receiver's name is shortened. While a parcel is out for
 * delivery the vehicle's rough position (≈100 m) is shown if it is fresh.
 */
@ApiTags('transport')
@Controller('transport/track')
export class PublicTrackingController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get(':code')
  async track(@Param('code') raw: string, @Req() req: RequestWithUser) {
    rateLimit(req.ip ?? 'unknown');
    const code = String(raw ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9]{8,16}$/.test(code)) throw new NotFoundException('Tracking number not found');
    const s = await this.prisma.shipment.findUnique({
      where: { trackingCode: code },
      select: {
        number: true, status: true, service: true, type: true, mode: true, packages: true, createdAt: true, expectedDelivery: true, deliveredAt: true,
        senderCity: true, receiverCity: true, receiverName: true, podName: true, podAt: true,
        business: { select: { name: true, industryKey: true } },
        trip: { select: { eta: true, lastLat: true, lastLng: true, lastPingAt: true, status: true } },
        events: { where: { isPublic: true }, orderBy: { at: 'desc' }, select: { title: true, location: true, at: true, status: true } },
      },
    });
    if (!s || !productsForIndustry(s.business.industryKey).includes(TRANSPORT)) throw new NotFoundException('Tracking number not found');
    const fresh = s.trip?.lastPingAt && Date.now() - s.trip.lastPingAt.getTime() < 15 * 60_000;
    const showVehicle = s.status === 'OUT_FOR_DELIVERY' && fresh && s.trip?.lastLat != null && s.trip?.lastLng != null;
    return {
      company: { name: s.business.name },
      number: s.number,
      status: s.status,
      statusLabel: STATUS_TITLE[s.status],
      service: s.service,
      type: s.type,
      mode: s.mode,
      packages: s.packages,
      from: s.senderCity,
      to: s.receiverCity,
      receiver: maskName(s.receiverName),
      bookedAt: s.createdAt,
      expectedDelivery: s.expectedDelivery,
      eta: ['IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(s.status) && s.trip?.status === 'IN_PROGRESS' ? s.trip.eta : null,
      delivered: s.status === 'DELIVERED' ? { at: s.deliveredAt ?? s.podAt, receivedBy: s.podName ? maskName(s.podName) : null } : null,
      vehicle: showVehicle ? { lat: Math.round(s.trip!.lastLat! * 1000) / 1000, lng: Math.round(s.trip!.lastLng! * 1000) / 1000, at: s.trip!.lastPingAt } : null,
      events: s.events,
    };
  }
}
