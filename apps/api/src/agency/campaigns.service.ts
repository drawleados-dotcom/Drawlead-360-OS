import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AdCampaignStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { signedCreativePath } from '../real-estate/storage';
import { AgencyAccess, AgencyAudit, AgencyScope, assertAgencyRefs, createWithCode, day, isoDay, optDay, pct, uniq } from './agency-common';
import { CampaignDto, CreateCampaignDto, ListCampaignsQuery, MetricDto } from './agency.dto';

export interface MetricTotals {
  impressions: number;
  reach: number;
  clicks: number;
  leads: number;
  conversions: number;
  revenue: number;
}

const ZERO: MetricTotals = { impressions: 0, reach: 0, clicks: 0, leads: 0, conversions: 0, revenue: 0 };

/** Derived KPIs from totals + spend. */
export function kpis(t: MetricTotals, spent: number) {
  return {
    ctr: pct(t.clicks, t.impressions),
    conversionRate: pct(t.conversions, t.clicks),
    cpc: t.clicks ? Math.round(spent / t.clicks) : null,
    cpl: t.leads ? Math.round(spent / t.leads) : null,
    cpa: t.conversions ? Math.round(spent / t.conversions) : null,
    roas: spent ? Math.round((t.revenue / spent) * 100) / 100 : null,
    roi: spent ? Math.round(((t.revenue - spent) / spent) * 1000) / 10 : null,
  };
}

const LIST_INCLUDE = {
  client: { select: { id: true, code: true, customer: { select: { name: true } } } },
  manager: { select: { id: true, name: true, color: true } },
  members: { select: { member: { select: { id: true, name: true, color: true } } } },
  _count: { select: { posts: true, assets: true, tasks: true } },
} satisfies Prisma.AdCampaignInclude;

@Injectable()
export class CampaignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
  ) {}

  /** Metric totals + spend per campaign id. */
  async totals(businessId: string, ids: string[]) {
    if (!ids.length) return { metrics: new Map<string, MetricTotals>(), spent: new Map<string, number>() };
    const [m, e] = await Promise.all([
      this.prisma.campaignMetric.groupBy({
        by: ['campaignId'],
        where: { businessId, campaignId: { in: ids } },
        _sum: { impressions: true, reach: true, clicks: true, leads: true, conversions: true, revenue: true },
      }),
      this.prisma.expense.groupBy({ by: ['campaignId'], where: { businessId, campaignId: { in: ids } }, _sum: { amount: true } }),
    ]);
    return {
      metrics: new Map(
        m.map((r) => [
          r.campaignId,
          {
            impressions: r._sum.impressions ?? 0,
            reach: r._sum.reach ?? 0,
            clicks: r._sum.clicks ?? 0,
            leads: r._sum.leads ?? 0,
            conversions: r._sum.conversions ?? 0,
            revenue: r._sum.revenue ?? 0,
          },
        ]),
      ),
      spent: new Map(e.filter((r) => r.campaignId).map((r) => [r.campaignId as string, r._sum.amount ?? 0])),
    };
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListCampaignsQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.adCampaign.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          this.access.campaignWhere(scope),
          s
            ? {
                OR: [
                  { name: { contains: s, mode: 'insensitive' } },
                  { code: { contains: s, mode: 'insensitive' } },
                  { client: { customer: { name: { contains: s, mode: 'insensitive' } } } },
                ],
              }
            : {},
        ],
        ...(q.status ? { status: q.status } : {}),
        ...(q.objective ? { objective: q.objective } : {}),
        ...(q.clientId ? { clientId: q.clientId } : {}),
        ...(q.managerId ? { managerId: q.managerId } : {}),
      },
      orderBy: [{ status: 'asc' }, { endDate: { sort: 'asc', nulls: 'last' } }],
      include: LIST_INCLUDE,
    });
    const { metrics, spent } = await this.totals(tenant.businessId, rows.map((r) => r.id));
    return rows.map((r) => this.card(r, metrics.get(r.id) ?? ZERO, spent.get(r.id) ?? 0));
  }

  private card(r: Prisma.AdCampaignGetPayload<{ include: typeof LIST_INCLUDE }>, t: MetricTotals, spent: number) {
    const { client, members, ...c } = r;
    return {
      ...c,
      channels: (c.channels as string[] | null) ?? [],
      targets: (c.targets as Partial<MetricTotals> | null) ?? {},
      client: { id: client.id, code: client.code, name: client.customer.name },
      team: members.map((m) => m.member),
      spent,
      budgetUsedPct: pct(spent, c.budget),
      totals: t,
      kpis: kpis(t, spent),
      daysLeft: c.endDate ? Math.ceil((c.endDate.getTime() - day(new Date().toISOString()).getTime()) / 86_400_000) : null,
    };
  }

  async options(tenant: TenantContext, user: AuthUser) {
    const scope = await this.access.scope(tenant, user);
    const rows = await this.prisma.adCampaign.findMany({
      where: { businessId: tenant.businessId, status: { not: 'CANCELLED' }, ...this.access.campaignWhere(scope) },
      orderBy: [{ status: 'asc' }, { code: 'desc' }],
      select: { id: true, code: true, name: true, status: true, clientId: true, budget: true, client: { select: { customer: { select: { name: true } } } } },
    });
    return rows.map(({ client, ...r }) => ({ ...r, clientName: client.customer.name }));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const c = await this.prisma.adCampaign.findFirst({
      where: { id, businessId: tenant.businessId, ...this.access.campaignWhere(scope) },
      include: {
        ...LIST_INCLUDE,
        members: { select: { id: true, role: true, member: { select: { id: true, name: true, color: true, specialty: true, userId: true, availability: true } } } },
        metrics: { orderBy: [{ date: 'asc' }, { channel: 'asc' }] },
        posts: {
          orderBy: { scheduledAt: { sort: 'asc', nulls: 'last' } },
          take: 50,
          select: { id: true, title: true, caption: true, postType: true, status: true, scheduledAt: true, publishedAt: true, likes: true, comments: true, shares: true, reach: true, account: { select: { platform: true, handle: true } } },
        },
        assets: {
          orderBy: { updatedAt: 'desc' },
          take: 50,
          select: { id: true, code: true, title: true, kind: true, category: true, status: true, version: true, currentFileId: true, dueDate: true },
        },
        projects: { select: { id: true, code: true, name: true, status: true, progress: true, endDate: true } },
      },
    });
    if (!c) throw new NotFoundException('Campaign not found');
    const canMoney = tenant.permissions.has('agency.budget.read') || tenant.permissions.has('finance.expense.read');
    const [{ metrics, spent }, expenses, tasks] = await Promise.all([
      this.totals(tenant.businessId, [id]),
      canMoney
        ? this.prisma.expense.findMany({
            where: { businessId: tenant.businessId, campaignId: id },
            orderBy: { date: 'desc' },
            take: 200,
            select: { id: true, category: true, amount: true, date: true, vendor: true, description: true, paymentMethod: true },
          })
        : Promise.resolve(null),
      this.prisma.task.groupBy({ by: ['status'], where: { businessId: tenant.businessId, campaignId: id }, _count: { _all: true } }),
    ]);
    const t = metrics.get(id) ?? ZERO;
    const totalSpent = spent.get(id) ?? 0;
    const byChannel = new Map<string, MetricTotals>();
    const byDay = new Map<string, MetricTotals>();
    for (const m of c.metrics) {
      for (const [map, key] of [[byChannel, m.channel], [byDay, isoDay(m.date)]] as const) {
        const cur = map.get(key) ?? { ...ZERO };
        cur.impressions += m.impressions;
        cur.reach += m.reach;
        cur.clicks += m.clicks;
        cur.leads += m.leads;
        cur.conversions += m.conversions;
        cur.revenue += m.revenue;
        map.set(key, cur);
      }
    }
    const { members, client, ...rest } = c;
    const base = this.card({ ...c, members: members.map((m) => ({ member: m.member })) } as never, t, totalSpent);
    return {
      ...base,
      ...{ description: rest.description, targetAudience: rest.targetAudience },
      client: { id: client.id, code: client.code, name: client.customer.name },
      members: members.map((m) => ({ ...m.member, seatId: m.id, role: m.role })),
      metrics: c.metrics,
      daily: [...byDay.entries()].map(([date, v]) => ({ date, ...v })),
      channels: (c.channels as string[] | null) ?? [],
      channelBreakdown: [...byChannel.entries()].map(([channel, v]) => ({ channel, ...v, ctr: pct(v.clicks, v.impressions) })),
      expenses,
      spent: canMoney ? totalSpent : null,
      spendByCategory: expenses ? Object.entries(expenses.reduce<Record<string, number>>((a, e) => ((a[e.category] = (a[e.category] ?? 0) + e.amount), a), {})) : null,
      posts: c.posts,
      assets: c.assets.map((a) => ({ ...a, thumbUrl: a.currentFileId ? signedCreativePath(a.currentFileId) : null })),
      projects: c.projects,
      tasks: Object.fromEntries(tasks.map((x) => [x.status, x._count._all])),
    };
  }

  private validate(dto: CampaignDto, current?: { startDate: Date | null; endDate: Date | null }) {
    const start = dto.startDate !== undefined ? dto.startDate : current?.startDate ? isoDay(current.startDate) : null;
    const end = dto.endDate !== undefined ? dto.endDate : current?.endDate ? isoDay(current.endDate) : null;
    if (start && end && end < start) throw new BadRequestException('End date is before the start date');
  }

  private data(dto: CampaignDto) {
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.clientId !== undefined ? { clientId: dto.clientId } : {}),
      ...(dto.objective !== undefined ? { objective: dto.objective } : {}),
      ...(dto.channels !== undefined ? { channels: uniq(dto.channels) } : {}),
      ...(dto.startDate !== undefined ? { startDate: optDay(dto.startDate) } : {}),
      ...(dto.endDate !== undefined ? { endDate: optDay(dto.endDate) } : {}),
      ...(dto.budget !== undefined ? { budget: dto.budget } : {}),
      ...(dto.managerId !== undefined ? { managerId: dto.managerId } : {}),
      ...(dto.progress !== undefined ? { progress: dto.progress } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.targetAudience !== undefined ? { targetAudience: dto.targetAudience || null } : {}),
      ...(dto.targets !== undefined ? { targets: dto.targets as Prisma.InputJsonValue } : {}),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateCampaignDto, meta: RequestMeta) {
    if (!dto.name?.trim() || !dto.clientId) throw new BadRequestException('name and clientId are required');
    this.validate(dto);
    await assertAgencyRefs(this.prisma, tenant, { clientId: dto.clientId, memberId: dto.managerId, memberIds: dto.memberIds });
    await this.assertClientVisible(tenant, user, dto.clientId);
    const businessId = tenant.businessId;
    const created = await createWithCode(
      'CMP-',
      () => this.prisma.adCampaign.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.adCampaign.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.adCampaign.create({
          data: {
            ...this.data(dto),
            name: dto.name!.trim(),
            clientId: dto.clientId!,
            channels: uniq(dto.channels) ?? [],
            status: dto.status ?? 'PLANNING',
            businessId,
            code,
            members: dto.memberIds?.length
              ? { create: [...new Set(dto.memberIds)].map((memberId) => ({ businessId, memberId })) }
              : undefined,
          },
        }),
    );
    await this.audit.log(tenant, user, 'AdCampaign', 'agency.campaign_created', created.id, meta, { code: created.code, name: created.name });
    return created;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: CampaignDto, meta: RequestMeta) {
    const c = await this.ensure(tenant, user, id);
    this.validate(dto, c);
    await assertAgencyRefs(this.prisma, tenant, { clientId: dto.clientId, memberId: dto.managerId, memberIds: dto.memberIds });
    if (dto.clientId) await this.assertClientVisible(tenant, user, dto.clientId);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.memberIds) {
        const want = new Set(dto.memberIds);
        await tx.adCampaignMember.deleteMany({ where: { campaignId: id, memberId: { notIn: [...want] } } });
        const have = new Set((await tx.adCampaignMember.findMany({ where: { campaignId: id }, select: { memberId: true } })).map((m) => m.memberId));
        const add = [...want].filter((m) => !have.has(m));
        if (add.length) await tx.adCampaignMember.createMany({ data: add.map((memberId) => ({ businessId: tenant.businessId, campaignId: id, memberId })) });
      }
      return tx.adCampaign.update({ where: { id }, data: this.data(dto) });
    });
    await this.audit.log(tenant, user, 'AdCampaign', 'agency.campaign_updated', id, meta, { fields: Object.keys(dto) });
    return updated;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, status: AdCampaignStatus, meta: RequestMeta) {
    const c = await this.ensure(tenant, user, id);
    if (c.status === status) return c;
    const updated = await this.prisma.adCampaign.update({
      where: { id },
      data: {
        status,
        completedAt: status === 'COMPLETED' ? new Date() : null,
        ...(status === 'COMPLETED' ? { progress: 100 } : {}),
        ...(status === 'ACTIVE' && !c.startDate ? { startDate: day(new Date().toISOString()) } : {}),
      },
    });
    await this.audit.log(tenant, user, 'AdCampaign', 'agency.campaign_status_changed', id, meta, { code: c.code, from: c.status, to: status });
    return updated;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const c = await this.ensure(tenant, user, id);
    const [spend, metrics, posts] = await Promise.all([
      this.prisma.expense.count({ where: { campaignId: id } }),
      this.prisma.campaignMetric.count({ where: { campaignId: id } }),
      this.prisma.socialPost.count({ where: { campaignId: id, status: 'PUBLISHED' } }),
    ]);
    if (spend || metrics || posts) throw new ConflictException('This campaign has spend, results or published posts. Cancel it instead of deleting.');
    await this.prisma.adCampaign.delete({ where: { id } });
    await this.audit.log(tenant, user, 'AdCampaign', 'agency.campaign_deleted', id, meta, { code: c.code, name: c.name });
    return { ok: true };
  }

  /** Daily performance for one channel; same day + channel replaces the entry. */
  async upsertMetric(tenant: TenantContext, user: AuthUser, id: string, dto: MetricDto, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    const values = {
      impressions: dto.impressions ?? 0,
      reach: dto.reach ?? 0,
      clicks: dto.clicks ?? 0,
      leads: dto.leads ?? 0,
      conversions: dto.conversions ?? 0,
      revenue: dto.revenue ?? 0,
    };
    if (values.clicks > values.impressions && values.impressions > 0) throw new BadRequestException('Clicks cannot exceed impressions');
    const date = day(dto.date);
    if (date.getTime() > day(new Date().toISOString()).getTime() + 86_400_000) throw new BadRequestException('Results cannot be in the future');
    const row = await this.prisma.campaignMetric.upsert({
      where: { campaignId_date_channel: { campaignId: id, date, channel: dto.channel.trim() } },
      create: { businessId: tenant.businessId, campaignId: id, date, channel: dto.channel.trim(), createdByUserId: user.id, ...values },
      update: values,
    });
    await this.audit.log(tenant, user, 'AdCampaign', 'agency.metrics_recorded', id, meta, { date: dto.date, channel: row.channel });
    return row;
  }

  async removeMetric(tenant: TenantContext, user: AuthUser, id: string, metricId: string, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    const res = await this.prisma.campaignMetric.deleteMany({ where: { id: metricId, campaignId: id, businessId: tenant.businessId } });
    if (!res.count) throw new NotFoundException('Entry not found');
    await this.audit.log(tenant, user, 'AdCampaign', 'agency.metrics_deleted', id, meta);
    return { ok: true };
  }

  private async assertClientVisible(tenant: TenantContext, user: AuthUser, clientId: string) {
    const scope = await this.access.scope(tenant, user);
    if (scope.all) return;
    const ok = await this.prisma.agencyClient.findFirst({ where: { id: clientId, ...this.access.clientWhere(scope) }, select: { id: true } });
    if (!ok) throw new BadRequestException('You can only create campaigns for clients you work on');
  }

  async ensure(tenant: TenantContext, user: AuthUser, id: string, scope?: AgencyScope) {
    const s = scope ?? (await this.access.scope(tenant, user));
    const c = await this.prisma.adCampaign.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.campaignWhere(s) } });
    if (!c) throw new NotFoundException('Campaign not found');
    return c;
  }
}
