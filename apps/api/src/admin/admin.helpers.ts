import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminListQuery } from './admin.dto';

// Demo logins (/demoac) use this domain; they aren't real signups.
export const DEMO_DOMAIN = '@drawlead.os';
// Quick "Start to Build" signups get a placeholder email on this domain.
export const QUICK_START_DOMAIN = '@nologin.drawlead.invalid';

export const REAL_SIGNUP: Prisma.UserWhereInput = {
  isSuperAdmin: false,
  NOT: { email: { endsWith: DEMO_DOMAIN } },
};

export const ACCOUNT_STATUSES = ['ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'] as const;
export const BUSINESS_STATUSES = ['ONBOARDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED'] as const;
export const SUBSCRIPTION_STATUSES = ['TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED'] as const;
export const USER_STATUSES = ['ACTIVE', 'INVITED', 'SUSPENDED', 'DISABLED'] as const;

/** Platform-level actions shown in activity feeds. */
export const PLATFORM_ACTIVITY: Prisma.AuditLogWhereInput = {
  OR: [
    { action: { in: ['account.registered', 'account.created', 'business.created'] } },
    { action: { startsWith: 'platform.' } },
    { action: { startsWith: 'os_config.' } },
  ],
};

export function isEnum<T extends string>(value: string | undefined, list: readonly T[]): value is T {
  return !!value && (list as readonly string[]).includes(value);
}

export function paging(q: AdminListQuery) {
  const pageSize = q.pageSize ?? 20;
  const page = q.page ?? 1;
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize };
}

/** A full industry key ("consulting.business-broker") or a category slug ("consulting"). */
export function industryWhere(industry: string): Prisma.BusinessWhereInput {
  return industry.includes('.')
    ? { industryKey: industry }
    : { industryKey: { startsWith: `${industry}.` } };
}

export function accountType(owner: { email: string; isSuperAdmin: boolean }) {
  if (owner.isSuperAdmin) return 'PLATFORM';
  if (owner.email.endsWith(DEMO_DOMAIN)) return 'DEMO';
  if (owner.email.endsWith(QUICK_START_DOMAIN)) return 'QUICK_START';
  return 'STANDARD';
}

export function slugify(name: string) {
  return (
    name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) ||
    'industry'
  );
}

/** key → "Category (Sub-industry)" lookup. */
export async function industryLabels(prisma: PrismaService) {
  const directory = await prisma.industry.findMany({ select: { key: true, label: true } });
  const map = new Map(directory.map((i) => [i.key, i.label]));
  return (key: string | null | undefined) => (key ? (map.get(key) ?? key) : null);
}

/** Recent audit entries with readable actor / workspace / business names. */
export async function recentActivity(prisma: PrismaService, where: Prisma.AuditLogWhereInput, take: number) {
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true,
      action: true,
      entityType: true,
      metadata: true,
      createdAt: true,
      actor: { select: { firstName: true, lastName: true } },
      account: { select: { name: true } },
      business: { select: { name: true } },
    },
  });
  return rows.map(({ actor, account, business, ...r }) => ({
    ...r,
    actor: actor ? `${actor.firstName} ${actor.lastName}` : 'System',
    workspace: account?.name ?? null,
    business: business?.name ?? null,
  }));
}
