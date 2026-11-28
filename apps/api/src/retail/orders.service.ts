import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, RetailOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import {
  CHANNEL_LABEL,
  DAY_MS,
  RetailAudit,
  RetailSettings,
  STATUS_LABEL,
  TX,
  assertRefs,
  can,
  day,
  istDayStart,
  loadSettings,
  nextCode,
  num,
  orderScope,
  r2,
  retailScope,
  retryOnCodeClash,
  todayUtc,
  userNames,
} from './retail-common';
import {
  NEXT,
  OPEN_STATUSES,
  RANK,
  applyStock,
  assertLocation,
  completeSale,
  customerInfo,
  defaultLocation,
  ensureInvoice,
  itemRows,
  loadLines,
  priceBasket,
  recordPayment,
  recountPromotion,
  redeemPoints,
  refundPoints,
  releaseHold,
  resolveCustomer,
  totalsData,
  unwindStock,
} from './sales-core';
import { CancelOrderDto, CreateOrderDto, ListOrdersQuery, OrderPaymentDto, OrderStatusDto, QuoteDto, UpdateOrderDto } from './retail.dto';
import { OrderNotice, SALES_ROLES, WhatsAppService } from './whatsapp/whatsapp.service';

type Tx = Prisma.TransactionClient;

export interface WaResult {
  queued: boolean;
  reason?: string;
}

/**
 * Unified order book: every sales channel (store, WhatsApp, website,
 * Instagram, Facebook, marketplaces, wholesale) goes through here. Status
 * changes apply the stock policy in the same transaction, confirmed orders
 * get a Finance invoice, and customers get WhatsApp updates.
 */
@Injectable()
export class OrdersService {
  private readonly logger = new Logger('RetailOrders');

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly wa: WhatsAppService,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Read ────────────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: ListOrdersQuery) {
    const scope = await retailScope(this.prisma, tenant, user);
    const page = q.page ?? 1;
    const size = q.pageSize ?? 25;
    const today = istDayStart();
    const term = q.q?.trim();
    const digits = term?.replace(/\D/g, '') ?? '';
    const base: Prisma.RetailOrderWhereInput = {
      businessId: tenant.businessId,
      ...orderScope(scope),
      ...(q.locationId ? { locationId: q.locationId } : {}),
      ...(q.customerId ? { customerId: q.customerId } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: istDayStart(day(q.from)) } : {}), ...(q.to ? { lt: istDayStart(new Date(day(q.to).getTime() + DAY_MS)) } : {}) } } : {}),
      ...(term
        ? {
            OR: [
              { number: { contains: term, mode: 'insensitive' } },
              { customerName: { contains: term, mode: 'insensitive' } },
              { externalRef: { contains: term, mode: 'insensitive' } },
              { customer: { name: { contains: term, mode: 'insensitive' } } },
              ...(digits.length >= 4 ? [{ customerPhone: { contains: digits.slice(-10) } }, { customer: { phone: { contains: digits.slice(-5) } } }] : []),
            ],
          }
        : {}),
    };
    const where: Prisma.RetailOrderWhereInput = {
      ...base,
      ...(q.channel ? { channel: q.channel } : {}),
      ...(q.status
        ? { status: q.status }
        : q.view === 'open'
          ? { status: { in: OPEN_STATUSES } }
          : q.view === 'today'
            ? { createdAt: { gte: today } }
            : q.view === 'unpaid'
              ? { paymentStatus: { in: ['UNPAID', 'PARTIAL'] }, status: { notIn: ['CANCELLED', 'DRAFT'] } }
              : q.view === 'mine'
                ? { OR: [{ assignedUserId: user.id }, { createdByUserId: user.id }] }
                : {}),
    };
    const [rows, total, byChannel, byStatus] = await Promise.all([
      this.prisma.retailOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * size,
        take: size,
        include: { customer: { select: { id: true, name: true, phone: true } }, location: { select: { id: true, name: true } }, _count: { select: { items: true } }, delivery: { select: { status: true } } },
      }),
      this.prisma.retailOrder.count({ where }),
      this.prisma.retailOrder.groupBy({ by: ['channel'], where: base, _count: true }),
      this.prisma.retailOrder.groupBy({ by: ['status'], where: { ...base, ...(q.channel ? { channel: q.channel } : {}) }, _count: true }),
    ]);
    const names = await userNames(this.prisma, rows.map((r) => r.assignedUserId));
    return {
      page, pages: Math.max(1, Math.ceil(total / size)), total,
      byChannel: Object.fromEntries(byChannel.map((c) => [c.channel, c._count])),
      byStatus: Object.fromEntries(byStatus.map((c) => [c.status, c._count])),
      rows: rows.map((r) => ({ ...r, assignedTo: r.assignedUserId ? names.get(r.assignedUserId) ?? null : null })),
    };
  }

  async ensure(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await retailScope(this.prisma, tenant, user);
    const o = await this.prisma.retailOrder.findFirst({ where: { id, businessId: tenant.businessId, ...orderScope(scope) }, include: { items: true } });
    if (!o) throw new NotFoundException('Order not found');
    return o;
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    await this.ensure(tenant, user, id);
    const o = await this.prisma.retailOrder.findUniqueOrThrow({
      where: { id },
      include: {
        items: { orderBy: { id: 'asc' } },
        payments: { orderBy: { receivedAt: 'asc' } },
        events: { orderBy: { at: 'desc' } },
        refunds: { orderBy: { at: 'desc' } },
        returns: { orderBy: { createdAt: 'desc' }, include: { items: true } },
        delivery: true,
        location: true,
        invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true } },
        customer: { select: { id: true, name: true, phone: true, email: true, address: true, retailProfile: true, retailAddresses: true } },
        conversation: { select: { id: true, waId: true, profileName: true, lastInboundAt: true } },
      },
    });
    const promotion = o.promotionId ? await this.prisma.retailPromotion.findUnique({ where: { id: o.promotionId }, select: { id: true, name: true, code: true } }) : null;
    const names = await userNames(this.prisma, [o.assignedUserId, o.createdByUserId, o.delivery?.assignedUserId, ...o.events.map((e) => e.userId), ...o.payments.map((p) => p.receivedByUserId)]);
    const variants = await this.prisma.retailVariant.findMany({ where: { id: { in: o.items.map((i) => i.variantId) } }, select: { id: true, productId: true, product: { select: { trackSerials: true, trackBatches: true } } } });
    const vmap = new Map(variants.map((v) => [v.id, v]));
    const stock = await this.prisma.retailStock.findMany({ where: { locationId: o.locationId, variantId: { in: o.items.map((i) => i.variantId) } } });
    const smap = new Map(stock.map((s) => [s.variantId, num(s.onHand) - num(s.reserved)]));
    return {
      ...o,
      promotion,
      assignedTo: o.assignedUserId ? names.get(o.assignedUserId) ?? null : null,
      createdBy: o.createdByUserId ? names.get(o.createdByUserId) ?? null : null,
      delivery: o.delivery ? { ...o.delivery, podPhotoKey: undefined, hasPhoto: !!o.delivery.podPhotoKey, assignedTo: o.delivery.assignedUserId ? names.get(o.delivery.assignedUserId) ?? null : null } : null,
      items: o.items.map((i) => ({ ...i, productId: vmap.get(i.variantId)?.productId ?? null, trackSerials: !!vmap.get(i.variantId)?.product.trackSerials, available: smap.get(i.variantId) ?? 0 })),
      events: o.events.map((e) => ({ ...e, by: e.userId ? names.get(e.userId) ?? null : null })),
      payments: o.payments.map((p) => ({ ...p, by: p.receivedByUserId ? names.get(p.receivedByUserId) ?? null : null })),
      balance: r2(num(o.total) - num(o.amountPaid) + num(o.amountRefunded) > 0 ? num(o.total) - num(o.amountPaid) : 0),
      next: NEXT[o.status].filter((s) => s !== 'CANCELLED' && (o.fulfilment === 'DELIVERY' ? s !== 'READY_FOR_PICKUP' : s !== 'OUT_FOR_DELIVERY' && s !== 'DELIVERED')),
    };
  }

  /** Printable invoice / receipt. */
  async invoice(tenant: TenantContext, user: AuthUser, id: string) {
    const o = await this.get(tenant, user, id);
    const business = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { name: true, legalName: true, currency: true, settings: true } });
    const s = await loadSettings(this.prisma, tenant.businessId);
    const breakup: Record<string, { rate: number; taxable: number; tax: number }> = {};
    for (const i of o.items) {
      const k = String(num(i.taxRate));
      breakup[k] = { rate: num(i.taxRate), taxable: r2((breakup[k]?.taxable ?? 0) + num(i.taxableValue)), tax: r2((breakup[k]?.tax ?? 0) + num(i.taxAmount)) };
    }
    return {
      order: o,
      business: { name: business.name, legalName: business.legalName, currency: business.currency, gstin: s.gstin, footer: s.invoiceFooter, paymentInstructions: s.paymentInstructions },
      taxBreakup: Object.values(breakup).sort((a, b) => a.rate - b.rate),
    };
  }

  /** WhatsApp orders board: new enquiries + WhatsApp orders by status. */
  async board(tenant: TenantContext, user: AuthUser) {
    const scope = await retailScope(this.prisma, tenant, user);
    const [orders, enquiries] = await Promise.all([
      this.prisma.retailOrder.findMany({
        where: {
          businessId: tenant.businessId, channel: 'WHATSAPP', ...orderScope(scope),
          OR: [{ status: { in: OPEN_STATUSES } }, { status: { in: ['DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED'] }, updatedAt: { gte: new Date(Date.now() - 7 * DAY_MS) } }],
        },
        orderBy: { createdAt: 'desc' },
        take: 300,
        include: { customer: { select: { name: true, phone: true } }, _count: { select: { items: true } } },
      }),
      this.prisma.retailWaConversation.findMany({
        where: { businessId: tenant.businessId, status: 'NEW_ENQUIRY', orders: { none: {} }, ...(scope.all ? {} : { OR: [{ assignedUserId: user.id }, { assignedUserId: null }] }) },
        orderBy: { lastMessageAt: 'desc' },
        take: 50,
        select: { id: true, waId: true, profileName: true, lastMessagePreview: true, lastMessageAt: true, unreadCount: true, assignedUserId: true, customer: { select: { name: true } } },
      }),
    ]);
    const names = await userNames(this.prisma, [...orders.map((o) => o.assignedUserId), ...enquiries.map((e) => e.assignedUserId)]);
    return {
      enquiries: enquiries.map((e) => ({ ...e, assignedTo: e.assignedUserId ? names.get(e.assignedUserId) ?? null : null })),
      orders: orders.map((o) => ({ ...o, assignedTo: o.assignedUserId ? names.get(o.assignedUserId) ?? null : null })),
    };
  }

  // ── Quote (price preview, nothing saved) ────────────────────────────────────
  async quote(tenant: TenantContext, user: AuthUser, dto: QuoteDto) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    const scope = await retailScope(this.prisma, tenant, user);
    const locationId = dto.locationId ?? (await defaultLocation(this.prisma, tenant.businessId, scope.locationIds));
    if (!dto.items.length) return { lines: [], totals: null, promotion: null, couponError: null, customer: null };
    const lines = await loadLines(this.prisma, tenant.businessId, dto.items);
    const customer = await customerInfo(this.prisma, tenant.businessId, dto.customerId);
    const r = await priceBasket(this.prisma, tenant.businessId, s, lines, customer, {
      channel: dto.channel ?? 'STORE', fulfilment: dto.fulfilment ?? 'IN_STORE', discountPct: dto.discountPct, discountAmount: dto.discountAmount,
      couponCode: dto.couponCode, redeemPoints: dto.redeemPoints, deliveryCharge: dto.deliveryCharge,
    });
    const stock = await this.prisma.retailStock.findMany({ where: { locationId, variantId: { in: lines.map((l) => l.variant.id) } } });
    const avail = new Map(stock.map((x) => [x.variantId, num(x.onHand) - num(x.reserved)]));
    return {
      lines: lines.map((l, i) => ({
        variantId: l.variant.id, productName: l.variant.product.name, variantName: l.variant.name, sku: l.variant.sku, unit: l.variant.product.unit,
        quantity: l.price.quantity, unitPrice: l.price.unitPrice, discount: l.price.discount, taxRate: l.price.taxRate, taxInclusive: l.price.taxInclusive,
        ...r.priced.lines[i], available: avail.get(l.variant.id) ?? 0, trackSerials: l.variant.product.trackSerials,
      })),
      totals: { ...totalsData(r), taxableValue: r.priced.taxableValue, taxBreakup: r.priced.taxBreakup, manualDiscount: r.manualDiscount },
      promotion: r.promotion,
      couponError: r.couponError,
      customer,
      loyalty: s.loyalty,
    };
  }

  // ── Create / edit ───────────────────────────────────────────────────────────
  async create(tenant: TenantContext, user: AuthUser, dto: CreateOrderDto, meta: RequestMeta) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    const scope = await retailScope(this.prisma, tenant, user);
    await assertRefs(this.prisma, tenant, { userIds: [dto.assignedUserId] });
    if (dto.conversationId) {
      const c = await this.prisma.retailWaConversation.findFirst({ where: { id: dto.conversationId, businessId: tenant.businessId }, select: { id: true } });
      if (!c) throw new BadRequestException('Conversation does not belong to this business');
    }
    const fulfilment = dto.fulfilment ?? (dto.channel === 'STORE' ? 'IN_STORE' : 'DELIVERY');
    const target = dto.status ?? 'DRAFT';
    const country = (await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { country: true } }))?.country ?? 'IN';

    const order = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const locationId = dto.locationId ?? (await defaultLocation(tx, tenant.businessId, scope.locationIds));
        await assertLocation(tx, tenant.businessId, locationId, scope.locationIds);
        let customerId = await resolveCustomer(tx, tenant, dto, country);
        if (!customerId && dto.conversationId) customerId = (await tx.retailWaConversation.findUnique({ where: { id: dto.conversationId }, select: { customerId: true } }))?.customerId ?? null;
        const customer = await customerInfo(tx, tenant.businessId, customerId);
        const lines = await loadLines(tx, tenant.businessId, dto.items);
        const r = await priceBasket(tx, tenant.businessId, s, lines, customer, {
          channel: dto.channel, fulfilment, discountPct: dto.discountPct, discountAmount: dto.discountAmount, couponCode: dto.couponCode,
          redeemPoints: dto.redeemPoints, deliveryCharge: dto.deliveryCharge,
        });
        if (dto.couponCode && r.couponError) throw new BadRequestException(`Coupon: ${r.couponError}`);
        const address = fulfilment === 'DELIVERY' ? await this.address(tx, tenant.businessId, customerId, dto) : null;
        const number = await nextCode('ORD-', 5, () => tx.retailOrder.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailOrder.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        const o = await tx.retailOrder.create({
          data: {
            businessId: tenant.businessId, number, channel: dto.channel, status: 'DRAFT', fulfilment, locationId, customerId,
            customerName: dto.customerName?.trim() || customer?.name || null, customerPhone: dto.customerPhone?.trim() || customer?.phone || null,
            shippingAddress: address ?? Prisma.JsonNull, conversationId: dto.conversationId ?? null,
            assignedUserId: dto.assignedUserId ?? (dto.channel === 'STORE' ? null : user.id), createdByUserId: user.id,
            externalRef: dto.externalRef ?? null, notes: dto.notes ?? null, ...totalsData(r),
          },
        });
        await tx.retailOrderItem.createMany({ data: itemRows(tenant.businessId, o.id, lines, r.priced) });
        await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: o.id, status: 'DRAFT', note: `${CHANNEL_LABEL[dto.channel]} order created`, userId: user.id } });
        if (customerId && r.redeemPoints) await redeemPoints(tx, tenant.businessId, customerId, r.redeemPoints, o.id, user.id);
        if (dto.conversationId) await tx.retailWaConversation.update({ where: { id: dto.conversationId }, data: { status: 'OPEN', customerId: customerId ?? undefined } });
        if (target !== 'DRAFT') await this.transition(tx, tenant, user, o.id, target, s, null);
        return o;
      }, TX),
    );
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.created', order.id, meta, { number: order.number, channel: order.channel, total: num(order.total) });
    if (dto.channel !== 'STORE' && s.notify.newOrder) {
      const staff = await this.notifications.usersWithRole(tenant.businessId, ['owner', 'admin', 'store-manager', 'branch-manager']);
      await this.notifications.notify({ businessId: tenant.businessId, userIds: staff.filter((u) => u !== user.id), type: 'retail.order.new', title: `New ${CHANNEL_LABEL[dto.channel]} order ${order.number}`, body: `${order.customerName ?? 'Customer'} · ₹${num(order.total)}`, link: `/retail/orders/${order.id}`, dedupeKey: `order:${order.id}` });
    }
    const whatsapp = target === 'CONFIRMED' ? await this.autoNotify(tenant, user, order.id, 'confirmed', s.whatsapp.autoConfirm) : null;
    return { ...(await this.get(tenant, user, order.id)), whatsapp };
  }

  private async address(tx: Tx, businessId: string, customerId: string | null, dto: { addressId?: string; shippingAddress?: unknown; customerName?: string; customerPhone?: string }) {
    if (dto.shippingAddress) return dto.shippingAddress as Prisma.InputJsonValue;
    if (dto.addressId) {
      const a = await tx.retailCustomerAddress.findFirst({ where: { id: dto.addressId, businessId } });
      if (!a) throw new BadRequestException('Address not found');
      return { name: dto.customerName ?? null, phone: a.phone ?? dto.customerPhone ?? null, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode };
    }
    if (customerId) {
      const a = await tx.retailCustomerAddress.findFirst({ where: { customerId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] });
      if (a) return { name: dto.customerName ?? null, phone: a.phone ?? dto.customerPhone ?? null, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, state: a.state, pincode: a.pincode };
    }
    return null;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateOrderDto, meta: RequestMeta) {
    const existing = await this.ensure(tenant, user, id);
    if (!['DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED'].includes(existing.status) || existing.stockState === 'DEDUCTED') {
      throw new ConflictException('Items can only be changed before the order is packed');
    }
    if (existing.invoiceId && dto.items) throw new ConflictException('This order is already invoiced; cancel it and create a new one to change items');
    const s = await loadSettings(this.prisma, tenant.businessId);
    const scope = await retailScope(this.prisma, tenant, user);
    await assertRefs(this.prisma, tenant, { userIds: [dto.assignedUserId] });
    const country = (await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { country: true } }))?.country ?? 'IN';
    await this.prisma.$transaction(async (tx) => {
      const o = await tx.retailOrder.findUniqueOrThrow({ where: { id }, include: { items: true } });
      const locationId = dto.locationId ?? o.locationId;
      if (locationId !== o.locationId) await assertLocation(tx, tenant.businessId, locationId, scope.locationIds);
      const customerId = dto.customerId !== undefined || dto.customerPhone ? await resolveCustomer(tx, tenant, { customerId: dto.customerId, customerPhone: dto.customerPhone, customerName: dto.customerName }, country) : o.customerId;
      const customer = await customerInfo(tx, tenant.businessId, customerId);
      const items = dto.items ?? o.items.map((i) => ({ variantId: i.variantId, quantity: num(i.quantity), unitPrice: num(i.unitPrice), discount: num(i.discount), serials: (i.serials as string[]) ?? [] }));
      const lines = await loadLines(tx, tenant.businessId, items);
      const fulfilment = dto.fulfilment ?? o.fulfilment;
      // Points held by this order go back first, then the new amount is taken.
      if (o.customerId && o.loyaltyRedeemed) await refundPoints(tx, tenant.businessId, o.customerId, o.loyaltyRedeemed, o.id, user.id, 'Order edited');
      const fresh = await customerInfo(tx, tenant.businessId, customerId);
      const r = await priceBasket(tx, tenant.businessId, s, lines, fresh ?? customer, {
        channel: o.channel, fulfilment, orderId: o.id,
        discountPct: dto.discountPct, discountAmount: dto.discountAmount ?? (dto.discountPct == null && o.orderDiscount && !o.promotionId ? num(o.orderDiscount) : undefined),
        couponCode: dto.couponCode !== undefined ? dto.couponCode : o.couponCode,
        redeemPoints: dto.redeemPoints ?? o.loyaltyRedeemed,
        deliveryCharge: dto.deliveryCharge !== undefined ? dto.deliveryCharge : fulfilment === 'DELIVERY' && o.fulfilment === 'DELIVERY' ? num(o.deliveryCharge) : undefined,
      });
      if (dto.couponCode && r.couponError) throw new BadRequestException(`Coupon: ${r.couponError}`);
      await releaseHold(tx, o);
      await tx.retailOrderItem.deleteMany({ where: { orderId: id } });
      await tx.retailOrderItem.createMany({ data: itemRows(tenant.businessId, id, lines, r.priced) });
      const address = fulfilment === 'DELIVERY' ? await this.address(tx, tenant.businessId, customerId, dto) ?? (o.shippingAddress as Prisma.InputJsonValue) : null;
      await tx.retailOrder.update({
        where: { id },
        data: {
          locationId, customerId, fulfilment, ...totalsData(r),
          customerName: dto.customerName ?? fresh?.name ?? o.customerName, customerPhone: dto.customerPhone ?? fresh?.phone ?? o.customerPhone,
          shippingAddress: address ?? Prisma.JsonNull,
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(dto.assignedUserId !== undefined ? { assignedUserId: dto.assignedUserId } : {}),
          ...(dto.externalRef !== undefined ? { externalRef: dto.externalRef } : {}),
        },
      });
      if (customerId && r.redeemPoints) await redeemPoints(tx, tenant.businessId, customerId, r.redeemPoints, id, user.id);
      if (o.stockState === 'RESERVED') {
        const updated = await tx.retailOrder.findUniqueOrThrow({ where: { id }, include: { items: true } });
        await tx.retailOrder.update({ where: { id }, data: { stockState: 'NONE' } });
        await applyStock(tx, { ...updated, stockState: 'NONE' }, updated.status, s, user.id).then((state) => tx.retailOrder.update({ where: { id }, data: { stockState: state } }));
      }
      await recountPromotion(tx, o.promotionId);
      await recountPromotion(tx, r.promotion?.id ?? null);
    }, TX);
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.updated', id, meta);
    return this.get(tenant, user, id);
  }

  // ── Status ──────────────────────────────────────────────────────────────────
  /**
   * Moves an order to `target` inside a transaction: stock policy, invoice on
   * confirmation, delivery record, loyalty on completion, history event.
   */
  async transition(tx: Tx, tenant: TenantContext, user: AuthUser | null, id: string, target: RetailOrderStatus, s: RetailSettings, note: string | null) {
    const o = await tx.retailOrder.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (o.status === target) return o;
    if (target === 'CANCELLED' || target === 'RETURNED') throw new BadRequestException('Use cancel / returns for this');
    if (!NEXT[o.status].includes(target)) throw new ConflictException(`An order that is ${STATUS_LABEL[o.status].toLowerCase()} cannot become ${STATUS_LABEL[target].toLowerCase()}`);
    if (target === 'OUT_FOR_DELIVERY' && o.fulfilment !== 'DELIVERY') throw new BadRequestException('This order is not for delivery');
    if (target === 'READY_FOR_PICKUP' && o.fulfilment === 'DELIVERY') throw new BadRequestException('This order is for delivery');
    if (!o.items.length) throw new BadRequestException('Add items first');
    const userId = user?.id ?? null;
    // Delivered → completed does not touch stock again; going back (out for delivery → packed) neither.
    const stockState = RANK[target] > RANK[o.status] ? await applyStock(tx, o, target, s, userId) : o.stockState;
    const now = new Date();
    const data: Prisma.RetailOrderUpdateInput = { status: target, stockState };
    if (RANK[target] >= RANK.CONFIRMED && !o.confirmedAt) data.confirmedAt = now;
    if ((target === 'DELIVERED' || target === 'COMPLETED') && !o.completedAt) {
      data.loyaltyEarned = await completeSale(tx, o, s, userId);
      data.completedAt = now;
    }
    await tx.retailOrder.update({ where: { id }, data });
    if (RANK[target] >= RANK.CONFIRMED && !o.invoiceId) await ensureInvoice(tx, id, o.channel === 'WHOLESALE' ? s.creditDays : 0);
    if (RANK[target] >= RANK.CONFIRMED && RANK[o.status] < RANK.CONFIRMED) await recountPromotion(tx, o.promotionId);
    if (o.fulfilment === 'DELIVERY' && (target === 'PACKED' || target === 'OUT_FOR_DELIVERY' || target === 'READY_FOR_PICKUP')) await this.ensureDelivery(tx, id, target === 'OUT_FOR_DELIVERY');
    if (target === 'DELIVERED') {
      await tx.retailDelivery.updateMany({ where: { orderId: id, status: { notIn: ['DELIVERED', 'CANCELLED'] } }, data: { status: 'DELIVERED', deliveredAt: now } });
    }
    await tx.retailOrderEvent.create({ data: { businessId: o.businessId, orderId: id, status: target, note, userId } });
    return tx.retailOrder.findUniqueOrThrow({ where: { id } });
  }

  async ensureDelivery(tx: Tx, orderId: string, outNow: boolean) {
    const o = await tx.retailOrder.findUniqueOrThrow({ where: { id: orderId }, include: { delivery: true } });
    if (o.delivery) {
      if (outNow && ['PENDING', 'ASSIGNED', 'PICKED_UP'].includes(o.delivery.status)) await tx.retailDelivery.update({ where: { id: o.delivery.id }, data: { status: 'OUT_FOR_DELIVERY', pickedUpAt: o.delivery.pickedUpAt ?? new Date() } });
      return o.delivery.id;
    }
    const number = await nextCode('DLV-', 4, () => tx.retailDelivery.count({ where: { businessId: o.businessId } }), async (n) => !!(await tx.retailDelivery.findFirst({ where: { businessId: o.businessId, number: n }, select: { id: true } })));
    const addr = (o.shippingAddress as Record<string, unknown> | null) ?? {};
    const d = await tx.retailDelivery.create({
      data: {
        businessId: o.businessId, number, orderId, status: outNow ? 'OUT_FOR_DELIVERY' : 'PENDING', pickedUpAt: outNow ? new Date() : null,
        address: { name: o.customerName, phone: o.customerPhone, ...addr } as Prisma.InputJsonValue,
        charge: num(o.deliveryCharge), codAmount: r2(Math.max(0, num(o.total) - num(o.amountPaid))),
      },
    });
    return d.id;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: OrderStatusDto, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    if (dto.status === 'CANCELLED') return this.cancel(tenant, user, id, { reason: dto.note || 'Cancelled', notify: dto.notify }, meta);
    const s = await loadSettings(this.prisma, tenant.businessId);
    const before = await this.prisma.retailOrder.findUniqueOrThrow({ where: { id }, select: { status: true } });
    await this.prisma.$transaction((tx) => this.transition(tx, tenant, user, id, dto.status, s, dto.note ?? null), TX);
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.status', id, meta, { from: before.status, to: dto.status });
    const kind: OrderNotice = RANK[before.status] < RANK.CONFIRMED && RANK[dto.status] >= RANK.CONFIRMED && dto.status === 'CONFIRMED' ? 'confirmed' : 'status';
    const auto = kind === 'confirmed' ? s.whatsapp.autoConfirm : s.whatsapp.autoStatus && !['PENDING_CONFIRMATION', 'DRAFT'].includes(dto.status);
    const whatsapp = await this.autoNotify(tenant, user, id, kind, dto.notify ?? auto, dto.note);
    return { ...(await this.get(tenant, user, id)), whatsapp };
  }

  async cancel(tenant: TenantContext, user: AuthUser, id: string, dto: CancelOrderDto, meta: RequestMeta) {
    const o = await this.ensure(tenant, user, id);
    if (['CANCELLED', 'RETURNED', 'COMPLETED', 'DELIVERED'].includes(o.status)) throw new ConflictException(`A ${STATUS_LABEL[o.status].toLowerCase()} order cannot be cancelled (use a return)`);
    const s = await loadSettings(this.prisma, tenant.businessId);
    await this.prisma.$transaction(async (tx) => {
      const cur = await tx.retailOrder.findUniqueOrThrow({ where: { id }, include: { items: true } });
      const stockState = await unwindStock(tx, cur, s, user.id);
      if (cur.customerId && cur.loyaltyRedeemed) await refundPoints(tx, tenant.businessId, cur.customerId, cur.loyaltyRedeemed, id, user.id);
      await tx.retailOrder.update({ where: { id }, data: { status: 'CANCELLED', stockState, cancelReason: dto.reason, cancelledAt: new Date(), loyaltyRedeemed: 0 } });
      if (cur.invoiceId) await tx.invoice.update({ where: { id: cur.invoiceId }, data: { status: 'VOID' } });
      await tx.retailDelivery.updateMany({ where: { orderId: id, status: { notIn: ['DELIVERED'] } }, data: { status: 'CANCELLED' } });
      await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: id, status: 'CANCELLED', note: dto.reason, userId: user.id } });
      await recountPromotion(tx, cur.promotionId);
    }, TX);
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.cancelled', id, meta, { reason: dto.reason, paid: num(o.amountPaid) });
    const whatsapp = o.status === 'DRAFT' ? null : await this.autoNotify(tenant, user, id, 'cancelled', dto.notify ?? s.whatsapp.autoCancel, dto.reason);
    return { ...(await this.get(tenant, user, id)), whatsapp };
  }

  async assign(tenant: TenantContext, user: AuthUser, id: string, userId: string | null, meta: RequestMeta) {
    const o = await this.ensure(tenant, user, id);
    await assertRefs(this.prisma, tenant, { userIds: [userId] });
    await this.prisma.retailOrder.update({ where: { id }, data: { assignedUserId: userId } });
    if (userId && userId !== user.id) {
      await this.notifications.notify({ businessId: tenant.businessId, userIds: [userId], type: 'retail.order.assigned', title: `Order ${o.number} assigned to you`, link: `/retail/orders/${id}` });
    }
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.assigned', id, meta, { userId });
    return this.get(tenant, user, id);
  }

  async addPayment(tenant: TenantContext, user: AuthUser, id: string, dto: OrderPaymentDto, meta: RequestMeta) {
    const o = await this.ensure(tenant, user, id);
    const s = await loadSettings(this.prisma, tenant.businessId);
    if (!s.paymentMethods.includes(dto.method)) throw new BadRequestException('This payment method is turned off in Retail Settings');
    const register = dto.method === 'CASH' ? await this.prisma.retailRegisterSession.findFirst({ where: { businessId: tenant.businessId, locationId: o.locationId, status: 'OPEN', openedByUserId: user.id }, select: { id: true } }) : null;
    await this.prisma.$transaction(async (tx) => {
      await recordPayment(tx, id, dto, user.id, register?.id ?? null);
      await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: id, status: 'PAYMENT', note: `${dto.amount} received (${dto.method.replace('_', ' ').toLowerCase()})${dto.reference ? ` · ${dto.reference}` : ''}`, userId: user.id } });
    }, TX);
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.payment', id, meta, { amount: dto.amount, method: dto.method });
    const whatsapp = await this.autoNotify(tenant, user, id, 'payment', dto.notify ?? s.whatsapp.autoPayment, undefined, { amount: dto.amount, method: dto.method });
    return { ...(await this.get(tenant, user, id)), whatsapp };
  }

  /** Raises the invoice now (orders are invoiced automatically when confirmed). */
  async raiseInvoice(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const o = await this.ensure(tenant, user, id);
    if (RANK[o.status] < RANK.CONFIRMED) throw new ConflictException('Confirm the order first');
    const s = await loadSettings(this.prisma, tenant.businessId);
    await this.prisma.$transaction((tx) => ensureInvoice(tx, id, o.channel === 'WHOLESALE' ? s.creditDays : 0), TX);
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.invoiced', id, meta);
    return this.get(tenant, user, id);
  }

  /** Manual WhatsApp update (e.g. "send confirmation again"). */
  async resend(tenant: TenantContext, user: AuthUser, id: string, kind: OrderNotice) {
    await this.ensure(tenant, user, id);
    return this.autoNotify(tenant, user, id, kind, true);
  }

  async autoNotify(tenant: TenantContext, user: AuthUser, orderId: string, kind: OrderNotice, enabled: boolean, note?: string, detail: { amount?: number; method?: string } = {}): Promise<WaResult | null> {
    if (!enabled || !can(tenant, user, 'retail.order.read')) return null;
    try {
      const res = await this.wa.notifyOrder(tenant.businessId, orderId, kind, { note, ...detail }, user.id);
      if (res.queued) {
        const last = await this.prisma.retailOrderEvent.findFirst({ where: { orderId }, orderBy: { at: 'desc' }, select: { id: true } });
        if (last) await this.prisma.retailOrderEvent.update({ where: { id: last.id }, data: { notified: true } });
      }
      return res;
    } catch (e) {
      this.logger.warn(`WhatsApp update for ${orderId} failed: ${(e as Error).message}`);
      return { queued: false, reason: (e as Error).message };
    }
  }

  /** Counts for the sidebar / dashboard badges. */
  async pendingCounts(tenant: TenantContext) {
    const [pending, whatsapp] = await Promise.all([
      this.prisma.retailOrder.count({ where: { businessId: tenant.businessId, status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING'] } } }),
      this.prisma.retailWaConversation.count({ where: { businessId: tenant.businessId, unreadCount: { gt: 0 } } }),
    ]);
    return { pending, whatsapp, since: todayUtc() };
  }
}

export const STAFF_ALERT_ROLES = SALES_ROLES;
