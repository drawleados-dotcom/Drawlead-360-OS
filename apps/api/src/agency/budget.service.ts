import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgencyAccess, AgencyAudit, day, pct } from './agency-common';
import { ExpenseDto, ListExpensesQuery, RangeQuery } from './agency.dto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Default range: the current calendar year. */
export function range(q: RangeQuery) {
  const now = new Date();
  const from = q.from ? day(q.from) : new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const to = q.to ? new Date(day(q.to).getTime() + 86_400_000) : new Date(day(now.toISOString()).getTime() + 86_400_000);
  if (to <= from) throw new BadRequestException('The end date is before the start date');
  return { from, to };
}

/** Month buckets (label + [start, end)) covering the last n months. */
export function lastMonths(n: number) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1 - i), 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    return { label: `${MONTHS[start.getUTCMonth()]} ${String(start.getUTCFullYear()).slice(2)}`, start, end };
  });
}

@Injectable()
export class BudgetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
    private readonly notifications: NotificationsService,
  ) {}

  /** Campaign budgets vs spend, agency overheads and the money summary. */
  async overview(tenant: TenantContext, user: AuthUser, q: RangeQuery) {
    const { from, to } = range(q);
    const businessId = tenant.businessId;
    const scope = await this.access.scope(tenant, user);
    const settings = await this.access.settings(tenant);
    const campaigns = await this.prisma.adCampaign.findMany({
      where: { businessId, status: { not: 'CANCELLED' }, ...this.access.campaignWhere(scope), ...(q.clientId ? { clientId: q.clientId } : {}) },
      orderBy: [{ status: 'asc' }, { endDate: { sort: 'asc', nulls: 'last' } }],
      select: { id: true, code: true, name: true, status: true, budget: true, startDate: true, endDate: true, client: { select: { id: true, customer: { select: { name: true } } } } },
    });
    const ids = campaigns.map((c) => c.id);
    const [spendAll, spendRange, overheads, months, payments, invoiced, outstanding] = await Promise.all([
      ids.length ? this.prisma.expense.groupBy({ by: ['campaignId'], where: { businessId, campaignId: { in: ids } }, _sum: { amount: true } }) : Promise.resolve([]),
      this.prisma.expense.groupBy({ by: ['category'], where: { businessId, date: { gte: from, lt: to }, campaignId: { not: null } }, _sum: { amount: true } }),
      this.prisma.expense.groupBy({ by: ['category'], where: { businessId, date: { gte: from, lt: to }, campaignId: null }, _sum: { amount: true } }),
      this.monthly(businessId, 6),
      this.prisma.payment.aggregate({ where: { businessId, date: { gte: from, lt: to } }, _sum: { amount: true } }),
      this.prisma.invoice.aggregate({ where: { businessId, issueDate: { gte: from, lt: to }, status: { in: ['SENT', 'PARTIAL', 'PAID'] } }, _sum: { total: true } }),
      this.prisma.invoice.findMany({ where: { businessId, status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true, dueDate: true } }),
    ]);
    const spent = new Map(spendAll.map((s) => [s.campaignId, s._sum.amount ?? 0]));
    const rows = campaigns.map(({ client, ...c }) => {
      const s = spent.get(c.id) ?? 0;
      const used = pct(s, c.budget);
      return {
        ...c,
        client: { id: client.id, name: client.customer.name },
        spent: s,
        remaining: c.budget - s,
        usedPct: used,
        alert: used == null ? null : used >= 100 ? 'OVER' : used >= settings.budgetAlertPct ? 'NEAR' : null,
      };
    });
    const campaignSpend = spendRange.reduce((n, r) => n + (r._sum.amount ?? 0), 0);
    const overheadTotal = overheads.reduce((n, r) => n + (r._sum.amount ?? 0), 0);
    const revenue = payments._sum.amount ?? 0;
    const today = day(new Date().toISOString());
    return {
      range: { from: from.toISOString().slice(0, 10), to: new Date(to.getTime() - 86_400_000).toISOString().slice(0, 10) },
      alertPct: settings.budgetAlertPct,
      campaigns: rows,
      totals: {
        budget: rows.filter((r) => r.status !== 'COMPLETED').reduce((n, r) => n + r.budget, 0),
        spentActive: rows.filter((r) => r.status !== 'COMPLETED').reduce((n, r) => n + r.spent, 0),
        overBudget: rows.filter((r) => r.alert === 'OVER').length,
        nearBudget: rows.filter((r) => r.alert === 'NEAR').length,
      },
      summary: {
        revenue,
        invoiced: invoiced._sum.total ?? 0,
        outstanding: outstanding.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        overdue: outstanding.filter((i) => i.dueDate && i.dueDate < today).reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        campaignSpend,
        overheads: overheadTotal,
        expenses: campaignSpend + overheadTotal,
        net: revenue - campaignSpend - overheadTotal,
        margin: pct(revenue - campaignSpend - overheadTotal, revenue),
      },
      campaignSpendByCategory: spendRange.map((r) => [r.category, r._sum.amount ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]),
      overheadsByCategory: overheads.map((r) => [r.category, r._sum.amount ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]),
      monthly: months,
    };
  }

  /** Revenue (payments received) vs expenses per month. */
  async monthly(businessId: string, n: number) {
    const buckets = lastMonths(n);
    const from = buckets[0].start;
    const [pays, exps] = await Promise.all([
      this.prisma.payment.findMany({ where: { businessId, date: { gte: from } }, select: { amount: true, date: true } }),
      this.prisma.expense.findMany({ where: { businessId, date: { gte: from } }, select: { amount: true, date: true, campaignId: true } }),
    ]);
    return buckets.map((b) => {
      const inB = (d: Date) => d >= b.start && d < b.end;
      const revenue = pays.filter((p) => inB(p.date)).reduce((n2, p) => n2 + p.amount, 0);
      const media = exps.filter((e) => inB(e.date) && e.campaignId).reduce((n2, e) => n2 + e.amount, 0);
      const overheads = exps.filter((e) => inB(e.date) && !e.campaignId).reduce((n2, e) => n2 + e.amount, 0);
      return { label: b.label, revenue, expenses: media + overheads, media, overheads, net: revenue - media - overheads };
    });
  }

  async expenses(tenant: TenantContext, user: AuthUser, q: ListExpensesQuery) {
    const { from, to } = range(q);
    const scope = await this.access.scope(tenant, user);
    const rows = await this.prisma.expense.findMany({
      where: {
        businessId: tenant.businessId,
        date: { gte: from, lt: to },
        ...(q.campaignId ? { campaignId: q.campaignId } : {}),
        ...(q.category ? { category: q.category } : {}),
        ...(q.scope === 'campaign' ? { campaignId: { not: null } } : q.scope === 'agency' ? { campaignId: null } : {}),
        ...(q.clientId ? { campaign: { clientId: q.clientId } } : {}),
        // Scoped users only see spend on their own campaigns.
        ...(scope.all ? {} : { campaign: { ...this.access.campaignWhere(scope), ...(q.clientId ? { clientId: q.clientId } : {}) } }),
      },
      orderBy: { date: 'desc' },
      take: 500,
      include: { campaign: { select: { id: true, code: true, name: true, client: { select: { customer: { select: { name: true } } } } } } },
    });
    return rows.map(({ campaign, ...e }) => ({
      ...e,
      campaign: campaign ? { id: campaign.id, code: campaign.code, name: campaign.name, clientName: campaign.client.customer.name } : null,
    }));
  }

  async createExpense(tenant: TenantContext, user: AuthUser, dto: ExpenseDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    if (dto.campaignId) {
      const c = await this.prisma.adCampaign.findFirst({ where: { id: dto.campaignId, businessId: tenant.businessId, ...this.access.campaignWhere(scope) }, select: { id: true } });
      if (!c) throw new NotFoundException('Campaign not found');
    } else if (!scope.all) {
      throw new BadRequestException('Pick the campaign this cost belongs to');
    }
    const row = await this.prisma.expense.create({
      data: {
        businessId: tenant.businessId,
        campaignId: dto.campaignId ?? null,
        category: dto.category.trim(),
        amount: dto.amount,
        date: day(dto.date),
        vendor: dto.vendor || null,
        description: dto.description || null,
        paymentMethod: dto.paymentMethod || null,
        createdByUserId: user.id,
      },
    });
    await this.audit.log(tenant, user, 'Expense', 'expense.created', row.id, meta, { amount: row.amount, category: row.category, campaignId: row.campaignId });
    if (row.campaignId) await this.checkBudget(tenant.businessId, row.campaignId);
    return row;
  }

  async removeExpense(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const e = await this.prisma.expense.findFirst({
      where: { id, businessId: tenant.businessId, ...(scope.all ? {} : { campaign: this.access.campaignWhere(scope) }) },
      include: { commission: { select: { id: true } } },
    });
    if (!e) throw new NotFoundException('Expense not found');
    if (e.commission) throw new BadRequestException('This expense is linked to a commission payout');
    await this.prisma.expense.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Expense', 'expense.deleted', id, meta, { amount: e.amount, category: e.category });
    return { ok: true };
  }

  /** Budget alert at the configured % and again when the budget is exceeded. */
  async checkBudget(businessId: string, campaignId: string) {
    const c = await this.prisma.adCampaign.findUnique({
      where: { id: campaignId },
      select: { id: true, code: true, name: true, budget: true, manager: { select: { userId: true } }, client: { select: { accountManager: { select: { userId: true } } } } },
    });
    if (!c || c.budget <= 0) return;
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { settings: true } });
    const alertPct = ((b?.settings as Record<string, { budgetAlertPct?: number }> | null)?.agency?.budgetAlertPct) ?? 80;
    const spent = (await this.prisma.expense.aggregate({ where: { campaignId }, _sum: { amount: true } }))._sum.amount ?? 0;
    const used = (spent / c.budget) * 100;
    const level = used >= 100 ? 100 : used >= alertPct ? alertPct : null;
    if (!level) return;
    const managers = await this.notifications.usersWithRole(businessId, ['owner', 'agency-manager', 'marketing-manager']);
    await this.notifications.notify({
      businessId,
      userIds: [...managers, c.manager?.userId, c.client.accountManager?.userId],
      type: 'budget.alert',
      title: level === 100 ? `Over budget: ${c.name}` : `${Math.round(used)}% of budget used: ${c.name}`,
      body: `${c.code} · spent Rs ${spent.toLocaleString('en-IN')} of Rs ${c.budget.toLocaleString('en-IN')}`,
      link: `/agency/campaigns/${c.id}`,
      dedupeKey: `budget:${c.id}:${level}:${c.budget}`,
    });
  }
}

export type BudgetOverview = Prisma.PromiseReturnType<BudgetService['overview']>;
