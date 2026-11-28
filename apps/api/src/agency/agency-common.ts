import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

type Db = PrismaClient | Prisma.TransactionClient;

export const NO_MATCH = '00000000-0000-0000-0000-000000000000';

export interface AgencySettings {
  channels: string[];
  expenseCategories: string[];
  assetCategories: string[];
  postTypes: string[];
  clientIndustries: string[];
  /** Alert when a campaign's spend reaches this % of its budget (and again at 100%). */
  budgetAlertPct: number;
  /** Warn this many days before a campaign ends / a creative is due. */
  deadlineReminderDays: number;
  /** Remind assignees this many hours before a task is due. */
  taskReminderHours: number;
  /** Remind the post owner this many minutes before a scheduled post goes out. */
  postReminderMinutes: number;
  /** Posts must be approved before they can be scheduled. */
  approvalRequired: boolean;
  /** GST % on retainer invoices. */
  retainerTaxRate: number;
  /** Printed on invoices: bank account / UPI details. */
  paymentInstructions: string;
}

export const DEFAULT_SETTINGS: AgencySettings = {
  channels: [
    'Meta Ads', 'Google Ads', 'Instagram', 'Facebook', 'LinkedIn', 'YouTube', 'X (Twitter)',
    'SEO', 'Email', 'WhatsApp', 'Influencer', 'Print', 'Radio', 'TV', 'Outdoor',
  ],
  expenseCategories: [
    'Media spend', 'Production', 'Influencer fees', 'Printing', 'Software & tools',
    'Freelancers', 'Travel', 'Office & admin', 'Salaries', 'Other',
  ],
  assetCategories: [
    'Social creative', 'Banner / display ad', 'Video', 'Logo', 'Brand guideline', 'Copy',
    'Print', 'Presentation', 'Photography', 'Other',
  ],
  postTypes: ['Post', 'Carousel', 'Reel', 'Story', 'Video', 'Short', 'Article'],
  clientIndustries: [
    'Retail', 'Food & beverage', 'Real estate', 'Healthcare', 'Education', 'Fashion', 'Technology',
    'Finance', 'Hospitality', 'Automotive', 'FMCG', 'Other',
  ],
  budgetAlertPct: 80,
  deadlineReminderDays: 3,
  taskReminderHours: 24,
  postReminderMinutes: 60,
  approvalRequired: true,
  retainerTaxRate: 18,
  paymentInstructions: '',
};

export function readSettings(raw: Prisma.JsonValue | null | undefined): AgencySettings {
  const a = ((raw as Record<string, unknown> | null)?.agency ?? {}) as Partial<AgencySettings>;
  return { ...DEFAULT_SETTINGS, ...a };
}

export interface AgencyScope {
  /** Sees every client and campaign. */
  all: boolean;
  /** The caller's own team profile (if any). */
  memberId: string | null;
  userId: string;
}

/**
 * Who sees what. With agency.data.all (managers, accountant) every row is
 * visible; everyone else sees the clients they manage and the campaigns they
 * manage or are on the team of (plus every campaign of their own clients).
 */
@Injectable()
export class AgencyAccess {
  constructor(private readonly prisma: PrismaService) {}

  async scope(tenant: TenantContext, user: AuthUser): Promise<AgencyScope> {
    const mine = await this.prisma.agencyMember.findFirst({
      where: { businessId: tenant.businessId, userId: user.id },
      select: { id: true },
    });
    const all = user.isSuperAdmin || tenant.permissions.has('agency.data.all');
    return { all, memberId: mine?.id ?? null, userId: user.id };
  }

  campaignWhere(scope: AgencyScope): Prisma.AdCampaignWhereInput {
    if (scope.all) return {};
    const m = scope.memberId ?? NO_MATCH;
    return { OR: [{ managerId: m }, { members: { some: { memberId: m } } }, { client: { accountManagerId: m } }] };
  }

  clientWhere(scope: AgencyScope): Prisma.AgencyClientWhereInput {
    if (scope.all) return {};
    const m = scope.memberId ?? NO_MATCH;
    return {
      OR: [
        { accountManagerId: m },
        { campaigns: { some: { OR: [{ managerId: m }, { members: { some: { memberId: m } } }] } } },
      ],
    };
  }

  /** Posts: on a visible client's account, or owned by the caller. */
  postWhere(scope: AgencyScope): Prisma.SocialPostWhereInput {
    if (scope.all) return {};
    return { OR: [{ account: { client: this.clientWhere(scope) } }, { ownerId: scope.memberId ?? NO_MATCH }] };
  }

  /** Creatives: of a visible client / campaign, or owned by the caller. */
  assetWhere(scope: AgencyScope): Prisma.CreativeAssetWhereInput {
    if (scope.all) return {};
    return {
      OR: [
        { client: this.clientWhere(scope) },
        { campaign: this.campaignWhere(scope) },
        { ownerId: scope.memberId ?? NO_MATCH },
      ],
    };
  }

  /** Display name for review trails ("Priya Nair"). */
  async userName(userId: string): Promise<string> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { firstName: true, lastName: true, email: true } });
    return u ? `${u.firstName} ${u.lastName}`.trim() || u.email : 'Unknown';
  }

  async settings(tenant: TenantContext): Promise<AgencySettings> {
    const b = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { settings: true } });
    return readSettings(b?.settings);
  }
}

/** Verifies referenced agency rows belong to the active business. */
export async function assertAgencyRefs(
  db: Db,
  tenant: TenantContext,
  refs: {
    clientId?: string | null;
    campaignId?: string | null;
    memberId?: string | null;
    memberIds?: string[] | null;
    accountId?: string | null;
    assetId?: string | null;
    projectId?: string | null;
    customerId?: string | null;
    employeeId?: string | null;
    userId?: string | null;
  },
) {
  const businessId = tenant.businessId;
  const checks: [string, Promise<unknown>][] = [];
  if (refs.clientId) checks.push(['Client', db.agencyClient.findFirst({ where: { id: refs.clientId, businessId }, select: { id: true } })]);
  if (refs.campaignId) checks.push(['Campaign', db.adCampaign.findFirst({ where: { id: refs.campaignId, businessId }, select: { id: true } })]);
  if (refs.memberId) checks.push(['Team member', db.agencyMember.findFirst({ where: { id: refs.memberId, businessId }, select: { id: true } })]);
  if (refs.accountId) checks.push(['Social account', db.socialAccount.findFirst({ where: { id: refs.accountId, businessId }, select: { id: true } })]);
  if (refs.assetId) checks.push(['Creative', db.creativeAsset.findFirst({ where: { id: refs.assetId, businessId }, select: { id: true } })]);
  if (refs.projectId) checks.push(['Project', db.project.findFirst({ where: { id: refs.projectId, businessId }, select: { id: true } })]);
  if (refs.customerId) checks.push(['Customer', db.customer.findFirst({ where: { id: refs.customerId, businessId }, select: { id: true } })]);
  if (refs.employeeId) checks.push(['Employee', db.employee.findFirst({ where: { id: refs.employeeId, businessId }, select: { id: true } })]);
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
  if (refs.memberIds?.length) {
    const ids = [...new Set(refs.memberIds)];
    const n = await db.agencyMember.count({ where: { id: { in: ids }, businessId } });
    if (n !== ids.length) throw new BadRequestException('Team member does not belong to this business');
  }
}

export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);
export const optDate = (v: string | null | undefined) => (v === undefined ? undefined : v ? new Date(v) : null);
export const uniq = (xs: string[] | undefined) => (xs ? [...new Set(xs.map((x) => x.trim()).filter(Boolean))] : undefined);
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

/**
 * Creates a row with the next free human code (CL-0001…). Two simultaneous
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

/** Audit helper shared by the agency services. */
@Injectable()
export class AgencyAudit {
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
