import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { CHANNEL_LABEL, DAY_MS, METHOD_LABEL, NO_MATCH, RetailScope, day, isoDay, istDayStart, istRange, loadSettings, locationFilter, num, r2, r3, retailScope, todayUtc } from './retail-common';
import { ExpenseDto, RangeQuery } from './retail.dto';
import { InventoryService } from './inventory.service';
import { SuppliersService } from './suppliers.service';
import { csvCell } from './catalog.service';

/** Expense categories that mirror retail records (not operating costs). */
const MIRRORED = ['Purchases (stock)', 'Customer refunds'];
const REVENUE = Prisma.sql`('CONFIRMED','PROCESSING','PACKED','READY_FOR_PICKUP','OUT_FOR_DELIVERY','DELIVERED','COMPLETED','RETURNED')`;

export type ReportKind = 'sales' | 'products' | 'categories' | 'branches' | 'channels' | 'whatsapp' | 'inventory' | 'low-stock' | 'purchases' | 'customers' | 'returns' | 'pnl';
export const REPORTS: ReportKind[] = ['sales', 'products', 'categories', 'branches', 'channels', 'whatsapp', 'inventory', 'low-stock', 'purchases', 'customers', 'returns', 'pnl'];

interface Col {
  key: string;
  label: string;
  kind: 'text' | 'money' | 'number' | 'pct' | 'date';
}
export interface Report {
  title: string;
  columns: Col[];
  rows: Record<string, string | number | null>[];
  totals: Record<string, number> | null;
  chart: { label: string; value: number }[] | null;
}

/**
 * Retail dashboard, finance (revenue, COGS, gross & net profit, tax,
 * collections, cash, receivables / payables, daily summary) and reports.
 * Revenue = orders from confirmation onwards, dated by confirmation, net of
 * refunds. Cost of goods = cost price at the time of sale × units kept.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventory: InventoryService,
    private readonly suppliers: SuppliersService,
  ) {}

  private locSql(scope: RetailScope, locationId?: string, alias = 'o') {
    const ids = locationId ? [locationId] : scope.locationIds;
    if (!ids) return Prisma.empty;
    return Prisma.sql`AND ${Prisma.raw(`${alias}."locationId"`)} = ANY(${ids.length ? ids : [NO_MATCH]}::uuid[])`;
  }

  /** Filter on a location id column (l."id"). */
  private locIdSql(scope: RetailScope, locationId?: string) {
    const ids = locationId ? [locationId] : scope.locationIds;
    if (!ids) return Prisma.empty;
    return Prisma.sql`AND l."id" = ANY(${ids.length ? ids : [NO_MATCH]}::uuid[])`;
  }

  /** Sales totals for [from, to). */
  private async sales(businessId: string, scope: RetailScope, from: Date, to: Date, locationId?: string) {
    const [row] = await this.prisma.$queryRaw<{ orders: bigint; gross: number | null; tax: number | null; refunds: number | null; discount: number | null; delivery: number | null }[]>`
      SELECT COUNT(*) AS orders, SUM(o."total")::float AS gross, SUM(o."taxAmount")::float AS tax, SUM(o."amountRefunded")::float AS refunds,
             SUM(o."itemDiscount" + o."orderDiscount" + o."loyaltyValue")::float AS discount, SUM(o."deliveryCharge")::float AS delivery
      FROM "retail_orders" o
      WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${from} AND o."confirmedAt" < ${to} ${this.locSql(scope, locationId)}`;
    const [cogs] = await this.prisma.$queryRaw<{ cogs: number | null }[]>`
      SELECT SUM((i."quantity" - i."returnedQty") * i."unitCost")::float AS cogs
      FROM "retail_order_items" i JOIN "retail_orders" o ON o."id" = i."orderId"
      WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${from} AND o."confirmedAt" < ${to} ${this.locSql(scope, locationId)}`;
    const gross = r2(row?.gross ?? 0);
    const refunds = r2(row?.refunds ?? 0);
    return { orders: Number(row?.orders ?? 0), gross, refunds, net: r2(gross - refunds), tax: r2(row?.tax ?? 0), discount: r2(row?.discount ?? 0), delivery: r2(row?.delivery ?? 0), cogs: r2(cogs?.cogs ?? 0) };
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────
  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const scope = await retailScope(this.prisma, tenant, user);
    const today = istDayStart();
    const t = todayUtc();
    const monthStart = istDayStart(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1)));
    const locWhere = scope.locationIds ? { locationId: { in: scope.locationIds.length ? scope.locationIds : [NO_MATCH] } } : {};
    const locIds = (await this.prisma.retailLocation.findMany({ where: { businessId, active: true, ...locationFilter(scope) }, select: { id: true } })).map((l) => l.id);
    const [all, todayS, month, byStatus, products, customers, locations, stock, recent, payments, wa, channel, top] = await Promise.all([
      this.sales(businessId, scope, new Date(0), new Date(Date.now() + DAY_MS)),
      this.sales(businessId, scope, today, new Date(today.getTime() + DAY_MS)),
      this.sales(businessId, scope, monthStart, new Date(Date.now() + DAY_MS)),
      this.prisma.retailOrder.groupBy({ by: ['status'], where: { businessId, ...locWhere }, _count: true }),
      this.prisma.retailProduct.count({ where: { businessId, status: 'ACTIVE' } }),
      this.prisma.retailCustomer.count({ where: { businessId } }),
      this.prisma.retailLocation.groupBy({ by: ['type'], where: { businessId, active: true }, _count: true }),
      this.inventory.summary(businessId, locIds),
      this.prisma.retailOrder.findMany({ where: { businessId, ...locWhere, status: { not: 'DRAFT' } }, orderBy: { createdAt: 'desc' }, take: 8, select: { id: true, number: true, channel: true, status: true, total: true, paymentStatus: true, customerName: true, createdAt: true } }),
      this.prisma.retailOrderPayment.findMany({ where: { businessId, order: locWhere }, orderBy: { receivedAt: 'desc' }, take: 8, select: { id: true, method: true, amount: true, receivedAt: true, order: { select: { id: true, number: true, customerName: true } } } }),
      Promise.all([
        this.prisma.retailWaConversation.count({ where: { businessId, status: 'NEW_ENQUIRY' } }),
        this.prisma.retailWaConversation.count({ where: { businessId, unreadCount: { gt: 0 } } }),
        this.prisma.retailWaConnection.findUnique({ where: { businessId }, select: { status: true, displayPhone: true } }),
      ]),
      this.channelMix(businessId, scope, istRange(undefined, undefined, 30)),
      this.prisma.$queryRaw<{ name: string; qty: number; value: number }[]>`
        SELECT i."productName" AS name, SUM(i."quantity")::float AS qty, SUM(i."lineTotal")::float AS value
        FROM "retail_order_items" i JOIN "retail_orders" o ON o."id" = i."orderId"
        WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${new Date(Date.now() - 30 * DAY_MS)} ${this.locSql(scope)}
        GROUP BY i."productName" ORDER BY value DESC LIMIT 6`,
    ]);
    const count = (...st: string[]) => byStatus.filter((b) => st.includes(b.status)).reduce((a, b) => a + b._count, 0);
    const [returnsOpen, failedDeliveries, unpaid, latePo] = await Promise.all([
      this.prisma.retailReturn.count({ where: { businessId, status: 'REQUESTED' } }),
      this.prisma.retailDelivery.count({ where: { businessId, status: 'FAILED' } }),
      this.prisma.retailOrder.aggregate({ where: { businessId, ...locWhere, status: { notIn: ['DRAFT', 'CANCELLED'] }, paymentStatus: { in: ['UNPAID', 'PARTIAL'] } }, _sum: { total: true, amountPaid: true }, _count: true }),
      this.prisma.retailPurchaseOrder.count({ where: { businessId, status: { in: ['ORDERED', 'PARTIALLY_RECEIVED'] }, expectedDate: { lt: t } } }),
    ]);
    return {
      sales: { total: all.net, today: todayS.net, todayOrders: todayS.orders, month: month.net, monthOrders: month.orders, monthProfit: r2(month.net - month.tax - month.cogs), avgOrder: month.orders ? r2(month.net / month.orders) : 0 },
      orders: { total: count(...Object.keys(STATUS_SET)), pending: count('DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'), completed: count('COMPLETED', 'DELIVERED'), cancelled: count('CANCELLED'), returned: count('RETURNED'), byStatus: Object.fromEntries(byStatus.map((b) => [b.status, b._count])) },
      products,
      customers,
      branches: { stores: locations.find((l) => l.type === 'STORE')?._count ?? 0, warehouses: locations.find((l) => l.type === 'WAREHOUSE')?._count ?? 0 },
      inventory: stock,
      trend: await this.daily(businessId, scope, 14),
      channels: channel,
      topProducts: top.map((x) => ({ name: x.name, qty: r3(x.qty), value: r2(x.value) })),
      recentOrders: recent,
      recentPayments: payments,
      whatsapp: { newEnquiries: wa[0], unreadChats: wa[1], connected: !!wa[2] && wa[2].status !== 'DISCONNECTED', displayPhone: wa[2]?.displayPhone ?? null, status: wa[2]?.status ?? 'DISCONNECTED' },
      alerts: { lowStock: stock.lowStock, outOfStock: stock.outOfStock, expiring: stock.expiringBatches, returnsOpen, failedDeliveries, unpaidOrders: unpaid._count, unpaidValue: r2(num(unpaid._sum.total) - num(unpaid._sum.amountPaid)), latePurchaseOrders: latePo },
    };
  }

  private async daily(businessId: string, scope: RetailScope, days: number) {
    const from = istDayStart(new Date(todayUtc().getTime() - (days - 1) * DAY_MS));
    const rows = await this.prisma.$queryRaw<{ d: Date; orders: bigint; net: number | null }[]>`
      SELECT date_trunc('day', o."confirmedAt" + interval '330 minutes') AS d, COUNT(*) AS orders, SUM(o."total" - o."amountRefunded")::float AS net
      FROM "retail_orders" o
      WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${from} ${this.locSql(scope)}
      GROUP BY 1 ORDER BY 1`;
    const m = new Map(rows.map((r) => [isoDay(r.d), r]));
    return Array.from({ length: days }, (_, i) => {
      const d = new Date(todayUtc().getTime() - (days - 1 - i) * DAY_MS);
      const r = m.get(isoDay(d));
      return { date: isoDay(d), label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }), orders: Number(r?.orders ?? 0), sales: r2(r?.net ?? 0) };
    });
  }

  private async channelMix(businessId: string, scope: RetailScope, range: { from: Date; to: Date }, locationId?: string) {
    const rows = await this.prisma.$queryRaw<{ channel: string; orders: bigint; net: number | null }[]>`
      SELECT o."channel", COUNT(*) AS orders, SUM(o."total" - o."amountRefunded")::float AS net
      FROM "retail_orders" o
      WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${range.from} AND o."confirmedAt" < ${range.to} ${this.locSql(scope, locationId)}
      GROUP BY o."channel" ORDER BY net DESC NULLS LAST`;
    return rows.map((r) => ({ channel: r.channel, label: CHANNEL_LABEL[r.channel] ?? r.channel, orders: Number(r.orders), sales: r2(r.net ?? 0) }));
  }

  // ── Finance ─────────────────────────────────────────────────────────────────
  async finance(tenant: TenantContext, user: AuthUser, q: RangeQuery) {
    const businessId = tenant.businessId;
    const scope = await retailScope(this.prisma, tenant, user);
    const range = istRange(q.from, q.to, 30);
    const s = await this.sales(businessId, scope, range.from, range.to, q.locationId);
    const [expenses, purchases, supplierPaid, collections, refunds, receivable, payables, taxRows, inputTax, sessions] = await Promise.all([
      this.prisma.expense.groupBy({ by: ['category'], where: { businessId, date: { gte: range.fromDay, lte: range.toDay } }, _sum: { amount: true } }),
      this.prisma.retailGoodsReceipt.aggregate({ where: { businessId, receivedAt: { gte: range.from, lt: range.to } }, _sum: { total: true, taxAmount: true }, _count: true }),
      this.prisma.retailSupplierPayment.aggregate({ where: { businessId, date: { gte: range.fromDay, lte: range.toDay } }, _sum: { amount: true } }),
      this.prisma.retailOrderPayment.groupBy({ by: ['method'], where: { businessId, receivedAt: { gte: range.from, lt: range.to }, ...(q.locationId ? { order: { locationId: q.locationId } } : {}) }, _sum: { amount: true }, _count: true }),
      this.prisma.retailRefund.groupBy({ by: ['method'], where: { businessId, at: { gte: range.from, lt: range.to } }, _sum: { amount: true } }),
      this.prisma.retailOrder.findMany({ where: { businessId, status: { notIn: ['DRAFT', 'CANCELLED'] }, paymentStatus: { in: ['UNPAID', 'PARTIAL'] }, ...(q.locationId ? { locationId: q.locationId } : {}) }, orderBy: { createdAt: 'asc' }, take: 200, select: { id: true, number: true, channel: true, customerName: true, customerId: true, total: true, amountPaid: true, createdAt: true, status: true } }),
      this.suppliers.payables(tenant),
      this.prisma.$queryRaw<{ rate: number; taxable: number; tax: number }[]>`
        SELECT i."taxRate"::float AS rate, SUM(i."taxableValue")::float AS taxable, SUM(i."taxAmount")::float AS tax
        FROM "retail_order_items" i JOIN "retail_orders" o ON o."id" = i."orderId"
        WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${range.from} AND o."confirmedAt" < ${range.to} ${this.locSql(scope, q.locationId)}
        GROUP BY i."taxRate" ORDER BY 1`,
      this.prisma.retailGoodsReceipt.aggregate({ where: { businessId, receivedAt: { gte: range.from, lt: range.to } }, _sum: { taxAmount: true } }),
      this.prisma.retailRegisterSession.findMany({ where: { businessId, openedAt: { gte: range.from, lt: range.to } }, select: { difference: true, status: true } }),
    ]);
    const opex = expenses.filter((e) => !MIRRORED.includes(e.category));
    const opexTotal = opex.reduce((a, e) => a + (e._sum.amount ?? 0), 0);
    const revenueExTax = r2(s.net - s.tax);
    const grossProfit = r2(revenueExTax - s.cogs);
    const collected = r2(collections.reduce((a, c) => a + num(c._sum.amount), 0));
    const refunded = r2(refunds.reduce((a, c) => a + num(c._sum.amount), 0));
    return {
      range: { from: isoDay(range.fromDay), to: isoDay(range.toDay) },
      pnl: {
        sales: s.gross, refunds: s.refunds, netSales: s.net, tax: s.tax, revenue: revenueExTax, cogs: s.cogs, grossProfit,
        grossMarginPct: revenueExTax > 0 ? r2((grossProfit / revenueExTax) * 100) : null,
        operatingExpenses: opexTotal, netProfit: r2(grossProfit - opexTotal), orders: s.orders, discounts: s.discount, deliveryCharges: s.delivery,
      },
      expenses: opex.map((e) => ({ category: e.category, amount: e._sum.amount ?? 0 })).sort((a, b) => b.amount - a.amount),
      purchases: { bills: purchases._count, value: r2(num(purchases._sum.total)), supplierPayments: r2(num(supplierPaid._sum.amount)) },
      collections: { total: collected, byMethod: collections.map((c) => ({ method: c.method, label: METHOD_LABEL[c.method], amount: r2(num(c._sum.amount)), count: c._count })) },
      refunds: { total: refunded, byMethod: refunds.map((r) => ({ method: r.method, label: METHOD_LABEL[r.method], amount: r2(num(r._sum.amount)) })) },
      cash: { inHand: r2((collections.find((c) => c.method === 'CASH')?._sum.amount ? num(collections.find((c) => c.method === 'CASH')!._sum.amount) : 0) - num(refunds.find((r) => r.method === 'CASH')?._sum.amount)), shifts: sessions.length, openShifts: sessions.filter((x) => x.status === 'OPEN').length, overShort: r2(sessions.reduce((a, x) => a + num(x.difference), 0)) },
      receivables: { total: r2(receivable.reduce((a, o) => a + num(o.total) - num(o.amountPaid), 0)), orders: receivable.map((o) => ({ ...o, balance: r2(num(o.total) - num(o.amountPaid)), days: Math.floor((Date.now() - o.createdAt.getTime()) / DAY_MS) })) },
      payables,
      tax: { output: s.tax, input: r2(num(inputTax._sum.taxAmount)), net: r2(s.tax - num(inputTax._sum.taxAmount)), byRate: taxRows.map((t) => ({ rate: t.rate, taxable: r2(t.taxable), tax: r2(t.tax), cgst: r2(t.tax / 2), sgst: r2(t.tax / 2) })) },
      daily: await this.dailySummary(businessId, scope, range, q.locationId),
    };
  }

  private async dailySummary(businessId: string, scope: RetailScope, range: { from: Date; to: Date; fromDay: Date; toDay: Date }, locationId?: string) {
    const [sales, pays, refunds, exp] = await Promise.all([
      this.prisma.$queryRaw<{ d: Date; orders: bigint; net: number | null; tax: number | null }[]>`
        SELECT date_trunc('day', o."confirmedAt" + interval '330 minutes') AS d, COUNT(*) AS orders, SUM(o."total")::float AS net, SUM(o."taxAmount")::float AS tax
        FROM "retail_orders" o WHERE o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${range.from} AND o."confirmedAt" < ${range.to} ${this.locSql(scope, locationId)}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ d: Date; amount: number | null; cash: number | null }[]>`
        SELECT date_trunc('day', p."receivedAt" + interval '330 minutes') AS d, SUM(p."amount")::float AS amount, SUM(CASE WHEN p."method" = 'CASH' THEN p."amount" ELSE 0 END)::float AS cash
        FROM "retail_order_payments" p WHERE p."businessId" = ${businessId}::uuid AND p."receivedAt" >= ${range.from} AND p."receivedAt" < ${range.to} GROUP BY 1`,
      this.prisma.$queryRaw<{ d: Date; amount: number | null }[]>`
        SELECT date_trunc('day', r."at" + interval '330 minutes') AS d, SUM(r."amount")::float AS amount
        FROM "retail_refunds" r WHERE r."businessId" = ${businessId}::uuid AND r."at" >= ${range.from} AND r."at" < ${range.to} GROUP BY 1`,
      this.prisma.expense.groupBy({ by: ['date'], where: { businessId, date: { gte: range.fromDay, lte: range.toDay }, category: { notIn: MIRRORED } }, _sum: { amount: true } }),
    ]);
    const k = (d: Date) => isoDay(d);
    const days: Record<string, { date: string; orders: number; sales: number; tax: number; collected: number; cash: number; refunds: number; expenses: number }> = {};
    const get = (d: string) => (days[d] ??= { date: d, orders: 0, sales: 0, tax: 0, collected: 0, cash: 0, refunds: 0, expenses: 0 });
    for (const r of sales) Object.assign(get(k(r.d)), { orders: Number(r.orders), sales: r2(r.net ?? 0), tax: r2(r.tax ?? 0) });
    for (const r of pays) Object.assign(get(k(r.d)), { collected: r2(r.amount ?? 0), cash: r2(r.cash ?? 0) });
    for (const r of refunds) get(k(r.d)).refunds = r2(r.amount ?? 0);
    for (const r of exp) get(k(r.date)).expenses = r._sum.amount ?? 0;
    return Object.values(days).sort((a, b) => b.date.localeCompare(a.date));
  }

  async expenses(tenant: TenantContext, q: RangeQuery) {
    const range = istRange(q.from, q.to, 30);
    return this.prisma.expense.findMany({ where: { businessId: tenant.businessId, date: { gte: range.fromDay, lte: range.toDay } }, orderBy: { date: 'desc' }, take: 500 });
  }

  async addExpense(tenant: TenantContext, user: AuthUser, dto: ExpenseDto) {
    if (MIRRORED.includes(dto.category)) throw new BadRequestException('This category is filled automatically from supplier payments and refunds');
    return this.prisma.expense.create({ data: { businessId: tenant.businessId, category: dto.category, amount: Math.round(dto.amount), date: day(dto.date), vendor: dto.vendor ?? null, description: dto.description ?? null, paymentMethod: dto.paymentMethod ?? null, createdByUserId: user.id } });
  }

  async payments(tenant: TenantContext, q: RangeQuery) {
    const range = istRange(q.from, q.to, 30);
    return this.prisma.retailOrderPayment.findMany({
      where: { businessId: tenant.businessId, receivedAt: { gte: range.from, lt: range.to }, ...(q.locationId ? { order: { locationId: q.locationId } } : {}) },
      orderBy: { receivedAt: 'desc' },
      take: 500,
      include: { order: { select: { id: true, number: true, channel: true, customerName: true } } },
    });
  }

  // ── Reports ─────────────────────────────────────────────────────────────────
  async report(tenant: TenantContext, user: AuthUser, kind: ReportKind, q: RangeQuery & { group?: string }): Promise<Report> {
    if (!REPORTS.includes(kind)) throw new BadRequestException('Unknown report');
    const businessId = tenant.businessId;
    const scope = await retailScope(this.prisma, tenant, user);
    const range = istRange(q.from, q.to, 30);
    const loc = this.locSql(scope, q.locationId);
    const inRange = Prisma.sql`o."businessId" = ${businessId}::uuid AND o."status" IN ${REVENUE} AND o."confirmedAt" >= ${range.from} AND o."confirmedAt" < ${range.to} ${loc}`;
    const money = (key: string, label: string): Col => ({ key, label, kind: 'money' });
    const numc = (key: string, label: string): Col => ({ key, label, kind: 'number' });
    const text = (key: string, label: string): Col => ({ key, label, kind: 'text' });
    const sum = (rows: Record<string, unknown>[], keys: string[]) => Object.fromEntries(keys.map((k) => [k, r2(rows.reduce((a, r) => a + (Number(r[k]) || 0), 0))]));

    switch (kind) {
      case 'sales': {
        const g = ['day', 'week', 'month', 'year'].includes(q.group ?? '') ? q.group! : 'day';
        const rows = await this.prisma.$queryRaw<{ p: Date; orders: bigint; gross: number; discount: number; tax: number; refunds: number; net: number }[]>`
          SELECT date_trunc(${g}, o."confirmedAt" + interval '330 minutes') AS p, COUNT(*) AS orders, SUM(o."total")::float AS gross,
                 SUM(o."itemDiscount" + o."orderDiscount" + o."loyaltyValue")::float AS discount, SUM(o."taxAmount")::float AS tax,
                 SUM(o."amountRefunded")::float AS refunds, SUM(o."total" - o."amountRefunded")::float AS net
          FROM "retail_orders" o WHERE ${inRange} GROUP BY 1 ORDER BY 1`;
        const out = rows.map((r) => ({ period: periodLabel(r.p, g), orders: Number(r.orders), gross: r2(r.gross), discount: r2(r.discount), tax: r2(r.tax), refunds: r2(r.refunds), net: r2(r.net), avg: Number(r.orders) ? r2(r.net / Number(r.orders)) : 0 }));
        return { title: `Sales by ${g}`, columns: [text('period', 'Period'), numc('orders', 'Orders'), money('gross', 'Gross sales'), money('discount', 'Discounts'), money('tax', 'GST'), money('refunds', 'Refunds'), money('net', 'Net sales'), money('avg', 'Avg order')], rows: out, totals: sum(out, ['orders', 'gross', 'discount', 'tax', 'refunds', 'net']), chart: out.map((r) => ({ label: r.period, value: r.net })) };
      }
      case 'products':
      case 'categories': {
        const byCat = kind === 'categories';
        const rows = await this.prisma.$queryRaw<{ name: string; sku: string | null; qty: number; returned: number; revenue: number; cost: number }[]>`
          SELECT ${byCat ? Prisma.sql`COALESCE(c."name", 'Uncategorised')` : Prisma.sql`i."productName" || COALESCE(' (' || i."variantName" || ')', '')`} AS name,
                 ${byCat ? Prisma.sql`NULL` : Prisma.sql`MAX(i."sku")`} AS sku,
                 SUM(i."quantity")::float AS qty, SUM(i."returnedQty")::float AS returned, SUM(i."lineTotal" * (1 - i."returnedQty" / NULLIF(i."quantity", 0)))::float AS revenue,
                 SUM((i."quantity" - i."returnedQty") * i."unitCost")::float AS cost
          FROM "retail_order_items" i JOIN "retail_orders" o ON o."id" = i."orderId"
          LEFT JOIN "retail_variants" v ON v."id" = i."variantId" LEFT JOIN "retail_products" p ON p."id" = v."productId" LEFT JOIN "retail_categories" c ON c."id" = p."categoryId"
          WHERE ${inRange} GROUP BY 1 ORDER BY revenue DESC NULLS LAST LIMIT 500`;
        const out = rows.map((r) => ({ name: r.name, sku: r.sku, qty: r3(r.qty), returned: r3(r.returned), revenue: r2(r.revenue ?? 0), cost: r2(r.cost ?? 0), margin: r2((r.revenue ?? 0) - (r.cost ?? 0)), marginPct: r.revenue ? r2((((r.revenue ?? 0) - (r.cost ?? 0)) / r.revenue) * 100) : 0 }));
        return {
          title: byCat ? 'Category performance' : 'Product performance',
          columns: [text('name', byCat ? 'Category' : 'Product'), ...(byCat ? [] : [text('sku', 'SKU')]), numc('qty', 'Units sold'), numc('returned', 'Returned'), money('revenue', 'Revenue'), money('cost', 'Cost'), money('margin', 'Margin'), { key: 'marginPct', label: 'Margin %', kind: 'pct' as const }],
          rows: out, totals: sum(out, ['qty', 'returned', 'revenue', 'cost', 'margin']), chart: out.slice(0, 12).map((r) => ({ label: r.name, value: r.revenue })),
        };
      }
      case 'branches': {
        const rows = await this.prisma.$queryRaw<{ name: string; orders: bigint; net: number; pos: bigint }[]>`
          SELECT l."name", COUNT(*) AS orders, SUM(o."total" - o."amountRefunded")::float AS net, COUNT(*) FILTER (WHERE o."channel" = 'STORE') AS pos
          FROM "retail_orders" o JOIN "retail_locations" l ON l."id" = o."locationId" WHERE ${inRange} GROUP BY l."name" ORDER BY net DESC`;
        const out = rows.map((r) => ({ name: r.name, orders: Number(r.orders), pos: Number(r.pos), online: Number(r.orders) - Number(r.pos), net: r2(r.net), avg: Number(r.orders) ? r2(r.net / Number(r.orders)) : 0 }));
        return { title: 'Branch performance', columns: [text('name', 'Store / warehouse'), numc('orders', 'Orders'), numc('pos', 'Counter sales'), numc('online', 'Other channels'), money('net', 'Net sales'), money('avg', 'Avg order')], rows: out, totals: sum(out, ['orders', 'pos', 'online', 'net']), chart: out.map((r) => ({ label: r.name, value: r.net })) };
      }
      case 'channels': {
        const out = (await this.channelMix(businessId, scope, range, q.locationId)).map((c) => ({ channel: c.label, orders: c.orders, sales: c.sales, avg: c.orders ? r2(c.sales / c.orders) : 0 }));
        const total = out.reduce((a, r) => a + r.sales, 0);
        const rows = out.map((r) => ({ ...r, share: total ? r2((r.sales / total) * 100) : 0 }));
        return { title: 'Channel-wise sales', columns: [text('channel', 'Channel'), numc('orders', 'Orders'), money('sales', 'Net sales'), money('avg', 'Avg order'), { key: 'share', label: 'Share', kind: 'pct' }], rows, totals: sum(rows, ['orders', 'sales']), chart: rows.map((r) => ({ label: r.channel, value: r.sales })) };
      }
      case 'whatsapp': {
        const rows = await this.prisma.$queryRaw<{ d: Date; chats: bigint; inbound: bigint; outbound: bigint }[]>`
          SELECT date_trunc('day', m."createdAt" + interval '330 minutes') AS d, COUNT(DISTINCT m."conversationId") AS chats,
                 COUNT(*) FILTER (WHERE m."direction" = 'IN') AS inbound, COUNT(*) FILTER (WHERE m."direction" = 'OUT') AS outbound
          FROM "retail_wa_messages" m WHERE m."businessId" = ${businessId}::uuid AND m."createdAt" >= ${range.from} AND m."createdAt" < ${range.to} GROUP BY 1`;
        const orders = await this.prisma.$queryRaw<{ d: Date; orders: bigint; net: number }[]>`
          SELECT date_trunc('day', o."confirmedAt" + interval '330 minutes') AS d, COUNT(*) AS orders, SUM(o."total" - o."amountRefunded")::float AS net
          FROM "retail_orders" o WHERE ${inRange} AND o."channel" = 'WHATSAPP' GROUP BY 1`;
        const days = new Map<string, { date: string; chats: number; inbound: number; outbound: number; orders: number; sales: number }>();
        const get = (d: Date) => days.get(isoDay(d)) ?? days.set(isoDay(d), { date: isoDay(d), chats: 0, inbound: 0, outbound: 0, orders: 0, sales: 0 }).get(isoDay(d))!;
        for (const r of rows) Object.assign(get(r.d), { chats: Number(r.chats), inbound: Number(r.inbound), outbound: Number(r.outbound) });
        for (const r of orders) Object.assign(get(r.d), { orders: Number(r.orders), sales: r2(r.net) });
        const out = [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map((r) => ({ ...r, conversion: r.chats ? r2((r.orders / r.chats) * 100) : 0 }));
        return { title: 'WhatsApp orders', columns: [{ key: 'date', label: 'Date', kind: 'date' }, numc('chats', 'Active chats'), numc('inbound', 'Messages in'), numc('outbound', 'Messages out'), numc('orders', 'Orders'), money('sales', 'Sales'), { key: 'conversion', label: 'Chat → order', kind: 'pct' }], rows: out, totals: sum(out, ['inbound', 'outbound', 'orders', 'sales']), chart: out.map((r) => ({ label: r.date.slice(5), value: r.sales })) };
      }
      case 'inventory': {
        const rows = await this.prisma.$queryRaw<{ location: string; category: string; units: number; cost: number; retail: number; skus: bigint }[]>`
          SELECT l."name" AS location, COALESCE(c."name", 'Uncategorised') AS category, SUM(s."onHand")::float AS units, SUM(s."onHand" * v."purchasePrice")::float AS cost,
                 SUM(s."onHand" * v."sellingPrice")::float AS retail, COUNT(*) FILTER (WHERE s."onHand" > 0) AS skus
          FROM "retail_stock" s JOIN "retail_variants" v ON v."id" = s."variantId" JOIN "retail_products" p ON p."id" = v."productId"
          LEFT JOIN "retail_categories" c ON c."id" = p."categoryId" JOIN "retail_locations" l ON l."id" = s."locationId"
          WHERE s."businessId" = ${businessId}::uuid ${this.locSql(scope, q.locationId, 's')} GROUP BY 1, 2 HAVING SUM(s."onHand") > 0 ORDER BY cost DESC`;
        const out = rows.map((r) => ({ location: r.location, category: r.category, skus: Number(r.skus), units: r3(r.units), cost: r2(r.cost), retail: r2(r.retail), potential: r2(r.retail - r.cost) }));
        return { title: 'Inventory valuation', columns: [text('location', 'Location'), text('category', 'Category'), numc('skus', 'SKUs'), numc('units', 'Units'), money('cost', 'At cost'), money('retail', 'At selling price'), money('potential', 'Potential margin')], rows: out, totals: sum(out, ['skus', 'units', 'cost', 'retail', 'potential']), chart: null };
      }
      case 'low-stock': {
        const rows = await this.prisma.$queryRaw<{ product: string; variant: string; sku: string; location: string; available: number; reorder: number; cost: number }[]>`
          SELECT p."name" AS product, v."name" AS variant, v."sku", l."name" AS location, (COALESCE(s."onHand", 0) - COALESCE(s."reserved", 0))::float AS available, v."reorderLevel"::float AS reorder, v."purchasePrice"::float AS cost
          FROM "retail_variants" v JOIN "retail_products" p ON p."id" = v."productId" AND p."status" = 'ACTIVE'
          CROSS JOIN "retail_locations" l
          LEFT JOIN "retail_stock" s ON s."variantId" = v."id" AND s."locationId" = l."id"
          WHERE v."businessId" = ${businessId}::uuid AND l."businessId" = ${businessId}::uuid AND l."active" = true AND v."active" = true
            AND COALESCE(s."onHand", 0) - COALESCE(s."reserved", 0) <= v."reorderLevel" AND (v."reorderLevel" > 0 OR s."id" IS NOT NULL) ${this.locIdSql(scope, q.locationId)}
          ORDER BY available ASC, p."name" LIMIT 1000`;
        const out = rows.map((r) => ({ product: r.product, variant: r.variant === 'Default' ? '' : r.variant, sku: r.sku, location: r.location, available: r3(r.available), reorder: r3(r.reorder), suggest: r3(Math.max(0, r.reorder * 2 - r.available)), cost: r2(Math.max(0, r.reorder * 2 - r.available) * r.cost) }));
        return { title: 'Low & out of stock', columns: [text('product', 'Product'), text('variant', 'Variant'), text('sku', 'SKU'), text('location', 'Location'), numc('available', 'Available'), numc('reorder', 'Reorder level'), numc('suggest', 'Suggested order'), money('cost', 'Order cost')], rows: out, totals: sum(out, ['suggest', 'cost']), chart: null };
      }
      case 'purchases': {
        const rows = await this.prisma.$queryRaw<{ supplier: string; bills: bigint; value: number; tax: number; paid: number }[]>`
          SELECT s."name" AS supplier, COUNT(*) AS bills, SUM(g."total")::float AS value, SUM(g."taxAmount")::float AS tax, SUM(g."amountPaid")::float AS paid
          FROM "retail_goods_receipts" g JOIN "retail_suppliers" s ON s."id" = g."supplierId"
          WHERE g."businessId" = ${businessId}::uuid AND g."receivedAt" >= ${range.from} AND g."receivedAt" < ${range.to} GROUP BY 1 ORDER BY value DESC`;
        const out = rows.map((r) => ({ supplier: r.supplier, bills: Number(r.bills), value: r2(r.value), tax: r2(r.tax), paid: r2(r.paid), balance: r2(r.value - r.paid) }));
        return { title: 'Purchase history', columns: [text('supplier', 'Supplier'), numc('bills', 'Goods receipts'), money('value', 'Purchases'), money('tax', 'Input GST'), money('paid', 'Paid'), money('balance', 'Balance')], rows: out, totals: sum(out, ['bills', 'value', 'tax', 'paid', 'balance']), chart: out.slice(0, 10).map((r) => ({ label: r.supplier, value: r.value })) };
      }
      case 'customers': {
        const rows = await this.prisma.$queryRaw<{ name: string; phone: string | null; segment: string | null; orders: bigint; net: number; last: Date }[]>`
          SELECT c."name", c."phone", rc."segment", COUNT(*) AS orders, SUM(o."total" - o."amountRefunded")::float AS net, MAX(o."confirmedAt") AS last
          FROM "retail_orders" o JOIN "customers" c ON c."id" = o."customerId" LEFT JOIN "retail_customers" rc ON rc."customerId" = c."id"
          WHERE ${inRange} GROUP BY c."id", c."name", c."phone", rc."segment" ORDER BY net DESC LIMIT 500`;
        const out = rows.map((r) => ({ name: r.name, phone: r.phone, segment: r.segment ?? '—', orders: Number(r.orders), net: r2(r.net), avg: Number(r.orders) ? r2(r.net / Number(r.orders)) : 0, last: isoDay(r.last) }));
        return { title: 'Customer purchases', columns: [text('name', 'Customer'), text('phone', 'Phone'), text('segment', 'Segment'), numc('orders', 'Orders'), money('net', 'Spent'), money('avg', 'Avg order'), { key: 'last', label: 'Last order', kind: 'date' }], rows: out, totals: sum(out, ['orders', 'net']), chart: out.slice(0, 10).map((r) => ({ label: r.name, value: r.net })) };
      }
      case 'returns': {
        const rows = await this.prisma.$queryRaw<{ reason: string; returns: bigint; items: number; refund: number }[]>`
          SELECT t."reason", COUNT(*) AS returns, SUM(t.items)::float AS items, SUM(t."refundAmount")::float AS refund FROM (
            SELECT r."reason", r."refundAmount", (SELECT SUM(ri."quantity") FROM "retail_return_items" ri WHERE ri."returnId" = r."id") AS items
            FROM "retail_returns" r WHERE r."businessId" = ${businessId}::uuid AND r."createdAt" >= ${range.from} AND r."createdAt" < ${range.to}
          ) t GROUP BY t."reason" ORDER BY returns DESC`;
        const out = rows.map((r) => ({ reason: r.reason, returns: Number(r.returns), items: r3(r.items), refund: r2(r.refund ?? 0) }));
        return { title: 'Returns & refunds', columns: [text('reason', 'Reason'), numc('returns', 'Returns'), numc('items', 'Units'), money('refund', 'Refunded')], rows: out, totals: sum(out, ['returns', 'items', 'refund']), chart: out.map((r) => ({ label: r.reason, value: r.returns })) };
      }
      case 'pnl': {
        const months: Report['rows'] = [];
        const end = range.toDay;
        const start = range.fromDay;
        let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
        while (d <= end && months.length < 36) {
          const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
          const s = await this.sales(businessId, scope, istDayStart(d), istDayStart(next), q.locationId);
          const exp = await this.prisma.expense.aggregate({ where: { businessId, date: { gte: d, lt: next }, category: { notIn: MIRRORED } }, _sum: { amount: true } });
          const revenue = r2(s.net - s.tax);
          const gp = r2(revenue - s.cogs);
          const opex = exp._sum.amount ?? 0;
          months.push({ month: d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' }), revenue, cogs: s.cogs, grossProfit: gp, expenses: opex, netProfit: r2(gp - opex) });
          d = next;
        }
        return { title: 'Profit & loss', columns: [text('month', 'Month'), money('revenue', 'Revenue (ex GST)'), money('cogs', 'Cost of goods'), money('grossProfit', 'Gross profit'), money('expenses', 'Operating expenses'), money('netProfit', 'Net profit')], rows: months, totals: sum(months, ['revenue', 'cogs', 'grossProfit', 'expenses', 'netProfit']), chart: months.map((m) => ({ label: String(m.month), value: Number(m.netProfit) })) };
      }
    }
  }

  toCsv(r: Report): string {
    const lines = [r.columns.map((c) => csvCell(c.label)).join(',')];
    for (const row of r.rows) lines.push(r.columns.map((c) => csvCell(row[c.key])).join(','));
    if (r.totals) lines.push(r.columns.map((c, i) => csvCell(i === 0 ? 'Total' : r.totals![c.key] ?? '')).join(','));
    return lines.join('\r\n');
  }

  async settingsSnapshot(tenant: TenantContext) {
    return loadSettings(this.prisma, tenant.businessId);
  }
}

const STATUS_SET: Record<string, true> = {
  DRAFT: true, PENDING_CONFIRMATION: true, CONFIRMED: true, PROCESSING: true, PACKED: true, READY_FOR_PICKUP: true, OUT_FOR_DELIVERY: true,
  DELIVERED: true, COMPLETED: true, CANCELLED: true, RETURNED: true,
};

function periodLabel(d: Date, g: string) {
  if (g === 'year') return String(d.getUTCFullYear());
  if (g === 'month') return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  if (g === 'week') return `Week of ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
  return isoDay(d);
}
