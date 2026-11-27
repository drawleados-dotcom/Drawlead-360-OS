import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';

type Db = PrismaClient | Prisma.TransactionClient;

export interface RealEstateSettings {
  propertyTypes: string[];
  amenities: string[];
  /** Agent commission, % of sale price. */
  defaultCommission: number;
  /** Agent commission on rentals, % of total rent over the lease (8.33% = one month a year). */
  defaultRentalCommission: number;
  visitReminderHours: number[];
  /** Remind this many days before an instalment falls due. */
  paymentReminderDays: number;
  /** Warn this many days before a lease / agreement ends. */
  agreementExpiryDays: number;
  /** GST % on rent invoices (commercial leases are usually 18%). */
  rentTaxRate: number;
  /** Printed on invoices & receipts: bank account / UPI details. */
  paymentInstructions: string;
}

export const DEFAULT_SETTINGS: RealEstateSettings = {
  propertyTypes: [
    'Apartment', 'Villa', 'Independent House', 'Row House', 'Penthouse', 'Studio',
    'Office Space', 'Shop / Showroom', 'Co-working', 'Warehouse', 'Factory / Shed',
    'Residential Plot', 'Commercial Plot', 'Agricultural Land',
  ],
  amenities: [
    'Lift', 'Power backup', 'Covered parking', 'Security / CCTV', 'Gym', 'Swimming pool',
    'Clubhouse', "Children's play area", 'Garden', 'Gated community', 'Rainwater harvesting',
    'Piped gas', 'Vaastu compliant', 'Near metro', 'Corner property',
  ],
  defaultCommission: 1,
  defaultRentalCommission: 8.33,
  visitReminderHours: [24, 2],
  paymentReminderDays: 3,
  agreementExpiryDays: 30,
  rentTaxRate: 0,
  paymentInstructions: '',
};

export function readSettings(raw: Prisma.JsonValue | null | undefined): RealEstateSettings {
  const re = ((raw as Record<string, unknown> | null)?.realEstate ?? {}) as Partial<RealEstateSettings>;
  return { ...DEFAULT_SETTINGS, ...re };
}

/** Deal value: sale price, or total rent over the lease term for rentals. */
export function dealValue(d: { type: 'SALE' | 'RENTAL'; price: number; leaseStart?: Date | null; leaseEnd?: Date | null }): number {
  if (d.type === 'SALE') return d.price;
  const months = d.leaseStart && d.leaseEnd ? monthsBetween(d.leaseStart, d.leaseEnd) : 11;
  return d.price * Math.max(1, months);
}

/** Agent commission = rate % of deal value. */
export function commissionAmount(value: number, rate: number): number {
  return Math.round((value * rate) / 100);
}

export function monthsBetween(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / (30.4375 * 86_400_000)));
}

export interface AgentScope {
  /** Sees every agent's visits / deals / commissions. */
  all: boolean;
  /** The caller's own agent profile (if any). */
  agentId: string | null;
}

@Injectable()
export class EstateAccess {
  constructor(private readonly prisma: PrismaService) {}

  async scope(tenant: TenantContext, user: AuthUser): Promise<AgentScope> {
    const mine = await this.prisma.agent.findFirst({
      where: { businessId: tenant.businessId, userId: user.id },
      select: { id: true },
    });
    const all = user.isSuperAdmin || tenant.permissions.has('realestate.data.all');
    return { all, agentId: mine?.id ?? null };
  }

  /** Prisma filter limiting rows to the caller's own agent when not "all". */
  agentFilter(scope: AgentScope): { agentId?: string } {
    if (scope.all) return {};
    // No agent profile → match nothing.
    return { agentId: scope.agentId ?? '00000000-0000-0000-0000-000000000000' };
  }

  async settings(tenant: TenantContext): Promise<RealEstateSettings> {
    const b = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { settings: true } });
    return readSettings(b?.settings);
  }
}

/** Verifies referenced Real Estate rows belong to the active business. */
export async function assertEstateRefs(
  db: Db,
  tenant: TenantContext,
  refs: { propertyId?: string | null; agentId?: string | null; dealId?: string | null; leadId?: string | null; customerId?: string | null; employeeId?: string | null },
) {
  const businessId = tenant.businessId;
  const checks: [string, Promise<unknown>][] = [];
  if (refs.propertyId) checks.push(['Property', db.property.findFirst({ where: { id: refs.propertyId, businessId }, select: { id: true } })]);
  if (refs.agentId) checks.push(['Agent', db.agent.findFirst({ where: { id: refs.agentId, businessId }, select: { id: true } })]);
  if (refs.dealId) checks.push(['Deal', db.deal.findFirst({ where: { id: refs.dealId, businessId }, select: { id: true } })]);
  if (refs.leadId) checks.push(['Lead', db.lead.findFirst({ where: { id: refs.leadId, businessId }, select: { id: true } })]);
  if (refs.customerId) checks.push(['Client', db.customer.findFirst({ where: { id: refs.customerId, businessId }, select: { id: true } })]);
  if (refs.employeeId) checks.push(['Employee', db.employee.findFirst({ where: { id: refs.employeeId, businessId }, select: { id: true } })]);
  const found = await Promise.all(checks.map(([, p]) => p));
  found.forEach((f, i) => {
    if (!f) throw new BadRequestException(`${checks[i][0]} does not belong to this business`);
  });
}

export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Add whole months to a calendar day, clamping to the target month's length. */
export function addMonths(d: Date, months: number, dueDay?: number | null): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + months;
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const dd = Math.min(dueDay ?? d.getUTCDate(), last);
  return new Date(Date.UTC(y, m, dd));
}
