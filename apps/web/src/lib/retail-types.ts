// Retail OS shared types & labels (mirrors apps/api/src/retail).

export type Channel = 'STORE' | 'WHATSAPP' | 'WEBSITE' | 'INSTAGRAM' | 'FACEBOOK' | 'MARKETPLACE' | 'WHOLESALE';
export type OrderStatus =
  | 'DRAFT' | 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'PROCESSING' | 'PACKED' | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'COMPLETED' | 'CANCELLED' | 'RETURNED';
export type PayMethod = 'CASH' | 'CARD' | 'UPI' | 'BANK_TRANSFER' | 'WALLET' | 'STORE_CREDIT' | 'COD' | 'OTHER';
export type Fulfilment = 'IN_STORE' | 'PICKUP' | 'DELIVERY';
export type ProductType = 'GROCERY' | 'FASHION' | 'JEWELLERY' | 'ELECTRONICS' | 'FURNITURE' | 'BEAUTY' | 'PHARMACY' | 'GENERAL';

export const CHANNELS: Channel[] = ['STORE', 'WHATSAPP', 'WEBSITE', 'INSTAGRAM', 'FACEBOOK', 'MARKETPLACE', 'WHOLESALE'];
export const CHANNEL_LABEL: Record<Channel, string> = {
  STORE: 'Store', WHATSAPP: 'WhatsApp', WEBSITE: 'Website', INSTAGRAM: 'Instagram', FACEBOOK: 'Facebook', MARKETPLACE: 'Marketplace', WHOLESALE: 'Wholesale',
};
export const CHANNEL_TINT: Record<Channel, string> = {
  STORE: 'bg-slate-100 text-slate-700', WHATSAPP: 'bg-emerald-50 text-emerald-700', WEBSITE: 'bg-sky-50 text-sky-700', INSTAGRAM: 'bg-pink-50 text-pink-700',
  FACEBOOK: 'bg-blue-50 text-blue-700', MARKETPLACE: 'bg-amber-50 text-amber-700', WHOLESALE: 'bg-violet-50 text-violet-700',
};
export const STATUS_LABEL: Record<OrderStatus, string> = {
  DRAFT: 'Order draft', PENDING_CONFIRMATION: 'Pending confirmation', CONFIRMED: 'Confirmed', PROCESSING: 'Processing', PACKED: 'Packed',
  READY_FOR_PICKUP: 'Ready for pickup', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', COMPLETED: 'Completed', CANCELLED: 'Cancelled', RETURNED: 'Returned',
};
export const STATUS_TINT: Record<OrderStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600', PENDING_CONFIRMATION: 'bg-amber-50 text-amber-700', CONFIRMED: 'bg-sky-50 text-sky-700', PROCESSING: 'bg-indigo-50 text-indigo-700',
  PACKED: 'bg-violet-50 text-violet-700', READY_FOR_PICKUP: 'bg-teal-50 text-teal-700', OUT_FOR_DELIVERY: 'bg-blue-50 text-blue-700', DELIVERED: 'bg-emerald-50 text-emerald-700',
  COMPLETED: 'bg-emerald-100 text-emerald-800', CANCELLED: 'bg-red-50 text-red-600', RETURNED: 'bg-orange-50 text-orange-700',
};
export const BOARD_COLUMNS: OrderStatus[] = ['DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED', 'RETURNED'];
export const METHOD_LABEL: Record<PayMethod, string> = {
  CASH: 'Cash', CARD: 'Card', UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', WALLET: 'Wallet', STORE_CREDIT: 'Store credit', COD: 'Cash on delivery', OTHER: 'Other',
};
export const PRODUCT_TYPES: ProductType[] = ['GENERAL', 'FASHION', 'JEWELLERY', 'ELECTRONICS', 'FURNITURE', 'BEAUTY', 'GROCERY', 'PHARMACY'];
export const TYPE_LABEL: Record<ProductType, string> = {
  GENERAL: 'General merchandise', FASHION: 'Clothing & fashion', JEWELLERY: 'Jewellery', ELECTRONICS: 'Electronics', FURNITURE: 'Furniture', BEAUTY: 'Beauty & cosmetics', GROCERY: 'Grocery', PHARMACY: 'Pharmacy',
};
export const FRACTIONAL = new Set(['kg', 'g', 'l', 'ml', 'm']);

/** Product type a retail sub-industry most likely sells. */
export function typeForIndustry(key?: string | null): ProductType {
  const k = key ?? '';
  if (/jewel|diamond/.test(k)) return 'JEWELLERY';
  if (/clothing|uniform|tailor|fashion/.test(k)) return 'FASHION';
  if (/electronic|appliance|computer|home-theatre|ups|lighting|electrical|printing/.test(k)) return 'ELECTRONICS';
  if (/furniture|mattress|furnishing|carpet|curtain/.test(k)) return 'FURNITURE';
  if (/perfume|optical/.test(k)) return 'BEAUTY';
  return 'GENERAL';
}

export interface Location {
  id: string;
  code: string;
  name: string;
  type: 'STORE' | 'WAREHOUSE';
  isDefault: boolean;
  address: string | null;
  city: string | null;
  phone: string | null;
}

export interface RetailOptions {
  locations: Location[];
  allLocations: { id: string; name: string; type: string }[];
  categories: { id: string; name: string; parentId: string | null }[];
  brands: { id: string; name: string }[];
  branches: { id: string; name: string }[];
  staff: { id: string; name: string; role: string; slug: string }[];
  units: string[];
  segments: string[];
  taxRates: number[];
  defaultTaxRate: number;
  pricesIncludeTax: boolean;
  paymentMethods: PayMethod[];
  loyalty: { enabled: boolean; pointsPer100: number; pointValue: number; minRedeem: number; maxRedeemPct: number };
  delivery: { charge: number; freeAbove: number };
  stock: { reserveAt: string; deductAt: string; restockOnCancel: boolean; expiryAlertDays: number };
  currency: string;
  whatsapp: { connected: boolean; status: string; displayPhone: string | null };
}

export interface SearchHit {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  sellingPrice: number;
  mrp: number | null;
  imageUrl: string | null;
  onHand: number;
  available: number;
  serialNo?: string;
  product: { id: string; name: string; unit: string; taxRate: number; taxInclusive: boolean; trackSerials: boolean; trackBatches: boolean; brand: { name: string } | null };
}

export interface QuoteLine {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxInclusive: boolean;
  taxableValue: number;
  taxAmount: number;
  lineTotal: number;
  available: number;
  trackSerials: boolean;
}

export interface Quote {
  lines: QuoteLine[];
  totals: {
    subtotal: number; itemDiscount: number; orderDiscount: number; manualDiscount: number; loyaltyValue: number; loyaltyRedeemed: number;
    taxableValue: number; taxAmount: number; deliveryCharge: number; roundOff: number; total: number; couponCode: string | null;
  } | null;
  promotion: { id: string; name: string; code: string | null; amount: number } | null;
  couponError: string | null;
  customer: { id: string; name: string; phone: string | null; segment: string; loyaltyPoints: number; storeCredit: number; discountPct: number } | null;
}

export interface OrderRow {
  id: string;
  number: string;
  channel: Channel;
  status: OrderStatus;
  fulfilment: Fulfilment;
  total: number;
  amountPaid: number;
  paymentStatus: string;
  customerName: string | null;
  customerPhone: string | null;
  createdAt: string;
  assignedTo?: string | null;
  location?: { name: string };
  _count?: { items: number };
}

/** Money with paise (bills); whole rupees elsewhere use the kit's useMoney. */
export function inr(n: number | null | undefined, currency = 'INR') {
  if (n == null) return '—';
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency, minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
  } catch {
    return String(n);
  }
}
export const qty = (n: number, unit = 'pcs') => `${Number.isInteger(n) ? n : n.toFixed(3).replace(/0+$/, '')}${unit !== 'pcs' ? ` ${unit}` : ''}`;
export const fmtDT = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export function ago(iso: string | null | undefined) {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
