/**
 * Shared sales plumbing for orders, POS, deliveries and returns: building
 * priced lines from the catalogue, promotions & coupons, loyalty, customer
 * matching, the stock policy, and the Finance mirror (invoice + payments).
 */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma, RetailChannel, RetailOrder, RetailOrderItem, RetailOrderStatus, RetailPayMethod, RetailProduct, RetailVariant } from '@prisma/client';
import { TenantContext } from '../common/types';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { CHANNEL_LABEL, METHOD_LABEL, NO_MATCH, RetailSettings, displayPhone, num, r2, r3, waPhone } from './retail-common';
import { PriceLine, Priced, deliveryChargeFor, eligibleValue, priceOrder, promoAmount } from './pricing';
import { add, deduct, drawBatches, putBatch, release, reserve, returnSerials, sellSerials } from './stock';

type Tx = Prisma.TransactionClient;

export const FRACTIONAL_UNITS = new Set(['kg', 'g', 'l', 'ml', 'm']);
export const OPEN_STATUSES: RetailOrderStatus[] = ['DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'];
export const SOLD_STATUSES: RetailOrderStatus[] = ['CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];
/** Orders that count as sales (revenue): confirmed onwards, not cancelled. Returned orders count, net of refunds. */
export const REVENUE_STATUSES: RetailOrderStatus[] = [...SOLD_STATUSES, 'RETURNED'];

export const RANK: Record<RetailOrderStatus, number> = {
  DRAFT: 0, PENDING_CONFIRMATION: 1, CONFIRMED: 2, PROCESSING: 3, PACKED: 4, READY_FOR_PICKUP: 5, OUT_FOR_DELIVERY: 5,
  DELIVERED: 6, COMPLETED: 7, CANCELLED: -1, RETURNED: 8,
};

export const NEXT: Record<RetailOrderStatus, RetailOrderStatus[]> = {
  DRAFT: ['PENDING_CONFIRMATION', 'CONFIRMED', 'CANCELLED'],
  PENDING_CONFIRMATION: ['CONFIRMED', 'DRAFT', 'CANCELLED'],
  CONFIRMED: ['PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED'],
  PROCESSING: ['PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  PACKED: ['READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED'],
  READY_FOR_PICKUP: ['COMPLETED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'PACKED', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  RETURNED: [],
};

export type VariantRow = RetailVariant & { product: RetailProduct };

// ── Lines & pricing ───────────────────────────────────────────────────────────
export interface ItemInput {
  variantId: string;
  quantity: number;
  unitPrice?: number;
  discount?: number;
  serials?: string[];
  batchNo?: string;
}

export interface BuiltLine {
  input: ItemInput;
  variant: VariantRow;
  price: PriceLine;
}

export async function loadLines(tx: Tx, businessId: string, items: ItemInput[]): Promise<BuiltLine[]> {
  const variants = await tx.retailVariant.findMany({ where: { businessId, id: { in: [...new Set(items.map((i) => i.variantId))] } }, include: { product: true } });
  const byId = new Map(variants.map((v) => [v.id, v]));
  return items.map((input, idx) => {
    const v = byId.get(input.variantId);
    if (!v) throw new BadRequestException('Product variant does not belong to this business');
    if (!v.active || v.product.status !== 'ACTIVE') throw new BadRequestException(`${v.product.name} is not on sale (inactive or archived)`);
    const qty = r3(input.quantity);
    if (!FRACTIONAL_UNITS.has(v.product.unit) && Math.round(qty) !== qty) throw new BadRequestException(`${v.product.name} is sold in whole ${v.product.unit}`);
    if (v.product.trackSerials && Math.round(qty) !== qty) throw new BadRequestException(`${v.product.name} is serial-numbered: whole units only`);
    const unitPrice = r2(input.unitPrice ?? num(v.sellingPrice));
    const discount = r2(Math.min(input.discount ?? 0, unitPrice * qty));
    return {
      input: { ...input, quantity: qty },
      variant: v,
      price: { key: String(idx), unitPrice, quantity: qty, discount, taxRate: num(v.product.taxRate), taxInclusive: v.product.taxInclusive, categoryId: v.product.categoryId, productId: v.productId },
    };
  });
}

export interface CustomerInfo {
  id: string;
  name: string;
  phone: string | null;
  segment: string;
  loyaltyPoints: number;
  storeCredit: number;
  discountPct: number;
}

export async function customerInfo(tx: Tx, businessId: string, customerId: string | null | undefined): Promise<CustomerInfo | null> {
  if (!customerId) return null;
  const c = await tx.customer.findFirst({ where: { id: customerId, businessId }, include: { retailProfile: true } });
  if (!c) throw new BadRequestException('Customer does not belong to this business');
  return {
    id: c.id, name: c.name, phone: c.phone,
    segment: c.retailProfile?.segment ?? 'Regular',
    loyaltyPoints: c.retailProfile?.loyaltyPoints ?? 0,
    storeCredit: num(c.retailProfile?.storeCredit),
    discountPct: num(c.retailProfile?.discountPct),
  };
}

export interface PricingInput {
  channel: RetailChannel;
  fulfilment: 'IN_STORE' | 'PICKUP' | 'DELIVERY';
  discountPct?: number;
  discountAmount?: number;
  couponCode?: string | null;
  redeemPoints?: number;
  deliveryCharge?: number | null;
  /** Order being edited: its own promotion use and points do not count against limits. */
  orderId?: string;
  previouslyRedeemed?: number;
}

export interface PricingResult {
  priced: Priced;
  promotion: { id: string; name: string; code: string | null; amount: number } | null;
  couponError: string | null;
  manualDiscount: number;
  redeemPoints: number;
  loyaltyValue: number;
}

/** Prices a basket: manual discount, best promotion (or the coupon), loyalty points, delivery. */
export async function priceBasket(tx: Tx, businessId: string, settings: RetailSettings, lines: BuiltLine[], customer: CustomerInfo | null, p: PricingInput): Promise<PricingResult> {
  const priceLines = lines.map((l) => l.price);
  const preTax = eligibleValue(priceLines, 'ORDER', [], []);
  const gross = r2(priceLines.reduce((a, l) => a + Math.max(0, l.unitPrice * l.quantity - l.discount), 0));

  const pct = p.discountPct ?? (p.discountAmount == null ? customer?.discountPct ?? 0 : 0);
  const manualDiscount = r2(Math.min(preTax, p.discountAmount ?? (preTax * pct) / 100));

  // Promotion: the coupon if one was entered, else the best automatic offer.
  const now = new Date();
  const code = p.couponCode?.trim().toUpperCase() || null;
  const candidates = await tx.retailPromotion.findMany({
    where: {
      businessId, active: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        code ? { code } : { code: null },
      ],
    },
  });
  let couponError: string | null = code && !candidates.length ? 'Coupon not found or expired' : null;
  let best: PricingResult['promotion'] = null;
  for (const promo of candidates) {
    const channels = (promo.channels as string[]) ?? [];
    const segments = (promo.segments as string[]) ?? [];
    const why =
      channels.length && !channels.includes(p.channel) ? `Not valid on ${CHANNEL_LABEL[p.channel]} orders`
        : segments.length && !segments.includes(customer?.segment ?? '') ? `Only for ${segments.join(' / ')} customers`
          : gross < num(promo.minOrderValue) ? `Minimum order ${num(promo.minOrderValue)}`
            : null;
    if (why) {
      if (code) couponError = why;
      continue;
    }
    const used = (promo.usageLimit || promo.perCustomerLimit)
      ? await Promise.all([
          promo.usageLimit ? tx.retailOrder.count({ where: { businessId, promotionId: promo.id, status: { notIn: ['CANCELLED', 'DRAFT'] }, id: { not: p.orderId ?? NO_MATCH } } }) : 0,
          promo.perCustomerLimit && customer ? tx.retailOrder.count({ where: { businessId, promotionId: promo.id, customerId: customer.id, status: { notIn: ['CANCELLED', 'DRAFT'] }, id: { not: p.orderId ?? NO_MATCH } } }) : 0,
        ])
      : [0, 0];
    if (promo.usageLimit && used[0] >= promo.usageLimit) { if (code) couponError = 'This coupon has been fully used'; continue; }
    if (promo.perCustomerLimit && customer && used[1] >= promo.perCustomerLimit) { if (code) couponError = 'Already used by this customer'; continue; }
    if (promo.perCustomerLimit && !customer && code) { couponError = 'Add the customer to use this coupon'; continue; }
    const eligible = eligibleValue(priceLines, promo.scope, (promo.categoryIds as string[]) ?? [], (promo.productIds as string[]) ?? []);
    const amount = Math.min(promoAmount(promo.type, num(promo.value), eligible, promo.maxDiscount == null ? null : num(promo.maxDiscount)), r2(preTax - manualDiscount));
    if (amount <= 0) { if (code) couponError = 'No items in this order qualify'; continue; }
    if (!best || amount > best.amount) best = { id: promo.id, name: promo.name, code: promo.code, amount };
  }
  if (best) couponError = null;
  const orderDiscount = r2(manualDiscount + (best?.amount ?? 0));

  // Loyalty points.
  let redeemPoints = 0;
  let loyaltyValue = 0;
  if (p.redeemPoints && p.redeemPoints > 0) {
    if (!settings.loyalty.enabled) throw new BadRequestException('Loyalty points are turned off');
    if (!customer) throw new BadRequestException('Choose the customer to redeem points');
    const have = customer.loyaltyPoints + (p.previouslyRedeemed ?? 0);
    if (p.redeemPoints > have) throw new BadRequestException(`${customer.name} has ${have} points`);
    if (p.redeemPoints < settings.loyalty.minRedeem) throw new BadRequestException(`Redeem at least ${settings.loyalty.minRedeem} points`);
    const cap = ((preTax - orderDiscount) * settings.loyalty.maxRedeemPct) / 100;
    redeemPoints = Math.min(p.redeemPoints, Math.floor(cap / Math.max(0.01, settings.loyalty.pointValue)));
    loyaltyValue = r2(redeemPoints * settings.loyalty.pointValue);
  }

  const delivery = p.fulfilment === 'DELIVERY' ? p.deliveryCharge ?? deliveryChargeFor(settings.delivery, gross) : 0;
  const priced = priceOrder(priceLines, { orderDiscount, loyaltyValue, deliveryCharge: delivery });
  return { priced, promotion: best, couponError, manualDiscount, redeemPoints, loyaltyValue };
}

export function itemRows(businessId: string, orderId: string, lines: BuiltLine[], priced: Priced) {
  return lines.map((l, i) => {
    const p = priced.lines[i];
    return {
      businessId, orderId, variantId: l.variant.id,
      productName: l.variant.product.name, variantName: l.variant.name === 'Default' ? null : l.variant.name,
      sku: l.variant.sku, unit: l.variant.product.unit, quantity: l.price.quantity, unitPrice: l.price.unitPrice,
      taxInclusive: l.price.taxInclusive, discount: l.price.discount, taxRate: l.price.taxRate,
      taxableValue: p.taxableValue, taxAmount: p.taxAmount, lineTotal: p.lineTotal,
      unitCost: num(l.variant.purchasePrice), serials: (l.input.serials ?? []) as Prisma.InputJsonValue,
      batches: (l.input.batchNo ? [{ batchNo: l.input.batchNo, quantity: 0, expiryDate: null }] : []) as Prisma.InputJsonValue,
    };
  });
}

export function totalsData(r: PricingResult) {
  return {
    subtotal: r.priced.subtotal,
    itemDiscount: r.priced.itemDiscount,
    orderDiscount: r.priced.orderDiscount,
    promotionId: r.promotion?.id ?? null,
    couponCode: r.promotion?.code ?? null,
    loyaltyRedeemed: r.redeemPoints,
    loyaltyValue: r.loyaltyValue,
    taxAmount: r.priced.taxAmount,
    deliveryCharge: r.priced.deliveryCharge,
    roundOff: r.priced.roundOff,
    total: r.priced.total,
  };
}

// ── Customers ─────────────────────────────────────────────────────────────────
/** Existing customer by id, or found / created from a phone number (walk-ins without one stay anonymous). */
export async function resolveCustomer(tx: Tx, tenant: TenantContext, dto: { customerId?: string | null; customerPhone?: string; customerName?: string }, country = 'IN'): Promise<string | null> {
  if (dto.customerId) {
    const c = await tx.customer.findFirst({ where: { id: dto.customerId, businessId: tenant.businessId }, select: { id: true } });
    if (!c) throw new BadRequestException('Customer does not belong to this business');
    return c.id;
  }
  const wa = waPhone(dto.customerPhone, country);
  if (!wa) return null;
  const profile = await tx.retailCustomer.findFirst({ where: { businessId: tenant.businessId, waPhone: wa }, select: { customerId: true } });
  if (profile) return profile.customerId;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "customers" WHERE "businessId" = ${tenant.businessId}::uuid
      AND regexp_replace(coalesce("phone", ''), '\\D', '', 'g') LIKE ${`%${wa.slice(-10)}`}
    ORDER BY "createdAt" LIMIT 1`;
  if (rows.length) {
    await tx.retailCustomer.upsert({ where: { customerId: rows[0].id }, create: { businessId: tenant.businessId, customerId: rows[0].id, waPhone: wa }, update: {} });
    return rows[0].id;
  }
  const c = await tx.customer.create({ data: { businessId: tenant.businessId, name: dto.customerName?.trim() || displayPhone(wa), phone: displayPhone(wa) } });
  await tx.retailCustomer.create({ data: { businessId: tenant.businessId, customerId: c.id, waPhone: wa, segment: 'New' } });
  return c.id;
}

/** Finance needs a customer on every invoice: counter sales without one go to "Walk-in customer". */
export async function walkInCustomer(tx: Tx, businessId: string): Promise<string> {
  const existing = await tx.customer.findFirst({ where: { businessId, name: 'Walk-in customer', notes: { startsWith: 'Retail OS' } }, select: { id: true } });
  if (existing) return existing.id;
  const c = await tx.customer.create({ data: { businessId, name: 'Walk-in customer', notes: 'Retail OS: counter sales without a named customer' } });
  return c.id;
}

// ── Stock policy ──────────────────────────────────────────────────────────────
type OrderWithItems = RetailOrder & { items: RetailOrderItem[] };

async function productFlags(tx: Tx, variantIds: string[]) {
  const rows = await tx.retailVariant.findMany({ where: { id: { in: variantIds } }, select: { id: true, product: { select: { trackBatches: true, trackSerials: true } } } });
  return new Map(rows.map((r) => [r.id, r.product]));
}

/** Applies the business's stock policy for an order moving to `target`. Returns the new stock state. */
export async function applyStock(tx: Tx, order: OrderWithItems, target: RetailOrderStatus, s: RetailSettings, userId: string | null) {
  const rank = RANK[target];
  const deductAt = Math.min(RANK[s.stock.deductAt], 6);
  const reserveAt = Math.min(RANK[s.stock.reserveAt], deductAt);
  const key = (variantId: string) => ({ businessId: order.businessId, variantId, locationId: order.locationId });
  let state = order.stockState;

  if (rank >= deductAt && (state === 'NONE' || state === 'RESERVED')) {
    const flags = await productFlags(tx, order.items.map((i) => i.variantId));
    for (const it of order.items) {
      const qty = num(it.quantity);
      await deduct(tx, key(it.variantId), qty, state === 'RESERVED', { type: 'SALE', refType: 'ORDER', refId: order.id, refNumber: order.number, userId, unitCost: num(it.unitCost) });
      const f = flags.get(it.variantId);
      const data: Prisma.RetailOrderItemUpdateInput = {};
      if (f?.trackBatches) {
        const preferred = ((it.batches as { batchNo?: string }[]) ?? [])[0]?.batchNo ?? null;
        data.batches = (await drawBatches(tx, key(it.variantId), qty, preferred)) as unknown as Prisma.InputJsonValue;
      }
      if (f?.trackSerials) data.serials = await sellSerials(tx, key(it.variantId), qty, it.id, (it.serials as string[]) ?? []);
      if (Object.keys(data).length) await tx.retailOrderItem.update({ where: { id: it.id }, data });
    }
    state = 'DEDUCTED';
  } else if (rank >= reserveAt && state === 'NONE') {
    for (const it of order.items) await reserve(tx, key(it.variantId), num(it.quantity));
    state = 'RESERVED';
  }
  return state;
}

/** Undoes stock for a cancelled order (release a hold, or put sold goods back). */
export async function unwindStock(tx: Tx, order: OrderWithItems, s: RetailSettings, userId: string | null) {
  const key = (variantId: string) => ({ businessId: order.businessId, variantId, locationId: order.locationId });
  if (order.stockState === 'RESERVED') {
    for (const it of order.items) await release(tx, key(it.variantId), num(it.quantity));
    return 'NONE' as const;
  }
  if (order.stockState === 'DEDUCTED' && s.stock.restockOnCancel) {
    for (const it of order.items) {
      const qty = r3(num(it.quantity) - num(it.returnedQty));
      if (qty <= 0) continue;
      await add(tx, key(it.variantId), qty, { type: 'RETURN', refType: 'ORDER', refId: order.id, refNumber: order.number, note: 'Order cancelled', userId, unitCost: num(it.unitCost) });
      for (const b of ((it.batches as { batchNo: string; quantity: number }[]) ?? []).filter((b) => b.quantity > 0)) await putBatch(tx, key(it.variantId), b.batchNo, b.quantity);
      const serials = (it.serials as string[]) ?? [];
      if (serials.length) await returnSerials(tx, order.businessId, it.variantId, order.locationId, serials, true);
    }
    return 'RESTOCKED' as const;
  }
  return order.stockState;
}

/** Releases a hold before items are edited (the new items are reserved again). */
export async function releaseHold(tx: Tx, order: OrderWithItems) {
  if (order.stockState !== 'RESERVED') return;
  for (const it of order.items) await release(tx, { businessId: order.businessId, variantId: it.variantId, locationId: order.locationId }, num(it.quantity));
}

// ── Finance mirror ────────────────────────────────────────────────────────────
/** Raises the Finance invoice for an order (once), linking any advance payments. */
export async function ensureInvoice(tx: Tx, orderId: string, dueDays: number) {
  const o = await tx.retailOrder.findUniqueOrThrow({ where: { id: orderId }, include: { items: true, payments: true } });
  if (o.invoiceId) return o.invoiceId;
  const customerId = o.customerId ?? (await walkInCustomer(tx, o.businessId));
  const total = Math.round(num(o.total));
  const taxAmount = Math.round(num(o.taxAmount));
  const paid = Math.min(total, Math.round(num(o.amountPaid) - num(o.amountRefunded)));
  const issue = new Date();
  const items = o.items.map((i) => ({
    description: `${i.productName}${i.variantName ? ` (${i.variantName})` : ''} · ${i.sku}`,
    quantity: num(i.quantity),
    rate: r2(num(i.taxableValue) / Math.max(0.001, num(i.quantity))),
  }));
  if (num(o.deliveryCharge) > 0) items.push({ description: 'Delivery charge', quantity: 1, rate: num(o.deliveryCharge) });
  if (num(o.roundOff) !== 0) items.push({ description: 'Round off', quantity: 1, rate: num(o.roundOff) });
  const inv = await tx.invoice.create({
    data: {
      businessId: o.businessId,
      number: await nextInvoiceNumber(tx, o.businessId),
      customerId,
      issueDate: issue,
      dueDate: dueDays > 0 ? new Date(issue.getTime() + dueDays * 86_400_000) : issue,
      status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT',
      category: 'RETAIL',
      items: items as unknown as Prisma.InputJsonValue,
      subtotal: total - taxAmount,
      taxRate: total - taxAmount > 0 ? Math.round((taxAmount / (total - taxAmount)) * 10000) / 100 : 0,
      taxAmount,
      total,
      amountPaid: Math.max(0, paid),
      notes: `${CHANNEL_LABEL[o.channel]} order ${o.number}`,
    },
  });
  await tx.retailOrder.update({ where: { id: o.id }, data: { invoiceId: inv.id } });
  const fin = o.payments.map((p) => p.financePaymentId).filter((x): x is string => !!x);
  if (fin.length) await tx.payment.updateMany({ where: { id: { in: fin } }, data: { invoiceId: inv.id, customerId } });
  return inv.id;
}

export function paymentStatus(total: number, paid: number, refunded: number) {
  if (refunded > 0) return refunded >= paid - 0.005 && paid > 0 ? ('REFUNDED' as const) : ('PARTIALLY_REFUNDED' as const);
  return paid >= total - 0.005 && total > 0 ? ('PAID' as const) : paid > 0 ? ('PARTIAL' as const) : total === 0 ? ('PAID' as const) : ('UNPAID' as const);
}

/** Records a payment on an order (and in Finance). Store credit is drawn from the customer's balance. */
export async function recordPayment(tx: Tx, orderId: string, p: { method: RetailPayMethod; amount: number; reference?: string | null }, userId: string | null, registerId: string | null) {
  const o = await tx.retailOrder.findUniqueOrThrow({ where: { id: orderId } });
  if (o.status === 'CANCELLED') throw new ConflictException('This order is cancelled');
  const amount = r2(p.amount);
  const due = r2(num(o.total) - num(o.amountPaid));
  if (amount > due + 0.005) throw new BadRequestException(`Only ${due} is due on this order`);
  if (p.method === 'STORE_CREDIT') {
    if (!o.customerId) throw new BadRequestException('Store credit needs a customer');
    const res = await tx.retailCustomer.updateMany({ where: { customerId: o.customerId, storeCredit: { gte: amount } }, data: { storeCredit: { decrement: amount } } });
    if (!res.count) throw new BadRequestException('Not enough store credit');
  }
  const customerId = o.customerId ?? (await walkInCustomer(tx, o.businessId));
  const fin = await tx.payment.create({
    data: {
      businessId: o.businessId, invoiceId: o.invoiceId, customerId, amount: Math.round(amount), date: new Date(),
      method: METHOD_LABEL[p.method], reference: p.reference ?? null, note: `Order ${o.number}`, createdByUserId: userId,
    },
  });
  const pay = await tx.retailOrderPayment.create({
    data: { businessId: o.businessId, orderId, method: p.method, amount, reference: p.reference ?? null, registerId, financePaymentId: fin.id, receivedByUserId: userId },
  });
  const paid = r2(num(o.amountPaid) + amount);
  await tx.retailOrder.update({ where: { id: orderId }, data: { amountPaid: paid, paymentStatus: paymentStatus(num(o.total), paid, num(o.amountRefunded)) } });
  if (o.invoiceId) await syncInvoicePaid(tx, o.invoiceId, paid - num(o.amountRefunded));
  return pay;
}

export async function syncInvoicePaid(tx: Tx, invoiceId: string, netPaid: number) {
  const inv = await tx.invoice.findUnique({ where: { id: invoiceId }, select: { total: true, status: true } });
  if (!inv || inv.status === 'VOID') return;
  const paid = Math.max(0, Math.min(inv.total, Math.round(netPaid)));
  await tx.invoice.update({ where: { id: invoiceId }, data: { amountPaid: paid, status: paid >= inv.total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT' } });
}

// ── Loyalty & customer stats ──────────────────────────────────────────────────
export async function redeemPoints(tx: Tx, businessId: string, customerId: string, points: number, orderId: string, userId: string | null) {
  if (points <= 0) return;
  const res = await tx.retailCustomer.updateMany({ where: { customerId, loyaltyPoints: { gte: points } }, data: { loyaltyPoints: { decrement: points } } });
  if (!res.count) throw new BadRequestException('Not enough loyalty points');
  await tx.retailLoyaltyEntry.create({ data: { businessId, customerId, points: -points, reason: 'REDEEM', orderId, userId } });
}

export async function refundPoints(tx: Tx, businessId: string, customerId: string, points: number, orderId: string, userId: string | null, note = 'Order cancelled') {
  if (points <= 0) return;
  await tx.retailCustomer.upsert({ where: { customerId }, create: { businessId, customerId, loyaltyPoints: points }, update: { loyaltyPoints: { increment: points } } });
  await tx.retailLoyaltyEntry.create({ data: { businessId, customerId, points, reason: 'REVERSAL', orderId, userId, note } });
}

/** On completion: loyalty points earned and the customer's lifetime stats. */
export async function completeSale(tx: Tx, order: RetailOrder, s: RetailSettings, userId: string | null) {
  if (!order.customerId || order.completedAt) return 0;
  const value = r2(num(order.total) - num(order.deliveryCharge));
  const points = s.loyalty.enabled ? Math.floor((value / 100) * s.loyalty.pointsPer100) : 0;
  await tx.retailCustomer.upsert({
    where: { customerId: order.customerId },
    create: { businessId: order.businessId, customerId: order.customerId, loyaltyPoints: points, totalSpent: num(order.total), ordersCount: 1, lastOrderAt: new Date() },
    update: { loyaltyPoints: { increment: points }, totalSpent: { increment: num(order.total) }, ordersCount: { increment: 1 }, lastOrderAt: new Date() },
  });
  if (points > 0) await tx.retailLoyaltyEntry.create({ data: { businessId: order.businessId, customerId: order.customerId, points, reason: 'EARN', orderId: order.id, userId } });
  return points;
}

/** Recounts a promotion's uses (confirmed, not cancelled). */
export async function recountPromotion(tx: Tx, promotionId: string | null) {
  if (!promotionId) return;
  const n = await tx.retailOrder.count({ where: { promotionId, status: { notIn: ['CANCELLED', 'DRAFT'] } } });
  await tx.retailPromotion.update({ where: { id: promotionId }, data: { usedCount: n } }).catch(() => undefined);
}

export async function defaultLocation(tx: Tx, businessId: string, allowed: string[] | null): Promise<string> {
  const loc = await tx.retailLocation.findFirst({
    where: { businessId, active: true, ...(allowed ? { id: { in: allowed.length ? allowed : [NO_MATCH] } } : {}) },
    orderBy: [{ isDefault: 'desc' }, { type: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  if (!loc) throw new NotFoundException('Add a store first (Retail Settings → Stores & warehouses)');
  return loc.id;
}

export async function assertLocation(tx: Tx, businessId: string, locationId: string, allowed: string[] | null) {
  const loc = await tx.retailLocation.findFirst({ where: { id: locationId, businessId }, select: { id: true, active: true } });
  if (!loc) throw new BadRequestException('Store / warehouse does not belong to this business');
  if (!loc.active) throw new BadRequestException('This store / warehouse is inactive');
  if (allowed && !allowed.includes(locationId)) throw new BadRequestException('You can only work with your own branch');
}
