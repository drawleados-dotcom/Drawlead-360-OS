import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

type Db = PrismaClient | Prisma.TransactionClient;

export interface AgriSettings {
  /** Crops offered in forms (free text is still allowed). */
  crops: string[];
  yieldUnits: string[];
  soilTypes: string[];
  irrigationTypes: string[];
  /** Default wage per worker-day, used to suggest labour cost. */
  labourRate: number;
  /** Spraying is advised only below this wind speed (km/h). */
  sprayWindLimit: number;
  /** Daily rain (mm) that raises a heavy-rain alert. */
  heavyRainMm: number;
  /** Max temperature (°C) that raises a heat alert. */
  heatAlertC: number;
  /** Remind assignees of planned activities this many days ahead (0 = on the day). */
  activityReminderDays: number;
  /** GST % on produce invoices (most fresh produce is exempt). */
  produceTaxRate: number;
  /** Printed on invoices: bank account / UPI details. */
  paymentInstructions: string;
}

export const DEFAULT_SETTINGS: AgriSettings = {
  crops: [
    'Paddy', 'Wheat', 'Maize', 'Sugarcane', 'Cotton', 'Groundnut', 'Turmeric', 'Banana', 'Coconut',
    'Tomato', 'Onion', 'Chilli', 'Brinjal', 'Okra', 'Potato', 'Soybean', 'Pulses', 'Millets', 'Mango', 'Fodder',
  ],
  yieldUnits: ['quintal', 'tonne', 'kg', 'nuts', 'bunches', 'crates'],
  soilTypes: ['Red loam', 'Black cotton', 'Alluvial', 'Sandy loam', 'Clay', 'Laterite'],
  irrigationTypes: ['Drip', 'Sprinkler', 'Flood', 'Furrow', 'Canal', 'Rainfed'],
  labourRate: 500,
  sprayWindLimit: 15,
  heavyRainMm: 40,
  heatAlertC: 38,
  activityReminderDays: 1,
  produceTaxRate: 0,
  paymentInstructions: '',
};

export function readSettings(raw: Prisma.JsonValue | null | undefined): AgriSettings {
  const a = ((raw as Record<string, unknown> | null)?.agriculture ?? {}) as Partial<AgriSettings>;
  return { ...DEFAULT_SETTINGS, ...a };
}

/** Who sees which activities: everything with agri.data.all, otherwise only your own. */
export function activityScope(tenant: TenantContext, user: AuthUser): Prisma.FarmActivityWhereInput {
  if (user.isSuperAdmin || tenant.permissions.has('agri.data.all')) return {};
  return { assigneeUserId: user.id };
}

export async function assertAgriRefs(
  db: Db,
  tenant: TenantContext,
  refs: { farmId?: string | null; fieldId?: string | null; seasonId?: string | null; customerId?: string | null; userId?: string | null; itemIds?: string[] },
) {
  const businessId = tenant.businessId;
  const checks: [string, Promise<unknown>][] = [];
  if (refs.farmId) checks.push(['Farm', db.farm.findFirst({ where: { id: refs.farmId, businessId }, select: { id: true } })]);
  if (refs.fieldId) checks.push(['Field', db.farmField.findFirst({ where: { id: refs.fieldId, businessId }, select: { id: true } })]);
  if (refs.seasonId) checks.push(['Crop plan', db.cropSeason.findFirst({ where: { id: refs.seasonId, businessId }, select: { id: true } })]);
  if (refs.customerId) checks.push(['Buyer', db.customer.findFirst({ where: { id: refs.customerId, businessId }, select: { id: true } })]);
  if (refs.userId)
    checks.push([
      'User',
      db.membership.findFirst({
        where: { userId: refs.userId, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId }, { businessId: null }] },
        select: { id: true },
      }),
    ]);
  const found = await Promise.all(checks.map(([, p]) => p));
  found.forEach((f, i) => {
    if (!f) throw new BadRequestException(`${checks[i][0]} does not belong to this business`);
  });
  const ids = [...new Set(refs.itemIds ?? [])];
  if (ids.length) {
    const n = await db.inventoryItem.count({ where: { id: { in: ids }, businessId } });
    if (n !== ids.length) throw new BadRequestException('Stock item does not belong to this business');
  }
}

/** Display names for user ids (assignees, recorders). */
export async function userNames(db: Db, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const users = await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName === '-' ? '' : u.lastName}`.trim()]));
}

export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);
export const round = (n: number, digits = 2) => Math.round(n * 10 ** digits) / 10 ** digits;
export const perAcre = (value: number, area: number) => (area > 0 ? round(value / area) : null);

/** Today in the business's timezone, as a UTC-midnight date. */
export function todayUtc(): Date {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/**
 * Creates a row with the next free human code (FARM-0001…). Two simultaneous
 * creates can pick the same code; the unique index rejects one and we retry.
 */
export async function createWithCode<T>(
  prefix: string,
  count: () => Promise<number>,
  taken: (code: string) => Promise<boolean>,
  create: (code: string) => Promise<T>,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const code = await nextNumber(prefix, 4, count, taken);
    try {
      return await create(code);
    } catch (e) {
      if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

/** Area of a [lat, lng] polygon in acres (spherical excess is negligible at field scale). */
export function polygonAcres(points: [number, number][]): number {
  if (points.length < 3) return 0;
  const R = 6_378_137;
  const lat0 = (points.reduce((n, p) => n + p[0], 0) / points.length) * (Math.PI / 180);
  const xy = points.map(([lat, lng]) => [R * (lng * Math.PI / 180) * Math.cos(lat0), R * (lat * Math.PI / 180)]);
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    sum += x1 * y2 - x2 * y1;
  }
  return round(Math.abs(sum) / 2 / 4046.8564224, 2);
}

export function centroid(points: [number, number][]): [number, number] | null {
  if (!points.length) return null;
  return [points.reduce((n, p) => n + p[0], 0) / points.length, points.reduce((n, p) => n + p[1], 0) / points.length];
}

/** Audit helper shared by the Agriculture OS services. */
@Injectable()
export class AgriAudit {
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
