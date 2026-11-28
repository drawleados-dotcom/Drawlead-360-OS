import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgriAudit, AgriSettings, activityScope, day, isoDay, perAcre, readSettings, round, todayUtc, userNames } from './agri-common';
import { AgriSettingsDto, RangeQuery } from './agriculture.dto';
import { seasonEconomics } from './crops.service';
import { InputLine } from './activities.service';
import { WeatherService, adviseDays } from './weather.service';

const DAY_MS = 86_400_000;
const OPEN = ['PLANNED', 'GROWING', 'HARVESTING'] as const;

function monthKey(d: Date) {
  return d.toISOString().slice(0, 7);
}
function lastMonths(n: number, now = new Date()) {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  return out;
}

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly weather: WeatherService,
    private readonly audit: AgriAudit,
  ) {}

  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const today = todayUtc();
    const weekEnd = new Date(today.getTime() + 7 * DAY_MS);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const sixMonths = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
    const scope = activityScope(tenant, user);
    const seeAll = Object.keys(scope).length === 0;
    const canMoney = tenant.permissions.has('agri.sale.read') || tenant.permissions.has('finance.invoice.read');

    const [farms, fields, seasons, overdue, dueWeek, upcoming, observations, harvests30, me] = await Promise.all([
      this.prisma.farm.findMany({ where: { businessId, isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, area: true, latitude: true, longitude: true } }),
      this.prisma.farmField.findMany({
        where: { businessId, isActive: true },
        select: { id: true, name: true, area: true, status: true, boundary: true, latitude: true, longitude: true, farmId: true, seasons: { where: { status: { in: [...OPEN] } }, take: 1, orderBy: { sowingDate: 'desc' }, select: { crop: true, stage: true, status: true } } },
      }),
      this.prisma.cropSeason.findMany({
        where: { businessId, OR: [{ status: { in: [...OPEN] } }, { completedAt: { gte: new Date(Date.UTC(today.getUTCFullYear(), 0, 1)) } }] },
        select: { id: true, code: true, crop: true, variety: true, status: true, stage: true, area: true, sowingDate: true, expectedHarvestDate: true, expectedYield: true, yieldUnit: true, field: { select: { name: true } } },
      }),
      this.prisma.farmActivity.count({ where: { businessId, ...scope, status: 'PLANNED', scheduledDate: { lt: today } } }),
      this.prisma.farmActivity.count({ where: { businessId, ...scope, status: 'PLANNED', scheduledDate: { gte: today, lt: weekEnd } } }),
      this.prisma.farmActivity.findMany({
        where: { businessId, ...scope, status: 'PLANNED', scheduledDate: { lt: new Date(today.getTime() + 14 * DAY_MS) } },
        orderBy: { scheduledDate: 'asc' },
        take: 12,
        select: { id: true, type: true, title: true, scheduledDate: true, assigneeUserId: true, field: { select: { name: true } }, season: { select: { crop: true } } },
      }),
      this.prisma.farmActivity.findMany({
        where: { businessId, type: 'SCOUTING', status: 'DONE', severity: { in: ['MEDIUM', 'HIGH'] }, completedAt: { gte: new Date(Date.now() - 21 * DAY_MS) } },
        orderBy: { completedAt: 'desc' },
        take: 5,
        select: { id: true, title: true, observation: true, severity: true, completedAt: true, field: { select: { name: true } }, season: { select: { crop: true } } },
      }),
      this.prisma.harvest.findMany({ where: { businessId, date: { gte: new Date(today.getTime() - 30 * DAY_MS) } }, select: { quantity: true, unit: true, season: { select: { crop: true } } } }),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { firstName: true } }),
    ]);

    const open = seasons.filter((s) => (OPEN as readonly string[]).includes(s.status));
    const cropMix = new Map<string, number>();
    for (const s of open.filter((x) => x.status !== 'PLANNED')) cropMix.set(s.crop, (cropMix.get(s.crop) ?? 0) + s.area);
    const harvestedMap = new Map<string, { crop: string; unit: string; quantity: number }>();
    for (const h of harvests30) {
      const k = `${h.season.crop}|${h.unit}`;
      const e = harvestedMap.get(k) ?? { crop: h.season.crop, unit: h.unit, quantity: 0 };
      e.quantity += h.quantity;
      harvestedMap.set(k, e);
    }
    const names = await userNames(this.prisma, upcoming.map((a) => a.assigneeUserId));

    // Money: produce sales vs farm costs (field work + Finance expenses).
    let money: null | { salesThisMonth: number; costsThisMonth: number; outstanding: number; monthly: { month: string; revenue: number; costs: number }[] } = null;
    if (canMoney) {
      const [sales, acts, expenses, unpaid] = await Promise.all([
        this.prisma.produceSale.findMany({ where: { businessId, date: { gte: sixMonths } }, select: { date: true, amount: true } }),
        this.prisma.farmActivity.findMany({ where: { businessId, status: 'DONE', completedAt: { gte: sixMonths } }, select: { completedAt: true, labourCost: true, inputCost: true, otherCost: true } }),
        this.prisma.expense.findMany({ where: { businessId, date: { gte: sixMonths } }, select: { date: true, amount: true } }),
        this.prisma.invoice.aggregate({ where: { businessId, category: 'PRODUCE', status: { in: ['SENT', 'PARTIAL'] } }, _sum: { total: true, amountPaid: true } }),
      ]);
      const months = lastMonths(6, today);
      const rev = new Map(months.map((m) => [m, 0]));
      const cost = new Map(months.map((m) => [m, 0]));
      for (const s of sales) rev.set(monthKey(s.date), (rev.get(monthKey(s.date)) ?? 0) + s.amount);
      for (const a of acts) if (a.completedAt) cost.set(monthKey(a.completedAt), (cost.get(monthKey(a.completedAt)) ?? 0) + a.labourCost + a.inputCost + a.otherCost);
      for (const e of expenses) cost.set(monthKey(e.date), (cost.get(monthKey(e.date)) ?? 0) + e.amount);
      const thisMonth = monthKey(monthStart);
      money = {
        salesThisMonth: rev.get(thisMonth) ?? 0,
        costsThisMonth: cost.get(thisMonth) ?? 0,
        outstanding: Math.max(0, (unpaid._sum.total ?? 0) - (unpaid._sum.amountPaid ?? 0)),
        monthly: months.map((m) => ({ month: m, revenue: rev.get(m) ?? 0, costs: cost.get(m) ?? 0 })),
      };
    }

    // Weather for the first farm with a location, and jobs that clash with rain.
    let weather: null | { farm: { id: string; name: string }; daily: Awaited<ReturnType<WeatherService['daily']>>; advisories: ReturnType<typeof adviseDays>; clashes: { id: string; title: string; date: string; field: string; rainChance: number }[] } = null;
    const located = farms.find((f) => f.latitude != null && f.longitude != null);
    if (located) {
      const daily = await this.weather.daily(located.latitude!, located.longitude!);
      if (daily) {
        const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { settings: true } });
        const rainy = new Map(daily.filter((d) => d.rainChance >= 60 || d.rain >= 5).map((d) => [d.date, d.rainChance]));
        weather = {
          farm: { id: located.id, name: located.name },
          daily,
          advisories: adviseDays(daily, readSettings(biz.settings)),
          clashes: upcoming
            .filter((a) => (a.type === 'PESTICIDE' || a.type === 'FERTILIZER') && rainy.has(isoDay(a.scheduledDate)))
            .map((a) => ({ id: a.id, title: a.title, date: isoDay(a.scheduledDate), field: a.field.name, rainChance: rainy.get(isoDay(a.scheduledDate)) ?? 0 })),
        };
      }
    }

    return {
      me: me ? { name: me.firstName } : null,
      seeAll,
      farms: {
        count: farms.length,
        area: round(farms.reduce((n, f) => n + f.area, 0)),
        fields: fields.length,
        fieldArea: round(fields.reduce((n, f) => n + f.area, 0)),
        croppedArea: round(fields.filter((f) => f.status === 'PLANTED' || f.status === 'HARVESTING').reduce((n, f) => n + f.area, 0)),
        byStatus: (['FALLOW', 'PREPARING', 'PLANTED', 'HARVESTING'] as const).map((s) => ({ status: s, count: fields.filter((f) => f.status === s).length })),
      },
      crops: {
        growing: open.filter((s) => s.status === 'GROWING').length,
        harvesting: open.filter((s) => s.status === 'HARVESTING').length,
        planned: open.filter((s) => s.status === 'PLANNED').length,
        completedThisYear: seasons.filter((s) => s.status === 'COMPLETED').length,
        mix: [...cropMix.entries()].map(([crop, area]) => ({ crop, area: round(area) })).sort((a, b) => b.area - a.area),
        nextHarvests: open
          .filter((s) => s.expectedHarvestDate && s.status !== 'PLANNED')
          .sort((a, b) => a.expectedHarvestDate!.getTime() - b.expectedHarvestDate!.getTime())
          .slice(0, 5)
          .map((s) => ({ id: s.id, code: s.code, crop: s.crop, variety: s.variety, field: s.field.name, date: s.expectedHarvestDate, expectedYield: s.expectedYield, unit: s.yieldUnit, status: s.status, stage: s.stage })),
      },
      activities: {
        overdue,
        dueThisWeek: dueWeek,
        upcoming: upcoming.map((a) => ({ ...a, assignee: a.assigneeUserId ? names.get(a.assigneeUserId) ?? null : null, overdue: a.scheduledDate < today })),
      },
      observations,
      harvest30: [...harvestedMap.values()].map((h) => ({ ...h, quantity: round(h.quantity) })),
      money,
      weather,
      map: {
        farms: farms.filter((f) => f.latitude != null),
        fields: fields.map(({ seasons: s, ...f }) => ({ ...f, crop: s[0]?.crop ?? null, stage: s[0]?.stage ?? null })),
      },
    };
  }

  async reports(tenant: TenantContext, q: RangeQuery) {
    const businessId = tenant.businessId;
    const today = todayUtc();
    const to = q.to ? day(q.to) : today;
    const from = q.from ? day(q.from) : new Date(Date.UTC(to.getUTCFullYear() - 1, to.getUTCMonth(), to.getUTCDate() + 1));
    const toEnd = new Date(to.getTime() + DAY_MS);
    const farmFilter = q.farmId ? { field: { farmId: q.farmId } } : {};

    const seasons = await this.prisma.cropSeason.findMany({
      where: {
        businessId,
        ...farmFilter,
        status: { not: 'PLANNED' },
        OR: [{ sowingDate: { lte: to } }, { sowingDate: null }],
        AND: [{ OR: [{ completedAt: null }, { completedAt: { gte: from } }] }],
      },
      orderBy: [{ crop: 'asc' }, { sowingDate: 'asc' }],
      select: { id: true, code: true, crop: true, variety: true, season: true, year: true, status: true, area: true, sowingDate: true, completedAt: true, expectedYield: true, yieldUnit: true, budget: true, field: { select: { name: true, farm: { select: { name: true } } } } },
    });
    const econ = await seasonEconomics(this.prisma, businessId, seasons.map((s) => s.id));
    const seasonRows = seasons.map((s) => {
      const e = econ.get(s.id)!;
      return {
        ...s,
        ...e,
        profit: e.revenue - e.cost,
        yieldPerAcre: perAcre(e.harvested, s.area),
        costPerAcre: perAcre(e.cost, s.area),
        profitPerAcre: perAcre(e.revenue - e.cost, s.area),
        yieldVsPlan: s.expectedYield > 0 ? Math.round((e.harvested / s.expectedYield) * 100) : null,
      };
    });
    const byCropMap = new Map<string, { crop: string; unit: string; seasons: number; area: number; harvested: number; revenue: number; cost: number }>();
    for (const s of seasonRows) {
      const k = `${s.crop}|${s.yieldUnit}`;
      const e = byCropMap.get(k) ?? { crop: s.crop, unit: s.yieldUnit, seasons: 0, area: 0, harvested: 0, revenue: 0, cost: 0 };
      e.seasons += 1;
      e.area += s.area;
      e.harvested += s.harvested;
      e.revenue += s.revenue;
      e.cost += s.cost;
      byCropMap.set(k, e);
    }
    const byCrop = [...byCropMap.values()]
      .map((c) => ({ ...c, area: round(c.area), harvested: round(c.harvested), profit: c.revenue - c.cost, yieldPerAcre: perAcre(c.harvested, c.area), costPerAcre: perAcre(c.cost, c.area), profitPerAcre: perAcre(c.revenue - c.cost, c.area) }))
      .sort((a, b) => b.revenue - a.revenue);

    const [acts, sales, expenses, harvests] = await Promise.all([
      this.prisma.farmActivity.findMany({
        where: { businessId, ...farmFilter, status: 'DONE', completedAt: { gte: from, lt: toEnd } },
        select: { type: true, completedAt: true, workers: true, labourCost: true, inputCost: true, otherCost: true, inputs: true },
      }),
      this.prisma.produceSale.findMany({
        where: { businessId, date: { gte: from, lt: toEnd }, ...(q.farmId ? { season: { field: { farmId: q.farmId } } } : {}) },
        select: { date: true, amount: true, crop: true, quantity: true, unit: true, customer: { select: { id: true, name: true } } },
      }),
      q.farmId ? Promise.resolve([]) : this.prisma.expense.findMany({ where: { businessId, date: { gte: from, lt: toEnd } }, select: { date: true, amount: true, category: true } }),
      this.prisma.harvest.findMany({ where: { businessId, ...farmFilter, date: { gte: from, lt: toEnd } }, select: { date: true, quantity: true, unit: true, season: { select: { crop: true } } } }),
    ]);

    const costByType = new Map<string, { type: string; jobs: number; labour: number; inputs: number; other: number }>();
    const inputs = new Map<string, { name: string; unit: string; quantity: number; cost: number }>();
    let workerDays = 0;
    for (const a of acts) {
      const e = costByType.get(a.type) ?? { type: a.type, jobs: 0, labour: 0, inputs: 0, other: 0 };
      e.jobs += 1;
      e.labour += a.labourCost;
      e.inputs += a.inputCost;
      e.other += a.otherCost;
      costByType.set(a.type, e);
      workerDays += a.workers;
      for (const l of (a.inputs as InputLine[] | null) ?? []) {
        const k = `${l.name}|${l.unit}`;
        const i = inputs.get(k) ?? { name: l.name, unit: l.unit, quantity: 0, cost: 0 };
        i.quantity += l.quantity;
        i.cost += l.cost;
        inputs.set(k, i);
      }
    }

    const months: string[] = [];
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)); d <= to; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) months.push(monthKey(d));
    const monthly = new Map(months.map((m) => [m, { month: m, revenue: 0, fieldCosts: 0, expenses: 0 }]));
    for (const s of sales) { const m = monthly.get(monthKey(s.date)); if (m) m.revenue += s.amount; }
    for (const a of acts) { const m = a.completedAt && monthly.get(monthKey(a.completedAt)); if (m) m.fieldCosts += a.labourCost + a.inputCost + a.otherCost; }
    for (const e of expenses) { const m = monthly.get(monthKey(e.date)); if (m) m.expenses += e.amount; }

    const buyers = new Map<string, { id: string; name: string; sales: number; amount: number }>();
    for (const s of sales) {
      const b = buyers.get(s.customer.id) ?? { id: s.customer.id, name: s.customer.name, sales: 0, amount: 0 };
      b.sales += 1;
      b.amount += s.amount;
      buyers.set(s.customer.id, b);
    }
    const harvestByCrop = new Map<string, { crop: string; unit: string; quantity: number }>();
    for (const h of harvests) {
      const k = `${h.season.crop}|${h.unit}`;
      const e = harvestByCrop.get(k) ?? { crop: h.season.crop, unit: h.unit, quantity: 0 };
      e.quantity += h.quantity;
      harvestByCrop.set(k, e);
    }

    const revenue = sales.reduce((n, s) => n + s.amount, 0);
    const fieldCosts = acts.reduce((n, a) => n + a.labourCost + a.inputCost + a.otherCost, 0);
    const otherExpenses = expenses.reduce((n, e) => n + e.amount, 0);
    const area = round(seasons.reduce((n, s) => n + s.area, 0));
    return {
      range: { from: isoDay(from), to: isoDay(to) },
      totals: { revenue, fieldCosts, otherExpenses, profit: revenue - fieldCosts - otherExpenses, area, seasons: seasons.length, workerDays, jobs: acts.length },
      byCrop,
      seasons: seasonRows,
      costByType: [...costByType.values()].map((c) => ({ ...c, total: c.labour + c.inputs + c.other })).sort((a, b) => b.total - a.total),
      inputs: [...inputs.values()].map((i) => ({ ...i, quantity: round(i.quantity) })).sort((a, b) => b.cost - a.cost),
      monthly: [...monthly.values()],
      buyers: [...buyers.values()].sort((a, b) => b.amount - a.amount).slice(0, 10),
      harvest: [...harvestByCrop.values()].map((h) => ({ ...h, quantity: round(h.quantity) })),
    };
  }

  async getSettings(tenant: TenantContext): Promise<AgriSettings> {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    return readSettings(biz.settings);
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: AgriSettingsDto, meta: RequestMeta) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const raw = (biz.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings) ? biz.settings : {}) as Record<string, unknown>;
    const next = { ...readSettings(biz.settings), ...dto };
    await this.prisma.business.update({
      where: { id: tenant.businessId },
      data: { settings: { ...raw, agriculture: next } as unknown as Prisma.InputJsonValue },
    });
    await this.audit.log(tenant, user, 'Business', 'agri.settings.updated', tenant.businessId, meta);
    return next;
  }
}
