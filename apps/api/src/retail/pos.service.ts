import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { RetailAudit, TX, assertRefs, can, istRange, loadSettings, nextCode, num, r2, retailScope, retryOnCodeClash, userNames } from './retail-common';
import { assertLocation, customerInfo, itemRows, loadLines, priceBasket, recordPayment, redeemPoints, resolveCustomer, totalsData } from './sales-core';
import { CashEntryDto, CheckoutDto, CloseRegisterDto, OpenRegisterDto, SessionsQuery } from './retail.dto';
import { OrdersService } from './orders.service';

/**
 * Point of sale: cash register shifts (open with a float, pay-ins / pay-outs,
 * close with counted cash vs expected) and counter checkout with split
 * payments. A sale is a STORE order that is confirmed and completed in one
 * transaction: stock leaves the shelf, Finance gets the invoice and payments.
 */
@Injectable()
export class PosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly orders: OrdersService,
  ) {}

  // ── Register ────────────────────────────────────────────────────────────────
  async current(tenant: TenantContext, user: AuthUser, locationId?: string) {
    const s = await this.prisma.retailRegisterSession.findFirst({
      where: { businessId: tenant.businessId, status: 'OPEN', openedByUserId: user.id, ...(locationId ? { locationId } : {}) },
      orderBy: { openedAt: 'desc' },
      include: { location: { select: { id: true, name: true } }, entries: { orderBy: { at: 'desc' } } },
    });
    return s ? { ...s, summary: await this.summary(s.id) } : null;
  }

  private async summary(sessionId: string) {
    const s = await this.prisma.retailRegisterSession.findUniqueOrThrow({ where: { id: sessionId }, include: { entries: true } });
    const pays = await this.prisma.retailOrderPayment.groupBy({ by: ['method'], where: { registerId: sessionId }, _sum: { amount: true }, _count: true });
    const orders = await this.prisma.retailOrder.findMany({ where: { registerId: sessionId, status: { not: 'CANCELLED' } }, select: { total: true } });
    const cashRefunds = await this.prisma.retailRefund.aggregate({
      where: { businessId: s.businessId, method: 'CASH', createdByUserId: s.openedByUserId, at: { gte: s.openedAt, ...(s.closedAt ? { lte: s.closedAt } : {}) } },
      _sum: { amount: true },
    });
    const byMethod = Object.fromEntries(pays.map((p) => [p.method, num(p._sum.amount)]));
    const payIn = r2(s.entries.filter((e) => e.type === 'PAY_IN').reduce((a, e) => a + num(e.amount), 0));
    const payOut = r2(s.entries.filter((e) => e.type === 'PAY_OUT').reduce((a, e) => a + num(e.amount), 0));
    const refunds = num(cashRefunds._sum.amount);
    return {
      sales: orders.length,
      salesValue: r2(orders.reduce((a, o) => a + num(o.total), 0)),
      byMethod,
      payIn,
      payOut,
      cashRefunds: refunds,
      expectedCash: r2(num(s.openingCash) + (byMethod.CASH ?? 0) + payIn - payOut - refunds),
    };
  }

  async open(tenant: TenantContext, user: AuthUser, dto: OpenRegisterDto, meta: RequestMeta) {
    const scope = await retailScope(this.prisma, tenant, user);
    await assertLocation(this.prisma, tenant.businessId, dto.locationId, scope.locationIds);
    const register = dto.register?.trim() || 'Counter 1';
    const mine = await this.prisma.retailRegisterSession.findFirst({ where: { businessId: tenant.businessId, status: 'OPEN', openedByUserId: user.id } });
    if (mine) throw new ConflictException('You already have a register open. Close it first.');
    const busy = await this.prisma.retailRegisterSession.findFirst({ where: { businessId: tenant.businessId, locationId: dto.locationId, register, status: 'OPEN' } });
    if (busy) {
      const n = await userNames(this.prisma, [busy.openedByUserId]);
      throw new ConflictException(`${register} is already open (${n.get(busy.openedByUserId) ?? 'another cashier'}). Pick another counter.`);
    }
    const s = await this.prisma.retailRegisterSession.create({ data: { businessId: tenant.businessId, locationId: dto.locationId, register, openingCash: r2(dto.openingCash), openedByUserId: user.id } });
    await this.audit.log(tenant, user, 'RetailRegisterSession', 'retail.register.opened', s.id, meta, { register, openingCash: dto.openingCash });
    return this.current(tenant, user, dto.locationId);
  }

  private async ensureSession(tenant: TenantContext, user: AuthUser, id: string) {
    const s = await this.prisma.retailRegisterSession.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Register session not found');
    if (s.openedByUserId !== user.id && !can(tenant, user, 'retail.finance.manage') && !can(tenant, user, 'retail.settings.manage')) {
      throw new BadRequestException('Only the cashier who opened this register (or a manager) can do this');
    }
    return s;
  }

  async cashEntry(tenant: TenantContext, user: AuthUser, id: string, dto: CashEntryDto, meta: RequestMeta) {
    const s = await this.ensureSession(tenant, user, id);
    if (s.status !== 'OPEN') throw new ConflictException('This register is closed');
    if (dto.type === 'PAY_OUT') {
      const sum = await this.summary(id);
      if (dto.amount > sum.expectedCash + 0.005) throw new BadRequestException(`Only ${sum.expectedCash} cash in the drawer`);
    }
    await this.prisma.retailCashEntry.create({ data: { businessId: tenant.businessId, sessionId: id, type: dto.type, amount: r2(dto.amount), reason: dto.reason, userId: user.id } });
    await this.audit.log(tenant, user, 'RetailRegisterSession', `retail.register.${dto.type === 'PAY_IN' ? 'pay_in' : 'pay_out'}`, id, meta, { amount: dto.amount, reason: dto.reason });
    return this.current(tenant, user, s.locationId);
  }

  async close(tenant: TenantContext, user: AuthUser, id: string, dto: CloseRegisterDto, meta: RequestMeta) {
    const s = await this.ensureSession(tenant, user, id);
    if (s.status !== 'OPEN') throw new ConflictException('This register is already closed');
    const sum = await this.summary(id);
    const counted = r2(dto.countedCash);
    const row = await this.prisma.retailRegisterSession.update({
      where: { id },
      data: { status: 'CLOSED', closedAt: new Date(), closedByUserId: user.id, expectedCash: sum.expectedCash, countedCash: counted, difference: r2(counted - sum.expectedCash), notes: dto.notes ?? null },
    });
    await this.audit.log(tenant, user, 'RetailRegisterSession', 'retail.register.closed', id, meta, { expected: sum.expectedCash, counted, difference: r2(counted - sum.expectedCash) });
    return { ...row, summary: sum };
  }

  /** Register shifts with cashier, takings and over / short (cashier activity). */
  async sessions(tenant: TenantContext, q: SessionsQuery) {
    const range = istRange(q.from, q.to, 30);
    const rows = await this.prisma.retailRegisterSession.findMany({
      where: { businessId: tenant.businessId, openedAt: { gte: range.from, lt: range.to }, ...(q.locationId ? { locationId: q.locationId } : {}), ...(q.status ? { status: q.status as 'OPEN' | 'CLOSED' } : {}) },
      orderBy: { openedAt: 'desc' },
      take: 200,
      include: { location: { select: { name: true } } },
    });
    const names = await userNames(this.prisma, rows.flatMap((r) => [r.openedByUserId, r.closedByUserId]));
    const out = [];
    for (const r of rows) {
      const sum = await this.summary(r.id);
      out.push({ ...r, cashier: names.get(r.openedByUserId) ?? null, closedBy: r.closedByUserId ? names.get(r.closedByUserId) ?? null : null, summary: sum });
    }
    const byCashier = new Map<string, { cashier: string; shifts: number; sales: number; value: number; shortBy: number }>();
    for (const r of out) {
      const k = r.openedByUserId;
      const c = byCashier.get(k) ?? { cashier: r.cashier ?? 'Cashier', shifts: 0, sales: 0, value: 0, shortBy: 0 };
      c.shifts += 1;
      c.sales += r.summary.sales;
      c.value = r2(c.value + r.summary.salesValue);
      if (r.difference != null && num(r.difference) < 0) c.shortBy = r2(c.shortBy - num(r.difference));
      byCashier.set(k, c);
    }
    return { sessions: out, cashiers: [...byCashier.values()].sort((a, b) => b.value - a.value) };
  }

  // ── Checkout ────────────────────────────────────────────────────────────────
  async checkout(tenant: TenantContext, user: AuthUser, dto: CheckoutDto, meta: RequestMeta) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    const scope = await retailScope(this.prisma, tenant, user);
    await assertLocation(this.prisma, tenant.businessId, dto.locationId, scope.locationIds);
    const session = dto.registerId
      ? await this.prisma.retailRegisterSession.findFirst({ where: { id: dto.registerId, businessId: tenant.businessId, status: 'OPEN' } })
      : await this.prisma.retailRegisterSession.findFirst({ where: { businessId: tenant.businessId, status: 'OPEN', openedByUserId: user.id, locationId: dto.locationId } });
    if (!session) throw new BadRequestException('Open the cash register first');
    if (session.locationId !== dto.locationId) throw new BadRequestException('This register belongs to another store');
    for (const p of dto.payments) if (!s.paymentMethods.includes(p.method)) throw new BadRequestException(`${p.method} is turned off in Retail Settings`);
    const country = (await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { country: true } }))?.country ?? 'IN';

    const result = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const customerId = await resolveCustomer(tx, tenant, dto, country);
        const customer = await customerInfo(tx, tenant.businessId, customerId);
        const lines = await loadLines(tx, tenant.businessId, dto.items);
        const r = await priceBasket(tx, tenant.businessId, s, lines, customer, {
          channel: 'STORE', fulfilment: 'IN_STORE', discountPct: dto.discountPct, discountAmount: dto.discountAmount, couponCode: dto.couponCode, redeemPoints: dto.redeemPoints,
        });
        if (dto.couponCode && r.couponError) throw new BadRequestException(`Coupon: ${r.couponError}`);
        const total = r.priced.total;
        const tendered = r2(dto.payments.reduce((a, p) => a + p.amount, 0));
        const nonCash = r2(dto.payments.filter((p) => p.method !== 'CASH').reduce((a, p) => a + p.amount, 0));
        if (nonCash > total + 0.005) throw new BadRequestException('Card / UPI / other payments are more than the bill');
        const change = r2(Math.max(0, tendered - total));
        if (tendered < total - 0.005 && !dto.allowCredit) throw new BadRequestException(`${r2(total - tendered)} still to pay`);
        if (tendered < total - 0.005 && !customerId) throw new BadRequestException('Credit sales need a customer');

        const number = await nextCode('ORD-', 5, () => tx.retailOrder.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailOrder.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        const o = await tx.retailOrder.create({
          data: {
            businessId: tenant.businessId, number, channel: 'STORE', status: 'DRAFT', fulfilment: 'IN_STORE', locationId: dto.locationId, customerId,
            customerName: customer?.name ?? dto.customerName ?? null, customerPhone: customer?.phone ?? dto.customerPhone ?? null,
            createdByUserId: user.id, assignedUserId: user.id, registerId: session.id, notes: dto.notes ?? null, ...totalsData(r),
          },
        });
        await tx.retailOrderItem.createMany({ data: itemRows(tenant.businessId, o.id, lines, r.priced) });
        await tx.retailOrderEvent.create({ data: { businessId: tenant.businessId, orderId: o.id, status: 'DRAFT', note: `POS sale · ${session.register}`, userId: user.id } });
        if (customerId && r.redeemPoints) await redeemPoints(tx, tenant.businessId, customerId, r.redeemPoints, o.id, user.id);
        await this.orders.transition(tx, tenant, user, o.id, 'CONFIRMED', s, null);
        // Cash covers what the other methods leave; the rest of the cash is change.
        let left = total;
        for (const p of [...dto.payments].sort((a, b) => (a.method === 'CASH' ? 1 : 0) - (b.method === 'CASH' ? 1 : 0))) {
          const amount = r2(Math.min(p.amount, left));
          if (amount <= 0) continue;
          await recordPayment(tx, o.id, { method: p.method, amount, reference: p.reference }, user.id, session.id);
          left = r2(left - amount);
        }
        await this.orders.transition(tx, tenant, user, o.id, 'COMPLETED', s, null);
        return { id: o.id, number, change, total };
      }, TX),
    );
    await this.audit.log(tenant, user, 'RetailOrder', 'retail.pos.sale', result.id, meta, { number: result.number, total: result.total });
    const receipt = await this.orders.invoice(tenant, user, result.id);
    return { ...result, receipt };
  }

  /** People who can be picked as cashier filter etc. */
  async cashiers(tenant: TenantContext) {
    const rows = await this.prisma.retailRegisterSession.findMany({ where: { businessId: tenant.businessId }, distinct: ['openedByUserId'], select: { openedByUserId: true } });
    const names = await userNames(this.prisma, rows.map((r) => r.openedByUserId));
    return [...names.entries()].map(([id, name]) => ({ id, name }));
  }

  async assertUser(tenant: TenantContext, userId: string) {
    await assertRefs(this.prisma, tenant, { userIds: [userId] });
  }
}

export type PosCheckout = Prisma.PromiseReturnType<PosService['checkout']>;
