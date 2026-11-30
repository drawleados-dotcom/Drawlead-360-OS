import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

export type Db = PrismaClient | Prisma.TransactionClient;

export interface ServiceType {
  name: string;
  /** Suggested labour charge for the service. */
  labour: number;
  /** Rough time in the bay, in minutes (shown on bookings). */
  minutes: number;
}

export interface AutoSettings {
  services: ServiceType[];
  /** Default labour charge per hour for ad-hoc work. */
  labourRate: number;
  /** GST % applied to estimates & invoices. */
  taxRate: number;
  /** Work cannot start until the customer approves the estimate. */
  requireApproval: boolean;
  /** Service bays: how many vehicles can be booked into one slot. */
  bays: number;
  slotMinutes: number;
  openHour: number;
  closeHour: number;
  /** Next service is due this many days after delivery. */
  serviceIntervalDays: number;
  qcChecklist: string[];
  /** Printed on invoices: bank account / UPI details. */
  paymentInstructions: string;
}

export const DEFAULT_SETTINGS: AutoSettings = {
  services: [
    { name: 'General service', labour: 1200, minutes: 180 },
    { name: 'Oil & filter change', labour: 400, minutes: 45 },
    { name: 'Brake service', labour: 800, minutes: 90 },
    { name: 'Tyre replacement / alignment', labour: 600, minutes: 60 },
    { name: 'Battery replacement', labour: 200, minutes: 30 },
    { name: 'AC service', labour: 1500, minutes: 120 },
    { name: 'Electrical repair', labour: 700, minutes: 90 },
    { name: 'Engine repair', labour: 3500, minutes: 480 },
    { name: 'Suspension repair', labour: 1800, minutes: 180 },
    { name: 'Wash & detailing', labour: 900, minutes: 120 },
    { name: 'Diagnostics / inspection', labour: 500, minutes: 60 },
    { name: 'Bike general service', labour: 450, minutes: 90 },
  ],
  labourRate: 600,
  taxRate: 18,
  requireApproval: true,
  bays: 4,
  slotMinutes: 60,
  openHour: 9,
  closeHour: 19,
  serviceIntervalDays: 180,
  qcChecklist: [
    'Reported problems fixed',
    'Brakes checked',
    'Engine sound & leaks checked',
    'Lights & electricals working',
    'Tyre pressure set',
    'Fluids topped up',
    'Test drive done',
    'Vehicle cleaned',
  ],
  paymentInstructions: '',
};

export function readSettings(raw: Prisma.JsonValue | null | undefined): AutoSettings {
  const a = ((raw as Record<string, unknown> | null)?.automotive ?? {}) as Partial<AutoSettings>;
  return { ...DEFAULT_SETTINGS, ...a };
}

/** Mechanics without "all data" only see job cards assigned to them. */
export function jobScope(tenant: TenantContext, user: AuthUser): Prisma.AutoJobCardWhereInput {
  if (user.isSuperAdmin || tenant.permissions.has('auto.data.all')) return {};
  return { mechanicUserId: user.id };
}

/** "tn 37 ab 1234" → "TN37AB1234" */
export const normReg = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export async function assertAutoRefs(
  db: Db,
  tenant: TenantContext,
  refs: { customerId?: string | null; vehicleId?: string | null; userIds?: (string | null | undefined)[]; itemIds?: (string | null | undefined)[] },
) {
  const businessId = tenant.businessId;
  if (refs.customerId && !(await db.customer.findFirst({ where: { id: refs.customerId, businessId }, select: { id: true } })))
    throw new BadRequestException('Customer does not belong to this business');
  if (refs.vehicleId && !(await db.autoVehicle.findFirst({ where: { id: refs.vehicleId, businessId }, select: { id: true } })))
    throw new BadRequestException('Vehicle does not belong to this business');
  const users = [...new Set((refs.userIds ?? []).filter((x): x is string => !!x))];
  for (const userId of users) {
    const m = await db.membership.findFirst({
      where: { userId, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId }, { businessId: null }] },
      select: { id: true },
    });
    if (!m) throw new BadRequestException('Staff member does not belong to this business');
  }
  const items = [...new Set((refs.itemIds ?? []).filter((x): x is string => !!x))];
  if (items.length && (await db.inventoryItem.count({ where: { id: { in: items }, businessId } })) !== items.length)
    throw new BadRequestException('Spare part does not belong to this business');
}

export async function userNames(db: Db, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const users = await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName === '-' ? '' : u.lastName}`.trim()]));
}

export async function userName(db: Db, id: string): Promise<string> {
  return (await userNames(db, [id])).get(id) ?? 'Staff';
}

export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);
export const q3 = (n: number) => Math.round(n * 1000) / 1000;

/** Today 00:00 in IST, as a Date. */
export function startOfTodayIst(): Date {
  const ist = new Date(Date.now() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - 330 * 60_000);
}

/** Creates a row with the next free code; retries if a concurrent create took it. */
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

@Injectable()
export class AutoAudit {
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
