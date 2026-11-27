import { BadRequestException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { TenantContext } from './types';

type Db = PrismaClient | Prisma.TransactionClient;

export interface RefIds {
  projectId?: string | null;
  customerId?: string | null;
  itemId?: string | null;
  employeeId?: string | null;
  invoiceId?: string | null;
  sourceId?: string | null;
  branchId?: string | null;
  /** A user who must be a member of this business (assignee, manager…). */
  memberUserId?: string | null;
}

/**
 * Verifies that every referenced id belongs to the active business, so a
 * caller can never attach another tenant's record by guessing its UUID.
 */
export async function assertRefs(db: Db, tenant: TenantContext, refs: RefIds): Promise<void> {
  const businessId = tenant.businessId;
  const checks: Array<[string, Promise<unknown>]> = [];
  if (refs.projectId)
    checks.push(['Project', db.project.findFirst({ where: { id: refs.projectId, businessId }, select: { id: true } })]);
  if (refs.customerId)
    checks.push(['Customer', db.customer.findFirst({ where: { id: refs.customerId, businessId }, select: { id: true } })]);
  if (refs.itemId)
    checks.push(['Item', db.inventoryItem.findFirst({ where: { id: refs.itemId, businessId }, select: { id: true } })]);
  if (refs.employeeId)
    checks.push(['Employee', db.employee.findFirst({ where: { id: refs.employeeId, businessId }, select: { id: true } })]);
  if (refs.invoiceId)
    checks.push(['Invoice', db.invoice.findFirst({ where: { id: refs.invoiceId, businessId }, select: { id: true } })]);
  if (refs.sourceId)
    checks.push(['Lead source', db.leadSource.findFirst({ where: { id: refs.sourceId, businessId }, select: { id: true } })]);
  if (refs.branchId)
    checks.push(['Branch', db.branch.findFirst({ where: { id: refs.branchId, businessId }, select: { id: true } })]);
  if (refs.memberUserId)
    checks.push([
      'User',
      db.membership.findFirst({
        where: {
          userId: refs.memberUserId,
          accountId: tenant.accountId,
          status: 'ACTIVE',
          OR: [{ businessId }, { businessId: null }],
        },
        select: { id: true },
      }),
    ]);

  const results = await Promise.all(checks.map(([, p]) => p));
  results.forEach((found, i) => {
    if (!found) {
      throw new BadRequestException(`${checks[i][0]} does not belong to this business`);
    }
  });
}

/** Parses an optional ISO date string; undefined stays undefined, null/'' clears. */
export function toDate(value: string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return new Date(value);
}

/** A calendar day (YYYY-MM-DD) as a UTC-midnight Date, for @db.Date columns. */
export function toDay(value: string | Date): Date {
  const iso = typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  return new Date(`${iso}T00:00:00.000Z`);
}

/** Today's calendar date (YYYY-MM-DD) in a business's timezone. */
export function todayIn(timezone?: string | null): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone || 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** First and last day of a "YYYY-MM" month (UTC). */
export function monthRange(month: string): { from: Date; to: Date } {
  const [y, m] = month.split('-').map(Number);
  const from = new Date(Date.UTC(y, m - 1, 1));
  const to = new Date(Date.UTC(y, m, 0));
  return { from, to };
}

/** Throws 400 unless every listed field is a non-empty value (for create DTOs that extend update DTOs). */
export function requireFields(obj: object, fields: string[]): void {
  const missing = fields.filter((f) => {
    const v = (obj as Record<string, unknown>)[f];
    return v === undefined || v === null || v === '';
  });
  if (missing.length) {
    throw new BadRequestException(`${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} required`);
  }
}
