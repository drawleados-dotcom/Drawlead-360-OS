import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { CreateEnquiryDto, EnquiryDto, EnquiryNoteDto, EnquiryStatusDto, ListEnquiriesQuery } from './transport.dto';
import { TransportAudit, assertRefs, createWithCode, userNames } from './tsp-common';

export interface LogEntry {
  at: string;
  byUserId: string | null;
  by: string | null;
  channel: string;
  text: string;
}

const asLog = (v: Prisma.JsonValue): LogEntry[] => (Array.isArray(v) ? (v as unknown as LogEntry[]) : []);

/** Customer enquiries & complaints with a communication log; history per customer. */
@Injectable()
export class EnquiriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListEnquiriesQuery) {
    const rows = await this.prisma.transportEnquiry.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.status ? { status: q.status } : q.view === 'closed' ? { status: { in: ['RESOLVED', 'CLOSED'] } } : q.view === 'all' ? {} : { status: { in: ['OPEN', 'IN_PROGRESS'] } }),
        ...(q.customerId ? { customerId: q.customerId } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.mine ? { assignedUserId: user.id } : {}),
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 300,
      include: { customer: { select: { id: true, name: true } }, shipment: { select: { id: true, number: true, status: true } } },
    });
    const names = await userNames(this.prisma, rows.map((r) => r.assignedUserId));
    const now = Date.now();
    return rows.map((r) => ({
      ...r,
      log: undefined,
      replies: asLog(r.log).length,
      assignee: r.assignedUserId ? { id: r.assignedUserId, name: names.get(r.assignedUserId) ?? null } : null,
      ageHours: Math.round((now - r.createdAt.getTime()) / 3600_000),
    }));
  }

  async get(tenant: TenantContext, id: string) {
    const e = await this.prisma.transportEnquiry.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, company: true } },
        shipment: { select: { id: true, number: true, status: true, receiverName: true, receiverCity: true, expectedDelivery: true } },
      },
    });
    if (!e) throw new NotFoundException('Enquiry not found');
    const names = await userNames(this.prisma, [e.assignedUserId, e.createdByUserId]);
    return { ...e, log: asLog(e.log), assignee: e.assignedUserId ? { id: e.assignedUserId, name: names.get(e.assignedUserId) ?? null } : null, createdBy: e.createdByUserId ? names.get(e.createdByUserId) ?? null : null };
  }

  /** Everything a customer has shipped and asked: for support calls. */
  async customerHistory(tenant: TenantContext, customerId: string) {
    const businessId = tenant.businessId;
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId }, select: { id: true, name: true, phone: true, email: true, company: true, address: true } });
    if (!c) throw new NotFoundException('Customer not found');
    const [shipments, enquiries, invoices, bookings, totals] = await Promise.all([
      this.prisma.shipment.findMany({ where: { businessId, customerId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, status: true, createdAt: true, receiverName: true, receiverCity: true, totalCharge: true, deliveredAt: true } }),
      this.prisma.transportEnquiry.findMany({ where: { businessId, customerId }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, type: true, subject: true, status: true, channel: true, createdAt: true } }),
      this.prisma.invoice.findMany({ where: { businessId, customerId, status: { not: 'DRAFT' } }, orderBy: { issueDate: 'desc' }, take: 30, select: { id: true, number: true, issueDate: true, total: true, amountPaid: true, status: true, dueDate: true } }),
      this.prisma.freightBooking.findMany({ where: { businessId, customerId }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, number: true, mode: true, status: true, originPort: true, destinationPort: true, etd: true } }),
      this.prisma.shipment.aggregate({ where: { businessId, customerId, status: { not: 'CANCELLED' } }, _count: true, _sum: { totalCharge: true } }),
    ]);
    // Saved addresses: distinct senders / receivers used before.
    const addrs = await this.prisma.shipment.findMany({
      where: { businessId, customerId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { receiverName: true, receiverPhone: true, receiverAddress: true, receiverCity: true, receiverPincode: true, deliveryLat: true, deliveryLng: true, senderName: true, senderPhone: true, senderAddress: true, senderCity: true, senderPincode: true, pickupLat: true, pickupLng: true },
    });
    const seen = new Set<string>();
    const addresses = addrs.flatMap((a) => [
      { role: 'sender', name: a.senderName, phone: a.senderPhone, address: a.senderAddress, city: a.senderCity, pincode: a.senderPincode, lat: a.pickupLat, lng: a.pickupLng },
      { role: 'receiver', name: a.receiverName, phone: a.receiverPhone, address: a.receiverAddress, city: a.receiverCity, pincode: a.receiverPincode, lat: a.deliveryLat, lng: a.deliveryLng },
    ]).filter((a) => {
      const k = `${a.role}|${a.name}|${a.address}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).slice(0, 20);
    const outstanding = invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL').reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0);
    return { customer: c, shipments, enquiries, invoices, bookings, addresses, summary: { shipments: totals._count, billed: totals._sum.totalCharge ?? 0, outstanding } };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateEnquiryDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId, shipmentIds: [dto.shipmentId], userIds: [dto.assignedUserId] });
    const businessId = tenant.businessId;
    const e = await createWithCode(
      'ENQ-', 4,
      () => this.prisma.transportEnquiry.count({ where: { businessId } }),
      async (c) => !!(await this.prisma.transportEnquiry.findFirst({ where: { businessId, number: c }, select: { id: true } })),
      (number) => this.prisma.transportEnquiry.create({ data: { ...dto, businessId, number, createdByUserId: user.id } }),
    );
    if (e.assignedUserId && e.assignedUserId !== user.id) {
      await this.notifications.notify({ businessId, userIds: [e.assignedUserId], type: 'transport.enquiry.assigned', title: `Enquiry ${e.number}: ${e.subject}`, body: e.name, link: `/transport/enquiries?id=${e.id}` });
    }
    await this.audit.log(tenant, user, 'TransportEnquiry', 'transport.enquiry.created', e.id, meta, { number: e.number, type: e.type });
    return e;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: EnquiryDto, meta: RequestMeta) {
    const e = await this.ensure(tenant, id);
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId, shipmentIds: [dto.shipmentId], userIds: [dto.assignedUserId] });
    const row = await this.prisma.transportEnquiry.update({ where: { id }, data: dto });
    if (dto.assignedUserId && dto.assignedUserId !== e.assignedUserId && dto.assignedUserId !== user.id) {
      await this.notifications.notify({ businessId: tenant.businessId, userIds: [dto.assignedUserId], type: 'transport.enquiry.assigned', title: `Enquiry ${e.number}: ${e.subject}`, body: e.name, link: `/transport/enquiries?id=${e.id}` });
    }
    await this.audit.log(tenant, user, 'TransportEnquiry', 'transport.enquiry.updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async addNote(tenant: TenantContext, user: AuthUser, id: string, dto: EnquiryNoteDto, meta: RequestMeta) {
    const e = await this.ensure(tenant, id);
    const names = await userNames(this.prisma, [user.id]);
    const log = [...asLog(e.log), { at: new Date().toISOString(), byUserId: user.id, by: names.get(user.id) ?? null, channel: dto.channel ?? 'NOTE', text: dto.text }];
    const row = await this.prisma.transportEnquiry.update({
      where: { id },
      data: { log: log as unknown as Prisma.InputJsonValue, ...(e.status === 'OPEN' ? { status: 'IN_PROGRESS' } : {}) },
    });
    await this.audit.log(tenant, user, 'TransportEnquiry', 'transport.enquiry.replied', id, meta, { channel: dto.channel ?? 'NOTE' });
    return { ...row, log };
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: EnquiryStatusDto, meta: RequestMeta) {
    const e = await this.ensure(tenant, id);
    const names = await userNames(this.prisma, [user.id]);
    const log = dto.note ? [...asLog(e.log), { at: new Date().toISOString(), byUserId: user.id, by: names.get(user.id) ?? null, channel: 'NOTE', text: dto.note }] : asLog(e.log);
    const closed = dto.status === 'RESOLVED' || dto.status === 'CLOSED';
    const row = await this.prisma.transportEnquiry.update({
      where: { id },
      data: { status: dto.status, log: log as unknown as Prisma.InputJsonValue, resolvedAt: closed ? e.resolvedAt ?? new Date() : null },
    });
    await this.audit.log(tenant, user, 'TransportEnquiry', 'transport.enquiry.status', id, meta, { from: e.status, to: dto.status });
    return row;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    await this.ensure(tenant, id);
    await this.prisma.transportEnquiry.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TransportEnquiry', 'transport.enquiry.deleted', id, meta);
    return { ok: true };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const e = await this.prisma.transportEnquiry.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!e) throw new NotFoundException('Enquiry not found');
    return e;
  }
}
