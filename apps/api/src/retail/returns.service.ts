import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RetailPayMethod } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { METHOD_LABEL, NO_MATCH, RetailAudit, TX, loadSettings, nextCode, num, orderScope, r2, r3, retailScope, retryOnCodeClash, todayUtc, userNames } from './retail-common';
import { add, putBatch, returnSerials } from './stock';
import { CompleteReturnDto, CreateReturnDto, DecideReturnDto, ListReturnsQuery, RefundDto } from './retail.dto';
import { paymentStatus, syncInvoicePaid } from './sales-core';
import { OrdersService } from './orders.service';

type Tx = Prisma.TransactionClient;
const RETURN_ROLES = ['owner', 'admin', 'store-manager', 'branch-manager'];

/**
 * Returns & refunds: a return request lists items and quantities, a manager
 * approves or rejects it, then completing it restocks resaleable goods (or
 * writes damaged ones off), refunds the customer (cash / UPI / card / store
 * credit) or sends a replacement, and reverses loyalty points.
 */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: ListReturnsQuery) {
    const scope = await retailScope(this.prisma, tenant, user);
    const rows = await this.prisma.retailReturn.findMany({
      where: { businessId: tenant.businessId, order: orderScope(scope), ...(q.status === 'open' ? { status: { in: ['REQUESTED', 'APPROVED'] } } : q.status ? { status: q.status as 'REQUESTED' } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { order: { select: { id: true, number: true, channel: true, customerName: true, total: true } }, items: true },
    });
    const counts = await this.prisma.retailReturn.groupBy({ by: ['status'], where: { businessId: tenant.businessId }, _count: true });
    const refunds = await this.prisma.retailRefund.aggregate({ where: { businessId: tenant.businessId, at: { gte: new Date(todayUtc().getTime() - 30 * 86_400_000) } }, _sum: { amount: true }, _count: true });
    return { counts: Object.fromEntries(counts.map((c) => [c.status, c._count])), refunds30: { amount: num(refunds._sum.amount), count: refunds._count }, rows };
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const r = await this.prisma.retailReturn.findFirst({ where: { id, businessId: tenant.businessId }, include: { items: true, refunds: true, order: { include: { items: true } } } });
    if (!r) throw new NotFoundException('Return not found');
    await this.orders.ensure(tenant, user, r.orderId);
    const names = await userNames(this.prisma, [r.requestedByUserId, r.decidedByUserId]);
    const im = new Map(r.order.items.map((i) => [i.id, i]));
    return {
      ...r,
      requestedBy: r.requestedByUserId ? names.get(r.requestedByUserId) ?? null : null,
      decidedBy: r.decidedByUserId ? names.get(r.decidedByUserId) ?? null : null,
      items: r.items.map((i) => ({ ...i, productName: im.get(i.orderItemId)?.productName, variantName: im.get(i.orderItemId)?.variantName, sku: im.get(i.orderItemId)?.sku, unit: im.get(i.orderItemId)?.unit })),
      refundable: r2(num(r.order.amountPaid) - num(r.order.amountRefunded)),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateReturnDto, meta: RequestMeta) {
    const o = await this.orders.ensure(tenant, user, dto.orderId);
    if (!['DELIVERED', 'COMPLETED', 'RETURNED', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'PACKED'].includes(o.status) || o.stockState !== 'DEDUCTED') {
      throw new ConflictException('Only orders the customer has received can be returned (cancel open orders instead)');
    }
    const open = await this.prisma.retailReturnItem.findMany({ where: { ret: { orderId: o.id, status: { in: ['REQUESTED', 'APPROVED'] } } } });
    const lines = dto.items.map((it) => {
      const item = o.items.find((i) => i.id === it.orderItemId);
      if (!item) throw new BadRequestException('Item is not on this order');
      const pending = open.filter((x) => x.orderItemId === item.id).reduce((a, x) => a + num(x.quantity), 0);
      const left = r3(num(item.quantity) - num(item.returnedQty) - pending);
      if (it.quantity > left + 0.0005) throw new BadRequestException(`${item.productName}: only ${left} can be returned`);
      const sold = (item.serials as string[]) ?? [];
      const serials = (it.serials ?? []).map((x) => x.trim()).filter(Boolean);
      if (sold.length && serials.length !== it.quantity) throw new BadRequestException(`${item.productName}: pick the serial number(s) coming back`);
      if (serials.some((x) => !sold.includes(x))) throw new BadRequestException(`${item.productName}: a serial number was not sold on this order`);
      const amount = r2((num(item.lineTotal) / Math.max(0.001, num(item.quantity))) * it.quantity);
      return { orderItemId: item.id, quantity: r3(it.quantity), condition: it.condition ?? 'RESALEABLE', amount, serials };
    });
    const refundAmount = r2(Math.min(lines.reduce((a, l) => a + l.amount, 0), num(o.amountPaid) - num(o.amountRefunded)));
    const ret = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const number = await nextCode('RET-', 4, () => tx.retailReturn.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailReturn.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        const r = await tx.retailReturn.create({
          data: {
            businessId: tenant.businessId, number, orderId: o.id, customerId: o.customerId, reason: dto.reason, resolution: dto.resolution ?? 'REFUND', notes: dto.notes ?? null, refundAmount, requestedByUserId: user.id,
            items: { create: lines.map((l) => ({ businessId: tenant.businessId, ...l })) },
          },
        });
        await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: o.id, status: 'RETURN_REQUESTED', note: `${number}: ${dto.reason}`, userId: user.id } });
        return r;
      }, TX),
    );
    await this.audit.log(tenant, user, 'RetailReturn', 'retail.return.requested', ret.id, meta, { number: ret.number, order: o.number });
    const s = await loadSettings(this.prisma, tenant.businessId);
    if (s.notify.returns) {
      const users = await this.notifications.usersWithRole(tenant.businessId, RETURN_ROLES);
      await this.notifications.notify({ businessId: tenant.businessId, userIds: users.filter((u) => u !== user.id), type: 'retail.return.requested', title: `Return request ${ret.number} (order ${o.number})`, body: dto.reason, link: `/retail/returns?r=${ret.id}` });
    }
    return this.get(tenant, user, ret.id);
  }

  async decide(tenant: TenantContext, user: AuthUser, id: string, dto: DecideReturnDto, meta: RequestMeta) {
    const r = await this.prisma.retailReturn.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!r) throw new NotFoundException('Return not found');
    await this.orders.ensure(tenant, user, r.orderId);
    if (r.status !== 'REQUESTED') throw new ConflictException('This return has already been decided');
    await this.prisma.$transaction(async (tx) => {
      await tx.retailReturn.update({ where: { id }, data: { status: dto.approve ? 'APPROVED' : 'REJECTED', decisionNote: dto.note ?? null, decidedByUserId: user.id, decidedAt: new Date(), ...(dto.restock !== undefined ? { restock: dto.restock } : {}) } });
      await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: r.orderId, status: dto.approve ? 'RETURN_APPROVED' : 'RETURN_REJECTED', note: `${r.number}${dto.note ? `: ${dto.note}` : ''}`, userId: user.id } });
    });
    await this.audit.log(tenant, user, 'RetailReturn', dto.approve ? 'retail.return.approved' : 'retail.return.rejected', id, meta, { note: dto.note ?? null });
    return this.get(tenant, user, id);
  }

  async complete(tenant: TenantContext, user: AuthUser, id: string, dto: CompleteReturnDto, meta: RequestMeta) {
    const r = await this.prisma.retailReturn.findFirst({ where: { id, businessId: tenant.businessId }, include: { items: true } });
    if (!r) throw new NotFoundException('Return not found');
    if (r.status !== 'APPROVED') throw new ConflictException('Approve the return first');
    const order = await this.orders.ensure(tenant, user, r.orderId);
    const s = await loadSettings(this.prisma, tenant.businessId);
    const refundable = r2(num(order.amountPaid) - num(order.amountRefunded));
    const amount = r.resolution === 'REPLACEMENT' ? 0 : r2(Math.min(dto.refundAmount ?? num(r.refundAmount), refundable));
    let method: RetailPayMethod = r.resolution === 'STORE_CREDIT' ? 'STORE_CREDIT' : dto.refundMethod ?? 'CASH';
    if (r.resolution === 'REFUND' && !dto.refundMethod) {
      const first = await this.prisma.retailOrderPayment.findFirst({ where: { orderId: order.id }, orderBy: { amount: 'desc' }, select: { method: true } });
      method = first?.method === 'COD' ? 'CASH' : first?.method ?? 'CASH';
    }
    if (method === 'STORE_CREDIT' && !order.customerId) throw new BadRequestException('Store credit needs a customer on the order');

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.retailReturn.updateMany({ where: { id, status: 'APPROVED' }, data: { status: 'COMPLETED', completedAt: new Date(), refundAmount: amount } });
      if (!claimed.count) throw new ConflictException('This return was just completed by someone else');
      for (const it of r.items) {
        const item = order.items.find((i) => i.id === it.orderItemId)!;
        const k = { businessId: tenant.businessId, variantId: item.variantId, locationId: order.locationId };
        const resaleable = r.restock && it.condition === 'RESALEABLE';
        const serials = (it.serials as string[]) ?? [];
        if (resaleable) {
          await add(tx, k, num(it.quantity), { type: 'RETURN', refType: 'RETURN', refId: r.id, refNumber: r.number, userId: user.id, unitCost: num(item.unitCost), note: `Return of ${order.number}` });
          const batch = ((item.batches as { batchNo: string; quantity: number }[]) ?? []).find((b) => b.quantity > 0);
          if (batch) await putBatch(tx, k, batch.batchNo, num(it.quantity));
        }
        if (serials.length) await returnSerials(tx, tenant.businessId, item.variantId, order.locationId, serials, resaleable);
        await tx.retailOrderItem.update({ where: { id: item.id }, data: { returnedQty: { increment: num(it.quantity) } } });
      }
      if (amount > 0) await this.refundTx(tx, tenant, user, order.id, { amount, method, reference: dto.reference, reason: `Return ${r.number}`, returnId: r.id });
      // Loyalty earned on the returned share goes back.
      if (order.customerId && order.loyaltyEarned > 0) {
        const share = Math.floor((order.loyaltyEarned * r.items.reduce((a, i) => a + num(i.amount), 0)) / Math.max(1, num(order.total)));
        const profile = await tx.retailCustomer.findUnique({ where: { customerId: order.customerId } });
        const take = Math.min(share, profile?.loyaltyPoints ?? 0);
        if (take > 0) {
          await tx.retailCustomer.update({ where: { customerId: order.customerId }, data: { loyaltyPoints: { decrement: take } } });
          await tx.retailLoyaltyEntry.create({ data: { businessId: tenant.businessId, customerId: order.customerId, points: -take, reason: 'REVERSAL', orderId: order.id, userId: user.id, note: `Return ${r.number}` } });
        }
      }
      const items = await tx.retailOrderItem.findMany({ where: { orderId: order.id } });
      const all = items.every((i) => num(i.returnedQty) >= num(i.quantity) - 0.0005);
      if (all) await tx.retailOrder.update({ where: { id: order.id }, data: { status: 'RETURNED' } });
      await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: order.id, status: all ? 'RETURNED' : 'PARTIAL_RETURN', note: `${r.number} completed${amount ? ` · refund ${amount} (${METHOD_LABEL[method]})` : ''}`, userId: user.id } });
    }, TX);

    if (r.resolution === 'REPLACEMENT') {
      const replacement = dto.replacementItems?.length
        ? dto.replacementItems.map((i) => ({ ...i, unitPrice: i.unitPrice ?? 0 }))
        : r.items.map((it) => ({ variantId: order.items.find((i) => i.id === it.orderItemId)!.variantId, quantity: num(it.quantity), unitPrice: 0 }));
      const created = await this.orders.create(
        tenant, user,
        { channel: order.channel, locationId: order.locationId, customerId: order.customerId, customerName: order.customerName ?? undefined, customerPhone: order.customerPhone ?? undefined, fulfilment: order.fulfilment, shippingAddress: (order.shippingAddress as never) ?? undefined, items: replacement, deliveryCharge: 0, notes: `Replacement for ${order.number} (${r.number})`, status: 'CONFIRMED', conversationId: order.conversationId ?? undefined },
        meta,
      );
      await this.prisma.retailReturn.update({ where: { id }, data: { replacementOrderId: created.id } });
    }
    await this.audit.log(tenant, user, 'RetailReturn', 'retail.return.completed', id, meta, { refund: amount, method, resolution: r.resolution });
    return this.get(tenant, user, id);
  }

  private async refundTx(tx: Tx, tenant: TenantContext, user: AuthUser, orderId: string, p: { amount: number; method: RetailPayMethod; reference?: string; reason: string; returnId?: string }) {
    const o = await tx.retailOrder.findUniqueOrThrow({ where: { id: orderId } });
    const refundable = r2(num(o.amountPaid) - num(o.amountRefunded));
    if (p.amount > refundable + 0.005) throw new BadRequestException(`Only ${refundable} can be refunded on this order`);
    let expenseId: string | null = null;
    if (p.method === 'STORE_CREDIT') {
      if (!o.customerId) throw new BadRequestException('Store credit needs a customer');
      await tx.retailCustomer.upsert({ where: { customerId: o.customerId }, create: { businessId: tenant.businessId, customerId: o.customerId, storeCredit: p.amount }, update: { storeCredit: { increment: p.amount } } });
    } else {
      const exp = await tx.expense.create({ data: { businessId: tenant.businessId, category: 'Customer refunds', amount: Math.round(p.amount), date: todayUtc(), vendor: o.customerName ?? 'Customer', description: `${p.reason} · order ${o.number}`, paymentMethod: METHOD_LABEL[p.method], createdByUserId: user.id } });
      expenseId = exp.id;
    }
    await tx.retailRefund.create({ data: { businessId: tenant.businessId, orderId, returnId: p.returnId ?? null, amount: p.amount, method: p.method, reference: p.reference ?? null, reason: p.reason, expenseId, createdByUserId: user.id } });
    const refunded = r2(num(o.amountRefunded) + p.amount);
    await tx.retailOrder.update({ where: { id: orderId }, data: { amountRefunded: refunded, paymentStatus: paymentStatus(num(o.total), num(o.amountPaid), refunded) } });
    if (o.customerId) await tx.retailCustomer.updateMany({ where: { customerId: o.customerId }, data: { totalSpent: { decrement: p.amount } } });
    if (o.invoiceId) await syncInvoicePaid(tx, o.invoiceId, num(o.amountPaid) - refunded);
  }

  /** Refund without a return (price adjustment, goodwill). */
  async refund(tenant: TenantContext, user: AuthUser, dto: RefundDto, meta: RequestMeta) {
    await this.orders.ensure(tenant, user, dto.orderId);
    await this.prisma.$transaction(async (tx) => {
      await this.refundTx(tx, tenant, user, dto.orderId, { amount: r2(dto.amount), method: dto.method, reference: dto.reference, reason: dto.reason });
      await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: dto.orderId, status: 'REFUND', note: `${dto.amount} refunded (${METHOD_LABEL[dto.method]}): ${dto.reason}`, userId: user.id } });
    }, TX);
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.order.refunded', dto.orderId, meta, { amount: dto.amount, method: dto.method });
    return this.orders.get(tenant, user, dto.orderId);
  }

  async refunds(tenant: TenantContext) {
    const rows = await this.prisma.retailRefund.findMany({ where: { businessId: tenant.businessId, id: { not: NO_MATCH } }, orderBy: { at: 'desc' }, take: 300, include: { order: { select: { id: true, number: true, customerName: true } }, ret: { select: { number: true } } } });
    const names = await userNames(this.prisma, rows.map((r) => r.createdByUserId));
    return rows.map((r) => ({ ...r, by: r.createdByUserId ? names.get(r.createdByUserId) ?? null : null }));
  }
}
