import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const GROWTH_DAYS = 30;
const TZ = 'Asia/Kolkata'; // platform default (Business.timezone)
// Demo logins (/demoac) use this domain; they aren't real signups.
const DEMO_DOMAIN = '@drawlead.os';
const REAL_SIGNUP: Prisma.UserWhereInput = {
  isSuperAdmin: false,
  NOT: { email: { endsWith: DEMO_DOMAIN } },
};

type DayCount = { day: string; n: number };

// NOTE: these are cross-tenant platform reads. In development Prisma connects as
// the DB owner so they work directly. In production (non-owner app role) the
// super-admin must use the owner/DIRECT connection or an RLS bypass — tracked as
// a Phase 5 hardening task in docs/security.md.
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [accounts, businesses, users, leads, customers, industries] =
      await Promise.all([
        this.prisma.account.count(),
        this.prisma.business.count(),
        this.prisma.user.count(),
        this.prisma.lead.count(),
        this.prisma.customer.count(),
        this.prisma.industry.count(),
      ]);

    const byStatus = await this.prisma.business.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    return {
      counts: { accounts, businesses, users, leads, customers, industries },
      businessesByStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, r._count._all]),
      ),
      growth: await this.growth(),
    };
  }

  /**
   * Signups (real people who created a workspace) and landing-page visits:
   * totals plus one row per day for the last 30 days, in platform time.
   */
  private async growth() {
    const since = new Date(Date.now() - (GROWTH_DAYS + 1) * 86_400_000);
    const [signupTotal, visitTotal, signupDays, visitDays, unique] =
      await Promise.all([
        this.prisma.user.count({ where: REAL_SIGNUP }),
        this.prisma.pageVisit.count(),
        this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
                 count(*)::int AS n
          FROM users
          WHERE "createdAt" >= ${since} AND "isSuperAdmin" = false
            AND email NOT LIKE ${'%' + DEMO_DOMAIN}
          GROUP BY 1`,
        this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
                 count(*)::int AS n
          FROM page_visits
          WHERE "createdAt" >= ${since}
          GROUP BY 1`,
        this.prisma.$queryRaw<{ n: number }[]>`
          SELECT count(DISTINCT "visitorId")::int AS n
          FROM page_visits
          WHERE "createdAt" >= ${new Date(Date.now() - GROWTH_DAYS * 86_400_000)}`,
      ]);

    const signupsBy = new Map(signupDays.map((r) => [r.day, r.n]));
    const visitsBy = new Map(visitDays.map((r) => [r.day, r.n]));
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }); // YYYY-MM-DD
    const daily = Array.from({ length: GROWTH_DAYS }, (_, i) => {
      const day = fmt.format(new Date(Date.now() - (GROWTH_DAYS - 1 - i) * 86_400_000));
      return { day, signups: signupsBy.get(day) ?? 0, visits: visitsBy.get(day) ?? 0 };
    });
    const sum = (key: 'signups' | 'visits', n: number) =>
      daily.slice(-n).reduce((s, d) => s + d[key], 0);

    return {
      signups: {
        total: signupTotal,
        today: sum('signups', 1),
        last7: sum('signups', 7),
        last30: sum('signups', 30),
      },
      visits: {
        total: visitTotal,
        today: sum('visits', 1),
        last7: sum('visits', 7),
        last30: sum('visits', 30),
        uniqueVisitors30: unique[0]?.n ?? 0,
      },
      daily,
    };
  }

  /** Everyone who created a workspace: contact details, business, when. */
  async listSignups() {
    const [users, directory] = await Promise.all([
      this.prisma.user.findMany({
        where: REAL_SIGNUP,
        orderBy: { createdAt: 'desc' },
        take: 1000,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          ownedAccounts: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              name: true,
              status: true,
              createdAt: true,
              businesses: {
                orderBy: { createdAt: 'asc' },
                select: { id: true, name: true, industryKey: true, createdAt: true },
              },
            },
          },
        },
      }),
      this.prisma.industry.findMany({ select: { key: true, label: true } }),
    ]);
    const label = new Map(directory.map((i) => [i.key, i.label]));
    return users.map(({ ownedAccounts, ...u }) => ({
      ...u,
      accounts: ownedAccounts.map((a) => ({
        ...a,
        businesses: a.businesses.map((b) => ({
          ...b,
          industryLabel: b.industryKey ? (label.get(b.industryKey) ?? b.industryKey) : null,
        })),
      })),
    }));
  }

  listAccounts() {
    return this.prisma.account.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        owner: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: { select: { businesses: true, memberships: true } },
      },
    });
  }

  listBusinesses() {
    return this.prisma.business.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        account: { select: { id: true, name: true } },
        _count: { select: { branches: true, memberships: true, leads: true } },
      },
    });
  }

  listUsers() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        status: true,
        isSuperAdmin: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
    });
  }

  /** Industry directory with how many businesses use each industry. */
  async industries() {
    const [directory, counts] = await Promise.all([
      this.prisma.industry.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.business.groupBy({
        by: ['industryKey'],
        _count: { _all: true },
      }),
    ]);

    const countByKey = new Map<string, number>();
    for (const row of counts) {
      if (row.industryKey) countByKey.set(row.industryKey, row._count._all);
    }

    return directory.map((i) => ({
      key: i.key,
      category: i.category,
      subIndustry: i.subIndustry,
      label: i.label,
      businessCount: countByKey.get(i.key) ?? 0,
    }));
  }
}
