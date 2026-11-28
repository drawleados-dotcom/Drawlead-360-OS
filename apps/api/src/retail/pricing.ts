/**
 * Order pricing (pure functions). Lines are priced as entered: tax-inclusive
 * (Indian MRP style) or tax-exclusive. Order-level reductions (manual discount,
 * promotion / coupon, loyalty points) are spread over the lines in proportion
 * to their value BEFORE tax, so GST is charged on what the customer actually
 * pays. Delivery charges are untaxed. The bill is rounded to the rupee.
 */
import { r2 } from './retail-common';

export interface PriceLine {
  key: string;
  unitPrice: number;
  quantity: number;
  /** Discount on the whole line, on the same basis as unitPrice. */
  discount: number;
  taxRate: number;
  taxInclusive: boolean;
  categoryId?: string | null;
  productId?: string | null;
}

export interface PricedLine {
  key: string;
  gross: number;
  share: number;
  taxableValue: number;
  taxAmount: number;
  lineTotal: number;
}

export interface Priced {
  lines: PricedLine[];
  /** Σ unitPrice × qty − line discounts (as priced). */
  subtotal: number;
  itemDiscount: number;
  orderDiscount: number;
  loyaltyValue: number;
  taxableValue: number;
  taxAmount: number;
  deliveryCharge: number;
  roundOff: number;
  total: number;
  /** GST by rate: { "18": { taxable, tax } } */
  taxBreakup: Record<string, { taxable: number; tax: number }>;
}

/** Splits `amount` over weights, the last line taking the rounding remainder. */
function spread(amount: number, weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  if (amount <= 0 || total <= 0) return weights.map(() => 0);
  let left = r2(amount);
  return weights.map((w, i) => {
    if (i === weights.length - 1) return r2(left);
    const part = r2((amount * w) / total);
    left = r2(left - part);
    return part;
  });
}

export function priceOrder(lines: PriceLine[], opts: { orderDiscount?: number; loyaltyValue?: number; deliveryCharge?: number }): Priced {
  const gross = lines.map((l) => r2(Math.max(0, l.unitPrice * l.quantity - l.discount)));
  const subtotal = r2(gross.reduce((a, b) => a + b, 0));
  // Value before tax, used to spread order-level reductions fairly between tax rates.
  const preTax = lines.map((l, i) => (l.taxInclusive ? gross[i] / (1 + l.taxRate / 100) : gross[i]));
  const preTaxTotal = preTax.reduce((a, b) => a + b, 0);
  const orderDiscount = r2(Math.min(Math.max(0, opts.orderDiscount ?? 0), preTaxTotal));
  const loyaltyValue = r2(Math.min(Math.max(0, opts.loyaltyValue ?? 0), Math.max(0, preTaxTotal - orderDiscount)));
  const cuts = spread(orderDiscount + loyaltyValue, preTax);

  const breakup: Priced['taxBreakup'] = {};
  const priced = lines.map((l, i) => {
    const taxable = r2(Math.max(0, preTax[i] - cuts[i]));
    const tax = r2((taxable * l.taxRate) / 100);
    const k = String(l.taxRate);
    breakup[k] = { taxable: r2((breakup[k]?.taxable ?? 0) + taxable), tax: r2((breakup[k]?.tax ?? 0) + tax) };
    return { key: l.key, gross: gross[i], share: cuts[i], taxableValue: taxable, taxAmount: tax, lineTotal: r2(taxable + tax) };
  });
  const taxableValue = r2(priced.reduce((a, p) => a + p.taxableValue, 0));
  const taxAmount = r2(priced.reduce((a, p) => a + p.taxAmount, 0));
  const deliveryCharge = r2(Math.max(0, opts.deliveryCharge ?? 0));
  const exact = r2(taxableValue + taxAmount + deliveryCharge);
  const total = Math.round(exact);
  return {
    lines: priced,
    subtotal,
    itemDiscount: r2(lines.reduce((a, l) => a + l.discount, 0)),
    orderDiscount,
    loyaltyValue,
    taxableValue,
    taxAmount,
    deliveryCharge,
    roundOff: r2(total - exact),
    total,
    taxBreakup: breakup,
  };
}

/** Pre-tax value of the lines a promotion applies to. */
export function eligibleValue(lines: PriceLine[], scope: 'ORDER' | 'CATEGORY' | 'PRODUCT', categoryIds: string[], productIds: string[]): number {
  return r2(
    lines
      .filter((l) => scope === 'ORDER' || (scope === 'CATEGORY' ? !!l.categoryId && categoryIds.includes(l.categoryId) : !!l.productId && productIds.includes(l.productId)))
      .reduce((a, l) => {
        const g = Math.max(0, l.unitPrice * l.quantity - l.discount);
        return a + (l.taxInclusive ? g / (1 + l.taxRate / 100) : g);
      }, 0),
  );
}

export function promoAmount(type: 'PERCENT' | 'FLAT', value: number, eligible: number, maxDiscount: number | null): number {
  if (eligible <= 0) return 0;
  let d = type === 'PERCENT' ? (eligible * value) / 100 : value;
  if (maxDiscount != null && maxDiscount > 0) d = Math.min(d, maxDiscount);
  return r2(Math.min(d, eligible));
}

/** Delivery charge from settings (free above a threshold). */
export function deliveryChargeFor(s: { charge: number; freeAbove: number }, itemsValue: number) {
  return s.freeAbove > 0 && itemsValue >= s.freeAbove ? 0 : s.charge;
}
