/**
 * Retail OS sample data: two stores and a warehouse with two months of
 * trading. Products come from the catalogue that fits the sub-industry (see
 * retail-catalog.ts); the showcase demo is "Vasantham Electronics", a Chennai
 * home-appliance retailer.
 *
 * What goes in: categories, brands, products with variants, serial numbers
 * and batches; opening stock, purchase orders, goods received with supplier
 * bills and payments, transfers and adjustments; customers with segments,
 * loyalty points and addresses; POS sales on daily register shifts (one shift
 * open today); WhatsApp, website, Instagram, marketplace and wholesale orders
 * in every status with deliveries; a completed return with a refund and one
 * waiting; promotions and coupons; WhatsApp chats with order updates and a
 * campaign; Finance invoices, payments and operating expenses.
 *
 * Trading is simulated in memory first, in date order, so stock never goes
 * below zero and every number (on-hand, reserved, batches, serials, invoice
 * totals, register cash) agrees with the records behind it. Then everything is
 * written with createMany.
 *
 * No WhatsApp Business connection is created (that needs the business's own
 * Meta token), so nothing is ever sent: every message is stored as already
 * sent / delivered / read.
 *
 * Used by prisma/seed-retail.ts (with logins) and by the app to fill a
 * customer's retail business (staff without logins). Callers check the
 * business has no retail data yet.
 */
import { Prisma, RetailChannel, RetailFulfilment, RetailMoveType, RetailOrderStatus, RetailPayMethod, RetailStockState } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import { linkId, mergeBusinessSettings, personFactory, Person, SampleCtx } from './context';
import { deliveryChargeFor, eligibleValue, PriceLine, priceOrder, promoAmount } from '../retail/pricing';
import { CHANNEL_LABEL, DEFAULT_SETTINGS, METHOD_LABEL } from '../retail/retail-common';
import { ProductSpec, themeFor } from './retail-catalog';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const MIN = 60_000;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const pad = (n: number, w: number) => String(n).padStart(w, '0');
const istToday = () => new Date(`${new Date(Date.now() + 330 * MIN).toISOString().slice(0, 10)}T00:00:00.000Z`);
/** n days from today as a date (UTC midnight). */
const dayAt = (n: number) => new Date(istToday().getTime() + n * DAY);
/** n days from today at IST hour h (fractions allowed), as an instant. */
const atMs = (n: number, h: number) => istToday().getTime() + n * DAY + (h - 5.5) * HOUR;
const at = (n: number, h: number) => new Date(atMs(n, h));
/** Never in the future: sample events end a few minutes before now. */
const past = (t: number) => Math.min(t, Date.now() - 8 * MIN);
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const firstName = (name: string) => name.split(' ')[0];
const wamid = () => `wamid.${randomBytes(18).toString('hex')}`;

/** Deterministic random numbers, so every business gets the same story. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ean13(base12: string) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(base12[i]) * (i % 2 ? 3 : 1);
  return base12 + ((10 - (s % 10)) % 10);
}

const RANK: Record<RetailOrderStatus, number> = {
  DRAFT: 0, PENDING_CONFIRMATION: 1, CONFIRMED: 2, PROCESSING: 3, PACKED: 4, READY_FOR_PICKUP: 5, OUT_FOR_DELIVERY: 5,
  DELIVERED: 6, COMPLETED: 7, CANCELLED: -1, RETURNED: 8,
};
const SHIPPED: RetailOrderStatus[] = ['PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];

function payStatus(total: number, paid: number, refunded: number) {
  if (refunded > 0) return refunded >= paid - 0.005 && paid > 0 ? ('REFUNDED' as const) : ('PARTIALLY_REFUNDED' as const);
  return paid >= total - 0.005 && total > 0 ? ('PAID' as const) : paid > 0 ? ('PARTIAL' as const) : total === 0 ? ('PAID' as const) : ('UNPAID' as const);
}

async function insert<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 400) await write(rows.slice(i, i + 400));
}

// ── Customers ─────────────────────────────────────────────────────────────────
const PEOPLE: [name: string, phone: string, segment: string, whatsapp: boolean][] = [
  ['Lakshmi Narayanan', '9840151001', 'VIP', true],
  ['Priya Venkatesh', '9840151002', 'Regular', true],
  ['Mohammed Irfan', '9840151003', 'Regular', true],
  ['Divya Raghavan', '9840151004', 'VIP', true],
  ['Suresh Kumar', '9840151005', 'Regular', false],
  ['Kavitha Sundaram', '9840151006', 'Regular', true],
  ['Arjun Menon', '9840151007', 'Regular', true],
  ['Fathima Begum', '9840151008', 'VIP', true],
  ['Rahul Sharma', '9840151009', 'Regular', false],
  ['Sneha Iyer', '9840151010', 'Regular', true],
  ['Vijay Anand', '9840151011', 'Regular', false],
  ['Nandhini Ravi', '9840151012', 'New', true],
  ['Harish Babu', '9840151013', 'New', true],
];
const CHENNAI = ['Mylapore', 'Adyar', 'Velachery', 'Kodambakkam', 'Ashok Nagar', 'Anna Nagar West', 'Nungambakkam', 'Saidapet', 'Besant Nagar', 'KK Nagar', 'Porur', 'Tambaram', 'Chromepet', 'Ambattur'];
const GENERIC = ['Gandhi Nagar', 'Nehru Colony', 'MG Road', 'Shastri Nagar', 'Rajaji Street', 'Station Road', 'Lake View Layout', 'Teachers Colony', 'Park Avenue', 'Temple Street', 'Indira Nagar', 'Market Road', 'Church Street', 'Bharathi Nagar'];

interface Cust {
  id: string;
  name: string;
  phone: string;
  wa: string;
  segment: string;
  whatsapp: boolean;
  addr: { line1: string; line2: string; landmark: string | null; city: string | null; state: string | null; pincode: string | null; phone: string };
  points: number;
  spent: number;
  orders: number;
  last: Date | null;
  firstOrder: boolean;
}

interface V {
  id: string;
  productId: string;
  spec: ProductSpec;
  name: string;
  label: string;
  sku: string;
  price: number;
  cost: number;
  gst: number;
  unit: string;
  categoryId: string;
  serial: string | null;
  batch: boolean;
}

interface Promo {
  id: string;
  name: string;
  code: string | null;
  type: 'PERCENT' | 'FLAT';
  value: number;
  scope: 'ORDER' | 'CATEGORY' | 'PRODUCT';
  categoryIds: string[];
  min: number;
  max: number | null;
}

type PayPlan =
  | { kind: 'pos'; methods: RetailPayMethod[] }
  | { kind: 'prepaid'; method: RetailPayMethod }
  | { kind: 'cod' }
  | { kind: 'atPickup'; method: RetailPayMethod }
  | { kind: 'credit'; share: number; afterDays: number }
  | { kind: 'none' };

interface OrderReq {
  at: number;
  channel: RetailChannel;
  final: RetailOrderStatus;
  fulfilment: RetailFulfilment;
  loc: string;
  cust: Cust | null;
  lines: { v: V; qty: number }[];
  pay: PayPlan;
  staff: Person;
  promo?: Promo | null;
  redeem?: number;
  manualPct?: number;
  externalRef?: string;
  notes?: string;
  cancelReason?: string;
  failed?: string;
  assigned?: boolean;
  tag?: string;
}

interface Session {
  id: string;
  locationId: string;
  register: string;
  openedBy: string;
  openedAt: Date;
  closedAt: Date | null;
  openingCash: number;
  cash: number;
  payOut: { amount: number; reason: string; at: Date }[];
}

export interface RetailSampleCtx extends SampleCtx {
  subIndustry: string;
}

export async function fillRetailSample(prisma: Prisma.TransactionClient, ctx: RetailSampleCtx) {
  const { businessId } = ctx;
  const showcase = ctx.logins;
  const theme = themeFor(ctx.subIndustry);
  const rand = rng(20261128);
  const between = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const chance = (p: number) => rand() < p;
  const pick = <T>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
  const settings = DEFAULT_SETTINGS;

  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { id: true, city: true, state: true } });
  const city = showcase ? 'Chennai' : branch?.city || null;
  const state = showcase ? 'Tamil Nadu' : branch?.state || null;
  const localities = showcase ? CHENNAI : GENERIC;

  if (showcase) {
    await mergeBusinessSettings(
      prisma,
      ctx,
      {
        retail: {
          gstin: '33AAKFV4821K1Z3',
          // Bank details only for the showcase demo: never put them on a customer's invoices.
          paymentInstructions: 'UPI: vasantham@hdfcbank · HDFC Bank, T. Nagar · A/c 50200098765432 · IFSC HDFC0000123',
          invoiceFooter: 'Thank you for shopping at Vasantham! Exchange within 7 days with the bill.',
          whatsapp: {
            ...settings.whatsapp,
            templates: { confirmed: { name: 'order_confirmed', language: 'en' }, status: { name: 'order_update', language: 'en' }, payment: { name: 'payment_reminder', language: 'en' }, cancelled: null },
          },
        },
      },
      { legalName: 'Vasantham Electronics Pvt Ltd' },
    );
  }

  // ── People ────────────────────────────────────────────────────────────────
  const person = personFactory(prisma, ctx);
  const storeMgr = await person('storemanager@drawlead.os', 'Ramesh', 'Iyer', 'store-manager');
  const branchMgr = await person('branchmanager@drawlead.os', 'Kavya', 'Srinivasan', 'branch-manager');
  const cashier = await person('cashier@drawlead.os', 'Karthik', 'Raja', 'sales-executive');
  const cashier2 = await person('counter2@drawlead.os', 'Meera', 'Pillai', 'sales-executive');
  const invMgr = await person('inventory@drawlead.os', 'Senthil', 'Kumar', 'inventory-manager');
  const buyer = await person('purchase@drawlead.os', 'Lakshmi', 'Prabha', 'purchase-manager');
  const rider = await person('delivery@drawlead.os', 'Manikandan', 'S', 'delivery-person');
  const accountant = await person('accounts.retail@drawlead.os', 'Gayathri', 'Venkat', 'accountant');

  const staff: [string, string, number, Person][] = [
    ['Ramesh Iyer', 'Store Manager', 52000, storeMgr],
    ['Kavya Srinivasan', 'Branch Manager', 40000, branchMgr],
    ['Karthik Raja', 'Sales Executive (Cashier)', 22000, cashier],
    ['Meera Pillai', 'Sales Executive (Cashier)', 21000, cashier2],
    ['Senthil Kumar', 'Inventory Manager', 35000, invMgr],
    ['Lakshmi Prabha', 'Purchase Manager', 38000, buyer],
    ['Manikandan S', 'Delivery Executive', 18000, rider],
    ['Gayathri Venkat', 'Accountant', 34000, accountant],
  ];
  if (!(await prisma.employee.count({ where: { businessId } }))) {
    await prisma.employee.createMany({
      data: staff.map(([name, designation, wage, p], i) => ({
        businessId, branchId: branch?.id ?? null, userId: linkId(p), code: `EMP-${pad(i + 1, 3)}`, name, designation,
        department: 'Retail', phone: `+91 98412 ${pad(60100 + i * 7, 5)}`, wageType: 'MONTHLY' as const, wageRate: wage, joinDate: dayAt(-520 + i * 47),
      })),
    });
  }
  const payroll = staff.reduce((a, s) => a + s[2], 0);

  // ── Stores & warehouse ────────────────────────────────────────────────────
  const MAIN = randomUUID();
  const SECOND = randomUUID();
  const WH = randomUUID();
  const storeName: Record<string, string> = {
    [MAIN]: showcase ? 'T. Nagar showroom' : 'main store',
    [SECOND]: showcase ? 'Anna Nagar showroom' : 'City Centre store',
    [WH]: 'warehouse',
  };
  await prisma.retailLocation.createMany({
    data: [
      { id: MAIN, businessId, branchId: branch?.id ?? null, code: 'ST-01', name: showcase ? 'T. Nagar Showroom' : 'Main Store', type: 'STORE', address: showcase ? '54, Usman Road, T. Nagar' : null, city, state, pincode: showcase ? '600017' : null, phone: showcase ? '+91 44 2434 5600' : null, managerUserId: linkId(storeMgr), isDefault: true, createdAt: at(-90, 10) },
      { id: SECOND, businessId, code: 'ST-02', name: showcase ? 'Anna Nagar Showroom' : 'City Centre Store', type: 'STORE', address: showcase ? 'Q-12, 2nd Avenue, Anna Nagar' : null, city, state, pincode: showcase ? '600040' : null, phone: showcase ? '+91 44 2621 7700' : null, managerUserId: linkId(branchMgr), createdAt: at(-90, 10) },
      { id: WH, businessId, code: 'WH-01', name: showcase ? 'Ambattur Warehouse' : 'Central Warehouse', type: 'WAREHOUSE', address: showcase ? 'Plot 18, SIDCO Industrial Estate, Ambattur' : null, city, state, pincode: showcase ? '600098' : null, phone: showcase ? '+91 44 2625 1800' : null, managerUserId: linkId(invMgr), createdAt: at(-90, 10) },
    ],
  });

  // ── Catalogue ─────────────────────────────────────────────────────────────
  const subCat = new Map<string, string>();
  const parentRows: Prisma.RetailCategoryCreateManyInput[] = [];
  const childRows: Prisma.RetailCategoryCreateManyInput[] = [];
  const firstParentSubs: string[] = [];
  Object.entries(theme.categories).forEach(([parent, subs], i) => {
    const pid = randomUUID();
    parentRows.push({ id: pid, businessId, name: parent, sortOrder: i });
    subs.forEach((s, j) => {
      const id = randomUUID();
      subCat.set(s, id);
      childRows.push({ id, businessId, parentId: pid, name: s, sortOrder: j });
      if (i === 0) firstParentSubs.push(id);
    });
  });
  await prisma.retailCategory.createMany({ data: parentRows });
  await prisma.retailCategory.createMany({ data: childRows });

  const brandIds = new Map<string, string>();
  for (const p of theme.products) if (!brandIds.has(p.brand)) brandIds.set(p.brand, randomUUID());
  await prisma.retailBrand.createMany({ data: [...brandIds].map(([name, id]) => ({ id, businessId, name })) });

  const variants: V[] = [];
  const productRows: Prisma.RetailProductCreateManyInput[] = [];
  const variantRows: Prisma.RetailVariantCreateManyInput[] = [];
  const themeDigits = { electronics: '11', fashion: '22', home: '33', building: '44', general: '55' }[theme.key];
  let barcodeN = 0;
  theme.products.forEach((spec, i) => {
    const productId = randomUUID();
    const categoryId = subCat.get(spec.sub)!;
    productRows.push({
      id: productId, businessId, name: spec.name, description: spec.desc, productType: spec.type ?? theme.type, categoryId, brandId: brandIds.get(spec.brand)!,
      unit: spec.unit ?? 'pcs', hsnCode: spec.hsn, taxRate: spec.gst, taxInclusive: true, trackBatches: !!spec.batch, trackSerials: !!spec.serial,
      variantOptions: (spec.variants ? [{ name: spec.variants.option, values: spec.variants.values.map((v) => v[0]) }] : []) as Prisma.InputJsonValue,
      attributes: (spec.attrs ?? {}) as Prisma.InputJsonValue, status: 'ACTIVE', createdAt: at(-90, 11 + i * 0.1), updatedAt: at(-90, 11 + i * 0.1),
    });
    const values: [string, number?][] = spec.variants ? spec.variants.values : [['Default', spec.price]];
    values.forEach(([label, price], j) => {
      const sell = price ?? spec.price;
      const cost = r2((sell / (1 + spec.gst / 100)) * theme.margin);
      const sku = `${theme.sku}-${pad(i + 1, 3)}${spec.variants ? `-${pad(j + 1, 2)}` : ''}`;
      const id = randomUUID();
      barcodeN += 1;
      variantRows.push({
        id, businessId, productId, name: spec.variants ? label : 'Default', options: (spec.variants ? { [spec.variants.option]: label } : {}) as Prisma.InputJsonValue,
        sku, barcode: ean13(`890${themeDigits}${pad(4100000 + barcodeN * 37, 7)}`), purchasePrice: cost, sellingPrice: sell, mrp: spec.variants ? null : spec.mrp ?? sell,
        reorderLevel: spec.reorder, isDefault: j === 0, sortOrder: j, createdAt: at(-90, 11), updatedAt: at(-90, 11),
      });
      variants.push({
        id, productId, spec, name: spec.variants ? label : 'Default', label: spec.variants ? `${spec.name} (${label})` : spec.name, sku, price: sell, cost, gst: spec.gst,
        unit: spec.unit ?? 'pcs', categoryId, serial: spec.serial ?? null, batch: !!spec.batch,
      });
    });
  });
  await prisma.retailProduct.createMany({ data: productRows });
  await prisma.retailVariant.createMany({ data: variantRows });
  const forSale = variants.filter((v) => !v.spec.scarce);
  const byKey = (k: string) => variants.filter((v) => v.spec.key === k);

  // ── Customers ─────────────────────────────────────────────────────────────
  const disp = (d: string) => `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  const custs: Cust[] = PEOPLE.map(([name, phone, segment, whatsapp], i) => ({
    id: randomUUID(), name, phone: disp(phone), wa: `91${phone}`, segment, whatsapp,
    addr: { line1: `${10 + i * 7}, ${pick(['2nd', '3rd', '4th', '5th', '1st'])} Cross Street`, line2: localities[i % localities.length], landmark: i % 3 === 0 ? 'Near the bus stop' : i % 3 === 1 ? 'Opposite the park' : null, city, state, pincode: showcase ? `6000${pad(10 + i * 3, 2)}` : null, phone: disp(phone) },
    points: 0, spent: 0, orders: 0, last: null, firstOrder: true,
  }));
  const [wsCompany, wsContact] = theme.wholesale;
  const wholesale: Cust = {
    id: randomUUID(), name: wsCompany, phone: disp('9840151020'), wa: '919840151020', segment: 'Wholesale', whatsapp: false,
    addr: { line1: '27, Market Road', line2: localities[5], landmark: null, city, state, pincode: showcase ? '600079' : null, phone: disp('9840151020') },
    points: 0, spent: 0, orders: 0, last: null, firstOrder: false,
  };
  const all = [...custs, wholesale];
  await prisma.customer.createMany({
    data: all.map((c, i) => ({
      id: c.id, businessId, name: c.name, phone: c.phone, company: c === wholesale ? wsCompany : null,
      email: c === wholesale ? `purchase@${wsCompany.toLowerCase().replace(/[^a-z]/g, '')}.example` : i % 2 === 0 ? `${c.name.toLowerCase().replace(/[^a-z]+/g, '.')}@mail.example` : null,
      address: [c.addr.line1, c.addr.line2, c.addr.city].filter(Boolean).join(', '),
      notes: c === wholesale ? `Wholesale buyer · contact ${wsContact}` : null, createdAt: at(-120 + i * 4, 12),
    })),
  });
  await prisma.retailCustomerAddress.createMany({
    data: all.map((c) => ({ businessId, customerId: c.id, label: c === wholesale ? 'Shop' : 'Home', ...c.addr, isDefault: true })),
  });
  const walkIn =
    (await prisma.customer.findFirst({ where: { businessId, name: 'Walk-in customer', notes: { startsWith: 'Retail OS' } }, select: { id: true } }))?.id ??
    (await prisma.customer.create({ data: { businessId, name: 'Walk-in customer', notes: 'Retail OS: counter sales without a named customer' } })).id;
  const regulars = custs.filter((c) => c.segment !== 'New');
  const waCusts = custs.filter((c) => c.whatsapp);
  const custBy = (name: string) => custs.find((c) => c.name.startsWith(name))!;

  // ── Suppliers ─────────────────────────────────────────────────────────────
  const suppliers = theme.suppliers.map(([name, contact, scity, terms], i) => ({ id: randomUUID(), code: `SUP-${pad(i + 1, 3)}`, name, contact, city: scity, terms }));
  await prisma.retailSupplier.createMany({
    data: suppliers.map((s, i) => ({
      id: s.id, businessId, code: s.code, name: s.name, contactName: s.contact, phone: `+91 98400 7${pad(1201 + i * 11, 4)}`,
      email: `sales@${s.name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 16)}.example`, gstin: `33AAB${'CDE'[i]}S${pad(4100 + i * 37, 4)}${'KLM'[i]}1Z${i + 2}`,
      address: `${12 + i * 9}, Industrial Estate`, city: s.city, paymentTermsDays: s.terms, createdAt: at(-100, 11),
    })),
  });

  // ── Promotions ────────────────────────────────────────────────────────────
  const promo = {
    sale: { id: randomUUID(), name: 'Weekend Mega Sale', code: null, type: 'PERCENT', value: 5, scope: 'CATEGORY', categoryIds: firstParentSubs, min: 0, max: null } as Promo,
    welcome: { id: randomUUID(), name: 'Welcome offer for new customers', code: 'WELCOME200', type: 'FLAT', value: 200, scope: 'ORDER', categoryIds: [], min: 1999, max: null } as Promo,
    vip: { id: randomUUID(), name: 'VIP 10% off', code: 'VIP10', type: 'PERCENT', value: 10, scope: 'ORDER', categoryIds: [], min: 1000, max: 3000 } as Promo,
  };
  const festiveId = randomUUID();

  // ── WhatsApp conversations (one per customer who messages us) ─────────────
  const conv = new Map<string, { id: string; waId: string; profileName: string; customerId: string | null; msgs: Prisma.RetailWaMessageCreateManyInput[]; assigned: string | null }>();
  const convFor = (c: Cust) => {
    let x = conv.get(c.id);
    if (!x) {
      x = { id: randomUUID(), waId: c.wa, profileName: c.name, customerId: c.id, msgs: [], assigned: chance(0.7) ? cashier.id : storeMgr.id };
      conv.set(c.id, x);
    }
    return x;
  };
  const say = (c: { id: string; msgs: Prisma.RetailWaMessageCreateManyInput[] }, dir: 'IN' | 'OUT', t: number, body: string, extra: Partial<Prisma.RetailWaMessageCreateManyInput> = {}) => {
    const when = new Date(past(t));
    const age = Date.now() - when.getTime();
    c.msgs.push({
      businessId, conversationId: c.id, direction: dir, waMessageId: wamid(), type: 'text', body,
      status: dir === 'IN' ? 'RECEIVED' : age > DAY ? 'READ' : age > 20 * MIN ? 'DELIVERED' : 'SENT',
      sentByUserId: dir === 'OUT' ? cashier.id : null, statusAt: when, createdAt: when, ...extra,
    });
  };

  // ── Stock engine (in memory) ──────────────────────────────────────────────
  const key = (v: string, l: string) => `${v}|${l}`;
  const onHand = new Map<string, number>();
  const held = new Map<string, number>();
  const batches = new Map<string, { batchNo: string; expiry: Date | null; mfg: Date | null; qty: number; cost: number; at: Date }[]>();
  const serialStock = new Map<string, string[]>();
  const serialRows = new Map<string, Prisma.RetailSerialCreateManyInput>();
  const serialSeq = new Map<string, number>();
  const moves: Prisma.RetailStockMovementCreateManyInput[] = [];
  const avail = (v: V, l: string) => r3((onHand.get(key(v.id, l)) ?? 0) - (held.get(key(v.id, l)) ?? 0));

  interface MoveRef { type: RetailMoveType; refType?: string; refId?: string; refNumber?: string; note?: string; userId?: string }
  const move = (v: V, loc: string, qty: number, after: number, when: Date, ref: MoveRef, batchNo: string | null = null) =>
    moves.push({ businessId, variantId: v.id, locationId: loc, type: ref.type, quantity: r3(qty), balanceAfter: r3(after), unitCost: v.cost, batchNo, refType: ref.refType ?? null, refId: ref.refId ?? null, refNumber: ref.refNumber ?? null, note: ref.note ?? null, userId: ref.userId ?? null, createdAt: when });

  function stockIn(v: V, loc: string, qty: number, when: Date, ref: MoveRef, opts: { batchNo?: string; expiry?: Date | null; serials?: string[] } = {}): string[] {
    const k = key(v.id, loc);
    const after = r3((onHand.get(k) ?? 0) + qty);
    onHand.set(k, after);
    let batchNo: string | null = null;
    if (v.batch) {
      batchNo = opts.batchNo ?? `${theme.sku}${pad(when.getUTCFullYear() % 100, 2)}${pad(when.getUTCMonth() + 1, 2)}-${pad((batches.get(k)?.length ?? 0) + 1, 2)}`;
      const list = batches.get(k) ?? [];
      const b = list.find((x) => x.batchNo === batchNo);
      if (b) b.qty = r3(b.qty + qty);
      else list.push({ batchNo, expiry: opts.expiry ?? new Date(dayAt(240).getTime()), mfg: new Date(when.getTime() - 20 * DAY), qty, cost: v.cost, at: when });
      batches.set(k, list);
    }
    let serials: string[] = [];
    if (v.serial) {
      serials = opts.serials ?? Array.from({ length: Math.round(qty) }, () => {
        const n = (serialSeq.get(v.id) ?? 0) + 1;
        serialSeq.set(v.id, n);
        return `${v.serial}${pad(v.spec.variants ? variants.filter((x) => x.productId === v.productId).indexOf(v) + 1 : 0, 1)}${pad(240000 + n * 13, 7)}`;
      });
      serialStock.set(k, [...(serialStock.get(k) ?? []), ...serials]);
      for (const s of serials) {
        const prev = serialRows.get(`${v.id}|${s}`);
        serialRows.set(`${v.id}|${s}`, { businessId, variantId: v.id, serialNo: s, locationId: loc, status: 'IN_STOCK', orderItemId: null, createdAt: prev?.createdAt ?? when, updatedAt: when });
      }
    }
    move(v, loc, qty, after, when, ref, batchNo);
    return serials;
  }

  function stockOut(v: V, loc: string, qty: number, when: Date, ref: MoveRef, orderItemId: string | null = null) {
    const k = key(v.id, loc);
    const after = r3((onHand.get(k) ?? 0) - qty);
    onHand.set(k, after);
    const picks: { batchNo: string; quantity: number; expiryDate: string | null }[] = [];
    if (v.batch) {
      let left = qty;
      const list = (batches.get(k) ?? []).filter((b) => b.qty > 0).sort((a, b) => (a.expiry?.getTime() ?? Infinity) - (b.expiry?.getTime() ?? Infinity));
      for (const b of list) {
        if (left <= 0) break;
        const take = r3(Math.min(left, b.qty));
        b.qty = r3(b.qty - take);
        left = r3(left - take);
        picks.push({ batchNo: b.batchNo, quantity: take, expiryDate: b.expiry ? b.expiry.toISOString().slice(0, 10) : null });
      }
    }
    let serials: string[] = [];
    if (v.serial) {
      const list = serialStock.get(k) ?? [];
      serials = list.splice(0, Math.round(qty));
      for (const s of serials) {
        const row = serialRows.get(`${v.id}|${s}`)!;
        serialRows.set(`${v.id}|${s}`, { ...row, status: 'SOLD', orderItemId, updatedAt: when });
      }
    }
    move(v, loc, -qty, after, when, ref, picks[0]?.batchNo ?? null);
    return { picks, serials };
  }

  // ── Timeline: everything happens in date order ───────────────────────────
  const timeline: { t: number; seq: number; run: () => void }[] = [];
  let seq = 0;
  const on = (t: number, run: () => void) => timeline.push({ t, seq: seq++, run });

  // Opening stock, 75 days ago. Warehouse batches expire soonest (expiry alerts).
  const openAt = at(-75, 9);
  for (const v of variants) {
    const o = v.spec.open;
    if (!o) continue;
    const plan: [string, number][] = v.spec.scarce === 'low' ? [[MAIN, o]] : [[MAIN, o * 2], [SECOND, o], [WH, o * 2]];
    for (const [loc, qty] of plan) {
      on(openAt.getTime(), () =>
        stockIn(v, loc, qty, openAt, { type: 'OPENING', refType: 'ADJUSTMENT', note: 'Opening stock', userId: invMgr.id }, { expiry: loc === WH ? dayAt(18) : loc === MAIN ? dayAt(160) : dayAt(220) }),
      );
    }
  }

  // ── Purchases ─────────────────────────────────────────────────────────────
  const poRows: Prisma.RetailPurchaseOrderCreateManyInput[] = [];
  const poItemRows: Prisma.RetailPurchaseOrderItemCreateManyInput[] = [];
  const grnRows: Prisma.RetailGoodsReceiptCreateManyInput[] = [];
  const grnItemRows: Prisma.RetailGoodsReceiptItemCreateManyInput[] = [];
  const supPayRows: Prisma.RetailSupplierPaymentCreateManyInput[] = [];
  const expenseRows: Prisma.ExpenseCreateManyInput[] = [];
  const buyQty = (v: V) => (v.spec.qty ? v.spec.qty[1] * 6 : v.price > 20000 ? 4 : v.price > 5000 ? 6 : v.price > 1000 ? 12 : 40);
  const purchasable = forSale.filter((v) => !v.spec.variants || v.name === v.spec.variants.values[0][0] || v.name === v.spec.variants.values[1]?.[0]);
  const choose = (n: number, from: V[], offset: number) => Array.from({ length: n }, (_, i) => from[(offset + i * 3) % from.length]).filter((v, i, a) => a.indexOf(v) === i);
  let poN = 0;
  let grnN = 0;
  const lineTotal = (v: V, qty: number) => {
    const base = r2(qty * v.cost);
    return { base, tax: r2((base * v.gst) / 100), total: r2(base + (base * v.gst) / 100) };
  };

  function purchaseOrder(day: number, sup: number, loc: string, items: V[], status: 'DRAFT' | 'ORDERED', expected: number) {
    const id = randomUUID();
    poN += 1;
    const number = `PO-${pad(poN, 4)}`;
    const lines = items.map((v) => ({ id: randomUUID(), v, qty: buyQty(v), ...lineTotal(v, buyQty(v)) }));
    poRows.push({
      id, businessId, number, supplierId: suppliers[sup].id, locationId: loc, status, orderDate: dayAt(day), expectedDate: dayAt(expected),
      subtotal: r2(lines.reduce((a, l) => a + l.base, 0)), taxAmount: r2(lines.reduce((a, l) => a + l.tax, 0)), total: r2(lines.reduce((a, l) => a + l.total, 0)),
      createdByUserId: buyer.id, createdAt: at(day, 11), updatedAt: at(day, 11), notes: status === 'DRAFT' ? 'Check prices with the supplier before sending' : null,
    });
    for (const l of lines) poItemRows.push({ id: l.id, businessId, poId: id, variantId: l.v.id, description: l.v.label, quantity: l.qty, receivedQty: 0, unitCost: l.v.cost, taxRate: l.v.gst, lineTotal: l.total });
    return { id, number, lines, row: poRows[poRows.length - 1] };
  }

  function supplierPay(sup: number, grnId: string | null, amount: number, day: number, ref: string) {
    const expenseId = randomUUID();
    expenseRows.push({ id: expenseId, businessId, category: 'Purchases (stock)', amount: Math.round(amount), date: dayAt(day), vendor: suppliers[sup].name, description: `Supplier payment · ${ref}`, paymentMethod: METHOD_LABEL.BANK_TRANSFER, createdByUserId: accountant.id, createdAt: at(day, 15) });
    supPayRows.push({ businessId, supplierId: suppliers[sup].id, grnId, amount: r2(amount), date: dayAt(day), method: 'BANK_TRANSFER', reference: ref, expenseId, createdByUserId: accountant.id, createdAt: at(day, 15) });
  }

  function receive(day: number, sup: number, loc: string, po: ReturnType<typeof purchaseOrder> | null, items: { v: V; qty: number; poItemId?: string }[], paid: { share: number; day: number } | null) {
    const id = randomUUID();
    grnN += 1;
    const number = `GRN-${pad(grnN, 4)}`;
    const when = at(day, 15);
    const lines = items.map((it) => ({ ...it, ...lineTotal(it.v, it.qty) }));
    const subtotal = r2(lines.reduce((a, l) => a + l.base, 0));
    const taxAmount = r2(lines.reduce((a, l) => a + l.tax, 0));
    const total = r2(subtotal + taxAmount);
    const amountPaid = paid && paid.day <= 0 ? r2(total * paid.share) : 0;
    const billNo = `${suppliers[sup].name.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase()}/${pad(410 + grnN * 23, 4)}`;
    grnRows.push({
      id, businessId, number, poId: po?.id ?? null, supplierId: suppliers[sup].id, locationId: loc, receivedAt: when, supplierInvoiceNo: billNo, supplierInvoiceDate: dayAt(day - 1),
      dueDate: dayAt(day + suppliers[sup].terms), subtotal, taxAmount, total, amountPaid, receivedByUserId: invMgr.id, createdAt: when,
    });
    on(when.getTime(), () => {
      for (const l of lines) {
        const batchNo = l.v.batch ? `B-${number}` : null;
        const serials = stockIn(l.v, loc, l.qty, when, { type: 'PURCHASE', refType: 'GRN', refId: id, refNumber: number, note: suppliers[sup].name, userId: invMgr.id }, { batchNo: batchNo ?? undefined, expiry: dayAt(day + 365) });
        grnItemRows.push({ businessId, grnId: id, poItemId: l.poItemId ?? null, variantId: l.v.id, description: l.v.label, quantity: l.qty, unitCost: l.v.cost, taxRate: l.v.gst, lineTotal: l.total, batchNo, expiryDate: l.v.batch ? dayAt(day + 365) : null, serials });
      }
    });
    if (amountPaid > 0) supplierPay(sup, id, amountPaid, paid!.day, billNo);
    if (po) {
      for (const l of lines) {
        const item = poItemRows.find((p) => p.id === l.poItemId);
        if (item) item.receivedQty = r3(Number(item.receivedQty ?? 0) + l.qty);
      }
      const done = po.lines.every((pl) => Number(poItemRows.find((p) => p.id === pl.id)!.receivedQty) >= pl.qty);
      po.row.status = done ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    }
  }

  {
    const p1 = purchaseOrder(-58, 0, WH, choose(4, purchasable, 0), 'ORDERED', -55);
    receive(-55, 0, WH, p1, p1.lines.map((l) => ({ v: l.v, qty: l.qty, poItemId: l.id })), { share: 1, day: -40 });
    const p2 = purchaseOrder(-41, 1, MAIN, choose(3, purchasable, 1), 'ORDERED', -38);
    receive(-38, 1, MAIN, p2, p2.lines.map((l) => ({ v: l.v, qty: l.qty, poItemId: l.id })), { share: 1, day: -20 });
    // Partly received, half paid, the rest now overdue (15-day terms).
    const p3 = purchaseOrder(-23, 1, WH, choose(3, purchasable, 5), 'ORDERED', -20);
    const part = (q: number, v: V) => (v.spec.qty || v.unit === 'kg' ? r3(q * 0.6) : Math.max(1, Math.floor(q * 0.6)));
    receive(-20, 1, WH, p3, p3.lines.map((l) => ({ v: l.v, qty: part(l.qty, l.v), poItemId: l.id })), { share: 0.5, day: -5 });
    receive(-9, 2, SECOND, null, choose(2, purchasable, 7).map((v) => ({ v, qty: Math.ceil(buyQty(v) / 2) })), null);
    const fresh = purchasable.filter((v) => v.batch);
    receive(-3, 1, WH, null, (fresh.length ? fresh.slice(0, 2) : choose(2, purchasable, 9)).map((v) => ({ v, qty: buyQty(v) })), null);
    const out = variants.filter((v) => v.spec.scarce === 'out');
    const low = variants.filter((v) => v.spec.scarce === 'low');
    purchaseOrder(-4, 1, MAIN, [...out, ...choose(1, purchasable, 3)], 'ORDERED', 3);
    purchaseOrder(-12, 2, MAIN, [...low, ...choose(1, purchasable, 4)], 'ORDERED', -2);
    purchaseOrder(-1, 0, WH, choose(2, purchasable, 2), 'DRAFT', 7);
  }

  // ── Transfers & adjustments ───────────────────────────────────────────────
  const transferRows: Prisma.RetailStockTransferCreateManyInput[] = [];
  const transferItemRows: Prisma.RetailStockTransferItemCreateManyInput[] = [];
  const movable = forSale.filter((v) => !v.serial && !v.batch);
  function transfer(n: number, day: number, h: number, from: string, to: string, items: V[], receivedAfterH: number | null) {
    const id = randomUUID();
    const number = `TRF-${pad(n, 4)}`;
    const when = at(day, h);
    const landed = receivedAfterH == null ? null : new Date(when.getTime() + receivedAfterH * HOUR);
    transferRows.push({ id, businessId, number, fromLocationId: from, toLocationId: to, status: landed ? 'RECEIVED' : 'IN_TRANSIT', note: landed ? 'Weekly top-up' : 'Weekend stock for the showroom', createdByUserId: invMgr.id, receivedByUserId: landed ? linkId(to === SECOND ? branchMgr : storeMgr) : null, receivedAt: landed, createdAt: when });
    on(when.getTime(), () => {
      for (const v of items) {
        const qty = v.spec.qty ? r3(Math.min(avail(v, from) / 3, v.spec.qty[1] * 3)) : Math.min(Math.floor(avail(v, from) / 3), v.price > 5000 ? 2 : 6);
        if (qty <= 0) continue;
        transferItemRows.push({ businessId, transferId: id, variantId: v.id, quantity: qty });
        stockOut(v, from, qty, when, { type: 'TRANSFER_OUT', refType: 'TRANSFER', refId: id, refNumber: number, userId: invMgr.id });
        if (landed) stockIn(v, to, qty, landed, { type: 'TRANSFER_IN', refType: 'TRANSFER', refId: id, refNumber: number, userId: linkId(to === SECOND ? branchMgr : storeMgr) ?? invMgr.id });
      }
    });
  }
  transfer(1, -30, 10, WH, SECOND, choose(3, movable, 0), 26);
  transfer(2, -1, 16, WH, MAIN, choose(2, movable, 4), null);
  {
    const cheap = movable.filter((v) => v.price < 2000);
    const dmg = cheap[0] ?? movable[0];
    const cnt = cheap[1] ?? movable[1] ?? dmg;
    on(atMs(-14, 18), () => {
      if (dmg && avail(dmg, MAIN) >= 1) stockOut(dmg, MAIN, 1, at(-14, 18), { type: 'DAMAGE', refType: 'ADJUSTMENT', note: 'Damaged · dropped while unpacking', userId: storeMgr.id });
    });
    on(atMs(-7, 19), () => {
      if (cnt) stockIn(cnt, SECOND, 2, at(-7, 19), { type: 'ADJUSTMENT', refType: 'ADJUSTMENT', note: 'Stock count · found in the back room', userId: branchMgr.id });
    });
  }

  // ── Orders ────────────────────────────────────────────────────────────────
  const orderRows: Prisma.RetailOrderCreateManyInput[] = [];
  const itemRows: Prisma.RetailOrderItemCreateManyInput[] = [];
  const eventRows: Prisma.RetailOrderEventCreateManyInput[] = [];
  const payRows: Prisma.RetailOrderPaymentCreateManyInput[] = [];
  const finPayRows: Prisma.PaymentCreateManyInput[] = [];
  const deliveryRows: Prisma.RetailDeliveryCreateManyInput[] = [];
  const loyaltyRows: Prisma.RetailLoyaltyEntryCreateManyInput[] = [];
  const sessions = new Map<string, Session>();
  const tagged = new Map<string, { order: Prisma.RetailOrderCreateManyInput; items: Prisma.RetailOrderItemCreateManyInput[]; lines: { v: V; qty: number }[]; cust: Cust | null; steps: [RetailOrderStatus, number][] }>();
  let orderN = 0;
  let deliveryN = 0;

  const SEQ: Record<string, [RetailOrderStatus, number][]> = {
    POS: [['DRAFT', 0], ['CONFIRMED', 0.005], ['COMPLETED', 0.01]],
    INSTORE: [['CONFIRMED', 0], ['COMPLETED', 1.5]],
    PICKUP: [['PENDING_CONFIRMATION', 0], ['CONFIRMED', 0.4], ['PACKED', 2.5], ['READY_FOR_PICKUP', 2.7], ['COMPLETED', 26]],
    DELIVERY: [['PENDING_CONFIRMATION', 0], ['CONFIRMED', 0.4], ['PACKED', 3.5], ['OUT_FOR_DELIVERY', 20], ['DELIVERED', 23], ['COMPLETED', 24 * 7]],
  };

  function stepsFor(r: OrderReq): [RetailOrderStatus, number][] {
    const kind = r.channel === 'STORE' && r.fulfilment === 'IN_STORE' ? 'POS' : r.fulfilment === 'IN_STORE' ? 'INSTORE' : r.fulfilment;
    let seqs = [...SEQ[kind]];
    if (r.channel === 'WHATSAPP') seqs = [['DRAFT', -0.3], ...seqs];
    let out: [RetailOrderStatus, number][];
    if (r.final === 'CANCELLED') {
      out = [...seqs.filter(([s]) => RANK[s] <= 1), ['CANCELLED', 5]];
    } else if (r.final === 'PROCESSING') {
      out = [...seqs.filter(([s]) => RANK[s] <= 2), ['PROCESSING', 1.5]];
    } else if (r.failed) {
      out = [...seqs.filter(([s]) => RANK[s] <= 5), ['PACKED', 23]];
    } else {
      const i = seqs.findIndex(([s]) => s === r.final);
      out = seqs.slice(0, i + 1);
    }
    // Absolute times, never in the future and always moving forward.
    const times: [RetailOrderStatus, number][] = [];
    for (const [s, h] of out) {
      const prev = times[times.length - 1]?.[1] ?? -Infinity;
      times.push([s, Math.max(past(r.at + h * HOUR), prev + 20_000)]);
    }
    return times;
  }

  function session(loc: string, d: number): Session {
    const k = `${loc}|${d}`;
    let s = sessions.get(k);
    if (!s) {
      const open = d === 0 ? Math.min(atMs(0, 9.75), Date.now() - 3 * HOUR) : atMs(d, 9.75);
      s = {
        id: randomUUID(), locationId: loc, register: 'Counter 1', openedBy: loc === MAIN ? cashier.id : cashier2.id, openedAt: new Date(open),
        closedAt: d === 0 ? null : at(d, 21.25), openingCash: loc === MAIN ? 3000 : 2000, cash: 0, payOut: [],
      };
      if (d < 0 && d % 4 === 0) s.payOut.push({ amount: 180, reason: 'Tea & snacks for staff', at: at(d, 16) });
      if (d < 0 && d % 9 === 0) s.payOut.push({ amount: 120, reason: 'Courier charges', at: at(d, 13) });
      sessions.set(k, s);
    }
    return s;
  }

  function addPayment(o: Prisma.RetailOrderCreateManyInput, cust: Cust | null, method: RetailPayMethod, amount: number, when: number, staffId: string, registerId: string | null) {
    if (amount <= 0) return;
    const finId = randomUUID();
    const reference = method === 'UPI' ? `UPI ${pad(between(100000, 999999), 6)}${pad(between(100000, 999999), 6)}` : method === 'CARD' ? `Card ••${pad(between(1000, 9999), 4)}` : method === 'BANK_TRANSFER' ? `NEFT ${pad(between(10000000, 99999999), 8)}` : null;
    finPayRows.push({ id: finId, businessId, invoiceId: null, customerId: cust?.id ?? walkIn, amount: Math.round(amount), date: new Date(when), method: METHOD_LABEL[method], reference, note: `Order ${o.number}`, createdByUserId: staffId, createdAt: new Date(when) });
    payRows.push({ businessId, orderId: o.id!, method, amount: r2(amount), reference, registerId, financePaymentId: finId, receivedByUserId: staffId, receivedAt: new Date(when) });
    o.amountPaid = r2(Number(o.amountPaid ?? 0) + amount);
  }

  function placeOrder(r: OrderReq) {
    const steps = stepsFor(r);
    const final = steps[steps.length - 1][0];
    const needsStock = r.final !== 'CANCELLED';
    // Only what is on the shelf can be sold (and no line twice).
    const lines: { v: V; qty: number }[] = [];
    for (const l of r.lines) {
      if (lines.some((x) => x.v.id === l.v.id)) continue;
      const free = avail(l.v, r.loc);
      const qty = needsStock ? (l.v.spec.qty || l.v.unit === 'kg' ? r3(Math.min(l.qty, free)) : Math.min(l.qty, Math.floor(free))) : Math.min(l.qty, Math.max(1, Math.floor(free)));
      if (qty > 0 && free > 0) lines.push({ v: l.v, qty });
    }
    if (!lines.length) return;

    const priceLines: PriceLine[] = lines.map((l, i) => ({ key: String(i), unitPrice: l.v.price, quantity: l.qty, discount: 0, taxRate: l.v.gst, taxInclusive: true, categoryId: l.v.categoryId, productId: l.v.productId }));
    const preTax = eligibleValue(priceLines, 'ORDER', [], []);
    const gross = r2(priceLines.reduce((a, l) => a + l.unitPrice * l.quantity, 0));
    const manual = r.manualPct ? r2((preTax * r.manualPct) / 100) : 0;
    let promoUsed: Promo | null = null;
    let promoAmt = 0;
    if (r.promo && gross >= r.promo.min) {
      const elig = eligibleValue(priceLines, r.promo.scope, r.promo.categoryIds, []);
      promoAmt = Math.min(promoAmount(r.promo.type, r.promo.value, elig, r.promo.max), r2(preTax - manual));
      if (promoAmt > 0) promoUsed = r.promo;
      else promoAmt = 0;
    }
    let redeemed = 0;
    if (r.redeem && r.cust && r.cust.points >= Math.max(r.redeem, settings.loyalty.minRedeem)) {
      redeemed = Math.min(r.redeem, Math.floor(((preTax - manual - promoAmt) * settings.loyalty.maxRedeemPct) / 100));
    }
    const delivery = r.fulfilment === 'DELIVERY' ? deliveryChargeFor(settings.delivery, gross) : 0;
    const priced = priceOrder(priceLines, { orderDiscount: manual + promoAmt, loyaltyValue: redeemed, deliveryCharge: delivery });

    orderN += 1;
    const id = randomUUID();
    const number = `ORD-${pad(orderN, 5)}`;
    const time = (s: RetailOrderStatus) => steps.find(([x]) => x === s)?.[1];
    const confirmedAt = steps.find(([s]) => RANK[s] >= 2)?.[1];
    const completedAt = time('DELIVERED') ?? time('COMPLETED');
    const shipStep = steps.find(([s]) => SHIPPED.includes(s));
    const deducted = !!shipStep && final !== 'CANCELLED';
    const reserved = !deducted && (final === 'CONFIRMED' || final === 'PROCESSING');
    const stockState: RetailStockState = deducted ? 'DEDUCTED' : reserved ? 'RESERVED' : 'NONE';
    const d = Math.floor((r.at - istToday().getTime() + 5.5 * HOUR) / DAY);
    const reg = r.channel === 'STORE' && r.fulfilment === 'IN_STORE' ? session(r.loc, d) : null;

    const o: Prisma.RetailOrderCreateManyInput = {
      id, businessId, number, channel: r.channel, status: final, fulfilment: r.fulfilment, locationId: r.loc,
      customerId: r.cust?.id ?? null, customerName: r.cust?.name ?? null, customerPhone: r.cust?.phone ?? null,
      ...(r.fulfilment === 'DELIVERY' && r.cust ? { shippingAddress: r.cust.addr as unknown as Prisma.InputJsonValue } : {}),
      conversationId: r.channel === 'WHATSAPP' && r.cust ? convFor(r.cust).id : null,
      assignedUserId: r.staff.id, createdByUserId: r.staff.id, registerId: reg?.id ?? null, externalRef: r.externalRef ?? null,
      subtotal: priced.subtotal, itemDiscount: priced.itemDiscount, orderDiscount: priced.orderDiscount, promotionId: promoUsed?.id ?? null, couponCode: promoUsed?.code ?? null,
      loyaltyRedeemed: redeemed, loyaltyValue: priced.loyaltyValue, loyaltyEarned: 0, taxAmount: priced.taxAmount, deliveryCharge: priced.deliveryCharge, roundOff: priced.roundOff,
      total: priced.total, amountPaid: 0, amountRefunded: 0, paymentStatus: 'UNPAID', stockState, notes: r.notes ?? null, cancelReason: r.cancelReason ?? null,
      confirmedAt: confirmedAt ? new Date(confirmedAt) : null, completedAt: completedAt ? new Date(completedAt) : null, cancelledAt: final === 'CANCELLED' ? new Date(steps[steps.length - 1][1]) : null,
      createdAt: new Date(steps[0][1]), updatedAt: new Date(steps[steps.length - 1][1]),
    };

    const items = lines.map((l, i) => {
      const p = priced.lines[i];
      const itemId = randomUUID();
      let serials: string[] = [];
      let picks: { batchNo: string; quantity: number; expiryDate: string | null }[] = [];
      if (deducted) {
        ({ serials, picks } = stockOut(l.v, r.loc, l.qty, new Date(shipStep![1]), { type: 'SALE', refType: 'ORDER', refId: id, refNumber: number, userId: r.staff.id }, itemId));
      } else if (reserved) {
        held.set(key(l.v.id, r.loc), r3((held.get(key(l.v.id, r.loc)) ?? 0) + l.qty));
      }
      return {
        id: itemId, businessId, orderId: id, variantId: l.v.id, productName: l.v.spec.name, variantName: l.v.name === 'Default' ? null : l.v.name, sku: l.v.sku, unit: l.v.unit,
        quantity: l.qty, unitPrice: l.v.price, taxInclusive: true, discount: 0, taxRate: l.v.gst, taxableValue: p.taxableValue, taxAmount: p.taxAmount, lineTotal: p.lineTotal,
        unitCost: l.v.cost, returnedQty: 0, serials: serials as Prisma.InputJsonValue, batches: picks as unknown as Prisma.InputJsonValue,
      } satisfies Prisma.RetailOrderItemCreateManyInput;
    });

    // Status history.
    for (const [s, t] of steps) {
      const note =
        s === 'DRAFT' && reg ? `POS sale · ${reg.register}`
          : s === 'DRAFT' ? 'Order draft from WhatsApp chat'
            : s === 'CANCELLED' ? r.cancelReason ?? 'Cancelled'
              : r.failed && s === 'PACKED' && t === steps[steps.length - 1][1] ? `Delivery attempt failed: ${r.failed}`
                : null;
      eventRows.push({ businessId, orderId: id, status: s, note, notified: r.channel === 'WHATSAPP' && ['CONFIRMED', 'OUT_FOR_DELIVERY', 'READY_FOR_PICKUP', 'DELIVERED', 'CANCELLED'].includes(s), userId: r.staff.id, at: new Date(t) });
    }

    // Loyalty points redeemed at the order.
    if (redeemed && r.cust) {
      r.cust.points -= redeemed;
      loyaltyRows.push({ businessId, customerId: r.cust.id, points: -redeemed, reason: 'REDEEM', orderId: id, userId: r.staff.id, createdAt: new Date(steps[0][1]) });
    }

    // Payments.
    const total = priced.total;
    const p = r.pay;
    if (p.kind === 'pos' && completedAt) {
      const when = completedAt - 10_000;
      if (p.methods.length === 2) {
        const first = Math.round(total * 0.6);
        addPayment(o, r.cust, p.methods[0], first, when, r.staff.id, reg?.id ?? null);
        addPayment(o, r.cust, p.methods[1], r2(total - first), when, r.staff.id, reg?.id ?? null);
      } else addPayment(o, r.cust, p.methods[0], total, when, r.staff.id, reg?.id ?? null);
      if (reg) reg.cash = r2(reg.cash + payRows.filter((x) => x.orderId === id && x.method === 'CASH').reduce((a, x) => a + Number(x.amount), 0));
    } else if (p.kind === 'prepaid' && confirmedAt) {
      addPayment(o, r.cust, p.method, total, confirmedAt - 60_000, r.staff.id, null);
    } else if (p.kind === 'cod' && completedAt) {
      addPayment(o, r.cust, 'COD', total, completedAt, linkId(rider) ?? r.staff.id, null);
    } else if (p.kind === 'atPickup' && time('COMPLETED')) {
      addPayment(o, r.cust, p.method, total, time('COMPLETED')!, r.staff.id, null);
    } else if (p.kind === 'credit') {
      const when = r.at + p.afterDays * DAY;
      if (when < Date.now() && p.share > 0) addPayment(o, r.cust, 'BANK_TRANSFER', r2(total * p.share), when, accountant.id, null);
    }
    o.paymentStatus = payStatus(total, Number(o.amountPaid), 0);

    // Delivery.
    if (r.fulfilment === 'DELIVERY' && shipStep && final !== 'CANCELLED') {
      deliveryN += 1;
      const out = time('OUT_FOR_DELIVERY');
      const delivered = time('DELIVERED');
      const cod = r2(Math.max(0, total - (p.kind === 'cod' ? 0 : Number(o.amountPaid))));
      deliveryRows.push({
        businessId, number: `DLV-${pad(deliveryN, 4)}`, orderId: id,
        status: delivered ? 'DELIVERED' : r.failed ? 'FAILED' : out ? 'OUT_FOR_DELIVERY' : r.assigned ? 'ASSIGNED' : 'PENDING',
        assignedUserId: out || delivered || r.failed || r.assigned ? linkId(rider) : null,
        address: { name: r.cust?.name ?? null, ...(r.cust?.addr ?? {}) } as Prisma.InputJsonValue, scheduledFor: out ? new Date(out) : null,
        charge: priced.deliveryCharge, codAmount: p.kind === 'cod' ? total : cod, codCollected: delivered && p.kind === 'cod' ? total : 0,
        attempts: r.failed ? 1 : delivered || out ? 1 : 0, failReason: r.failed ?? null,
        podName: delivered ? (chance(0.7) ? r.cust?.name ?? 'Customer' : 'Family member') : null, podNote: delivered ? pick(['Handed over at the door', 'Left with the security at the gate', 'Installed and demo given', 'Customer checked the item']) : null,
        pickedUpAt: out ? new Date(out - 30 * MIN) : null, deliveredAt: delivered ? new Date(delivered) : null,
        createdAt: new Date(shipStep[1]), updatedAt: new Date(steps[steps.length - 1][1]),
      });
    }

    // Completed sale: loyalty points and the customer's history.
    if (completedAt && r.cust) {
      const points = settings.loyalty.enabled ? Math.floor(((total - priced.deliveryCharge) / 100) * settings.loyalty.pointsPer100) : 0;
      o.loyaltyEarned = points;
      r.cust.points += points;
      r.cust.spent = r2(r.cust.spent + total);
      r.cust.orders += 1;
      r.cust.last = new Date(completedAt);
      if (points > 0) loyaltyRows.push({ businessId, customerId: r.cust.id, points, reason: 'EARN', orderId: id, userId: r.staff.id, createdAt: new Date(completedAt) });
    }
    if (r.cust) r.cust.firstOrder = false;

    orderRows.push(o);
    itemRows.push(...items);
    if (r.tag) tagged.set(r.tag, { order: o, items, lines, cust: r.cust, steps });
    if (r.channel === 'WHATSAPP' && r.cust) chatAboutOrder(r, o, lines, steps);
  }

  // WhatsApp conversation around an order.
  function chatAboutOrder(r: OrderReq, o: Prisma.RetailOrderCreateManyInput, lines: { v: V; qty: number }[], steps: [RetailOrderStatus, number][]) {
    const c = convFor(r.cust!);
    const t0 = steps[0][1];
    const name = firstName(r.cust!.name);
    const items = lines.map((l) => (l.qty > 1 ? `${l.qty} × ${l.v.label}` : l.v.label)).join(', ');
    const store = storeName[r.loc] ?? 'store';
    const delivery = r.fulfilment === 'DELIVERY';
    say(c, 'IN', t0 - 25 * MIN, lines.length > 1 ? `Hi, do you have ${lines[0].v.label} and ${lines[1].v.label}? Please share the price.` : `Hi, is ${lines[0].v.label} available? What is the price?`);
    say(c, 'OUT', t0 - 18 * MIN, `Hi ${name}! Yes, ${lines[0].v.label} is in stock at our ${store} for ${inr(lines[0].v.price)}. Shall I book it ${delivery ? 'for home delivery' : 'for pickup'}?`);
    say(c, 'IN', t0 - 9 * MIN, delivery ? `Yes please, deliver to ${r.cust!.addr.line2}.` : `Yes, I'll pick it up from the store.`);
    const status = (s: RetailOrderStatus) => steps.find(([x]) => x === s)?.[1];
    if (status('PENDING_CONFIRMATION') && !status('CONFIRMED') && !status('CANCELLED')) {
      say(c, 'OUT', status('PENDING_CONFIRMATION')! + 2 * MIN, `I've noted order ${o.number}: ${items}. Total ${inr(Number(o.total))}. Please reply YES to confirm.`, { orderId: o.id });
    } else if (steps[steps.length - 1][0] === 'DRAFT') {
      say(c, 'OUT', t0 + 2 * MIN, `Sure ${name}, preparing your order now. I'll share the total in a minute.`);
    }
    if (status('CONFIRMED')) {
      const prepaid = r.pay.kind === 'prepaid';
      say(c, 'OUT', status('CONFIRMED')! + MIN, `Your order ${o.number} is confirmed ✅ Total ${inr(Number(o.total))}. ${prepaid ? 'Payment received, thank you!' : delivery ? 'You can pay by cash or UPI on delivery.' : 'Please pay at the counter when you collect it.'}`, { orderId: o.id });
    }
    if (status('READY_FOR_PICKUP')) say(c, 'OUT', status('READY_FOR_PICKUP')! + MIN, `Order ${o.number} is packed and ready for pickup at our ${store}.`, { orderId: o.id });
    if (status('OUT_FOR_DELIVERY')) say(c, 'OUT', status('OUT_FOR_DELIVERY')! + MIN, `Order ${o.number} is out for delivery 🚚 Our delivery partner will call you before arriving.`, { orderId: o.id });
    if (status('DELIVERED')) {
      say(c, 'OUT', status('DELIVERED')! + 2 * MIN, `Order ${o.number} has been delivered. Thank you for shopping with us! 🙏`, { orderId: o.id });
      if (chance(0.5)) say(c, 'IN', status('DELIVERED')! + 40 * MIN, 'Received, thank you!');
    }
    if (status('CANCELLED')) {
      say(c, 'IN', status('CANCELLED')! - 30 * MIN, 'Please cancel my order, I will buy it later.');
      say(c, 'OUT', status('CANCELLED')! + MIN, `No problem, ${name}. Order ${o.number} is cancelled.`, { orderId: o.id });
    }
  }

  // Baskets: a few lines, weighted by how often items sell (big-ticket items less often).
  const weight = (v: V) => v.spec.pop * (v.price > 20000 ? 0.35 : v.price > 5000 ? 0.6 : 1) / (v.spec.variants ? v.spec.variants.values.length : 1);
  const totalW = forSale.reduce((a, v) => a + weight(v), 0);
  const draw = (): V => {
    let x = rand() * totalW;
    for (const v of forSale) if ((x -= weight(v)) <= 0) return v;
    return forSale[forSale.length - 1];
  };
  const qtyFor = (v: V) => {
    if (v.spec.qty) {
      const [lo, hi, step] = v.spec.qty;
      return r3(lo + step * Math.floor(rand() * ((hi - lo) / step + 1)));
    }
    return v.price < 600 ? between(1, 4) : v.price < 2500 ? between(1, 2) : 1;
  };
  const basket = (n = chance(0.62) ? 1 : chance(0.7) ? 2 : 3) => Array.from({ length: n }, () => {
    const v = draw();
    return { v, qty: qtyFor(v) };
  });
  const posPay = (): PayPlan => {
    const x = rand();
    return { kind: 'pos', methods: x < 0.38 ? ['CASH'] : x < 0.78 ? ['UPI'] : x < 0.92 ? ['CARD'] : ['UPI', 'CASH'] };
  };

  // Counter sales: every day in both stores, busier at weekends.
  for (let d = -59; d <= 0; d++) {
    const weekend = [0, 6].includes(dayAt(d).getUTCDay());
    for (const [loc, lo, hi, who] of [[MAIN, 1, 3, cashier], [SECOND, 0, 2, cashier2]] as const) {
      let n = between(lo, hi) + (weekend ? 1 : 0);
      const times: number[] = [];
      if (d === 0) {
        const open = Math.min(atMs(0, 9.75), Date.now() - 3 * HOUR);
        const span = Date.now() - 12 * MIN - open;
        n = Math.max(1, n);
        for (let i = 0; i < n; i++) times.push(open + 15 * MIN + rand() * Math.max(0, span - 15 * MIN));
      } else for (let i = 0; i < n; i++) times.push(atMs(d, 10.5 + rand() * 10));
      for (const t of times.sort((a, b) => a - b)) {
        const cust = chance(0.38) ? pick(custs) : null;
        const promoNow = cust?.segment === 'VIP' && chance(0.3) ? promo.vip : cust?.segment === 'New' && cust.firstOrder ? promo.welcome : weekend && d >= -24 && d <= -10 ? promo.sale : null;
        const redeem = cust?.segment === 'VIP' && cust.points >= 100 && chance(0.25) ? 100 : 0;
        on(t, () => placeOrder({ at: t, channel: 'STORE', final: 'COMPLETED', fulfilment: 'IN_STORE', loc, cust, lines: basket(), pay: posPay(), staff: who, promo: promoNow, redeem }));
      }
    }
  }

  // Online orders (website, Instagram, Facebook, marketplace), delivered.
  for (let d = -58; d <= -6; d++) {
    if (!chance(0.36)) continue;
    const x = rand();
    const channel: RetailChannel = x < 0.45 ? 'WEBSITE' : x < 0.7 ? 'INSTAGRAM' : x < 0.8 ? 'FACEBOOK' : 'MARKETPLACE';
    const cust = pick(regulars);
    const t = atMs(d, 9 + rand() * 9);
    on(t, () => placeOrder({
      at: t, channel, final: d < -8 ? 'COMPLETED' : 'DELIVERED', fulfilment: 'DELIVERY', loc: channel === 'MARKETPLACE' ? WH : MAIN, cust, lines: basket(chance(0.7) ? 1 : 2),
      pay: chance(0.55) ? { kind: 'prepaid', method: chance(0.75) ? 'UPI' : 'CARD' } : { kind: 'cod' }, staff: storeMgr,
      externalRef: channel === 'MARKETPLACE' ? `MP-${pad(between(100, 999), 3)}-${pad(between(1000000, 9999999), 7)}` : undefined,
      promo: cust.segment === 'VIP' && chance(0.4) ? promo.vip : null,
    }));
  }

  // WhatsApp orders, delivered or picked up.
  for (let d = -57; d <= -5; d++) {
    if (!chance(0.32)) continue;
    const cust = pick(waCusts.filter((c) => c.segment !== 'New'));
    const pickup = chance(0.3);
    const t = atMs(d, 10 + rand() * 8);
    on(t, () => placeOrder({
      at: t, channel: 'WHATSAPP', final: pickup ? 'COMPLETED' : d < -8 ? 'COMPLETED' : 'DELIVERED', fulfilment: pickup ? 'PICKUP' : 'DELIVERY', loc: d % 3 === 0 ? SECOND : MAIN, cust,
      lines: basket(chance(0.65) ? 1 : 2), pay: pickup ? { kind: 'atPickup', method: chance(0.6) ? 'UPI' : 'CASH' } : chance(0.6) ? { kind: 'prepaid', method: 'UPI' } : { kind: 'cod' }, staff: cashier,
    }));
  }

  // Wholesale on credit from the warehouse (5% trade discount).
  const bulk = movable.filter((v) => v.price < 8000);
  ([[-50, 1, 12], [-36, 1, 14], [-22, 0.5, 10], [-8, 0, 0]] as const).forEach(([d, share, after], i) => {
    const t = atMs(d, 11.5);
    const lines = choose(3, bulk.length ? bulk : movable, i * 2).map((v) => ({ v, qty: v.spec.qty ? v.spec.qty[1] * 2 : v.price < 1000 ? between(15, 30) : between(4, 8) }));
    on(t, () => placeOrder({ at: t, channel: 'WHOLESALE', final: 'COMPLETED', fulfilment: 'IN_STORE', loc: WH, cust: wholesale, lines, pay: { kind: 'credit', share, afterDays: after }, staff: storeMgr, manualPct: 5, notes: `Trade order · ${wsContact}` }));
  });

  // Orders in progress right now, one or two in every status.
  const mid = forSale.filter((v) => v.price >= 400 && v.price <= 20000 && !v.spec.qty);
  // Something on the shelf at that store when the order comes in.
  const midPick = (i: number, loc: string) => {
    const pool = mid.length ? mid : forSale;
    for (let k = 0; k < pool.length; k++) {
      const v = pool[(i * 5 + k) % pool.length];
      if (avail(v, loc) >= 2) return v;
    }
    return pool[(i * 5) % pool.length];
  };
  const ago = (m: number) => Date.now() - m * MIN;
  const live: (Omit<OrderReq, 'lines'> & { lines?: OrderReq['lines'] })[] = [
    { at: ago(40), channel: 'WHATSAPP', final: 'DRAFT', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Nandhini'), pay: { kind: 'none' }, staff: cashier, promo: promo.welcome },
    { at: ago(190), channel: 'WHATSAPP', final: 'PENDING_CONFIRMATION', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Kavitha'), pay: { kind: 'none' }, staff: cashier },
    { at: ago(320), channel: 'WEBSITE', final: 'PENDING_CONFIRMATION', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Rahul'), pay: { kind: 'none' }, staff: storeMgr },
    { at: atMs(-1, 17), channel: 'WHATSAPP', final: 'CONFIRMED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Arjun'), pay: { kind: 'prepaid', method: 'UPI' }, staff: cashier },
    { at: atMs(-1, 12), channel: 'WEBSITE', final: 'PROCESSING', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Sneha'), pay: { kind: 'prepaid', method: 'CARD' }, staff: storeMgr },
    { at: atMs(-1, 11), channel: 'WHATSAPP', final: 'PACKED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Mohammed'), pay: { kind: 'cod' }, staff: cashier, assigned: true },
    { at: atMs(-2, 13), channel: 'INSTAGRAM', final: 'PACKED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Vijay'), pay: { kind: 'cod' }, staff: storeMgr, failed: 'Customer not reachable on phone; house locked' },
    { at: atMs(-1, 15), channel: 'WHATSAPP', final: 'READY_FOR_PICKUP', fulfilment: 'PICKUP', loc: SECOND, cust: custBy('Priya'), pay: { kind: 'none' }, staff: cashier2 },
    { at: atMs(-1, 10), channel: 'WEBSITE', final: 'OUT_FOR_DELIVERY', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Suresh'), pay: { kind: 'cod' }, staff: storeMgr },
    { at: atMs(-1, 13), channel: 'WHATSAPP', final: 'OUT_FOR_DELIVERY', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Lakshmi'), pay: { kind: 'prepaid', method: 'UPI' }, staff: cashier, promo: promo.vip },
    { at: atMs(-3, 12), channel: 'WHATSAPP', final: 'CANCELLED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Fathima'), pay: { kind: 'none' }, staff: cashier, cancelReason: 'Customer postponed the purchase' },
    { at: atMs(-12, 16), channel: 'WEBSITE', final: 'CANCELLED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Harish'), pay: { kind: 'none' }, staff: storeMgr, cancelReason: 'No answer to the confirmation call for 24 hours' },
    { at: atMs(-20, 11), channel: 'WEBSITE', final: 'DELIVERED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Priya'), pay: { kind: 'prepaid', method: 'UPI' }, staff: storeMgr, tag: 'returned' },
    { at: atMs(-6, 12), channel: 'WHATSAPP', final: 'DELIVERED', fulfilment: 'DELIVERY', loc: MAIN, cust: custBy('Divya'), pay: { kind: 'prepaid', method: 'UPI' }, staff: cashier, tag: 'complaint' },
  ];
  live.forEach((r, i) => on(r.at, () => placeOrder({ ...r, lines: r.lines ?? [{ v: midPick(i, r.loc), qty: 1 }, ...(i % 3 === 0 ? [{ v: midPick(i + 7, r.loc), qty: 1 }] : [])] })));

  // ── Run the two months ────────────────────────────────────────────────────
  timeline.sort((a, b) => a.t - b.t || a.seq - b.seq);
  for (const e of timeline) e.run();

  // ── Returns ───────────────────────────────────────────────────────────────
  const returnRows: Prisma.RetailReturnCreateManyInput[] = [];
  const returnItemRows: Prisma.RetailReturnItemCreateManyInput[] = [];
  const refundRows: Prisma.RetailRefundCreateManyInput[] = [];
  const returned = tagged.get('returned');
  if (returned) {
    const { order: o, items, lines } = returned;
    const id = randomUUID();
    const requested = atMs(-16, 12);
    const done = atMs(-15, 16);
    const amount = r2(items.reduce((a, it) => a + Number(it.lineTotal), 0));
    returnRows.push({
      id, businessId, number: 'RET-0001', orderId: o.id!, customerId: o.customerId, status: 'COMPLETED', reason: `Changed mind: ${lines[0].v.label} did not suit the room`, resolution: 'REFUND',
      restock: true, refundAmount: amount, notes: 'Item unused, in original box', decisionNote: 'Approved: unopened, within 7 days', requestedByUserId: storeMgr.id, decidedByUserId: storeMgr.id,
      decidedAt: new Date(requested + 2 * HOUR), completedAt: new Date(done), createdAt: new Date(requested),
    });
    items.forEach((it, i) => {
      returnItemRows.push({ businessId, returnId: id, orderItemId: it.id!, quantity: it.quantity, condition: 'RESALEABLE', amount: it.lineTotal, serials: it.serials });
      it.returnedQty = it.quantity;
      const sold = it.serials as unknown as string[];
      const picks = it.batches as unknown as { batchNo: string }[];
      stockIn(lines[i].v, o.locationId, Number(it.quantity), new Date(done), { type: 'RETURN', refType: 'RETURN', refId: id, refNumber: 'RET-0001', note: 'Customer return', userId: storeMgr.id }, { serials: sold.length ? sold : undefined, batchNo: picks[0]?.batchNo });
    });
    const expenseId = randomUUID();
    expenseRows.push({ id: expenseId, businessId, category: 'Customer refunds', amount: Math.round(amount), date: dayAt(-15), vendor: o.customerName ?? 'Customer', description: `Customer return · order ${o.number}`, paymentMethod: METHOD_LABEL.UPI, createdByUserId: storeMgr.id, createdAt: new Date(done) });
    refundRows.push({ businessId, orderId: o.id!, returnId: id, amount, method: 'UPI', reference: `UPI refund ${pad(between(100000, 999999), 6)}`, reason: 'Customer return', expenseId, createdByUserId: storeMgr.id, at: new Date(done) });
    o.status = 'RETURNED';
    o.amountRefunded = amount;
    o.paymentStatus = payStatus(Number(o.total), Number(o.amountPaid), amount);
    o.updatedAt = new Date(done);
    eventRows.push({ businessId, orderId: o.id!, status: 'RETURNED', note: `RET-0001 completed · refund ${amount} (UPI)`, userId: storeMgr.id, at: new Date(done) });
  }
  const complaint = tagged.get('complaint');
  if (complaint) {
    const { order: o, items, lines, cust } = complaint;
    const when = atMs(-1, 18);
    returnRows.push({
      id: randomUUID(), businessId, number: 'RET-0002', orderId: o.id!, customerId: o.customerId, status: 'REQUESTED', reason: `${lines[0].v.label} ${theme.defect}`, resolution: 'REPLACEMENT',
      restock: false, refundAmount: 0, notes: 'Customer sent photos on WhatsApp', requestedByUserId: cashier.id, createdAt: new Date(when),
    });
    const ret = returnRows[returnRows.length - 1];
    returnItemRows.push({ businessId, returnId: ret.id!, orderItemId: items[0].id!, quantity: 1, condition: 'DAMAGED', amount: r2(Number(items[0].lineTotal) / Number(items[0].quantity)), serials: (items[0].serials as unknown as string[]).slice(0, 1) });
    if (cust) {
      const c = convFor(cust);
      say(c, 'IN', when - 20 * MIN, `Hi, the ${lines[0].v.label} I bought ${theme.defect}. Can you replace it?`);
      say(c, 'IN', when - 18 * MIN, '[Photo]', { type: 'image', media: { mimeType: 'image/jpeg', caption: 'Photo of the item' } as Prisma.InputJsonValue });
      say(c, 'OUT', when + 3 * MIN, `So sorry about that, ${firstName(cust.name)}! We've raised return request RET-0002 for a replacement. Our team will call you to arrange the pickup.`);
    }
  }

  // ── New WhatsApp enquiries nobody has answered yet ────────────────────────
  const star = forSale.find((v) => v.price > 5000) ?? forSale[0];
  const popular = [...forSale].sort((a, b) => weight(b) - weight(a))[0];
  const stranger = { id: randomUUID(), waId: '919962044321', profileName: 'Ganesh M', customerId: null as string | null, msgs: [] as Prisma.RetailWaMessageCreateManyInput[], assigned: null as string | null };
  conv.set('stranger', stranger);
  say(stranger, 'IN', ago(55), `Hello, is ${popular.label} in stock? What is your best price?`);
  say(stranger, 'IN', ago(52), `Do you deliver to ${localities[3]}?`);
  const harish = convFor(custBy('Harish'));
  harish.assigned = null;
  say(harish, 'IN', ago(130), `Hi, any offers on ${star.label} this week?`);

  // A festive WhatsApp campaign 25 days ago (approved template, opted-in customers only).
  const campaignId = randomUUID();
  const campaignTo = waCusts.slice(0, 9);
  for (const c of campaignTo) {
    const x = convFor(c);
    say(x, 'OUT', atMs(-25, 11) + campaignTo.indexOf(c) * 4000, `Hi ${firstName(c.name)}, our festive offers are live! Up to 30% off on ${theme.categories[Object.keys(theme.categories)[0]][0]} and more. Visit us or reply here to order.`, {
      type: 'template', templateName: 'festive_offer', templateLang: 'en', templateParams: [firstName(c.name)] as Prisma.InputJsonValue, campaignId, sentByUserId: storeMgr.id,
      status: chance(0.7) ? 'READ' : 'DELIVERED',
    });
  }

  // ── Write it all ──────────────────────────────────────────────────────────
  // Finance invoices for every confirmed order (same shape as the app's ensureInvoice).
  const invoiceTaken = new Set((await prisma.invoice.findMany({ where: { businessId }, select: { number: true } })).map((i) => i.number));
  let invN = invoiceTaken.size;
  const nextInvoice = () => {
    for (;;) {
      invN += 1;
      const n = `INV-${pad(invN, 4)}`;
      if (!invoiceTaken.has(n)) return n;
    }
  };
  const invoiceRows: Prisma.InvoiceCreateManyInput[] = [];
  for (const o of orderRows.filter((x) => x.confirmedAt).sort((a, b) => (a.confirmedAt as Date).getTime() - (b.confirmedAt as Date).getTime())) {
    const id = randomUUID();
    const items = itemRows.filter((i) => i.orderId === o.id);
    const total = Math.round(Number(o.total));
    const taxAmount = Math.round(Number(o.taxAmount));
    const paid = Math.max(0, Math.min(total, Math.round(Number(o.amountPaid) - Number(o.amountRefunded ?? 0))));
    const lines = items.map((i) => ({ description: `${i.productName}${i.variantName ? ` (${i.variantName})` : ''} · ${i.sku}`, quantity: Number(i.quantity), rate: r2(Number(i.taxableValue) / Math.max(0.001, Number(i.quantity))) }));
    if (Number(o.deliveryCharge) > 0) lines.push({ description: 'Delivery charge', quantity: 1, rate: Number(o.deliveryCharge) });
    if (Number(o.roundOff) !== 0) lines.push({ description: 'Round off', quantity: 1, rate: Number(o.roundOff) });
    const issue = o.confirmedAt as Date;
    invoiceRows.push({
      id, businessId, number: nextInvoice(), customerId: o.customerId ?? walkIn, issueDate: issue,
      dueDate: o.channel === 'WHOLESALE' ? new Date(issue.getTime() + settings.creditDays * DAY) : issue,
      status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT', category: 'RETAIL', items: lines as unknown as Prisma.InputJsonValue,
      subtotal: total - taxAmount, taxRate: total - taxAmount > 0 ? Math.round((taxAmount / (total - taxAmount)) * 10000) / 100 : 0, taxAmount, total, amountPaid: paid,
      notes: `${CHANNEL_LABEL[o.channel]} order ${o.number}`, createdAt: issue,
    });
    o.invoiceId = id;
  }
  const invoiceOf = new Map(orderRows.map((o) => [o.id!, o.invoiceId ?? null]));
  for (const f of finPayRows) {
    const orderId = payRows.find((p) => p.financePaymentId === f.id)!.orderId;
    f.invoiceId = invoiceOf.get(orderId) ?? null;
  }

  // Register shifts with their cash count.
  const sessionRows: Prisma.RetailRegisterSessionCreateManyInput[] = [];
  const cashRows: Prisma.RetailCashEntryCreateManyInput[] = [];
  for (const s of sessions.values()) {
    const out = r2(s.payOut.reduce((a, x) => a + x.amount, 0));
    const expected = r2(s.openingCash + s.cash - out);
    const diff = s.closedAt ? pick([0, 0, 0, 0, 0, 0, -50, 20, -10]) : 0;
    sessionRows.push({
      id: s.id, businessId, locationId: s.locationId, register: s.register, status: s.closedAt ? 'CLOSED' : 'OPEN', openedByUserId: s.openedBy, openedAt: s.openedAt, openingCash: s.openingCash,
      closedByUserId: s.closedAt ? s.openedBy : null, closedAt: s.closedAt, expectedCash: s.closedAt ? expected : null, countedCash: s.closedAt ? r2(expected + diff) : null,
      difference: s.closedAt ? diff : null, notes: diff < 0 ? 'Short: checked the drawer twice' : null,
    });
    for (const p of s.payOut) cashRows.push({ businessId, sessionId: s.id, type: 'PAY_OUT', amount: p.amount, reason: p.reason, userId: s.openedBy, at: p.at });
  }

  // Operating expenses for the last three months.
  for (let m = 0; m < 3; m++) {
    const d = -m * 30 - 2;
    const e = (category: string, amount: number, day: number, vendor: string, description: string, paymentMethod = 'Bank transfer') =>
      expenseRows.push({ businessId, category, amount, date: dayAt(day), vendor, description, paymentMethod, createdByUserId: accountant.id, createdAt: at(day, 12) });
    e('Rent', showcase ? 85000 : 65000, d, 'Landlord', `${storeName[MAIN]} rent`);
    e('Rent', 45000, d, 'Landlord', `${storeName[SECOND]} rent`);
    e('Rent', 30000, d, 'Landlord', 'Warehouse rent');
    e('Salaries', payroll, d - 1, 'Staff', 'Monthly payroll');
    e('Utilities', 21000 + m * 1800, d - 5, 'Electricity board', 'Electricity, both stores & warehouse', 'UPI');
    e('Marketing', 18000, d - 8, 'Meta & Google Ads', 'Online ads and boosted posts', 'Card');
    e('Packaging', 6500 + m * 400, d - 11, 'Packaging supplier', 'Carry bags, boxes and tape', 'UPI');
    if (m === 1) e('Repairs & maintenance', 4200, d - 14, 'Local electrician', 'Showroom lighting repair', 'Cash');
  }

  await prisma.retailPromotion.createMany({
    data: ([
      { id: promo.sale.id, businessId, name: promo.sale.name, type: 'PERCENT', value: 5, scope: 'CATEGORY', categoryIds: firstParentSubs as Prisma.InputJsonValue, startsAt: at(-24, 9), endsAt: at(-10, 22), active: true, createdByUserId: storeMgr.id, createdAt: at(-26, 12) },
      { id: promo.welcome.id, businessId, name: promo.welcome.name, code: 'WELCOME200', type: 'FLAT', value: 200, minOrderValue: 1999, perCustomerLimit: 1, segments: ['New'] as Prisma.InputJsonValue, startsAt: at(-60, 9), active: true, createdByUserId: storeMgr.id, createdAt: at(-60, 9) },
      { id: promo.vip.id, businessId, name: promo.vip.name, code: 'VIP10', type: 'PERCENT', value: 10, minOrderValue: 1000, maxDiscount: 3000, segments: ['VIP'] as Prisma.InputJsonValue, startsAt: at(-45, 9), active: true, createdByUserId: storeMgr.id, createdAt: at(-45, 9) },
      { id: festiveId, businessId, name: 'Festive Bonanza', type: 'PERCENT', value: 8, minOrderValue: 5000, maxDiscount: 4000, startsAt: at(6, 9), endsAt: at(20, 22), active: true, createdByUserId: storeMgr.id, createdAt: at(-2, 12) },
    ] as Prisma.RetailPromotionCreateManyInput[]).map((p) => ({ ...p, usedCount: orderRows.filter((o) => o.promotionId === p.id && o.status !== 'CANCELLED' && o.status !== 'DRAFT').length })),
  });

  // Conversations need their final state from the messages.
  const convRows: Prisma.RetailWaConversationCreateManyInput[] = [];
  const msgRows: Prisma.RetailWaMessageCreateManyInput[] = [];
  for (const c of conv.values()) {
    if (!c.msgs.length) continue;
    c.msgs.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime());
    const last = c.msgs[c.msgs.length - 1];
    const lastIn = [...c.msgs].reverse().find((m) => m.direction === 'IN');
    let unread = 0;
    for (let i = c.msgs.length - 1; i >= 0 && c.msgs[i].direction === 'IN'; i--) unread += 1;
    const lastAt = last.createdAt as Date;
    const status = unread && !c.msgs.some((m) => m.direction === 'OUT' && m.type === 'text') ? 'NEW_ENQUIRY' : Date.now() - lastAt.getTime() < 3 * DAY ? 'OPEN' : 'CLOSED';
    convRows.push({
      id: c.id, businessId, waId: c.waId, profileName: c.profileName, customerId: c.customerId, status, assignedUserId: status === 'NEW_ENQUIRY' ? null : c.assigned, unreadCount: unread,
      lastMessageAt: lastAt, lastInboundAt: (lastIn?.createdAt as Date | undefined) ?? null, lastMessagePreview: (last.body ?? '').slice(0, 120), createdAt: c.msgs[0].createdAt as Date, updatedAt: lastAt,
    });
    msgRows.push(...c.msgs);
  }
  await insert(convRows, (d) => prisma.retailWaConversation.createMany({ data: d }));

  await insert(sessionRows, (d) => prisma.retailRegisterSession.createMany({ data: d }));
  await insert(cashRows, (d) => prisma.retailCashEntry.createMany({ data: d }));
  await prisma.retailPurchaseOrder.createMany({ data: poRows });
  await prisma.retailPurchaseOrderItem.createMany({ data: poItemRows });
  await prisma.retailGoodsReceipt.createMany({ data: grnRows });
  await insert(grnItemRows, (d) => prisma.retailGoodsReceiptItem.createMany({ data: d }));
  await insert(expenseRows, (d) => prisma.expense.createMany({ data: d }));
  await prisma.retailSupplierPayment.createMany({ data: supPayRows });
  await prisma.retailStockTransfer.createMany({ data: transferRows });
  await prisma.retailStockTransferItem.createMany({ data: transferItemRows });
  await insert(invoiceRows, (d) => prisma.invoice.createMany({ data: d }));
  await insert(orderRows, (d) => prisma.retailOrder.createMany({ data: d }));
  await insert(itemRows, (d) => prisma.retailOrderItem.createMany({ data: d }));
  await insert(eventRows, (d) => prisma.retailOrderEvent.createMany({ data: d }));
  await insert(finPayRows, (d) => prisma.payment.createMany({ data: d }));
  await insert(payRows, (d) => prisma.retailOrderPayment.createMany({ data: d }));
  await insert(deliveryRows, (d) => prisma.retailDelivery.createMany({ data: d }));
  await prisma.retailReturn.createMany({ data: returnRows });
  await prisma.retailReturnItem.createMany({ data: returnItemRows });
  await prisma.retailRefund.createMany({ data: refundRows });
  await insert(moves, (d) => prisma.retailStockMovement.createMany({ data: d }));

  const stockRows: Prisma.RetailStockCreateManyInput[] = [];
  for (const k of new Set([...onHand.keys(), ...held.keys()])) {
    const [variantId, locationId] = k.split('|');
    stockRows.push({ businessId, variantId, locationId, onHand: r3(onHand.get(k) ?? 0), reserved: r3(held.get(k) ?? 0) });
  }
  await insert(stockRows, (d) => prisma.retailStock.createMany({ data: d }));
  const batchRows: Prisma.RetailBatchCreateManyInput[] = [];
  for (const [k, list] of batches) {
    const [variantId, locationId] = k.split('|');
    for (const b of list) batchRows.push({ businessId, variantId, locationId, batchNo: b.batchNo, mfgDate: b.mfg, expiryDate: b.expiry, quantity: r3(b.qty), costPrice: b.cost, createdAt: b.at });
  }
  await insert(batchRows, (d) => prisma.retailBatch.createMany({ data: d }));
  await insert([...serialRows.values()], (d) => prisma.retailSerial.createMany({ data: d }));
  await insert(loyaltyRows.filter((l) => l.points !== 0), (d) => prisma.retailLoyaltyEntry.createMany({ data: d }));

  // Retail profiles: segment, points, lifetime value, WhatsApp consent.
  await prisma.retailCustomer.createMany({
    data: all.map((c, i) => ({
      businessId, customerId: c.id, waPhone: c.wa, segment: c.segment, loyaltyPoints: Math.max(0, c.points), storeCredit: 0, discountPct: c === wholesale ? 5 : 0,
      gstin: c === wholesale ? '33AAPFS1234M1Z8' : null, birthday: i % 4 === 0 ? new Date(Date.UTC(1985 + i, (i * 5) % 12, 3 + i)) : null,
      whatsappOptIn: c.whatsapp, whatsappOptInAt: c.whatsapp ? at(-100 + i, 12) : null, preferredChannel: c === wholesale ? 'PHONE' : c.whatsapp ? 'WHATSAPP' : 'SMS',
      tags: (c.segment === 'VIP' ? ['High value'] : c === wholesale ? ['Credit 15 days'] : []) as Prisma.InputJsonValue,
      totalSpent: c.spent, ordersCount: c.orders, lastOrderAt: c.last, createdAt: at(-120 + i * 4, 12),
    })),
  });

  // Feedback after completed orders.
  const done = orderRows.filter((o) => o.customerId && o.customerId !== wholesale.id && (o.status === 'COMPLETED' || o.status === 'DELIVERED')).slice(-12);
  const reviews: [number, string][] = [
    [5, 'Quick billing and very helpful staff.'], [4, 'Good price, delivery was a day late.'], [5, 'Explained every option patiently.'],
    [3, 'Had to wait at the counter on Saturday.'], [5, 'Delivered and installed the same day!'], [4, 'Nice collection, parking is difficult.'],
  ];
  const feedback: Prisma.RetailFeedbackCreateManyInput[] = [];
  reviews.forEach(([rating, comment], i) => {
    const o = done[i * 2];
    if (o) feedback.push({ businessId, customerId: o.customerId!, orderId: o.id, rating, comment, channel: o.channel === 'WHATSAPP' ? 'WHATSAPP' : 'STORE', userId: storeMgr.id, createdAt: new Date((o.completedAt as Date).getTime() + 3 * HOUR) });
  });
  if (feedback.length) await prisma.retailFeedback.createMany({ data: feedback });

  await insert(msgRows, (d) => prisma.retailWaMessage.createMany({ data: d }));
  await prisma.retailCampaign.createMany({
    data: [
      { id: campaignId, businessId, name: 'Festive season offers', templateName: 'festive_offer', templateLang: 'en', params: ['{{name}}'] as Prisma.InputJsonValue, audience: { segments: [] } as Prisma.InputJsonValue, status: 'SENT', scheduledAt: at(-25, 11), sentAt: at(-25, 11), recipients: campaignTo.length, createdByUserId: storeMgr.id, createdAt: at(-27, 15) },
      { businessId, name: 'Weekend clearance for VIPs', templateName: 'festive_offer', templateLang: 'en', params: ['{{name}}'] as Prisma.InputJsonValue, audience: { segments: ['VIP'] } as Prisma.InputJsonValue, promotionId: promo.vip.id, status: 'DRAFT', createdByUserId: storeMgr.id, createdAt: at(-1, 17) },
    ],
  });
  if (showcase) {
    // Template list as it would sync from Meta (the demo has no live connection).
    await prisma.retailWaTemplate.createMany({
      data: [
        ['order_confirmed', 'UTILITY', 'Hi {{1}}, your order {{2}} is confirmed. {{3}}', 3],
        ['order_update', 'UTILITY', 'Hi {{1}}, update on your order {{2}}: {{3}}', 3],
        ['payment_reminder', 'UTILITY', 'Hi {{1}}, {{3}} is due on order {{2}}. Pay by UPI to vasantham@hdfcbank.', 3],
        ['festive_offer', 'MARKETING', 'Hi {{1}}, our festive offers are live! Up to 30% off on TVs, appliances and more. Reply to order.', 1],
      ].map(([name, category, bodyText, paramCount]) => ({ businessId, name: name as string, language: 'en', category: category as string, status: 'APPROVED', bodyText: bodyText as string, paramCount: paramCount as number })),
    });
  }

  return { products: productRows.length, variants: variantRows.length, orders: orderRows.length, customers: all.length };
}
