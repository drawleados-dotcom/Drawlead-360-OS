import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/types';
import { ReviewSignupDto } from './admin.dto';
import { DEMO_DOMAIN, PLATFORM_ACTIVITY, REAL_SIGNUP, recentActivity } from './admin.helpers';

const GROWTH_DAYS = 30;
const TZ = 'Asia/Kolkata'; // platform default (Business.timezone)

type DayCount = { day: string; n: number };

// NOTE: these are cross-tenant platform reads. In development Prisma connects as
// the DB owner so they work directly. In production (non-owner app role) the
// super-admin must use the owner/DIRECT connection or an RLS bypass — tracked as
// a Phase 5 hardening task in docs/security.md.
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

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

    const [byStatus, reviews, activeIndustries, activity] = await Promise.all([
      this.prisma.business.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.user.groupBy({ by: ['signupReview'], where: REAL_SIGNUP, _count: { _all: true } }),
      this.prisma.industry.count({ where: { isActive: true } }),
      recentActivity(this.prisma, PLATFORM_ACTIVITY, 10),
    ]);

    return {
      counts: { accounts, businesses, users, leads, customers, industries, activeIndustries },
      businessesByStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, r._count._all]),
      ),
      signupReviews: Object.fromEntries(reviews.map((r) => [r.signupReview, r._count._all])),
      recentActivity: activity,
      growth: await this.growth(),
    };
  }

  /**
   * Signups (real people who created a workspace) and landing-page visits:
   * totals plus one row per day for the last 30 days, in platform time.
   */
  private async growth() {
    const since = new Date(Date.now() - (GROWTH_DAYS + 1) * 86_400_000);
    const [signupTotal, visitTotal, signupDays, visitDays, unique, workspaceDays, workspacesBefore] =
      await Promise.all([
        this.prisma.user.count({ where: REAL_SIGNUP }),
        this.prisma.pageVisit.count(),
        this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
                 count(*)::int AS n
          FROM users
          WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${since} AND "isSuperAdmin" = false
            AND email NOT LIKE ${'%' + DEMO_DOMAIN}
          GROUP BY 1`,
        this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
                 count(*)::int AS n
          FROM page_visits
          WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${since}
          GROUP BY 1`,
        this.prisma.$queryRaw<{ n: number }[]>`
          SELECT count(DISTINCT "visitorId")::int AS n
          FROM page_visits
          WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${new Date(Date.now() - GROWTH_DAYS * 86_400_000)}`,
        // Workspaces (accounts) created per day by real signups.
        this.prisma.$queryRaw<DayCount[]>`
          SELECT to_char((a."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}, 'YYYY-MM-DD') AS day,
                 count(*)::int AS n
          FROM accounts a JOIN users u ON u.id = a."ownerUserId"
          WHERE (a."createdAt" AT TIME ZONE 'UTC') >= ${since} AND u."isSuperAdmin" = false
            AND u.email NOT LIKE ${'%' + DEMO_DOMAIN}
          GROUP BY 1`,
        this.prisma.account.count({
          where: { owner: REAL_SIGNUP, createdAt: { lt: new Date(Date.now() - GROWTH_DAYS * 86_400_000) } },
        }),
      ]);

    const signupsBy = new Map(signupDays.map((r) => [r.day, r.n]));
    const visitsBy = new Map(visitDays.map((r) => [r.day, r.n]));
    const workspacesBy = new Map(workspaceDays.map((r) => [r.day, r.n]));
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }); // YYYY-MM-DD
    let runningWorkspaces = workspacesBefore;
    const daily = Array.from({ length: GROWTH_DAYS }, (_, i) => {
      const day = fmt.format(new Date(Date.now() - (GROWTH_DAYS - 1 - i) * 86_400_000));
      const workspaces = workspacesBy.get(day) ?? 0;
      runningWorkspaces += workspaces;
      return {
        day,
        signups: signupsBy.get(day) ?? 0,
        visits: visitsBy.get(day) ?? 0,
        workspaces,
        totalWorkspaces: runningWorkspaces,
      };
    });
    const sum = (key: 'signups' | 'visits' | 'workspaces', n: number) =>
      daily.slice(-n).reduce((s, d) => s + d[key], 0);

    return {
      workspaces: { total: runningWorkspaces, last30: sum('workspaces', 30) },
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
      ...(await this.insights()),
    };
  }

  /** Dashboard panels: activity, fair conversion, recent signups, mix, traffic. */
  private async insights() {
    const day = 86_400_000;
    const since30 = new Date(Date.now() - GROWTH_DAYS * day);
    const firstVisit = await this.prisma.pageVisit.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    });
    // Visits are only recorded from the day tracking went live; comparing them
    // with older signups would overstate conversion, so start from there.
    const convSince = firstVisit && firstVisit.createdAt > since30 ? firstVisit.createdAt : since30;

    const [activeUsers7, convSignups, convVisitors, recent, industryRows, directory, sources] =
      await Promise.all([
        this.prisma.user.count({
          where: { ...REAL_SIGNUP, lastLoginAt: { gte: new Date(Date.now() - 7 * day) } },
        }),
        this.prisma.user.count({ where: { ...REAL_SIGNUP, createdAt: { gte: convSince } } }),
        this.prisma.$queryRaw<{ n: number }[]>`
          SELECT count(DISTINCT "visitorId")::int AS n FROM page_visits
          WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${convSince}`,
        this.prisma.user.findMany({
          where: REAL_SIGNUP,
          orderBy: { createdAt: 'desc' },
          take: 6,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            createdAt: true,
            ownedAccounts: {
              take: 1,
              orderBy: { createdAt: 'asc' },
              select: {
                name: true,
                businesses: {
                  take: 1,
                  orderBy: { createdAt: 'asc' },
                  select: { name: true, industryKey: true },
                },
              },
            },
          },
        }),
        this.prisma.business.groupBy({
          by: ['industryKey'],
          where: { account: { owner: REAL_SIGNUP } },
          _count: { _all: true },
        }),
        this.prisma.industry.findMany({ select: { key: true, label: true } }),
        this.prisma.$queryRaw<{ source: string; n: number }[]>`
          SELECT coalesce(nullif(regexp_replace(split_part(split_part("referrer", '://', 2), '/', 1), '^www[.]', ''), ''), 'Direct') AS source,
                 count(*)::int AS n
          FROM page_visits
          WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${since30}
          GROUP BY 1 ORDER BY 2 DESC LIMIT 6`,
      ]);

    const label = new Map(directory.map((i) => [i.key, i.label]));
    const nameOf = (key: string | null) => (key ? (label.get(key) ?? key) : 'Not selected');
    const visitors = convVisitors[0]?.n ?? 0;

    return {
      activeUsers7,
      conversion: {
        since: convSince.toISOString(),
        signups: convSignups,
        uniqueVisitors: visitors,
        // null until there is enough traffic to say anything
        rate: visitors > 0 ? Math.min(1, convSignups / visitors) : null,
      },
      recentSignups: recent.map((u) => {
        const account = u.ownedAccounts[0];
        const business = account?.businesses[0];
        return {
          id: u.id,
          name: `${u.firstName} ${u.lastName}`,
          email: u.email,
          phone: u.phone,
          createdAt: u.createdAt,
          workspace: account?.name ?? null,
          business: business?.name ?? null,
          industry: business ? nameOf(business.industryKey) : null,
        };
      }),
      topIndustries: industryRows
        .map((r) => ({ label: nameOf(r.industryKey), count: r._count._all }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
      trafficSources: sources.map((s) => ({ source: s.source.replace(/^www\./, ''), count: s.n })),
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
          signupSeconds: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          signupReview: true,
          signupReviewedAt: true,
          signupReviewNote: true,
          ownedAccounts: {
            orderBy: { createdAt: 'asc' },
            select: {
              id: true,
              name: true,
              status: true,
              createdAt: true,
              workspaceNo: true,
              workspaceUrl: true,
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

  /**
   * Review only: approving or rejecting never blocks sign-in by itself. A
   * rejection suspends the workspaces the person owns; approving a previously
   * rejected signup re-activates them.
   */
  async reviewSignup(actorId: string, userId: string, dto: ReviewSignupDto, meta: RequestMeta) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, ...REAL_SIGNUP },
      select: {
        id: true,
        email: true,
        signupReview: true,
        ownedAccounts: { select: { id: true, name: true, status: true } },
      },
    });
    if (!user) throw new NotFoundException('Signup not found');
    const accountIds = user.ownedAccounts.map((a) => a.id);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          signupReview: dto.status,
          signupReviewedAt: new Date(),
          signupReviewedById: actorId,
          signupReviewNote: dto.note?.trim() || null,
        },
      });
      if (dto.status === 'REJECTED' && accountIds.length) {
        await tx.account.updateMany({
          where: { id: { in: accountIds }, status: { in: ['ACTIVE', 'TRIAL'] } },
          data: { status: 'SUSPENDED' },
        });
      }
      if (dto.status === 'APPROVED' && user.signupReview === 'REJECTED' && accountIds.length) {
        await tx.account.updateMany({
          where: { id: { in: accountIds }, status: 'SUSPENDED' },
          data: { status: 'ACTIVE' },
        });
      }
    });
    await this.audit.log({
      action: dto.status === 'APPROVED' ? 'platform.signup.approved' : 'platform.signup.rejected',
      entityType: 'User',
      entityId: userId,
      actorUserId: actorId,
      metadata: { email: user.email, from: user.signupReview, note: dto.note ?? null, accounts: user.ownedAccounts },
      ...meta,
    });
    return { id: userId, signupReview: dto.status };
  }

  /**
   * Permanently deletes a user. Workspaces (accounts) they own are deleted
   * too, with everything inside them; their memberships elsewhere go with the
   * user. Platform admins and the caller's own login can't be deleted here.
   */
  async deleteUser(actorId: string, userId: string) {
    if (userId === actorId) {
      throw new BadRequestException("You can't delete your own login.");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        isSuperAdmin: true,
        ownedAccounts: { select: { id: true, name: true } },
      },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.isSuperAdmin) {
      throw new BadRequestException("Super Admin logins can't be deleted.");
    }

    await this.prisma.$transaction(
      async (tx) => {
        if (user.ownedAccounts.length) {
          await tx.account.deleteMany({ where: { ownerUserId: user.id } });
        }
        await tx.user.delete({ where: { id: user.id } });
      },
      { timeout: 60_000 },
    );

    await this.audit.log({
      action: 'platform.user.deleted',
      entityType: 'User',
      entityId: user.id,
      actorUserId: actorId,
      metadata: {
        email: user.email,
        deletedAccounts: user.ownedAccounts.map((a) => ({ id: a.id, name: a.name })),
      },
    });
  }
}
