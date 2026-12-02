import { Prisma, PrintOrderStatus, PrintPricing } from '@prisma/client';
import { AuthUser, TenantContext } from '../common/types';

/** Business types inside Print & Production OS: each gets its own starter price list, stage names and machines. */
export type PrintGroup = 'printing' | 'offset' | 'large-format' | 'signage' | 'embroidery' | 'promotional';

const KEY_GROUP: Record<string, PrintGroup> = {
  'advertising-and-marketing.printer': 'printing',
  'advertising-and-marketing.printer-digital': 'printing',
  'advertising-and-marketing.printer-offset': 'offset',
  'advertising-and-marketing.printer-large-format': 'large-format',
  'advertising-and-marketing.sign-company': 'signage',
  'advertising-and-marketing.embroidery': 'embroidery',
  'advertising-and-marketing.promotional-products': 'promotional',
};

export function printGroupFor(industryKey: string | null | undefined): PrintGroup {
  return KEY_GROUP[industryKey ?? ''] ?? 'printing';
}

/** Production stages in order (estimates and closed states are not stages). */
export const STAGES = ['CONFIRMED', 'PROOFING', 'PRE_PRESS', 'PRODUCTION', 'FINISHING', 'READY'] as const satisfies readonly PrintOrderStatus[];
export type Stage = (typeof STAGES)[number];
export const OPEN_ORDER: PrintOrderStatus[] = [...STAGES];
export const ESTIMATE: PrintOrderStatus[] = ['DRAFT', 'QUOTED'];
/** Items (and so the price) can change until pre-press starts. */
export const EDITABLE: PrintOrderStatus[] = ['DRAFT', 'QUOTED', 'CONFIRMED', 'PROOFING'];

export type OptionPer = 'UNIT' | 'SQFT' | 'ORDER';
export interface PrintOption { name: string; price: number; per: OptionPer }
export interface PrintSlab { minQty: number; rate: number }

export interface PrintSettings {
  numberPrefix: string;
  taxRate: number;
  quoteValidDays: number;
  /** Default days from approval to due date when none is given. */
  turnaroundDays: number;
  /** What each stage is called in this business ("Digitising", "Fabrication", "Installed"…). */
  stageLabels: Record<string, string>;
  /** Machines / work stations jobs are assigned to. */
  machines: string[];
  paymentInstructions: string;
}

const BASE_LABELS: Record<string, string> = {
  DRAFT: 'Estimate', QUOTED: 'Estimate sent', CONFIRMED: 'Confirmed', PROOFING: 'Proof', PRE_PRESS: 'Pre-press',
  PRODUCTION: 'Printing', FINISHING: 'Finishing', READY: 'Ready', DELIVERED: 'Delivered', DECLINED: 'Declined', CANCELLED: 'Cancelled',
};

const p = (name: string, category: string, pricing: PrintPricing, unitLabel: string, rate: number, extra: Partial<TemplateProduct> = {}): TemplateProduct => ({
  name, category, pricing, unitLabel, rate, slabs: [], options: [], setupCharge: 0, minQty: 1, turnaroundDays: 3, ...extra,
});
export interface TemplateProduct {
  name: string;
  category: string;
  pricing: PrintPricing;
  unitLabel: string;
  rate: number;
  slabs: PrintSlab[];
  options: PrintOption[];
  setupCharge: number;
  minQty: number;
  turnaroundDays: number;
}
const o = (name: string, price: number, per: OptionPer = 'UNIT'): PrintOption => ({ name, price, per });
const sl = (...pairs: [number, number][]): PrintSlab[] => pairs.map(([minQty, rate]) => ({ minQty, rate }));

export const TEMPLATES: Record<PrintGroup, { labels: Record<string, string>; machines: string[]; products: TemplateProduct[] }> = {
  printing: {
    labels: {},
    machines: ['Digital press', 'Laser printer', 'Paper cutter', 'Laminator'],
    products: [
      p('Visiting cards', 'Stationery', 'PIECE', 'card', 1.2, { slabs: sl([500, 0.9], [1000, 0.7]), options: [o('Matte lamination', 0.3), o('Rounded corners', 0.2), o('Spot UV', 0.8)], minQty: 100, turnaroundDays: 2 }),
      p('Letterhead (A4)', 'Stationery', 'PIECE', 'sheet', 3, { slabs: sl([500, 2.4], [1000, 2]), minQty: 100 }),
      p('Flyers (A5)', 'Marketing', 'PIECE', 'flyer', 4, { slabs: sl([1000, 2.5], [5000, 1.4]), options: [o('Print both sides', 1.5)], minQty: 100, turnaroundDays: 2 }),
      p('Brochure (A4 tri-fold)', 'Marketing', 'PIECE', 'brochure', 12, { slabs: sl([500, 9], [1000, 7]), options: [o('Gloss lamination', 2)], minQty: 100 }),
      p('Stickers & labels', 'Labels', 'PIECE', 'sticker', 2, { slabs: sl([1000, 1.2], [5000, 0.8]), options: [o('Die-cut shape', 0.5)], minQty: 100 }),
      p('PVC ID cards', 'Cards', 'PIECE', 'card', 45, { slabs: sl([100, 38]), options: [o('Lanyard & holder', 20)], minQty: 10 }),
      p('Photo print (A4)', 'Photo', 'PIECE', 'print', 25, { turnaroundDays: 1 }),
      p('Design charges', 'Design', 'PIECE', 'design', 500, { turnaroundDays: 1 }),
    ],
  },
  offset: {
    labels: { PRE_PRESS: 'Plate making' },
    machines: ['4-colour offset press', 'Single-colour offset', 'CTP plate maker', 'Cutting machine', 'Binding'],
    products: [
      p('Visiting cards (offset)', 'Stationery', 'PIECE', 'card', 0.5, { slabs: sl([5000, 0.35], [10000, 0.25]), setupCharge: 800, minQty: 1000, turnaroundDays: 4 }),
      p('Letterhead (offset)', 'Stationery', 'PIECE', 'sheet', 1.8, { slabs: sl([5000, 1.2]), setupCharge: 1200, minQty: 1000, turnaroundDays: 4 }),
      p('Brochure (A4, 4-colour)', 'Marketing', 'PIECE', 'brochure', 6, { slabs: sl([5000, 4], [10000, 3]), options: [o('Gloss lamination', 1.5)], setupCharge: 3500, minQty: 1000, turnaroundDays: 5 }),
      p('Catalogue / booklet (16 pages)', 'Books', 'PIECE', 'copy', 85, { slabs: sl([1000, 65], [3000, 52]), options: [o('Perfect binding', 12)], setupCharge: 6000, minQty: 300, turnaroundDays: 7 }),
      p('Bill books (duplicate)', 'Stationery', 'PIECE', 'book', 120, { slabs: sl([50, 95]), options: [o('Serial numbering', 10)], minQty: 10, turnaroundDays: 4 }),
      p('Wedding / event cards', 'Cards', 'PIECE', 'card', 28, { slabs: sl([500, 22]), options: [o('Foil stamping', 8), o('Envelope', 6)], setupCharge: 1500, minQty: 100, turnaroundDays: 6 }),
    ],
  },
  'large-format': {
    labels: { PRE_PRESS: 'File prep', FINISHING: 'Lamination & mounting' },
    machines: ['Eco-solvent printer', 'UV flatbed printer', 'Laminator', 'Vinyl cutter'],
    products: [
      p('Flex banner', 'Banners', 'AREA', 'sq ft', 12, { slabs: sl([10, 11], [50, 9]), options: [o('Eyelets', 30, 'UNIT'), o('Wooden frame', 25, 'SQFT')], turnaroundDays: 1 }),
      p('Vinyl print', 'Vinyl', 'AREA', 'sq ft', 35, { options: [o('Lamination', 10, 'SQFT'), o('Sunboard mounting', 25, 'SQFT')], turnaroundDays: 2 }),
      p('Backlit flex', 'Banners', 'AREA', 'sq ft', 28, { turnaroundDays: 2 }),
      p('One-way vision film', 'Vinyl', 'AREA', 'sq ft', 55, { turnaroundDays: 2 }),
      p('Canvas print', 'Decor', 'AREA', 'sq ft', 120, { options: [o('Stretched on frame', 40, 'SQFT')], turnaroundDays: 3 }),
      p('Roll-up standee', 'Displays', 'PIECE', 'standee', 1800, { turnaroundDays: 2 }),
      p('Installation / fixing', 'Services', 'PIECE', 'visit', 1500, { turnaroundDays: 1 }),
    ],
  },
  signage: {
    labels: { PRE_PRESS: 'Drawings', PRODUCTION: 'Fabrication', FINISHING: 'Wiring & finishing', READY: 'Ready to install', DELIVERED: 'Installed' },
    machines: ['CNC router', 'Laser cutter', 'Vinyl cutter', 'Welding & frame bay', 'Paint booth'],
    products: [
      p('ACP sign board with vinyl', 'Boards', 'AREA', 'sq ft', 450, { options: [o('MS frame', 90, 'SQFT')], turnaroundDays: 5 }),
      p('LED glow sign board', 'Boards', 'AREA', 'sq ft', 900, { turnaroundDays: 7 }),
      p('3D acrylic letters', 'Letters', 'PIECE', 'letter', 650, { options: [o('LED back-lit', 250)], minQty: 3, turnaroundDays: 6 }),
      p('Neon / LED neon sign', 'Neon', 'AREA', 'sq ft', 2200, { turnaroundDays: 8 }),
      p('Name plate (acrylic / steel)', 'Plates', 'PIECE', 'plate', 1200, { turnaroundDays: 3 }),
      p('Site survey & measurement', 'Services', 'PIECE', 'visit', 500, { turnaroundDays: 1 }),
      p('Installation', 'Services', 'PIECE', 'job', 2500, { options: [o('Scaffolding / crane', 3000, 'ORDER')], turnaroundDays: 1 }),
    ],
  },
  embroidery: {
    labels: { PRE_PRESS: 'Digitising', PRODUCTION: 'Embroidery', FINISHING: 'Trimming & packing' },
    machines: ['12-head embroidery machine', '6-head embroidery machine', 'Single-head machine', 'Heat press'],
    products: [
      p('Logo embroidery: T-shirt / polo', 'Garments', 'STITCH', 'garment', 8, { slabs: sl([50, 7], [200, 6]), setupCharge: 800, minQty: 10, turnaroundDays: 4 }),
      p('Cap embroidery', 'Caps', 'STITCH', 'cap', 10, { slabs: sl([100, 8.5]), setupCharge: 800, minQty: 10, turnaroundDays: 4 }),
      p('Jacket back embroidery', 'Garments', 'STITCH', 'jacket', 7, { setupCharge: 1200, minQty: 5, turnaroundDays: 5 }),
      p('Name embroidery', 'Personalisation', 'PIECE', 'name', 60, { slabs: sl([50, 45]), turnaroundDays: 2 }),
      p('Embroidered patch / badge', 'Patches', 'PIECE', 'patch', 45, { slabs: sl([100, 35], [500, 25]), options: [o('Iron-on backing', 5)], setupCharge: 800, minQty: 50, turnaroundDays: 6 }),
      p('Blank polo T-shirt (supply)', 'Garments', 'PIECE', 'piece', 280, { slabs: sl([50, 250], [200, 230]) }),
      p('Digitising (new design)', 'Design', 'PIECE', 'design', 800, { turnaroundDays: 1 }),
    ],
  },
  promotional: {
    labels: { PRE_PRESS: 'Artwork set-up', PRODUCTION: 'Branding', FINISHING: 'Packing' },
    machines: ['Sublimation press', 'Pad printer', 'Screen printing table', 'Laser engraver', 'UV printer'],
    products: [
      p('Printed coffee mug', 'Drinkware', 'PIECE', 'mug', 180, { slabs: sl([50, 150], [100, 130]), options: [o('Gift box', 25)], minQty: 12, turnaroundDays: 3 }),
      p('Branded pen', 'Stationery', 'PIECE', 'pen', 25, { slabs: sl([500, 18], [1000, 14]), minQty: 100, turnaroundDays: 4 }),
      p('Printed T-shirt', 'Apparel', 'PIECE', 'T-shirt', 260, { slabs: sl([50, 230], [200, 200]), options: [o('Back print', 80)], minQty: 10, turnaroundDays: 5 }),
      p('Diary / notebook with logo', 'Stationery', 'PIECE', 'diary', 320, { slabs: sl([100, 280]), options: [o('Name personalisation', 40)], minQty: 25, turnaroundDays: 6 }),
      p('Metal keychain (engraved)', 'Accessories', 'PIECE', 'keychain', 60, { slabs: sl([200, 45]), minQty: 50, turnaroundDays: 5 }),
      p('Tote bag print', 'Bags', 'PIECE', 'bag', 150, { slabs: sl([100, 120]), minQty: 25, turnaroundDays: 4 }),
      p('Corporate gift set', 'Gift sets', 'PIECE', 'set', 1200, { options: [o('Custom sleeve', 60)], minQty: 10, turnaroundDays: 7 }),
    ],
  },
};

export function defaultPrintSettings(group: PrintGroup): PrintSettings {
  const t = TEMPLATES[group];
  return {
    numberPrefix: 'JB-',
    taxRate: 18,
    quoteValidDays: 15,
    turnaroundDays: 3,
    stageLabels: { ...BASE_LABELS, ...t.labels },
    machines: t.machines,
    paymentInstructions: '',
  };
}

export function readPrintSettings(raw: Prisma.JsonValue | null | undefined, industryKey: string | null | undefined): PrintSettings {
  const base = defaultPrintSettings(printGroupFor(industryKey));
  const a = ((raw as Record<string, unknown> | null)?.print ?? {}) as Partial<PrintSettings>;
  return { ...base, ...a, stageLabels: { ...base.stageLabels, ...(a.stageLabels ?? {}) } };
}

/** Operators see only their own jobs; managers, front desk and designers see every job. */
export function printOrderScope(tenant: TenantContext, user: AuthUser): Prisma.PrintOrderWhereInput {
  if (user.isSuperAdmin || tenant.permissions.has('print.data.all') || tenant.permissions.has('print.order.manage')) return {};
  return { OR: [{ operatorUserId: user.id }, { designerUserId: user.id }] };
}

// ── Pricing ───────────────────────────────────────────────────────────────────
export interface PriceInput {
  pricing: PrintPricing;
  rate: number;
  slabs?: PrintSlab[] | null;
  options?: PrintOption[] | null;
  setupCharge?: number;
  quantity: number;
  width?: number | null;
  height?: number | null;
  stitches?: number | null;
}

export interface PriceResult {
  /** Rate after quantity slabs (per piece / sq ft / 1,000 stitches). */
  rate: number;
  /** Square feet per piece (AREA) or thousands of stitches per piece (STITCH); 1 for PIECE. */
  measure: number;
  perPiece: number;
  optionsTotal: number;
  setupCharge: number;
  amount: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Line price: quantity × (rate × measure + per-unit add-ons) + per-order add-ons + set-up.
 * The best quantity slab (highest minQty not above the quantity) replaces the base rate.
 */
export function priceLine(i: PriceInput): PriceResult {
  const slab = [...(i.slabs ?? [])].filter((s) => s.minQty <= i.quantity).sort((a, b) => b.minQty - a.minQty)[0];
  const rate = slab ? slab.rate : i.rate;
  const measure = i.pricing === 'AREA' ? round2((i.width ?? 0) * (i.height ?? 0)) : i.pricing === 'STITCH' ? (i.stitches ?? 0) / 1000 : 1;
  const perPiece = rate * measure;
  let unitAdd = 0;
  let orderAdd = 0;
  for (const op of i.options ?? []) {
    if (op.per === 'ORDER') orderAdd += op.price;
    else if (op.per === 'SQFT') unitAdd += op.price * (i.pricing === 'AREA' ? measure : 1);
    else unitAdd += op.price;
  }
  const setupCharge = i.setupCharge ?? 0;
  const optionsTotal = round2(i.quantity * unitAdd + orderAdd);
  const amount = Math.round(i.quantity * perPiece + optionsTotal + setupCharge);
  return { rate, measure, perPiece: round2(perPiece), optionsTotal, setupCharge, amount };
}

/** Totals for an order from its line amounts. */
export function orderTotals(lineAmounts: number[], discount: number, taxRate: number) {
  const subtotal = lineAmounts.reduce((n, a) => n + a, 0);
  const d = Math.min(Math.max(0, discount), subtotal);
  const taxAmount = Math.round(((subtotal - d) * taxRate) / 100);
  return { subtotal, discount: d, taxAmount, total: subtotal - d + taxAmount };
}

export const asSlabs = (v: Prisma.JsonValue | null | undefined): PrintSlab[] =>
  Array.isArray(v) ? (v as unknown as PrintSlab[]).filter((s) => s && typeof s.minQty === 'number' && typeof s.rate === 'number') : [];
export const asOptions = (v: Prisma.JsonValue | null | undefined): PrintOption[] =>
  Array.isArray(v) ? (v as unknown as PrintOption[]).filter((x) => x && typeof x.name === 'string' && typeof x.price === 'number') : [];
