import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgencyAccess, AgencyAudit, AgencySettings, DEFAULT_SETTINGS, day, pct, readSettings, uniq } from './agency-common';
import { AgencySettingsDto, RangeQuery } from './agency.dto';
import { BudgetService, range } from './budget.service';
import { CampaignsService, MetricTotals, kpis } from './campaigns.service';
import { engagement } from './social.service';

const DAY = 86_400_000;
const ZERO: MetricTotals = { impressions: 0, reach: 0, clicks: 0, leads: 0, conversions: 0, revenue: 0 };

function add(a: MetricTotals, b: MetricTotals): MetricTotals {
  return {
    impressions: a.impressions + b.impressions,
    reach: a.reach + b.reach,
    clicks: a.clicks + b.clicks,
    leads: a.leads + b.leads,
    conversions: a.conversions + b.conversions,
    revenue: a.revenue + b.revenue,
  };
}

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
    private readonly campaigns: CampaignsService,
    private readonly budget: BudgetService,
  ) {}

  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const scope = await this.access.scope(tenant, user);
    const cw = this.access.campaignWhere(scope);
    const money = user.isSuperAdmin || tenant.permissions.has('agency.budget.read');
    const today = day(new Date().toISOString());
    const horizon = new Date(today.getTime() + 14 * DAY);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    const [me, clients, statusCounts, active, deadlines, tasksDue, postsDue, assetsDue, approvals, leads, activity] = await Promise.all([
      this.prisma.agencyMember.findFirst({ where: { businessId, userId: user.id }, select: { id: true, name: true } }),
      this.prisma.agencyClient.groupBy({ by: ['status'], where: { businessId, ...this.access.clientWhere(scope) }, _count: { _all: true } }),
      this.prisma.adCampaign.groupBy({ by: ['status'], where: { businessId, ...cw }, _count: { _all: true } }),
      this.prisma.adCampaign.findMany({
        where: { businessId, status: 'ACTIVE', ...cw },
        select: { id: true, code: true, name: true, budget: true, progress: true, endDate: true, objective: true, client: { select: { customer: { select: { name: true } } } } },
      }),
      this.prisma.adCampaign.findMany({
        where: { businessId, status: { in: ['PLANNING', 'ACTIVE'] }, endDate: { gte: today, lte: horizon }, ...cw },
        orderBy: { endDate: 'asc' },
        select: { id: true, code: true, name: true, endDate: true, progress: true, client: { select: { customer: { select: { name: true } } } } },
      }),
      this.prisma.task.findMany({
        where: {
          businessId,
          status: { not: 'DONE' },
          dueDate: { lte: horizon },
          ...(scope.all ? {} : { assigneeUserId: user.id }),
        },
        orderBy: { dueDate: 'asc' },
        take: 12,
        select: { id: true, title: true, dueDate: true, priority: true, status: true, assignee: { select: { firstName: true, lastName: true } }, campaign: { select: { code: true } } },
      }),
      this.prisma.socialPost.findMany({
        where: { businessId, status: { in: ['SCHEDULED', 'APPROVED'] }, scheduledAt: { gte: new Date(), lte: new Date(Date.now() + 7 * DAY) }, ...this.access.postWhere(scope) },
        orderBy: { scheduledAt: 'asc' },
        take: 10,
        select: { id: true, title: true, caption: true, scheduledAt: true, status: true, postType: true, account: { select: { platform: true, handle: true } } },
      }),
      this.prisma.creativeAsset.findMany({
        where: { businessId, status: { not: 'APPROVED' }, dueDate: { lte: horizon }, ...this.access.assetWhere(scope) },
        orderBy: { dueDate: 'asc' },
        take: 8,
        select: { id: true, code: true, title: true, dueDate: true, status: true },
      }),
      Promise.all([
        this.prisma.creativeAsset.count({ where: { businessId, status: 'IN_REVIEW', ...this.access.assetWhere(scope) } }),
        this.prisma.socialPost.count({ where: { businessId, status: 'IN_REVIEW', ...this.access.postWhere(scope) } }),
      ]),
      tenant.permissions.has('sales.lead.read') || user.isSuperAdmin
        ? this.prisma.lead.groupBy({ by: ['stage'], where: { businessId }, _count: { _all: true }, _sum: { value: true } })
        : Promise.resolve(null),
      this.prisma.auditLog.findMany({
        where: {
          businessId,
          OR: [{ action: { startsWith: 'agency.' } }, { action: { startsWith: 'task.' } }, { action: { startsWith: 'project.' } }, { action: { startsWith: 'lead.' } }],
          ...(scope.all ? {} : { actorUserId: user.id }),
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: { id: true, action: true, metadata: true, createdAt: true, actor: { select: { firstName: true, lastName: true } } },
      }),
    ]);

    const { metrics, spent } = await this.campaigns.totals(businessId, active.map((c) => c.id));
    const activeRows = active
      .map(({ client, ...c }) => {
        const t = metrics.get(c.id) ?? ZERO;
        const s = spent.get(c.id) ?? 0;
        return { ...c, clientName: client.customer.name, totals: t, spent: money ? s : null, usedPct: money ? pct(s, c.budget) : null, kpis: kpis(t, s) };
      })
      .sort((a, b) => (b.kpis.roi ?? -1e9) - (a.kpis.roi ?? -1e9));
    const perf = activeRows.reduce((acc, c) => add(acc, c.totals), { ...ZERO });
    const perfSpend = [...spent.values()].reduce((n, v) => n + v, 0);
    const count = (s: string) => statusCounts.find((x) => x.status === s)?._count._all ?? 0;

    let finance = null;
    if (money) {
      const [paidMonth, expMonth, monthly] = await Promise.all([
        this.prisma.payment.aggregate({ where: { businessId, date: { gte: monthStart } }, _sum: { amount: true } }),
        this.prisma.expense.aggregate({ where: { businessId, date: { gte: monthStart } }, _sum: { amount: true } }),
        this.budget.monthly(businessId, 6),
      ]);
      finance = {
        revenueThisMonth: paidMonth._sum.amount ?? 0,
        expensesThisMonth: expMonth._sum.amount ?? 0,
        revenueTotal6m: monthly.reduce((n, m) => n + m.revenue, 0),
        expensesTotal6m: monthly.reduce((n, m) => n + m.expenses, 0),
        monthly,
      };
    }

    return {
      me,
      seeAll: scope.all,
      clients: {
        total: clients.filter((c) => c.status !== 'CHURNED').reduce((n, c) => n + c._count._all, 0),
        active: clients.find((c) => c.status === 'ACTIVE')?._count._all ?? 0,
        prospects: clients.find((c) => c.status === 'PROSPECT')?._count._all ?? 0,
      },
      campaigns: { active: count('ACTIVE'), planning: count('PLANNING'), paused: count('PAUSED'), completed: count('COMPLETED') },
      performance: { ...perf, spent: money ? perfSpend : null, ...kpis(perf, perfSpend) },
      activeCampaigns: activeRows.slice(0, 8),
      finance,
      deadlines: [
        ...deadlines.map((c) => ({ kind: 'campaign' as const, id: c.id, title: `${c.name} ends`, sub: `${c.code} · ${c.client.customer.name} · ${c.progress}% done`, date: c.endDate!, link: `/agency/campaigns/${c.id}` })),
        ...tasksDue.map((t) => ({
          kind: 'task' as const,
          id: t.id,
          title: t.title,
          sub: `${t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : 'Unassigned'}${t.campaign ? ` · ${t.campaign.code}` : ''} · ${t.priority.toLowerCase()} priority`,
          date: t.dueDate!,
          link: '/agency/projects',
          overdue: t.dueDate! < new Date(),
        })),
        ...assetsDue.map((a) => ({ kind: 'creative' as const, id: a.id, title: a.title, sub: `${a.code} · ${a.status.toLowerCase().replace('_', ' ')}`, date: a.dueDate!, link: `/agency/creative?asset=${a.id}`, overdue: a.dueDate! < today })),
      ]
        .sort((a, b) => a.date.getTime() - b.date.getTime())
        .slice(0, 14),
      upcomingPosts: postsDue,
      approvals: { creatives: approvals[0], posts: approvals[1] },
      leads: leads
        ? {
            open: leads.filter((l) => !['WON', 'LOST'].includes(l.stage)).reduce((n, l) => n + l._count._all, 0),
            pipeline: leads.filter((l) => !['WON', 'LOST'].includes(l.stage)).reduce((n, l) => n + (l._sum.value ?? 0), 0),
            won: leads.find((l) => l.stage === 'WON')?._count._all ?? 0,
            conversionRate: pct(leads.find((l) => l.stage === 'WON')?._count._all ?? 0, leads.filter((l) => ['WON', 'LOST'].includes(l.stage)).reduce((n, l) => n + l._count._all, 0)),
          }
        : null,
      activity: activity.map((a) => ({ ...a, actor: a.actor ? `${a.actor.firstName} ${a.actor.lastName}`.trim() : 'System' })),
    };
  }

  /** Campaign, client, social, lead, finance and ROI reports for a date range. */
  async reports(tenant: TenantContext, user: AuthUser, q: RangeQuery) {
    const { from, to } = range(q);
    const businessId = tenant.businessId;
    const scope = await this.access.scope(tenant, user);
    const money = user.isSuperAdmin || tenant.permissions.has('agency.budget.read');
    const clientFilter = q.clientId ? { clientId: q.clientId } : {};

    // Campaign performance in range (metrics dated in range; spend dated in range).
    const campaigns = await this.prisma.adCampaign.findMany({
      where: {
        businessId,
        ...this.access.campaignWhere(scope),
        ...clientFilter,
        OR: [{ metrics: { some: { date: { gte: from, lt: to } } } }, { expenses: { some: { date: { gte: from, lt: to } } } }, { status: 'ACTIVE' }],
      },
      select: { id: true, code: true, name: true, status: true, objective: true, budget: true, channels: true, clientId: true, client: { select: { code: true, retainerFee: true, customerId: true, customer: { select: { name: true } } } } },
    });
    const ids = campaigns.map((c) => c.id);
    const [metricRows, spendRows] = await Promise.all([
      ids.length ? this.prisma.campaignMetric.findMany({ where: { campaignId: { in: ids }, date: { gte: from, lt: to } } }) : Promise.resolve([]),
      ids.length ? this.prisma.expense.groupBy({ by: ['campaignId'], where: { campaignId: { in: ids }, date: { gte: from, lt: to } }, _sum: { amount: true } }) : Promise.resolve([]),
    ]);
    const spend = new Map(spendRows.map((r) => [r.campaignId, r._sum.amount ?? 0]));
    const byCampaign = new Map<string, MetricTotals>();
    const byChannel = new Map<string, MetricTotals>();
    const byMonth = new Map<string, MetricTotals>();
    for (const m of metricRows) {
      const t: MetricTotals = { impressions: m.impressions, reach: m.reach, clicks: m.clicks, leads: m.leads, conversions: m.conversions, revenue: m.revenue };
      byCampaign.set(m.campaignId, add(byCampaign.get(m.campaignId) ?? ZERO, t));
      byChannel.set(m.channel, add(byChannel.get(m.channel) ?? ZERO, t));
      const mk = m.date.toISOString().slice(0, 7);
      byMonth.set(mk, add(byMonth.get(mk) ?? ZERO, t));
    }
    const campaignRows = campaigns
      .map(({ client, ...c }) => {
        const t = byCampaign.get(c.id) ?? ZERO;
        const s = spend.get(c.id) ?? 0;
        return { ...c, channels: (c.channels as string[] | null) ?? [], clientName: client.customer.name, totals: t, spent: money ? s : null, kpis: money ? kpis(t, s) : { ...kpis(t, 0), cpc: null, cpl: null, cpa: null, roas: null, roi: null } };
      })
      .sort((a, b) => b.totals.revenue - a.totals.revenue);
    const totals = campaignRows.reduce((acc, c) => add(acc, c.totals), { ...ZERO });
    const totalSpend = [...spend.values()].reduce((n, v) => n + v, 0);

    // Clients
    const clientMap = new Map<string, { id: string; code: string; name: string; customerId: string; retainerFee: number; campaigns: number; totals: MetricTotals; spent: number }>();
    for (const c of campaigns) {
      const cur = clientMap.get(c.clientId) ?? { id: c.clientId, code: c.client.code, name: c.client.customer.name, customerId: c.client.customerId, retainerFee: c.client.retainerFee, campaigns: 0, totals: { ...ZERO }, spent: 0 };
      cur.campaigns += 1;
      cur.totals = add(cur.totals, byCampaign.get(c.id) ?? ZERO);
      cur.spent += spend.get(c.id) ?? 0;
      clientMap.set(c.clientId, cur);
    }
    const billing = money && clientMap.size
      ? await this.prisma.invoice.groupBy({
          by: ['customerId'],
          where: { businessId, customerId: { in: [...clientMap.values()].map((c) => c.customerId) }, issueDate: { gte: from, lt: to }, status: { in: ['SENT', 'PARTIAL', 'PAID'] } },
          _sum: { total: true, amountPaid: true },
        })
      : [];
    const billedBy = new Map(billing.map((b) => [b.customerId, b._sum]));
    const clientRows = [...clientMap.values()]
      .map((c) => ({
        ...c,
        spent: money ? c.spent : null,
        billed: money ? (billedBy.get(c.customerId)?.total ?? 0) : null,
        paid: money ? (billedBy.get(c.customerId)?.amountPaid ?? 0) : null,
        roas: money && c.spent ? Math.round((c.totals.revenue / c.spent) * 100) / 100 : null,
      }))
      .sort((a, b) => (b.billed ?? 0) - (a.billed ?? 0) || b.totals.revenue - a.totals.revenue);

    // Social engagement
    const posts = await this.prisma.socialPost.findMany({
      where: { businessId, status: 'PUBLISHED', publishedAt: { gte: from, lt: to }, ...this.access.postWhere(scope), ...(q.clientId ? { account: { clientId: q.clientId } } : {}) },
      select: {
        id: true, title: true, caption: true, postType: true, publishedAt: true, postUrl: true,
        impressions: true, reach: true, likes: true, comments: true, shares: true, saves: true, clicks: true,
        account: { select: { platform: true, handle: true, client: { select: { customer: { select: { name: true } } } } } },
      },
    });
    const platforms = new Map<string, { posts: number; reach: number; impressions: number; engagements: number; clicks: number }>();
    for (const p of posts) {
      const cur = platforms.get(p.account.platform) ?? { posts: 0, reach: 0, impressions: 0, engagements: 0, clicks: 0 };
      cur.posts += 1;
      cur.reach += p.reach;
      cur.impressions += p.impressions;
      cur.engagements += engagement(p).total;
      cur.clicks += p.clicks;
      platforms.set(p.account.platform, cur);
    }
    const topPosts = posts
      .map(({ account, ...p }) => ({ ...p, platform: account.platform, handle: account.handle, clientName: account.client.customer.name, engagement: engagement(p) }))
      .sort((a, b) => b.engagement.total - a.engagement.total)
      .slice(0, 10);

    // Leads & conversion
    const canLeads = user.isSuperAdmin || tenant.permissions.has('sales.lead.read');
    const leads = canLeads
      ? await this.prisma.lead.findMany({
          where: { businessId, createdAt: { gte: from, lt: to } },
          select: { stage: true, value: true, ownerUserId: true, source: { select: { name: true } }, owner: { select: { firstName: true, lastName: true } } },
        })
      : null;
    const leadReport = leads
      ? (() => {
          const closed = leads.filter((l) => l.stage === 'WON' || l.stage === 'LOST').length;
          const won = leads.filter((l) => l.stage === 'WON');
          const group = (key: (l: NonNullable<typeof leads>[number]) => string) => {
            const m = new Map<string, { total: number; won: number; value: number }>();
            for (const l of leads) {
              const k = key(l);
              const cur = m.get(k) ?? { total: 0, won: 0, value: 0 };
              cur.total += 1;
              if (l.stage === 'WON') {
                cur.won += 1;
                cur.value += l.value ?? 0;
              }
              m.set(k, cur);
            }
            return [...m.entries()].map(([name, v]) => ({ name, ...v, rate: pct(v.won, v.total) })).sort((a, b) => b.total - a.total);
          };
          return {
            total: leads.length,
            won: won.length,
            wonValue: won.reduce((n, l) => n + (l.value ?? 0), 0),
            conversionRate: pct(won.length, closed),
            byStage: ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'].map((s) => [s, leads.filter((l) => l.stage === s).length] as [string, number]),
            bySource: group((l) => l.source?.name ?? 'Unknown'),
            byOwner: group((l) => (l.owner ? `${l.owner.firstName} ${l.owner.lastName}`.trim() : 'Unassigned')),
          };
        })()
      : null;

    // Money: revenue vs expenses, agency ROI
    let finance = null;
    if (money) {
      const [paid, exps] = await Promise.all([
        this.prisma.payment.findMany({ where: { businessId, date: { gte: from, lt: to } }, select: { amount: true, date: true } }),
        this.prisma.expense.findMany({ where: { businessId, date: { gte: from, lt: to } }, select: { amount: true, date: true, category: true, campaignId: true } }),
      ]);
      const months = new Map<string, { revenue: number; media: number; overheads: number }>();
      for (const p of paid) {
        const k = p.date.toISOString().slice(0, 7);
        const cur = months.get(k) ?? { revenue: 0, media: 0, overheads: 0 };
        cur.revenue += p.amount;
        months.set(k, cur);
      }
      const cats = new Map<string, number>();
      for (const e of exps) {
        const k = e.date.toISOString().slice(0, 7);
        const cur = months.get(k) ?? { revenue: 0, media: 0, overheads: 0 };
        if (e.campaignId) cur.media += e.amount;
        else cur.overheads += e.amount;
        months.set(k, cur);
        cats.set(e.category, (cats.get(e.category) ?? 0) + e.amount);
      }
      const revenue = paid.reduce((n, p) => n + p.amount, 0);
      const expenses = exps.reduce((n, e) => n + e.amount, 0);
      finance = {
        revenue,
        expenses,
        net: revenue - expenses,
        margin: pct(revenue - expenses, revenue),
        monthly: [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ label: month, ...v, net: v.revenue - v.media - v.overheads })),
        byCategory: [...cats.entries()].sort((a, b) => b[1] - a[1]),
      };
    }

    return {
      range: { from: from.toISOString().slice(0, 10), to: new Date(to.getTime() - DAY).toISOString().slice(0, 10) },
      campaigns: campaignRows,
      performance: { ...totals, spent: money ? totalSpend : null, ...kpis(totals, money ? totalSpend : 0) },
      channels: [...byChannel.entries()].map(([channel, t]) => ({ channel, ...t, ctr: pct(t.clicks, t.impressions) })).sort((a, b) => b.impressions - a.impressions),
      trend: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, t]) => ({ label, ...t })),
      clients: clientRows,
      social: { posts: posts.length, platforms: [...platforms.entries()].map(([platform, v]) => ({ platform, ...v, rate: pct(v.engagements, v.reach) })), topPosts },
      leads: leadReport,
      finance,
      roi: money
        ? {
            mediaSpend: totalSpend,
            attributedRevenue: totals.revenue,
            roas: totalSpend ? Math.round((totals.revenue / totalSpend) * 100) / 100 : null,
            roi: totalSpend ? Math.round(((totals.revenue - totalSpend) / totalSpend) * 1000) / 10 : null,
          }
        : null,
    };
  }

  getSettings(tenant: TenantContext) {
    return this.access.settings(tenant);
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: AgencySettingsDto, meta: RequestMeta) {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const current = (b.settings as Record<string, unknown> | null) ?? {};
    // Unset DTO fields arrive as undefined: drop them so they keep the saved value.
    const patch = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Partial<AgencySettings>;
    const next: AgencySettings = { ...readSettings(b.settings), ...patch };
    for (const k of ['channels', 'expenseCategories', 'assetCategories', 'postTypes', 'clientIndustries'] as const) {
      if (dto[k]) next[k] = uniq(dto[k])!;
      if (!next[k].length) next[k] = DEFAULT_SETTINGS[k];
    }
    await this.prisma.business.update({
      where: { id: tenant.businessId },
      data: { settings: { ...current, agency: next } as unknown as Prisma.InputJsonValue },
    });
    await this.audit.log(tenant, user, 'Business', 'agency.settings_updated', tenant.businessId, meta, { fields: Object.keys(patch) });
    return next;
  }
}
