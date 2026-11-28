import {
  BadRequestException,
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { Observable, map } from 'rxjs';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

export type Db = PrismaClient | Prisma.TransactionClient;
export const NO_MATCH = '00000000-0000-0000-0000-000000000000';
export const DAY_MS = 86_400_000;

// ── Numbers ───────────────────────────────────────────────────────────────────
// Money is stored as exact decimals (paise) and quantities to 3 places (kg, litres).
// Arithmetic happens on JS numbers rounded at every step, so no float drift is stored.
export type Num = Prisma.Decimal | number | string | null | undefined;
export const num = (v: Num): number => (v == null ? 0 : typeof v === 'number' ? v : Number(v.toString()));
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const r3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000;
export const dec = (n: number, places = 2) => new Prisma.Decimal(places === 3 ? r3(n) : r2(n));

/** Converts Prisma Decimal values anywhere in a response to plain numbers. */
export function plain<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Prisma.Decimal.isDecimal(value)) return Number((value as Prisma.Decimal).toString()) as T;
  if (value instanceof Date || Buffer.isBuffer(value)) return value;
  if (Array.isArray(value)) return value.map((v) => plain(v)) as T;
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = plain(v);
    return out as T;
  }
  return value;
}

/** Retail controllers return decimals as numbers (the web app does arithmetic on them). */
@Injectable()
export class DecimalInterceptor implements NestInterceptor {
  intercept(_ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(map((v) => plain(v)));
  }
}

// ── Settings (business.settings.retail) ──────────────────────────────────────
export type OrderStage = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'PACKED' | 'OUT_FOR_DELIVERY' | 'DELIVERED';
export interface TemplateRef {
  name: string;
  language: string;
}

export interface RetailSettings {
  units: string[];
  segments: string[];
  taxRates: number[];
  defaultTaxRate: number;
  pricesIncludeTax: boolean;
  gstin: string;
  invoiceFooter: string;
  /** Stock policy: when an order holds stock, and when it leaves the shelf. */
  stock: {
    reserveAt: 'PENDING_CONFIRMATION' | 'CONFIRMED';
    deductAt: OrderStage;
    restockOnCancel: boolean;
    expiryAlertDays: number;
  };
  delivery: { charge: number; freeAbove: number };
  loyalty: { enabled: boolean; pointsPer100: number; pointValue: number; minRedeem: number; maxRedeemPct: number };
  paymentMethods: string[];
  /** Shown on WhatsApp payment requests and invoices. */
  paymentInstructions: string;
  creditDays: number;
  whatsapp: {
    autoConfirm: boolean;
    autoStatus: boolean;
    autoPayment: boolean;
    autoCancel: boolean;
    /** Approved templates used outside the 24-hour window. Params: {{1}} customer, {{2}} order no, {{3}} detail. */
    templates: { confirmed: TemplateRef | null; status: TemplateRef | null; payment: TemplateRef | null; cancelled: TemplateRef | null };
  };
  notify: {
    newMessage: boolean;
    newOrder: boolean;
    lowStock: boolean;
    outOfStock: boolean;
    expiry: boolean;
    payments: boolean;
    pendingPayments: boolean;
    deliveries: boolean;
    returns: boolean;
    purchases: boolean;
  };
}

export const DEFAULT_SETTINGS: RetailSettings = {
  units: ['pcs', 'kg', 'g', 'l', 'ml', 'box', 'pack', 'pair', 'set', 'dozen', 'm'],
  segments: ['New', 'Regular', 'VIP', 'Wholesale', 'Inactive'],
  taxRates: [0, 3, 5, 12, 18, 28],
  defaultTaxRate: 18,
  pricesIncludeTax: true,
  gstin: '',
  invoiceFooter: 'Thank you for shopping with us!',
  stock: { reserveAt: 'CONFIRMED', deductAt: 'PACKED', restockOnCancel: true, expiryAlertDays: 30 },
  delivery: { charge: 49, freeAbove: 999 },
  loyalty: { enabled: true, pointsPer100: 1, pointValue: 1, minRedeem: 50, maxRedeemPct: 50 },
  paymentMethods: ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER', 'WALLET', 'STORE_CREDIT', 'COD'],
  paymentInstructions: '',
  creditDays: 15,
  whatsapp: {
    autoConfirm: true,
    autoStatus: true,
    autoPayment: true,
    autoCancel: true,
    templates: { confirmed: null, status: null, payment: null, cancelled: null },
  },
  notify: {
    newMessage: true, newOrder: true, lowStock: true, outOfStock: true, expiry: true, payments: true,
    pendingPayments: true, deliveries: true, returns: true, purchases: true,
  },
};

export function readSettings(raw: Prisma.JsonValue | null | undefined): RetailSettings {
  const t = ((raw as Record<string, unknown> | null)?.retail ?? {}) as Partial<RetailSettings>;
  const wa = (t.whatsapp ?? {}) as Partial<RetailSettings['whatsapp']>;
  return {
    ...DEFAULT_SETTINGS,
    ...t,
    units: t.units?.length ? t.units : DEFAULT_SETTINGS.units,
    segments: t.segments?.length ? t.segments : DEFAULT_SETTINGS.segments,
    taxRates: t.taxRates?.length ? t.taxRates : DEFAULT_SETTINGS.taxRates,
    paymentMethods: t.paymentMethods?.length ? t.paymentMethods : DEFAULT_SETTINGS.paymentMethods,
    stock: { ...DEFAULT_SETTINGS.stock, ...(t.stock ?? {}) },
    delivery: { ...DEFAULT_SETTINGS.delivery, ...(t.delivery ?? {}) },
    loyalty: { ...DEFAULT_SETTINGS.loyalty, ...(t.loyalty ?? {}) },
    notify: { ...DEFAULT_SETTINGS.notify, ...(t.notify ?? {}) },
    whatsapp: {
      ...DEFAULT_SETTINGS.whatsapp,
      ...wa,
      templates: { ...DEFAULT_SETTINGS.whatsapp.templates, ...(wa.templates ?? {}) },
    },
  };
}

export async function loadSettings(db: Db, businessId: string): Promise<RetailSettings> {
  const b = await db.business.findUnique({ where: { id: businessId }, select: { settings: true } });
  return readSettings(b?.settings);
}

// ── Who sees what ─────────────────────────────────────────────────────────────
export interface RetailScope {
  businessId: string;
  userId: string;
  /** retail.data.all: every order & chat, not just the ones assigned to / created by you. */
  all: boolean;
  /** null = every location; otherwise locations of the user's branches (branch-scoped logins). */
  locationIds: string[] | null;
}

export async function retailScope(db: Db, tenant: TenantContext, user: AuthUser): Promise<RetailScope> {
  const all = user.isSuperAdmin || tenant.permissions.has('retail.data.all');
  let locationIds: string[] | null = null;
  if (tenant.allowedBranchIds && !user.isSuperAdmin) {
    const rows = await db.retailLocation.findMany({
      where: { businessId: tenant.businessId, OR: [{ branchId: { in: tenant.allowedBranchIds } }, { managerUserId: user.id }] },
      select: { id: true },
    });
    locationIds = rows.map((r) => r.id);
  }
  return { businessId: tenant.businessId, userId: user.id, all, locationIds };
}

export function orderScope(s: RetailScope): Prisma.RetailOrderWhereInput {
  const and: Prisma.RetailOrderWhereInput[] = [];
  if (s.locationIds) and.push({ locationId: { in: s.locationIds.length ? s.locationIds : [NO_MATCH] } });
  if (!s.all) and.push({ OR: [{ assignedUserId: s.userId }, { createdByUserId: s.userId }, { delivery: { assignedUserId: s.userId } }] });
  return and.length ? { AND: and } : {};
}

export function conversationScope(s: RetailScope): Prisma.RetailWaConversationWhereInput {
  // Unassigned chats are visible to everyone who can read WhatsApp, so new enquiries get picked up.
  return s.all ? {} : { OR: [{ assignedUserId: s.userId }, { assignedUserId: null }] };
}

export function locationFilter(s: RetailScope): Prisma.RetailLocationWhereInput {
  return s.locationIds ? { id: { in: s.locationIds.length ? s.locationIds : [NO_MATCH] } } : {};
}

/** Throws unless the user holds at least one of the permissions. */
export function requireAny(tenant: TenantContext, user: AuthUser, ...keys: string[]) {
  if (user.isSuperAdmin || keys.some((k) => tenant.permissions.has(k))) return;
  throw new ForbiddenException(`Missing permission: one of ${keys.join(', ')}`);
}

export const can = (tenant: TenantContext, user: AuthUser, key: string) => user.isSuperAdmin || tenant.permissions.has(key);

// ── Reference checks ──────────────────────────────────────────────────────────
export interface Refs {
  locationIds?: (string | null | undefined)[];
  variantIds?: (string | null | undefined)[];
  productIds?: (string | null | undefined)[];
  categoryIds?: (string | null | undefined)[];
  brandId?: string | null;
  customerId?: string | null;
  supplierId?: string | null;
  branchId?: string | null;
  userIds?: (string | null | undefined)[];
}

const ids = (xs?: (string | null | undefined)[]) => [...new Set((xs ?? []).filter((x): x is string => !!x))];

/** Every referenced id must belong to this business (and users to this account). */
export async function assertRefs(db: Db, tenant: TenantContext, r: Refs) {
  const businessId = tenant.businessId;
  const checks: [string, Promise<boolean>][] = [];
  const many = (label: string, list: string[], count: (u: string[]) => Promise<number>) => {
    if (list.length) checks.push([label, count(list).then((n) => n === list.length)]);
  };
  const one = (label: string, p: Promise<unknown>) => checks.push([label, p.then((x) => !!x)]);
  many('Store / warehouse', ids(r.locationIds), (u) => db.retailLocation.count({ where: { id: { in: u }, businessId } }));
  many('Product variant', ids(r.variantIds), (u) => db.retailVariant.count({ where: { id: { in: u }, businessId } }));
  many('Product', ids(r.productIds), (u) => db.retailProduct.count({ where: { id: { in: u }, businessId } }));
  many('Category', ids(r.categoryIds), (u) => db.retailCategory.count({ where: { id: { in: u }, businessId } }));
  if (r.brandId) one('Brand', db.retailBrand.findFirst({ where: { id: r.brandId, businessId }, select: { id: true } }));
  if (r.customerId) one('Customer', db.customer.findFirst({ where: { id: r.customerId, businessId }, select: { id: true } }));
  if (r.supplierId) one('Supplier', db.retailSupplier.findFirst({ where: { id: r.supplierId, businessId }, select: { id: true } }));
  if (r.branchId) one('Branch', db.branch.findFirst({ where: { id: r.branchId, businessId }, select: { id: true } }));
  many('User', ids(r.userIds), async (u) => {
    const rows = await db.membership.findMany({
      where: { userId: { in: u }, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId }, { businessId: null }] },
      select: { userId: true },
      distinct: ['userId'],
    });
    return rows.length;
  });
  const results = await Promise.all(checks.map(([, p]) => p));
  results.forEach((ok, i) => {
    if (!ok) throw new BadRequestException(`${checks[i][0]} does not belong to this business`);
  });
}

/** Display names for user ids. */
export async function userNames(db: Db, list: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = ids(list);
  if (!unique.length) return new Map();
  const users = await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName === '-' ? '' : u.lastName}`.trim()]));
}

// ── Dates ─────────────────────────────────────────────────────────────────────
export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);

/** Today in India, as a UTC-midnight date. */
export function todayUtc(): Date {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}
/** Start of today in India as an instant (for "today's sales"). */
export const istDayStart = (d = todayUtc()) => new Date(d.getTime() - 330 * 60_000);

/** [from, to) instants for a YYYY-MM-DD range in India time (defaults: last 30 days). */
export function istRange(from?: string, to?: string, fallbackDays = 30) {
  const end = to ? day(to) : todayUtc();
  const start = from ? day(from) : new Date(end.getTime() - (fallbackDays - 1) * DAY_MS);
  return { from: istDayStart(start), to: istDayStart(new Date(end.getTime() + DAY_MS)), fromDay: start, toDay: end };
}

// ── Phones ────────────────────────────────────────────────────────────────────
/** WhatsApp id form of a phone: digits only, 10-digit Indian numbers get the 91 prefix. */
export function waPhone(phone: string | null | undefined, country = 'IN'): string | null {
  if (!phone) return null;
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (country === 'IN' && d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (country === 'IN' && d.length === 10) d = `91${d}`;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** "+91 98765 43210" style display for a WhatsApp id. */
export function displayPhone(wa: string): string {
  if (wa.startsWith('91') && wa.length === 12) return `+91 ${wa.slice(2, 7)} ${wa.slice(7)}`;
  return `+${wa}`;
}

// ── Codes ─────────────────────────────────────────────────────────────────────
/**
 * Creates a row with the next free human code (ORD-00001…). Two simultaneous
 * creates can pick the same code; the unique index rejects one and we retry.
 */
export async function createWithCode<T>(
  prefix: string,
  width: number,
  count: () => Promise<number>,
  taken: (code: string) => Promise<boolean>,
  create: (code: string) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const code = await nextNumber(prefix, width, count, taken);
    try {
      return await create(code);
    } catch (e) {
      if (attempt < 4 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

/** Next code inside a transaction (the caller's unique index + retry loop guards races). */
export function nextCode(prefix: string, width: number, count: () => Promise<number>, taken: (c: string) => Promise<boolean>) {
  return nextNumber(prefix, width, count, taken);
}

/** Retries a whole transaction when a unique human code collided (P2002). */
export async function retryOnCodeClash<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt < 4 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

export const TX = { timeout: 30_000, maxWait: 10_000 } as const;

// ── Labels ────────────────────────────────────────────────────────────────────
export const CHANNEL_LABEL: Record<string, string> = {
  STORE: 'Store', WHATSAPP: 'WhatsApp', WEBSITE: 'Website', INSTAGRAM: 'Instagram', FACEBOOK: 'Facebook', MARKETPLACE: 'Marketplace', WHOLESALE: 'Wholesale',
};
export const STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Order draft', PENDING_CONFIRMATION: 'Pending confirmation', CONFIRMED: 'Confirmed', PROCESSING: 'Processing', PACKED: 'Packed',
  READY_FOR_PICKUP: 'Ready for pickup', OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', COMPLETED: 'Completed',
  CANCELLED: 'Cancelled', RETURNED: 'Returned',
};
export const METHOD_LABEL: Record<string, string> = {
  CASH: 'Cash', CARD: 'Card', UPI: 'UPI', BANK_TRANSFER: 'Bank transfer', WALLET: 'Wallet', STORE_CREDIT: 'Store credit', COD: 'Cash on delivery', OTHER: 'Other',
};

export function money(n: number, currency = 'INR') {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

// ── Audit ─────────────────────────────────────────────────────────────────────
@Injectable()
export class RetailAudit {
  constructor(private readonly audit: AuditService) {}

  log(tenant: TenantContext, user: AuthUser | null, entityType: string, action: string, id: string, meta?: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType,
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user?.id ?? null,
      metadata,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }
}
