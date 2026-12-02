import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PsJobStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AutoAudit, startOfTodayIst, userNames } from '../automotive/auto-common';
import { OPEN_PS, readSettings, psJobScope } from './ps-common';
import { CreatePsCustomerDto, PsCustomerDto, PsRangeQuery, PsSearchQuery, PsSettingsDto } from './ps.dto';

const DAY_MS = 86_400_000;
const IST_MS = 330 * 60_000;
const istDay = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 10);
const istStart = (iso: string) => new Date(new Date(`${iso}T00:00:00.000Z`).getTime() - IST_MS);

@Injectable()
export class PsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AutoAudit,
  ) {}

  // ── Settings ────────────────────────────────────────────────────────────────
  async settings(tenant: TenantContext) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    return readSettings(biz.settings, biz.industryKey);
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: PsSettingsDto, meta: RequestMeta) {
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    const raw = (biz.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings) ? biz.settings : {}) as Record<string, unknown>;
    const next = { ...readSettings(biz.settings, biz.industryKey), ...dto };
    if (next.closeHour <= next.openHour) throw new BadRequestException('Closing time must be after opening time');
    await this.prisma.business.update({ where: { id: tenant.businessId }, data: { settings: { ...raw, propertyServices: next } as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'Business', 'psvc.settings.updated', tenant.businessId, meta);
    return next;
  }

  /** Staff for team pickers, with what they already have on today. */
  async people(tenant: TenantContext) {
    const memberships = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], NOT: { role: { slug: { in: ['client', 'patient'] } } } },
      select: { user: { select: { id: true, firstName: true, lastName: true } }, role: { select: { name: true, slug: true } } },
    });
    const seen = new Map<string, { id: string; name: string; role: string; roleSlug: string }>();
    for (const m of memberships)
      if (!seen.has(m.user.id)) seen.set(m.user.id, { id: m.user.id, name: `${m.user.firstName} ${m.user.lastName === '-' ? '' : m.user.lastName}`.trim(), role: m.role.name, roleSlug: m.role.slug });
    return [...seen.values()].sort((a, b) => (a.roleSlug === 'field-technician' ? -1 : 0) - (b.roleSlug === 'field-technician' ? -1 : 0) || a.name.localeCompare(b.name));
  }

  /** Team calendar: scheduled / in-progress / completed jobs in a date range. */
  async schedule(tenant: TenantContext, user: AuthUser, q: PsRangeQuery) {
    const from = q.from ?? istDay(new Date());
    const to = q.to ?? from;
    const rows = await this.prisma.psJob.findMany({
      where: {
        businessId: tenant.businessId,
        ...psJobScope(tenant, user),
        status: { in: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'] },
        scheduledStart: { lt: new Date(istStart(to).getTime() + DAY_MS) },
        scheduledEnd: { gt: istStart(from) },
      },
      orderBy: { scheduledStart: 'asc' },
      select: { id: true, number: true, status: true, service: true, siteAddress: true, scheduledStart: true, scheduledEnd: true, leadUserId: true, teamUserIds: true, customer: { select: { name: true, phone: true } } },
    });
    const names = await userNames(this.prisma, rows.flatMap((r) => [r.leadUserId, ...r.teamUserIds]));
    return rows.map((r) => ({ ...r, members: [r.leadUserId, ...r.teamUserIds].filter((x): x is string => !!x).map((id) => ({ id, name: names.get(id) ?? 'Staff' })) }));
  }

  // ── Customers ───────────────────────────────────────────────────────────────
  async listCustomers(tenant: TenantContext, q: PsSearchQuery) {
    const term = q.q?.trim();
    const rows = await this.prisma.customer.findMany({
      where: { businessId: tenant.businessId, ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { phone: { contains: term } }, { email: { contains: term, mode: 'insensitive' } }, { address: { contains: term, mode: 'insensitive' } }] } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 300,
      select: {
        id: true, name: true, phone: true, email: true, address: true, createdAt: true, userId: true,
        psJobs: { select: { status: true, total: true, createdAt: true, rating: true } },
        invoices: { where: { status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true } },
      },
    });
    return rows.map(({ psJobs, invoices, userId, ...c }) => {
      const rated = psJobs.filter((j) => j.rating);
      return {
        ...c,
        hasPortal: !!userId,
        jobs: psJobs.length,
        openJobs: psJobs.filter((j) => (OPEN_PS as readonly string[]).includes(j.status)).length,
        lastJob: psJobs.reduce<Date | null>((m, j) => (!m || j.createdAt > m ? j.createdAt : m), null),
        spent: psJobs.filter((j) => j.status === 'COMPLETED').reduce((n, j) => n + j.total, 0),
        rating: rated.length ? Math.round((rated.reduce((n, j) => n + (j.rating ?? 0), 0) / rated.length) * 10) / 10 : null,
        outstanding: invoices.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      };
    });
  }

  async getCustomer(tenant: TenantContext, id: string) {
    const c = await this.prisma.customer.findFirst({
      where: { id, businessId: tenant.businessId },
      select: {
        id: true, name: true, phone: true, email: true, address: true, notes: true, createdAt: true, userId: true,
        psJobs: { orderBy: { createdAt: 'desc' }, select: { id: true, number: true, service: true, status: true, total: true, siteAddress: true, scheduledStart: true, createdAt: true, rating: true } },
        invoices: { orderBy: { issueDate: 'desc' }, take: 50, select: { id: true, number: true, issueDate: true, status: true, total: true, amountPaid: true } },
      },
    });
    if (!c) throw new NotFoundException('Customer not found');
    return {
      ...c,
      hasPortal: !!c.userId,
      sites: [...new Set(c.psJobs.map((j) => j.siteAddress))],
      outstanding: c.invoices.filter((i) => i.status === 'SENT' || i.status === 'PARTIAL').reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      spent: c.invoices.reduce((n, i) => n + i.amountPaid, 0),
    };
  }

  async createCustomer(tenant: TenantContext, user: AuthUser, dto: CreatePsCustomerDto, meta: RequestMeta) {
    const c = await this.prisma.customer.create({ data: { businessId: tenant.businessId, name: dto.name.trim(), phone: dto.phone ?? null, email: dto.email ?? null, address: dto.address ?? null, notes: dto.notes ?? null } });
    await this.audit.log(tenant, user, 'Customer', 'psvc.customer.created', c.id, meta);
    return c;
  }

  async updateCustomer(tenant: TenantContext, user: AuthUser, id: string, dto: PsCustomerDto, meta: RequestMeta) {
    if (!(await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } }))) throw new NotFoundException('Customer not found');
    const c = await this.prisma.customer.update({ where: { id }, data: dto });
    await this.audit.log(tenant, user, 'Customer', 'psvc.customer.updated', id, meta);
    return c;
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────
  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const scope = psJobScope(tenant, user);
    const today = startOfTodayIst();
    const tomorrow = new Date(today.getTime() + DAY_MS);
    const ist = new Date(Date.now() + IST_MS);
    const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_MS);
    const sixAgo = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 5, 1) - IST_MS);
    const canMoney = user.isSuperAdmin || tenant.permissions.has('psvc.billing.read');
    const settings = await this.settings(tenant);

    const [byStatus, todayJobs, completedMonth, quotedValue, rated, recent, customers, payments, invoices, me] = await Promise.all([
      this.prisma.psJob.groupBy({ by: ['status'], where: { businessId, ...scope }, _count: true }),
      this.prisma.psJob.findMany({
        where: { businessId, ...scope, status: { in: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'] }, scheduledStart: { lt: tomorrow }, scheduledEnd: { gt: today } },
        orderBy: { scheduledStart: 'asc' },
        select: { id: true, number: true, status: true, service: true, siteAddress: true, scheduledStart: true, scheduledEnd: true, leadUserId: true, teamUserIds: true, checklist: true, customer: { select: { name: true, phone: true } } },
      }),
      this.prisma.psJob.count({ where: { businessId, ...scope, status: 'COMPLETED', completedAt: { gte: monthStart } } }),
      this.prisma.psJob.aggregate({ where: { businessId, ...scope, status: 'QUOTED' }, _sum: { total: true } }),
      this.prisma.psJob.aggregate({ where: { businessId, rating: { not: null } }, _avg: { rating: true }, _count: { rating: true } }),
      this.prisma.psJob.findMany({ where: { businessId, ...scope }, orderBy: { updatedAt: 'desc' }, take: 8, select: { id: true, number: true, status: true, service: true, updatedAt: true, total: true, customer: { select: { name: true } } } }),
      this.prisma.customer.count({ where: { businessId } }),
      canMoney ? this.prisma.payment.findMany({ where: { businessId, date: { gte: sixAgo }, invoice: { category: 'PROPERTY_SERVICE' } }, select: { amount: true, date: true } }) : Promise.resolve([]),
      canMoney ? this.prisma.invoice.findMany({ where: { businessId, category: 'PROPERTY_SERVICE', status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true } }) : Promise.resolve([]),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { firstName: true } }),
    ]);
    const count = (s: PsJobStatus) => byStatus.find((b) => b.status === s)?._count ?? 0;
    const names = await userNames(this.prisma, todayJobs.flatMap((j) => [j.leadUserId, ...j.teamUserIds]));
    const load = new Map<string, { name: string; jobs: number; hours: number }>();
    for (const j of todayJobs)
      for (const id of [j.leadUserId, ...j.teamUserIds].filter((x): x is string => !!x)) {
        const e = load.get(id) ?? { name: names.get(id) ?? 'Staff', jobs: 0, hours: 0 };
        e.jobs++;
        e.hours += Math.min(12, ((j.scheduledEnd?.getTime() ?? 0) - (j.scheduledStart?.getTime() ?? 0)) / 3_600_000);
        load.set(id, e);
      }
    const months: { key: string; label: string; revenue: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - i, 1));
      months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), revenue: 0 });
    }
    for (const p of payments) {
      const m = months.find((x) => x.key === new Date(p.date.getTime() + IST_MS).toISOString().slice(0, 7));
      if (m) m.revenue += p.amount;
    }
    return {
      me: me ? { name: me.firstName } : null,
      jobLabel: settings.jobLabel,
      seeAll: user.isSuperAdmin || tenant.permissions.has('psvc.data.all'),
      customers,
      pipeline: { requested: count('REQUESTED'), quoted: count('QUOTED'), accepted: count('ACCEPTED'), scheduled: count('SCHEDULED'), inProgress: count('IN_PROGRESS'), completedThisMonth: completedMonth, quotedValue: quotedValue._sum.total ?? 0 },
      rating: rated._count.rating ? { avg: Math.round((rated._avg.rating ?? 0) * 10) / 10, count: rated._count.rating } : null,
      today: todayJobs.map((j) => ({
        ...j,
        members: [j.leadUserId, ...j.teamUserIds].filter((x): x is string => !!x).map((id) => names.get(id) ?? 'Staff'),
        checks: Array.isArray(j.checklist) ? { done: (j.checklist as { done: boolean }[]).filter((c) => c.done).length, total: (j.checklist as unknown[]).length } : null,
        checklist: undefined,
      })),
      team: [...load.values()].sort((a, b) => b.hours - a.hours),
      money: canMoney ? { thisMonth: months[5].revenue, outstanding: invoices.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0), months: months.map(({ label, revenue }) => ({ label, revenue })) } : null,
      recent,
    };
  }
}
