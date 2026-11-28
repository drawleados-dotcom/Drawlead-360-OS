import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { MembershipsService } from '../memberships/memberships.service';
import { DAY_MS, NO_MATCH, RetailAudit, TX, day, displayPhone, loadSettings, num, r2, userNames, waPhone } from './retail-common';
import { AddressDto, CustomerDto, FeedbackDto, ListCustomersQuery, LoyaltyAdjustDto, PortalInviteDto, UpdateCustomerDto } from './retail.dto';
import { REVENUE_STATUSES } from './sales-core';

/**
 * Retail customers (CRM). The person is the generic Sales customer; the
 * retail profile adds the WhatsApp number used to match chats, segment,
 * loyalty points, store credit, a standing discount and consent flags.
 */
@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly memberships: MembershipsService,
  ) {}

  async list(tenant: TenantContext, q: ListCustomersQuery) {
    const page = q.page ?? 1;
    const size = q.pageSize ?? 25;
    const term = q.q?.trim();
    const digits = term?.replace(/\D/g, '') ?? '';
    const where: Prisma.CustomerWhereInput = {
      businessId: tenant.businessId,
      NOT: { name: 'Walk-in customer', notes: { startsWith: 'Retail OS' } },
      ...(term
        ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { email: { contains: term, mode: 'insensitive' } }, { company: { contains: term, mode: 'insensitive' } }, ...(digits.length >= 4 ? [{ retailProfile: { waPhone: { contains: digits } } }, { phone: { contains: digits.slice(-4) } }] : [])] }
        : {}),
      ...(q.segment ? { retailProfile: { segment: q.segment } } : {}),
      ...(q.view === 'optin' ? { retailProfile: { whatsappOptIn: true } } : {}),
      ...(q.view === 'dormant' ? { retailProfile: { lastOrderAt: { lt: new Date(Date.now() - 90 * DAY_MS) } } } : {}),
      ...(q.view === 'credit' ? { retailProfile: { storeCredit: { gt: 0 } } } : {}),
    };
    const orderBy: Prisma.CustomerOrderByWithRelationInput[] = q.view === 'top' ? [{ retailProfile: { totalSpent: 'desc' } }] : [{ updatedAt: 'desc' }];
    const [rows, total, segments] = await Promise.all([
      this.prisma.customer.findMany({ where, orderBy, skip: (page - 1) * size, take: size, include: { retailProfile: true, portalUser: { select: { email: true } } } }),
      this.prisma.customer.count({ where }),
      this.prisma.retailCustomer.groupBy({ by: ['segment'], where: { businessId: tenant.businessId }, _count: true }),
    ]);
    const due = await this.dues(tenant.businessId, rows.map((r) => r.id));
    return {
      page, pages: Math.max(1, Math.ceil(total / size)), total,
      segments: Object.fromEntries(segments.map((s) => [s.segment, s._count])),
      rows: rows.map((c) => ({ ...c, due: due.get(c.id) ?? 0 })),
    };
  }

  /** Unpaid balances on confirmed orders, per customer. */
  private async dues(businessId: string, ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const rows = await this.prisma.retailOrder.findMany({
      where: { businessId, customerId: { in: ids }, status: { in: REVENUE_STATUSES }, paymentStatus: { in: ['UNPAID', 'PARTIAL'] } },
      select: { customerId: true, total: true, amountPaid: true },
    });
    const m = new Map<string, number>();
    for (const r of rows) m.set(r.customerId!, r2((m.get(r.customerId!) ?? 0) + num(r.total) - num(r.amountPaid)));
    return m;
  }

  async get(tenant: TenantContext, id: string) {
    const c = await this.prisma.customer.findFirst({
      where: { id, businessId: tenant.businessId },
      include: { retailProfile: true, retailAddresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] }, portalUser: { select: { email: true } } },
    });
    if (!c) throw new NotFoundException('Customer not found');
    const [orders, loyalty, feedback, conversation, returns, items, due] = await Promise.all([
      this.prisma.retailOrder.findMany({ where: { businessId: tenant.businessId, customerId: id }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, number: true, channel: true, status: true, total: true, amountPaid: true, paymentStatus: true, createdAt: true, _count: { select: { items: true } } } }),
      this.prisma.retailLoyaltyEntry.findMany({ where: { customerId: id }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.retailFeedback.findMany({ where: { customerId: id }, orderBy: { createdAt: 'desc' }, take: 30 }),
      this.prisma.retailWaConversation.findFirst({ where: { businessId: tenant.businessId, customerId: id }, include: { messages: { orderBy: { createdAt: 'desc' }, take: 20 } } }),
      this.prisma.retailReturn.findMany({ where: { businessId: tenant.businessId, customerId: id }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, number: true, status: true, reason: true, refundAmount: true, createdAt: true, order: { select: { number: true } } } }),
      this.prisma.retailOrderItem.groupBy({ by: ['productName'], where: { order: { customerId: id, status: { in: REVENUE_STATUSES } } }, _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { lineTotal: 'desc' } }, take: 8 }),
      this.dues(tenant.businessId, [id]),
    ]);
    const byChannel: Record<string, number> = {};
    for (const o of orders.filter((o) => o.status !== 'CANCELLED')) byChannel[o.channel] = r2((byChannel[o.channel] ?? 0) + num(o.total));
    return {
      ...c,
      due: due.get(id) ?? 0,
      orders,
      loyalty,
      feedback,
      returns,
      topProducts: items.map((i) => ({ product: i.productName, quantity: num(i._sum.quantity), value: num(i._sum.lineTotal) })),
      byChannel,
      conversation: conversation ? { id: conversation.id, waId: conversation.waId, phone: displayPhone(conversation.waId), lastMessageAt: conversation.lastMessageAt, optedOut: conversation.optedOut, messages: conversation.messages.reverse() } : null,
    };
  }

  private async profileData(tenant: TenantContext, dto: Partial<CustomerDto>, customerId: string | null) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    if (dto.segment && !s.segments.includes(dto.segment)) throw new BadRequestException(`Segment "${dto.segment}" is not in Retail Settings → Customer segments`);
    const country = (await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { country: true } }))?.country ?? 'IN';
    const wa = dto.phone !== undefined ? waPhone(dto.phone, country) : undefined;
    if (dto.phone && !wa) throw new BadRequestException('Enter a valid mobile number');
    if (wa) {
      const clash = await this.prisma.retailCustomer.findFirst({ where: { businessId: tenant.businessId, waPhone: wa, customerId: { not: customerId ?? NO_MATCH } }, include: { customer: { select: { name: true } } } });
      if (clash) throw new ConflictException(`This mobile number belongs to ${clash.customer.name}`);
    }
    const data: Prisma.RetailCustomerUncheckedUpdateInput = {
      ...(wa !== undefined ? { waPhone: wa } : {}),
      ...(dto.segment ? { segment: dto.segment } : {}),
      ...(dto.gstin !== undefined ? { gstin: dto.gstin } : {}),
      ...(dto.birthday !== undefined ? { birthday: dto.birthday ? day(dto.birthday) : null } : {}),
      ...(dto.discountPct !== undefined ? { discountPct: dto.discountPct } : {}),
      ...(dto.whatsappOptIn !== undefined ? { whatsappOptIn: dto.whatsappOptIn, whatsappOptInAt: dto.whatsappOptIn ? new Date() : null } : {}),
      ...(dto.smsOptIn !== undefined ? { smsOptIn: dto.smsOptIn } : {}),
      ...(dto.emailOptIn !== undefined ? { emailOptIn: dto.emailOptIn } : {}),
      ...(dto.preferredChannel ? { preferredChannel: dto.preferredChannel } : {}),
      ...(dto.tags ? { tags: dto.tags } : {}),
    };
    return data;
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CustomerDto, meta: RequestMeta) {
    const profile = await this.profileData(tenant, dto, null);
    const c = await this.prisma.$transaction(async (tx) => {
      const cust = await tx.customer.create({ data: { businessId: tenant.businessId, name: dto.name.trim(), phone: dto.phone ?? null, email: dto.email?.toLowerCase() ?? null, address: dto.address ?? null, company: dto.company ?? null, notes: dto.notes ?? null } });
      await tx.retailCustomer.create({ data: { segment: 'New', ...(profile as object), businessId: tenant.businessId, customerId: cust.id } as Prisma.RetailCustomerUncheckedCreateInput });
      if (dto.address) await tx.retailCustomerAddress.create({ data: { businessId: tenant.businessId, customerId: cust.id, line1: dto.address, isDefault: true, phone: dto.phone ?? null } });
      return cust;
    }, TX);
    await this.audit.log(tenant, user, 'Customer', 'retail.customer.created', c.id, meta);
    return this.get(tenant, c.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateCustomerDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Customer not found');
    const profile = await this.profileData(tenant, dto, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.email !== undefined ? { email: dto.email?.toLowerCase() ?? null } : {}),
          ...(dto.address !== undefined ? { address: dto.address } : {}),
          ...(dto.company !== undefined ? { company: dto.company } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });
      await tx.retailCustomer.upsert({ where: { customerId: id }, create: { ...(profile as object), businessId: tenant.businessId, customerId: id } as Prisma.RetailCustomerUncheckedCreateInput, update: profile });
    }, TX);
    await this.audit.log(tenant, user, 'Customer', 'retail.customer.updated', id, meta, { consent: dto.whatsappOptIn ?? null } as Prisma.InputJsonValue);
    return this.get(tenant, id);
  }

  // ── Addresses ───────────────────────────────────────────────────────────────
  async saveAddress(tenant: TenantContext, user: AuthUser, customerId: string, addressId: string | null, dto: AddressDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Customer not found');
    const data = { label: dto.label ?? 'Home', line1: dto.line1, line2: dto.line2 ?? null, landmark: dto.landmark ?? null, city: dto.city ?? null, state: dto.state ?? null, pincode: dto.pincode ?? null, phone: dto.phone ?? null, isDefault: dto.isDefault ?? false };
    const row = await this.prisma.$transaction(async (tx) => {
      if (data.isDefault) await tx.retailCustomerAddress.updateMany({ where: { customerId }, data: { isDefault: false } });
      if (addressId) {
        const a = await tx.retailCustomerAddress.findFirst({ where: { id: addressId, customerId } });
        if (!a) throw new NotFoundException('Address not found');
        return tx.retailCustomerAddress.update({ where: { id: addressId }, data });
      }
      const count = await tx.retailCustomerAddress.count({ where: { customerId } });
      return tx.retailCustomerAddress.create({ data: { businessId: tenant.businessId, customerId, ...data, isDefault: data.isDefault || count === 0 } });
    });
    await this.audit.log(tenant, user, 'Customer', 'retail.customer.address_saved', customerId, meta);
    return row;
  }

  async deleteAddress(tenant: TenantContext, user: AuthUser, customerId: string, addressId: string, meta: RequestMeta) {
    const a = await this.prisma.retailCustomerAddress.findFirst({ where: { id: addressId, customerId, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Address not found');
    await this.prisma.retailCustomerAddress.delete({ where: { id: addressId } });
    await this.audit.log(tenant, user, 'Customer', 'retail.customer.address_deleted', customerId, meta);
    return { ok: true };
  }

  // ── Loyalty & feedback ──────────────────────────────────────────────────────
  async adjustLoyalty(tenant: TenantContext, user: AuthUser, customerId: string, dto: LoyaltyAdjustDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId }, include: { retailProfile: true } });
    if (!c) throw new NotFoundException('Customer not found');
    if (dto.points === 0) throw new BadRequestException('Enter points to add or remove');
    if ((c.retailProfile?.loyaltyPoints ?? 0) + dto.points < 0) throw new BadRequestException(`Only ${c.retailProfile?.loyaltyPoints ?? 0} points to remove`);
    await this.prisma.$transaction(async (tx) => {
      await tx.retailCustomer.upsert({ where: { customerId }, create: { businessId: tenant.businessId, customerId, loyaltyPoints: Math.max(0, dto.points) }, update: { loyaltyPoints: { increment: dto.points } } });
      await tx.retailLoyaltyEntry.create({ data: { businessId: tenant.businessId, customerId, points: dto.points, reason: 'ADJUST', note: dto.note, userId: user.id } });
    });
    await this.audit.log(tenant, user, 'Customer', 'retail.customer.loyalty_adjusted', customerId, meta, { points: dto.points, note: dto.note });
    return this.get(tenant, customerId);
  }

  async addFeedback(tenant: TenantContext, user: AuthUser, customerId: string, dto: FeedbackDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Customer not found');
    if (dto.orderId && !(await this.prisma.retailOrder.findFirst({ where: { id: dto.orderId, customerId, businessId: tenant.businessId } }))) throw new BadRequestException('Order not found for this customer');
    const f = await this.prisma.retailFeedback.create({ data: { businessId: tenant.businessId, customerId, orderId: dto.orderId ?? null, rating: dto.rating, comment: dto.comment ?? null, channel: dto.channel ?? 'STORE', userId: user.id } });
    await this.audit.log(tenant, user, 'Customer', 'retail.customer.feedback', customerId, meta, { rating: dto.rating });
    return f;
  }

  async feedback(tenant: TenantContext) {
    const rows = await this.prisma.retailFeedback.findMany({ where: { businessId: tenant.businessId }, orderBy: { createdAt: 'desc' }, take: 200, include: { customer: { select: { id: true, name: true } } } });
    const names = await userNames(this.prisma, rows.map((r) => r.userId));
    const avg = rows.length ? r2(rows.reduce((a, r) => a + r.rating, 0) / rows.length) : null;
    return { average: avg, count: rows.length, rows: rows.map((r) => ({ ...r, by: r.userId ? names.get(r.userId) ?? null : null })) };
  }

  // ── Customer portal ─────────────────────────────────────────────────────────
  async invite(tenant: TenantContext, user: AuthUser, customerId: string, dto: PortalInviteDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Customer not found');
    if (c.userId) throw new ConflictException('This customer already has a portal login');
    const [first, ...rest] = c.name.split(' ');
    const granted = await this.prisma.$transaction(async (tx) => {
      const r = await this.memberships.grantAccess(tx, tenant, { email: dto.email, password: dto.password, firstName: first, lastName: rest.join(' ') || '-', roleSlug: 'client' });
      await tx.customer.update({ where: { id: customerId }, data: { userId: r.user.id, email: c.email ?? dto.email.toLowerCase() } });
      return r;
    });
    await this.audit.log(tenant, user, 'Customer', 'portal.invited', customerId, meta, { email: dto.email.toLowerCase() });
    return { userId: granted.user.id, email: granted.user.email };
  }

  async revoke(tenant: TenantContext, user: AuthUser, customerId: string, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId } });
    if (!c?.userId) throw new NotFoundException('This customer has no portal login');
    const userId = c.userId;
    await this.prisma.$transaction(async (tx) => {
      await tx.customer.update({ where: { id: customerId }, data: { userId: null } });
      if (!(await tx.customer.count({ where: { businessId: tenant.businessId, userId } }))) {
        await tx.membership.updateMany({ where: { userId, businessId: tenant.businessId, role: { slug: 'client' } }, data: { status: 'REVOKED' } });
      }
    });
    await this.audit.log(tenant, user, 'Customer', 'portal.revoked', customerId, meta);
    return { ok: true };
  }
}
