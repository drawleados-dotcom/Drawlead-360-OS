import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

export type Db = PrismaClient | Prisma.TransactionClient;
export const NO_MATCH = '00000000-0000-0000-0000-000000000000';
export const DAY_MS = 86_400_000;

// ── Settings (business.settings.transport) ───────────────────────────────────
export interface ServiceLevel {
  name: string;
  /** Promised transit days (0 = same day). */
  days: number;
  /** Price multiplier on the base freight. */
  multiplier: number;
}

export interface TransportSettings {
  shipmentTypes: string[];
  services: ServiceLevel[];
  vehicleTypes: string[];
  rates: {
    baseCharge: number;
    perKg: number;
    perKm: number;
    minCharge: number;
    fuelSurchargePct: number;
    codFeePct: number;
    /** cm³ per kg for volumetric weight (5000 courier, 6000 air). */
    volumetricDivisor: number;
  };
  /** GST % on freight. */
  taxRate: number;
  podRequireSignature: boolean;
  podRequirePhoto: boolean;
  /** Failed attempts before a shipment is returned to sender. */
  maxAttempts: number;
  /** A vehicle further than this from its planned path raises a deviation alert. */
  deviationKm: number;
  /** Remind about vehicle papers / driver licences expiring within this many days. */
  expiryReminderDays: number;
  /** Remind about a service this many km before it falls due. */
  serviceReminderKm: number;
  invoiceDueDays: number;
  paymentInstructions: string;
  notify: {
    shipmentUpdates: boolean;
    driverAssignment: boolean;
    deliveryReminders: boolean;
    delays: boolean;
    maintenance: boolean;
    documentExpiry: boolean;
    payments: boolean;
  };
}

export const DEFAULT_SETTINGS: TransportSettings = {
  shipmentTypes: ['Parcel', 'Document', 'Pallet', 'Part load (LTL)', 'Full truck load (FTL)', 'Container', 'Household goods', 'Two-wheeler'],
  services: [
    { name: 'Standard', days: 3, multiplier: 1 },
    { name: 'Express', days: 1, multiplier: 1.6 },
    { name: 'Same day', days: 0, multiplier: 2.2 },
    { name: 'Economy', days: 5, multiplier: 0.85 },
  ],
  vehicleTypes: ['Bike', 'Three-wheeler', 'Van', 'Mini truck', 'Truck (14 ft)', 'Truck (19 ft)', 'Truck (32 ft)', 'Container trailer', 'Tanker', 'Car', 'Bus'],
  rates: { baseCharge: 60, perKg: 12, perKm: 0.6, minCharge: 80, fuelSurchargePct: 8, codFeePct: 2, volumetricDivisor: 5000 },
  taxRate: 18,
  podRequireSignature: true,
  podRequirePhoto: false,
  maxAttempts: 3,
  deviationKm: 3,
  expiryReminderDays: 30,
  serviceReminderKm: 500,
  invoiceDueDays: 15,
  paymentInstructions: '',
  notify: { shipmentUpdates: true, driverAssignment: true, deliveryReminders: true, delays: true, maintenance: true, documentExpiry: true, payments: true },
};

export function readSettings(raw: Prisma.JsonValue | null | undefined): TransportSettings {
  const t = ((raw as Record<string, unknown> | null)?.transport ?? {}) as Partial<TransportSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...t,
    rates: { ...DEFAULT_SETTINGS.rates, ...(t.rates ?? {}) },
    notify: { ...DEFAULT_SETTINGS.notify, ...(t.notify ?? {}) },
    services: t.services?.length ? t.services : DEFAULT_SETTINGS.services,
  };
}

export async function loadSettings(db: Db, businessId: string): Promise<TransportSettings> {
  const b = await db.business.findUnique({ where: { id: businessId }, select: { settings: true } });
  return readSettings(b?.settings);
}

// ── Charges ───────────────────────────────────────────────────────────────────
export interface ChargeInput {
  weightKg: number;
  lengthCm?: number | null;
  widthCm?: number | null;
  heightCm?: number | null;
  packages?: number;
  distanceKm?: number | null;
  service?: string;
  codAmount?: number;
}

/** Freight from the business's rate card: chargeable weight, distance, service level, fuel & COD fees, GST. */
export function quote(s: TransportSettings, i: ChargeInput) {
  const pk = Math.max(1, i.packages ?? 1);
  const volumetric = i.lengthCm && i.widthCm && i.heightCm ? (i.lengthCm * i.widthCm * i.heightCm * pk) / Math.max(1, s.rates.volumetricDivisor) : 0;
  const chargeableKg = round(Math.max(i.weightKg, volumetric), 2);
  const level = s.services.find((x) => x.name === i.service) ?? s.services[0] ?? { name: 'Standard', days: 3, multiplier: 1 };
  const base = s.rates.baseCharge + s.rates.perKg * chargeableKg + s.rates.perKm * (i.distanceKm ?? 0);
  const freightCharge = Math.max(s.rates.minCharge, Math.round(base * level.multiplier));
  const fuelSurcharge = Math.round((freightCharge * s.rates.fuelSurchargePct) / 100);
  const otherCharges = i.codAmount ? Math.round((i.codAmount * s.rates.codFeePct) / 100) : 0;
  const taxAmount = Math.round(((freightCharge + fuelSurcharge + otherCharges) * s.taxRate) / 100);
  return { chargeableKg, freightCharge, fuelSurcharge, otherCharges, taxRate: s.taxRate, taxAmount, totalCharge: freightCharge + fuelSurcharge + otherCharges + taxAmount, transitDays: level.days };
}

// ── Who sees what ─────────────────────────────────────────────────────────────
export interface DriverScope {
  /** transport.data.all: every trip & shipment. */
  all: boolean;
  /** The driver profile linked to this login, if any. */
  driverId: string | null;
}

export async function driverScope(db: Db, tenant: TenantContext, user: AuthUser): Promise<DriverScope> {
  const all = user.isSuperAdmin || tenant.permissions.has('transport.data.all');
  const driver = await db.driver.findFirst({ where: { businessId: tenant.businessId, userId: user.id }, select: { id: true } });
  return { all, driverId: driver?.id ?? null };
}

export function shipmentScope(s: DriverScope): Prisma.ShipmentWhereInput {
  if (s.all) return {};
  const d = s.driverId ?? NO_MATCH;
  return { OR: [{ driverId: d }, { trip: { driverId: d } }] };
}

export function tripScope(s: DriverScope): Prisma.TripWhereInput {
  return s.all ? {} : { driverId: s.driverId ?? NO_MATCH };
}

// ── Reference checks ──────────────────────────────────────────────────────────
export interface Refs {
  hubIds?: (string | null | undefined)[];
  vehicleId?: string | null;
  driverId?: string | null;
  customerId?: string | null;
  routeId?: string | null;
  tripId?: string | null;
  shipmentIds?: (string | null | undefined)[];
  bookingId?: string | null;
  itemId?: string | null;
  userIds?: (string | null | undefined)[];
}

/** Every referenced id must belong to this business (and users to this account). */
export async function assertRefs(db: Db, tenant: TenantContext, r: Refs) {
  const businessId = tenant.businessId;
  const checks: [string, Promise<boolean>][] = [];
  const one = (label: string, p: Promise<unknown>) => checks.push([label, p.then((x) => !!x)]);
  const many = (label: string, ids: string[], count: (ids: string[]) => Promise<number>) => {
    const u = [...new Set(ids)];
    if (u.length) checks.push([label, count(u).then((n) => n === u.length)]);
  };
  const ids = (xs?: (string | null | undefined)[]) => (xs ?? []).filter((x): x is string => !!x);
  many('Branch / warehouse', ids(r.hubIds), (u) => db.transportHub.count({ where: { id: { in: u }, businessId } }));
  if (r.vehicleId) one('Vehicle', db.vehicle.findFirst({ where: { id: r.vehicleId, businessId }, select: { id: true } }));
  if (r.driverId) one('Driver', db.driver.findFirst({ where: { id: r.driverId, businessId }, select: { id: true } }));
  if (r.customerId) one('Customer', db.customer.findFirst({ where: { id: r.customerId, businessId }, select: { id: true } }));
  if (r.routeId) one('Route', db.transportRoute.findFirst({ where: { id: r.routeId, businessId }, select: { id: true } }));
  if (r.tripId) one('Trip', db.trip.findFirst({ where: { id: r.tripId, businessId }, select: { id: true } }));
  many('Shipment', ids(r.shipmentIds), (u) => db.shipment.count({ where: { id: { in: u }, businessId } }));
  if (r.bookingId) one('Freight booking', db.freightBooking.findFirst({ where: { id: r.bookingId, businessId }, select: { id: true } }));
  if (r.itemId) one('Stock item', db.warehouseItem.findFirst({ where: { id: r.itemId, businessId }, select: { id: true } }));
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
export async function userNames(db: Db, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const users = await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName === '-' ? '' : u.lastName}`.trim()]));
}

// ── Dates & numbers ───────────────────────────────────────────────────────────
export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);
/** Date-time fields: undefined = unchanged, '' / null = clear. */
export const optTime = (v: string | null | undefined) => (v === undefined ? undefined : v ? new Date(v) : null);
export const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Today in India, as a UTC-midnight date. */
export function todayUtc(): Date {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/** Registration numbers are stored upper-case without spaces or dashes. */
export const normaliseReg = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Unguessable public tracking code (no 0/O/1/I to read out over the phone). */
export function newTrackingCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(10);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

/**
 * Creates a row with the next free human code (SHP-00001…). Two simultaneous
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

// ── Geometry ──────────────────────────────────────────────────────────────────
export type LatLng = [number, number];

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Shortest distance (km) from a point to a path, on a local flat projection. */
export function distanceToPathKm(p: LatLng, path: LatLng[]): number {
  if (!path.length) return 0;
  if (path.length === 1) return haversineKm(p, path[0]);
  const k = 111.32;
  const cos = Math.cos((p[0] * Math.PI) / 180);
  const xy = ([lat, lng]: LatLng) => [lng * k * cos, lat * k];
  const [px, py] = xy(p);
  let best = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = xy(path[i]);
    const [bx, by] = xy(path[i + 1]);
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (d < best) best = d;
  }
  return best;
}

/** Remaining distance along a path from the point nearest to `p` (km). */
export function remainingAlongPathKm(p: LatLng, path: LatLng[]): number {
  if (path.length < 2) return path.length ? haversineKm(p, path[0]) : 0;
  let nearest = 0;
  let best = Infinity;
  path.forEach((q, i) => {
    const d = haversineKm(p, q);
    if (d < best) {
      best = d;
      nearest = i;
    }
  });
  let rest = best;
  for (let i = nearest; i < path.length - 1; i++) rest += haversineKm(path[i], path[i + 1]);
  return rest;
}

export function asPath(json: Prisma.JsonValue | null | undefined): LatLng[] {
  if (!Array.isArray(json)) return [];
  return json.filter((p): p is [number, number] => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') as LatLng[];
}

// ── Audit ─────────────────────────────────────────────────────────────────────
@Injectable()
export class TransportAudit {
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
