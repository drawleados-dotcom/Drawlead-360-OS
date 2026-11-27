import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DEFAULT_SETTINGS, EstateAccess, RealEstateSettings, day, dealValue, readSettings } from './re-common';
import { installmentState } from './deals.service';
import { signedFilePath } from './storage';
import { RealEstateSettingsDto, ReportsQuery } from './real-estate.dto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ESTATE_ENTITIES = ['Property', 'Deal', 'SiteVisit', 'EstateFile', 'Commission', 'Agent', 'Customer', 'Lead', 'Payment'];

@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: EstateAccess,
  ) {}

  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const scope = await this.access.scope(tenant, user);
    const agentFilter = this.access.agentFilter(scope);
    const settings = await this.access.settings(tenant);
    const now = new Date();
    const today = day(now.toISOString());
    const in7 = new Date(today.getTime() + 7 * 86_400_000);
    const leaseHorizon = new Date(today.getTime() + settings.agreementExpiryDays * 86_400_000);
    const sixAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const seeMoney = scope.all || user.isSuperAdmin || tenant.permissions.has('finance.payment.read');

    const [byStatus, activeLeads, clients, upcoming, openLines, leases, payments, deals, recent, featured] = await Promise.all([
      this.prisma.property.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true } }),
      this.prisma.lead.count({
        where: { businessId, stage: { notIn: ['WON', 'LOST'] }, ...(scope.all ? {} : { ownerUserId: user.id }) },
      }),
      this.prisma.customer.count({ where: { businessId } }),
      this.prisma.siteVisit.findMany({
        where: { businessId, ...agentFilter, status: { in: ['SCHEDULED', 'CONFIRMED'] }, scheduledAt: { gte: new Date(now.getTime() - 3_600_000), lt: in7 } },
        orderBy: { scheduledAt: 'asc' },
        take: 8,
        include: {
          property: { select: { id: true, code: true, title: true, locality: true } },
          agent: { select: { name: true, color: true } },
        },
      }),
      this.prisma.dealInstallment.findMany({
        where: {
          businessId,
          deal: { status: { in: ['BOOKED', 'AGREEMENT', 'ACTIVE'] }, ...agentFilter },
          dueDate: { lte: in7 },
          OR: [{ invoiceId: null }, { invoice: { status: { in: ['SENT', 'PARTIAL', 'DRAFT'] } } }],
        },
        orderBy: { dueDate: 'asc' },
        take: 50,
        include: {
          invoice: { select: { total: true, amountPaid: true, status: true } },
          deal: { select: { id: true, number: true, customer: { select: { name: true } } } },
        },
      }),
      this.prisma.deal.findMany({
        where: { businessId, ...agentFilter, type: 'RENTAL', status: 'ACTIVE', leaseEnd: { lte: leaseHorizon } },
        orderBy: { leaseEnd: 'asc' },
        take: 6,
        include: { property: { select: { code: true, title: true } }, customer: { select: { name: true } } },
      }),
      seeMoney ? this.prisma.payment.findMany({ where: { businessId, date: { gte: sixAgo } }, select: { amount: true, date: true } }) : Promise.resolve([]),
      this.prisma.deal.findMany({
        where: { businessId, ...agentFilter, status: { not: 'CANCELLED' }, bookingDate: { gte: sixAgo } },
        select: { type: true, price: true, leaseStart: true, leaseEnd: true, bookingDate: true },
      }),
      scope.all
        ? this.prisma.auditLog.findMany({
            where: { businessId, entityType: { in: ESTATE_ENTITIES } },
            orderBy: { createdAt: 'desc' },
            take: 12,
            include: { actor: { select: { firstName: true, lastName: true } } },
          })
        : Promise.resolve([]),
      this.prisma.property.findMany({
        where: { businessId, status: 'AVAILABLE' },
        orderBy: [{ featured: 'desc' }, { listedAt: 'desc' }],
        take: 4,
        select: {
          id: true, code: true, title: true, listingType: true, price: true, rent: true, locality: true, city: true, bedrooms: true, area: true, areaUnit: true, coverFileId: true,
          files: { where: { kind: 'IMAGE' }, orderBy: { createdAt: 'asc' }, take: 1, select: { id: true } },
        },
      }),
    ]);

    const count = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
    const series = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
      const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
      const inMonth = <T extends { date?: Date; bookingDate?: Date }>(x: T, k: 'date' | 'bookingDate') => x[k]! >= d && x[k]! < next;
      return {
        label: `${MONTHS[d.getUTCMonth()]}`,
        collected: payments.filter((p) => inMonth(p, 'date')).reduce((s, p) => s + p.amount, 0),
        booked: deals.filter((x) => inMonth(x, 'bookingDate')).reduce((s, x) => s + dealValue(x), 0),
        deals: deals.filter((x) => inMonth(x, 'bookingDate')).length,
      };
    });
    const due = openLines.map((l) => ({
      id: l.id,
      label: l.label,
      dueDate: l.dueDate,
      amount: l.invoice ? l.invoice.total - l.invoice.amountPaid : l.amount,
      state: installmentState(l),
      deal: l.deal,
    }));

    return {
      properties: {
        total: byStatus.reduce((s, b) => s + b._count._all, 0),
        available: count('AVAILABLE'),
        reserved: count('RESERVED'),
        sold: count('SOLD'),
        rented: count('RENTED'),
        offMarket: count('OFF_MARKET'),
      },
      activeLeads,
      clients,
      revenue: seeMoney
        ? {
            thisMonth: payments.filter((p) => p.date >= monthStart).reduce((s, p) => s + p.amount, 0),
            series,
          }
        : null,
      bookingsThisMonth: deals.filter((x) => x.bookingDate >= monthStart).length,
      upcomingVisits: upcoming,
      payments: {
        overdue: due.filter((d) => d.state === 'OVERDUE').reduce((s, d) => s + d.amount, 0),
        dueSoon: due.filter((d) => d.state !== 'OVERDUE').reduce((s, d) => s + d.amount, 0),
        items: due.slice(0, 8),
      },
      expiringLeases: leases,
      recentActivity: recent.map((r) => ({
        id: r.id,
        action: r.action,
        entityType: r.entityType,
        entityId: r.entityId,
        metadata: r.metadata,
        createdAt: r.createdAt,
        actor: r.actor ? `${r.actor.firstName} ${r.actor.lastName}`.trim() : 'System',
      })),
      featured: featured.map(({ files, coverFileId, ...p }) => {
        const cover = coverFileId ?? files[0]?.id;
        return { ...p, coverUrl: cover ? signedFilePath(cover) : null };
      }),
      myAgent: scope.agentId ? await this.prisma.agent.findUnique({ where: { id: scope.agentId }, select: { id: true, name: true } }) : null,
      seeAll: scope.all,
    };
  }

  async reports(tenant: TenantContext, user: AuthUser, q: ReportsQuery) {
    const businessId = tenant.businessId;
    const scope = await this.access.scope(tenant, user);
    const agentFilter = this.access.agentFilter(scope);
    const year = q.year ?? new Date().getUTCFullYear();
    const from = q.month ? new Date(Date.UTC(year, q.month - 1, 1)) : new Date(Date.UTC(year, 0, 1));
    const to = q.month ? new Date(Date.UTC(year, q.month, 1)) : new Date(Date.UTC(year + 1, 0, 1));
    const yearFrom = new Date(Date.UTC(year, 0, 1));
    const yearTo = new Date(Date.UTC(year + 1, 0, 1));
    const money = scope.all || user.isSuperAdmin;

    const [properties, deals, leads, agents, payments, expenses, rentLines] = await Promise.all([
      this.prisma.property.findMany({
        where: { businessId },
        select: {
          id: true, code: true, title: true, category: true, propertyType: true, listingType: true, status: true,
          price: true, rent: true, listedAt: true, closedAt: true, city: true,
          _count: { select: { visits: true, deals: true } },
        },
      }),
      this.prisma.deal.findMany({
        where: { businessId, ...agentFilter, bookingDate: { gte: yearFrom, lt: yearTo } },
        select: { id: true, type: true, status: true, price: true, leaseStart: true, leaseEnd: true, bookingDate: true, completionDate: true, agentId: true },
      }),
      this.prisma.lead.findMany({
        where: { businessId, createdAt: { gte: from, lt: to }, ...(scope.all ? {} : { ownerUserId: user.id }) },
        select: { stage: true, source: { select: { name: true } } },
      }),
      this.prisma.agent.findMany({
        where: { businessId, ...(scope.all ? {} : { id: scope.agentId ?? '00000000-0000-0000-0000-000000000000' }) },
        select: {
          id: true, name: true, color: true, monthlyTarget: true,
          visits: { where: { scheduledAt: { gte: from, lt: to } }, select: { status: true } },
          commissions: { where: { createdAt: { gte: from, lt: to } }, select: { amount: true, status: true } },
        },
      }),
      money ? this.prisma.payment.findMany({ where: { businessId, date: { gte: yearFrom, lt: yearTo } }, select: { amount: true, date: true, invoice: { select: { category: true } } } }) : Promise.resolve([]),
      money ? this.prisma.expense.findMany({ where: { businessId, date: { gte: yearFrom, lt: yearTo } }, select: { amount: true, date: true, category: true } }) : Promise.resolve([]),
      this.prisma.dealInstallment.findMany({
        where: { businessId, deal: { type: 'RENTAL', ...agentFilter }, label: { startsWith: 'Rent' }, dueDate: { gte: yearFrom, lt: yearTo } },
        select: { dueDate: true, amount: true, invoice: { select: { total: true, amountPaid: true, status: true } } },
      }),
    ]);
    const inPeriod = (d: Date | null | undefined) => !!d && d >= from && d < to;
    const monthIdx = (d: Date) => d.getUTCMonth();
    const monthly = <T>(rows: T[], date: (r: T) => Date | null | undefined, val: (r: T) => number) => {
      const out = MONTHS.map((m) => ({ label: m, value: 0, count: 0 }));
      for (const r of rows) {
        const d = date(r);
        if (!d || d < yearFrom || d >= yearTo) continue;
        out[monthIdx(d)].value += val(r);
        out[monthIdx(d)].count += 1;
      }
      return out;
    };
    const live = deals.filter((d) => d.status !== 'CANCELLED');
    const sales = live.filter((d) => d.type === 'SALE');
    const rentals = live.filter((d) => d.type === 'RENTAL');

    // Property performance
    const byCategory: Record<string, { total: number; available: number; reserved: number; sold: number; rented: number }> = {};
    for (const p of properties) {
      const c = (byCategory[p.category] ??= { total: 0, available: 0, reserved: 0, sold: 0, rented: 0 });
      c.total += 1;
      if (p.status === 'AVAILABLE') c.available += 1;
      if (p.status === 'RESERVED') c.reserved += 1;
      if (p.status === 'SOLD') c.sold += 1;
      if (p.status === 'RENTED') c.rented += 1;
    }
    const closedInPeriod = properties.filter((p) => inPeriod(p.closedAt));
    const avgDaysOnMarket = closedInPeriod.length
      ? Math.round(closedInPeriod.reduce((s, p) => s + (p.closedAt!.getTime() - p.listedAt.getTime()) / 86_400_000, 0) / closedInPeriod.length)
      : null;
    const topProperties = [...properties]
      .sort((a, b) => b._count.visits - a._count.visits)
      .slice(0, 8)
      .map((p) => ({ id: p.id, code: p.code, title: p.title, status: p.status, visits: p._count.visits, deals: p._count.deals, days: Math.round(((p.closedAt ?? new Date()).getTime() - p.listedAt.getTime()) / 86_400_000) }));

    // Lead conversion
    const stages: Record<string, number> = { NEW: 0, CONTACTED: 0, QUALIFIED: 0, PROPOSAL: 0, WON: 0, LOST: 0 };
    const bySource: Record<string, { total: number; won: number }> = {};
    for (const l of leads) {
      stages[l.stage] += 1;
      const s = (bySource[l.source?.name ?? 'Direct'] ??= { total: 0, won: 0 });
      s.total += 1;
      if (l.stage === 'WON') s.won += 1;
    }

    // Agent performance (period)
    const agentRows = agents
      .map((a) => {
        const mine = live.filter((d) => d.agentId === a.id && inPeriod(d.bookingDate));
        const done = a.visits.filter((v) => v.status === 'COMPLETED').length;
        return {
          id: a.id,
          name: a.name,
          color: a.color,
          deals: mine.length,
          value: mine.reduce((s, d) => s + dealValue(d), 0),
          visits: a.visits.length,
          visitsDone: done,
          conversion: done ? Math.round((mine.length / done) * 100) : 0,
          commission: a.commissions.filter((c) => c.status !== 'CANCELLED').reduce((s, c) => s + c.amount, 0),
          target: a.monthlyTarget * (q.month ? 1 : 12),
        };
      })
      .sort((a, b) => b.value - a.value);

    const rentalListings = properties.filter((p) => p.listingType === 'RENT');
    return {
      period: { year, month: q.month ?? null },
      properties: {
        byCategory,
        total: properties.length,
        listedInPeriod: properties.filter((p) => inPeriod(p.listedAt)).length,
        closedInPeriod: closedInPeriod.length,
        avgDaysOnMarket,
        top: topProperties,
      },
      sales: {
        booked: sales.filter((d) => inPeriod(d.bookingDate)).length,
        value: sales.filter((d) => inPeriod(d.bookingDate)).reduce((s, d) => s + d.price, 0),
        registered: sales.filter((d) => d.status === 'COMPLETED' && inPeriod(d.completionDate)).length,
        cancelled: deals.filter((d) => d.type === 'SALE' && d.status === 'CANCELLED' && inPeriod(d.bookingDate)).length,
        monthly: monthly(sales, (d) => d.bookingDate, (d) => d.price),
      },
      rentals: {
        newLeases: rentals.filter((d) => inPeriod(d.bookingDate)).length,
        activeLeases: rentals.filter((d) => d.status === 'ACTIVE').length,
        rentRoll: rentals.filter((d) => d.status === 'ACTIVE').reduce((s, d) => s + d.price, 0),
        occupancy: rentalListings.length ? Math.round((rentalListings.filter((p) => p.status === 'RENTED').length / rentalListings.length) * 100) : null,
        monthly: MONTHS.map((label, i) => {
          const rows = rentLines.filter((r) => monthIdx(r.dueDate) === i && r.invoice?.status !== 'VOID');
          return {
            label,
            due: rows.reduce((s, r) => s + (r.invoice?.total ?? r.amount), 0),
            collected: rows.reduce((s, r) => s + (r.invoice?.amountPaid ?? 0), 0),
          };
        }),
      },
      leads: {
        total: leads.length,
        won: stages.WON,
        conversion: leads.length ? Math.round((stages.WON / leads.length) * 100) : 0,
        stages,
        bySource: Object.entries(bySource)
          .map(([name, v]) => ({ name, ...v, rate: v.total ? Math.round((v.won / v.total) * 100) : 0 }))
          .sort((a, b) => b.total - a.total),
      },
      agents: agentRows,
      finance: money
        ? {
            revenue: payments.filter((p) => inPeriod(p.date)).reduce((s, p) => s + p.amount, 0),
            expenses: expenses.filter((e) => inPeriod(e.date)).reduce((s, e) => s + e.amount, 0),
            monthly: MONTHS.map((label, i) => ({
              label,
              revenue: payments.filter((p) => monthIdx(p.date) === i).reduce((s, p) => s + p.amount, 0),
              expenses: expenses.filter((e) => monthIdx(e.date) === i).reduce((s, e) => s + e.amount, 0),
            })),
            revenueByType: payments
              .filter((p) => inPeriod(p.date))
              .reduce<Record<string, number>>((acc, p) => {
                const k = p.invoice?.category ?? 'OTHER';
                acc[k] = (acc[k] ?? 0) + p.amount;
                return acc;
              }, {}),
            expensesByCategory: expenses
              .filter((e) => inPeriod(e.date))
              .reduce<Record<string, number>>((acc, e) => {
                acc[e.category] = (acc[e.category] ?? 0) + e.amount;
                return acc;
              }, {}),
          }
        : null,
    };
  }

  async getSettings(tenant: TenantContext): Promise<RealEstateSettings> {
    return this.access.settings(tenant);
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: RealEstateSettingsDto, meta: RequestMeta) {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const current = (b.settings as Record<string, unknown> | null) ?? {};
    const next: RealEstateSettings = { ...readSettings(b.settings), ...dto };
    if (dto.propertyTypes) next.propertyTypes = [...new Set(dto.propertyTypes.map((t) => t.trim()).filter(Boolean))];
    if (dto.amenities) next.amenities = [...new Set(dto.amenities.map((t) => t.trim()).filter(Boolean))];
    if (!next.propertyTypes.length) next.propertyTypes = DEFAULT_SETTINGS.propertyTypes;
    await this.prisma.business.update({
      where: { id: tenant.businessId },
      data: { settings: { ...current, realEstate: next } as unknown as Prisma.InputJsonValue },
    });
    await this.audit.log({
      action: 'realestate.settings_updated',
      entityType: 'Business',
      entityId: tenant.businessId,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { fields: Object.keys(dto) },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return next;
  }
}
