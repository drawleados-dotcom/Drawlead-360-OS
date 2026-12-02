import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { ConsultingAccess, isPlainObject, RecordsOp } from './consulting-access';
import { RangeQuery, WorkspaceSettingsDto } from './consulting.dto';
import { closedKeys, recordRef } from './consulting-records.service';
import { osCategoryOf } from './os-categories';
import { FI_CATEGORY } from '../finance-insurance/fi-products';
import { FI_DASHBOARD_KEYS, FinanceKpis, financeKpis } from '../finance-insurance/fi-dashboard';
import { AE_CATEGORY } from '../architecture-engineering/ae-products';
import { FOOD_BEVERAGE_CATEGORY } from '../food-beverage/food-beverage-products';
import { foodBeverageDashboard } from '../food-beverage/food-beverage-dashboard';
import { ANIMALS_CATEGORY } from '../animals/animals-products';
import { animalsDashboard } from '../animals/animals-dashboard';
import { EMPLOYMENT_ACTIVITIES_CATEGORY } from '../employment-activities/employment-activities-products';
import { employmentActivitiesDashboard } from '../employment-activities/employment-activities-dashboard';
import { ORGANIZATIONS_CATEGORY } from '../organizations/organizations-products';
import { organizationsDashboard } from '../organizations/organizations-dashboard';
import { REPAIR_CATEGORY } from '../repair/repair-products';
import { repairDashboard } from '../repair/repair-dashboard';
import { TRAVEL_CATEGORY } from '../travel/travel-products';
import { travelDashboard } from '../travel/travel-dashboard';
import { BNI_CATEGORY } from '../bni/bni-products';
import { bniDashboard } from '../bni/bni-dashboard';
import { TELECOM_CATEGORY } from '../telecom/telecom-products';
import { telecomDashboard } from '../telecom/telecom-dashboard';

const DAY_MS = 86_400_000;
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');

function range(q: RangeQuery, maxDays: number) {
  const from = new Date(`${q.from}T00:00:00Z`);
  const to = new Date(new Date(`${q.to}T00:00:00Z`).getTime() + DAY_MS); // inclusive end day
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from) throw new BadRequestException('Choose a valid date range');
  if ((to.getTime() - from.getTime()) / DAY_MS > maxDays) throw new BadRequestException(`The range can be up to ${maxDays} days`);
  return { from, to };
}

/** Workspace identity, sidebar, dashboard, calendar, reports and organisation settings. */
@Injectable()
export class ConsultingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ConsultingAccess,
    private readonly audit: AuditService,
  ) {}

  /** What the sidebar shows: the published operations this user may open. */
  async workspace(t: TenantContext, u: AuthUser) {
    const ws = await this.access.workspace(t, u);
    const strip = (o: (typeof ws.ops)[number]) => ({ key: o.key, kind: o.kind, label: o.label, icon: o.icon, href: o.href, description: o.description });
    return {
      industryKey: ws.industryKey,
      name: ws.name,
      subcategory: ws.subcategory,
      version: ws.version,
      publishedAt: ws.publishedAt,
      published: ws.version > 0,
      dashboard: ws.ops.find((o) => o.kind === 'DASHBOARD') ? strip(ws.ops.find((o) => o.kind === 'DASHBOARD')!) : null,
      operations: ws.ops.filter((o) => o.kind !== 'DASHBOARD').map(strip),
      // Record operations carry their schema so their pages can render forms.
      schemas: Object.fromEntries(ws.ops.filter((o) => o.kind === 'RECORDS').map((o) => [o.key, o.schema])),
      canManageSettings: this.access.can(t, u, 'consult.settings.manage'),
    };
  }

  /** Pickers: clients and people of this organisation. */
  async lookups(t: TenantContext, u: AuthUser) {
    this.access.need(t, u, 'consult.dashboard.view');
    const [clients, people] = await Promise.all([
      this.prisma.customer.findMany({ where: { businessId: t.businessId }, select: { id: true, name: true, company: true }, orderBy: { name: 'asc' }, take: 2000 }),
      this.access.people(t),
    ]);
    return { clients, people: people.map(({ id, name, role, roleSlug }) => ({ id, name, role, roleSlug })), me: u.id };
  }

  async dashboard(t: TenantContext, u: AuthUser) {
    await this.access.op(t, u, 'DASHBOARD');
    const ws = await this.access.workspace(t, u);
    const has = (kind: string) => ws.ops.some((o) => o.kind === kind);
    const ops = await this.access.recordOps(t, u);
    const keys = ops.map((o) => o.key);
    const scope = this.access.recordScope(t, u);
    const today = todayUtc();
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const canRecords = this.access.can(t, u, 'consult.record.read') && keys.length > 0;

    const [byStatus, overdueRows, dueSoon, recent] = canRecords
      ? await Promise.all([
          this.prisma.csRecord.groupBy({ by: ['moduleKey', 'status'], where: { AND: [{ businessId: t.businessId, moduleKey: { in: keys } }, scope] }, _count: { _all: true } }),
          this.prisma.csRecord.findMany({ where: { AND: [{ businessId: t.businessId, moduleKey: { in: keys }, dueDate: { lt: today } }, scope] }, select: { moduleKey: true, status: true }, take: 5000 }),
          this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: keys }, dueDate: { gte: today, lt: new Date(today.getTime() + 14 * DAY_MS) } }, scope] },
            orderBy: { dueDate: 'asc' },
            take: 60,
            include: { customer: { select: { name: true } } },
          }),
          this.prisma.csRecordEvent.findMany({
            where: { businessId: t.businessId, record: { AND: [{ moduleKey: { in: keys } }, scope] } },
            orderBy: { createdAt: 'desc' },
            take: 12,
            include: { record: { select: { id: true, title: true, moduleKey: true, number: true } } },
          }),
        ])
      : [[], [], [], []];
    const opByKey = new Map(ops.map((o) => [o.key, o]));
    const isClosed = (key: string, status: string) => closedKeys(opByKey.get(key)!.schema).includes(status);
    const operations = ops.map((o) => {
      const rows = byStatus.filter((s) => s.moduleKey === o.key);
      return {
        key: o.key,
        label: o.label,
        icon: o.icon,
        total: rows.reduce((n, s) => n + s._count._all, 0),
        open: rows.filter((s) => !isClosed(o.key, s.status)).reduce((n, s) => n + s._count._all, 0),
        overdue: overdueRows.filter((r) => r.moduleKey === o.key && !isClosed(o.key, r.status)).length,
      };
    });

    const clientLinked = has('CLIENTS') || ops.some((o) => o.schema.client !== 'none');
    const clients = clientLinked && this.access.can(t, u, 'consult.client.read')
      ? { total: await this.prisma.customer.count({ where: { businessId: t.businessId } }), newThisMonth: await this.prisma.customer.count({ where: { businessId: t.businessId, createdAt: { gte: monthStart } } }) }
      : null;

    // Needs attention: open records in a red status (non-compliant, escalated…)
    // or with an alert raised.
    const redKeys = (o: RecordsOp) => o.schema.statuses.filter((s) => s.tone === 'red' && !s.closed).map((s) => s.key);
    const alertRows = canRecords
      ? await this.prisma.csRecord.findMany({
            where: {
              AND: [
                { businessId: t.businessId, moduleKey: { in: keys } },
                scope,
                { OR: [...ops.filter((o) => redKeys(o).length).map((o) => ({ moduleKey: o.key, status: { in: redKeys(o) } })), { data: { path: ['alert'], equals: true } }] },
              ],
            },
            orderBy: { updatedAt: 'desc' },
            take: 50,
            select: { id: true, moduleKey: true, number: true, title: true, status: true },
          })
      : [];
    const alerts = alertRows
      .filter((r) => !isClosed(r.moduleKey, r.status))
      .map((r) => {
        const o = opByKey.get(r.moduleKey)!;
        return { id: r.id, moduleKey: r.moduleKey, operation: o.label, ref: recordRef(o.schema, r.number), title: r.title, status: o.schema.statuses.find((s) => s.key === r.status)?.label ?? r.status };
      });

    let meetings: { thisWeek: number; upcoming: unknown[] } | null = null;
    if (has('MEETINGS') && this.access.can(t, u, 'consult.meeting.read')) {
      const mScope = this.access.meetingScope(t, u);
      const now = new Date();
      const [thisWeek, upcoming] = await Promise.all([
        this.prisma.csMeeting.count({ where: { AND: [{ businessId: t.businessId, status: 'SCHEDULED', startAt: { gte: now, lt: new Date(now.getTime() + 7 * DAY_MS) } }, mScope] } }),
        this.prisma.csMeeting.findMany({ where: { AND: [{ businessId: t.businessId, status: 'SCHEDULED', startAt: { gte: now } }, mScope] }, orderBy: { startAt: 'asc' }, take: 6, include: { customer: { select: { name: true } } } }),
      ]);
      const names = await this.access.names(upcoming.map((m) => m.consultantUserId));
      meetings = {
        thisWeek,
        upcoming: upcoming.map((m) => ({ id: m.id, title: m.title, kind: m.kind, startAt: m.startAt, endAt: m.endAt, client: m.customer?.name ?? null, consultant: m.consultantUserId ? names.get(m.consultantUserId) ?? null : null })),
      };
    }

    let projects: { active: number; myOpenTasks: number; overdueTasks: number } | null = null;
    if (has('PROJECTS') && this.access.can(t, u, 'consult.project.read')) {
      const pScope = this.access.projectScope(t, u);
      const [active, myOpenTasks, overdueTasks] = await Promise.all([
        this.prisma.project.count({ where: { AND: [{ businessId: t.businessId, status: { in: ['PLANNING', 'ACTIVE'] } }, pScope] } }),
        this.prisma.task.count({ where: { businessId: t.businessId, assigneeUserId: u.id, status: { not: 'DONE' } } }),
        this.prisma.task.count({ where: { businessId: t.businessId, status: { not: 'DONE' }, dueDate: { lt: today }, project: { AND: [{ businessId: t.businessId }, pScope] } } }),
      ]);
      projects = { active, myOpenTasks, overdueTasks };
    }

    let documents: number | null = null;
    let documentExpiry: { expired: number; soon: number } | null = null;
    if (has('DOCUMENTS') && this.access.can(t, u, 'consult.document.read')) {
      const dScope = await this.access.documentScope(t, u);
      const [all, expired, soon] = await Promise.all([
        this.prisma.csDocument.count({ where: { AND: [{ businessId: t.businessId }, dScope] } }),
        this.prisma.csDocument.count({ where: { AND: [{ businessId: t.businessId, expiresOn: { lt: today } }, dScope] } }),
        this.prisma.csDocument.count({ where: { AND: [{ businessId: t.businessId, expiresOn: { gte: today, lt: new Date(today.getTime() + 30 * DAY_MS) } }, dScope] } }),
      ]);
      documents = all;
      documentExpiry = { expired, soon };
    }

    let finance: { invoicedThisMonth: number; outstanding: number; collectedThisMonth: number; expensesThisMonth: number | null } | null = null;
    if (this.access.can(t, u, 'finance.invoice.read')) {
      const [inv, open, paid] = await Promise.all([
        this.prisma.invoice.aggregate({ where: { businessId: t.businessId, issueDate: { gte: monthStart }, status: { notIn: ['DRAFT', 'VOID'] } }, _sum: { total: true } }),
        this.prisma.invoice.findMany({ where: { businessId: t.businessId, status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true } }),
        this.prisma.payment.aggregate({ where: { businessId: t.businessId, date: { gte: monthStart } }, _sum: { amount: true } }),
      ]);
      const spent = this.access.can(t, u, 'finance.expense.read')
        ? (await this.prisma.expense.aggregate({ where: { businessId: t.businessId, date: { gte: monthStart } }, _sum: { amount: true } }))._sum.amount ?? 0
        : null;
      finance = { invoicedThisMonth: inv._sum.total ?? 0, outstanding: open.reduce((n, i) => n + (i.total - i.amountPaid), 0), collectedThisMonth: paid._sum.amount ?? 0, expensesThisMonth: spent };
    }

    // Finance & Insurance OS: KPIs from the finance record operations.
    let fi: FinanceKpis | null = null;
    if (osCategoryOf(ws.industryKey)?.slug === FI_CATEGORY && canRecords) {
      const fiOps = ops.filter((o) => (FI_DASHBOARD_KEYS as readonly string[]).includes(o.key));
      if (fiOps.length) {
        const rows = await this.prisma.csRecord.findMany({
          where: { AND: [{ businessId: t.businessId, moduleKey: { in: fiOps.map((o) => o.key) } }, scope] },
          select: { moduleKey: true, status: true, dueDate: true, data: true },
          take: 20000,
        });
        fi = financeKpis(fiOps, rows, today, monthStart);
      }
    }

    // Architecture & Engineering OS: derive portfolio KPIs from project, task,
    // site-review, approval and procurement records under the user's scopes.
    let ae: {
      totalProjects: number | null; activeProjects: number | null; completedProjects: number | null; planningProjects: number | null;
      tasks: number | null; workRequests: number | null; budget: number | null; actual: number | null; siteVisits: number | null; activeSiteVisits: number | null;
      pendingApprovals: number | null; openPurchaseOrders: number | null;
    } | null = null;
    if (osCategoryOf(ws.industryKey)?.slug === AE_CATEGORY) {
      const canProjects = this.access.can(t, u, 'consult.project.read');
      const projectRows = canProjects
        ? await this.prisma.project.findMany({ where: { AND: [{ businessId: t.businessId }, this.access.projectScope(t, u)] }, select: { id: true, status: true, contractValue: true, progress: true } })
        : [];
      const projectIds = projectRows.map((p) => p.id);
      const taskCount = canProjects && projectIds.length
        ? await this.prisma.task.count({ where: { businessId: t.businessId, projectId: { in: projectIds } } })
        : canProjects ? 0 : null;
      const requestModule = ops.find((o) => o.key === 'ae-work-planning');
      const workRequests = canRecords && requestModule
        ? await this.prisma.csRecord.count({ where: { AND: [{ businessId: t.businessId, moduleKey: requestModule.key }, scope] } })
        : null;
      const siteModule = ops.find((o) => o.key === 'ae-site-operations');
      const siteRows = canRecords && siteModule
        ? await this.prisma.csRecord.findMany({ where: { AND: [{ businessId: t.businessId, moduleKey: siteModule.key }, scope] }, select: { status: true } })
        : null;
      const approvalModule = ops.find((o) => o.key === 'ae-approvals-quality');
      const approvalRows = canRecords && approvalModule
        ? await this.prisma.csRecord.findMany({ where: { AND: [{ businessId: t.businessId, moduleKey: approvalModule.key }, scope] }, select: { status: true } })
        : null;
      const openPurchaseOrders = this.access.can(t, u, 'operations.inventory.read')
        ? await this.prisma.purchaseOrder.count({ where: { businessId: t.businessId, status: { notIn: ['RECEIVED', 'CANCELLED'] } } })
        : null;
      ae = {
        totalProjects: canProjects ? projectRows.length : null,
        activeProjects: canProjects ? projectRows.filter((p) => p.status === 'ACTIVE').length : null,
        completedProjects: canProjects ? projectRows.filter((p) => p.status === 'COMPLETED').length : null,
        planningProjects: canProjects ? projectRows.filter((p) => p.status === 'PLANNING').length : null,
        tasks: taskCount,
        workRequests,
        budget: canProjects ? projectRows.reduce((sum, p) => sum + p.contractValue, 0) : null,
        actual: canProjects ? projectRows.reduce((sum, p) => sum + Math.round(p.contractValue * p.progress / 100), 0) : null,
        siteVisits: siteRows?.length ?? null,
        activeSiteVisits: siteRows ? siteRows.filter((r) => !['COMPLETED', 'CANCELLED'].includes(r.status)).length : null,
        pendingApprovals: approvalRows ? approvalRows.filter((r) => !['APPROVED', 'REJECTED'].includes(r.status)).length : null,
        openPurchaseOrders,
      };
    }

    // Food & Beverage overview numbers are calculated from this tenant's
    // published CRUD records; hidden or removed operations stay out of scope.
    let foodBeverage = null as ReturnType<typeof foodBeverageDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === FOOD_BEVERAGE_CATEGORY) {
      const fbOps = ops.filter((o) => o.key.startsWith('fb-'));
      const fbRows = canRecords && fbOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: fbOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      foodBeverage = foodBeverageDashboard(fbOps, fbRows);
    }

    let animals = null as ReturnType<typeof animalsDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === ANIMALS_CATEGORY) {
      const animalOps = ops.filter((o) => o.key.startsWith('an-'));
      const animalRows = canRecords && animalOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: animalOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      animals = animalsDashboard(animalOps, animalRows);
    }

    let employmentActivities = null as ReturnType<typeof employmentActivitiesDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === EMPLOYMENT_ACTIVITIES_CATEGORY) {
      const eaOps = ops.filter((o) => o.key.startsWith('ea-'));
      const eaRows = canRecords && eaOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: eaOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      employmentActivities = employmentActivitiesDashboard(eaOps, eaRows);
    }

    let organizations = null as ReturnType<typeof organizationsDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === ORGANIZATIONS_CATEGORY) {
      const orgOps = ops.filter((o) => o.key.startsWith('org-'));
      const orgRows = canRecords && orgOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: orgOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      organizations = organizationsDashboard(orgOps, orgRows);
    }

    let repair = null as ReturnType<typeof repairDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === REPAIR_CATEGORY) {
      const rpOps = ops.filter((o) => o.key.startsWith('rp-'));
      const rpRows = canRecords && rpOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: rpOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      repair = repairDashboard(rpOps, rpRows);
    }

    let travel = null as ReturnType<typeof travelDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === TRAVEL_CATEGORY) {
      const travelOps = ops.filter((o) => o.key.startsWith('tv-'));
      const travelRows = canRecords && travelOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: travelOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      travel = travelDashboard(travelOps, travelRows);
    }

    let bni = null as ReturnType<typeof bniDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === BNI_CATEGORY) {
      const bniOps = ops.filter((o) => o.key.startsWith('bn-'));
      const bniRows = canRecords && bniOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: bniOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      bni = bniDashboard(bniOps, bniRows);
    }

    let telecom = null as ReturnType<typeof telecomDashboard> | null;
    if (osCategoryOf(ws.industryKey)?.slug === TELECOM_CATEGORY) {
      const tcOps = ops.filter((o) => o.key.startsWith('tc-'));
      const tcRows = canRecords && tcOps.length
        ? await this.prisma.csRecord.findMany({
            where: { AND: [{ businessId: t.businessId, moduleKey: { in: tcOps.map((o) => o.key) } }, scope] },
            orderBy: { updatedAt: 'desc' }, take: 20000,
            select: { id: true, moduleKey: true, title: true, status: true, data: true, updatedAt: true },
          })
        : [];
      telecom = telecomDashboard(tcOps, tcRows);
    }

    const names = await this.access.names(recent.map((e) => e.actorUserId));
    return {
      fi,
      ae,
      foodBeverage,
      animals,
      employmentActivities,
      organizations,
      repair,
      travel,
      bni,
      telecom,
      name: ws.name,
      subcategory: ws.subcategory,
      totals: {
        open: operations.reduce((n, o) => n + o.open, 0),
        overdue: operations.reduce((n, o) => n + o.overdue, 0),
      },
      operations,
      dueSoon: dueSoon
        .filter((r) => !isClosed(r.moduleKey, r.status))
        .slice(0, 8)
        .map((r) => {
          const o = opByKey.get(r.moduleKey)!;
          return { id: r.id, moduleKey: r.moduleKey, operation: o.label, ref: recordRef(o.schema, r.number), title: r.title, dueDate: r.dueDate, client: r.customer?.name ?? null };
        }),
      recent: recent.map((e) => {
        const o = opByKey.get(e.record.moduleKey)!;
        return { id: e.id, kind: e.kind, content: e.content, at: e.createdAt, by: e.actorUserId ? names.get(e.actorUserId) ?? '—' : 'System', record: { id: e.record.id, moduleKey: e.record.moduleKey, title: e.record.title, ref: recordRef(o.schema, e.record.number), operation: o.label } };
      }),
      clients,
      meetings,
      projects,
      documents,
      documentExpiry,
      alerts,
      finance,
    };
  }

  /** Meetings, task deadlines and operation dates in a date range (a month view). */
  async calendar(t: TenantContext, u: AuthUser, q: RangeQuery) {
    await this.access.op(t, u, 'CALENDAR');
    const { from, to } = range(q, 62);
    const ws = await this.access.workspace(t, u);
    const has = (kind: string) => ws.ops.some((o) => o.kind === kind);
    const events: { id: string; type: 'meeting' | 'task' | 'record'; title: string; start: Date; end: Date | null; allDay: boolean; status: string; label: string; href: string; done: boolean }[] = [];

    if (this.access.can(t, u, 'consult.meeting.read')) {
      const meetings = await this.prisma.csMeeting.findMany({
        where: { AND: [{ businessId: t.businessId, startAt: { gte: from, lt: to } }, this.access.meetingScope(t, u)] },
        include: { customer: { select: { name: true } } },
        orderBy: { startAt: 'asc' },
      });
      for (const m of meetings) {
        events.push({
          id: m.id, type: 'meeting', title: m.customer ? `${m.title} · ${m.customer.name}` : m.title, start: m.startAt, end: m.endAt, allDay: false,
          status: m.status, label: m.kind, href: has('MEETINGS') ? `/consulting/meetings?open=${m.id}` : '/consulting/calendar', done: m.status !== 'SCHEDULED',
        });
      }
    }
    if (has('PROJECTS') && this.access.can(t, u, 'consult.project.read')) {
      const tasks = await this.prisma.task.findMany({
        where: { businessId: t.businessId, dueDate: { gte: from, lt: to }, project: { AND: [{ businessId: t.businessId }, this.access.projectScope(t, u)] } },
        include: { project: { select: { id: true, name: true } } },
      });
      for (const x of tasks) {
        events.push({ id: x.id, type: 'task', title: x.title, start: x.dueDate!, end: null, allDay: true, status: x.status, label: x.project?.name ?? 'Task', href: `/consulting/projects/${x.projectId}`, done: x.status === 'DONE' });
      }
    }
    const ops = await this.access.recordOps(t, u);
    if (ops.length && this.access.can(t, u, 'consult.record.read')) {
      const opByKey = new Map(ops.map((o) => [o.key, o]));
      const recs = await this.prisma.csRecord.findMany({
        where: { AND: [{ businessId: t.businessId, moduleKey: { in: ops.map((o) => o.key) }, dueDate: { gte: from, lt: to } }, this.access.recordScope(t, u)] },
        take: 1000,
      });
      for (const r of recs) {
        const o = opByKey.get(r.moduleKey)!;
        events.push({
          id: r.id, type: 'record', title: `${recordRef(o.schema, r.number)} ${r.title}`, start: r.dueDate!, end: null, allDay: true,
          status: o.schema.statuses.find((s) => s.key === r.status)?.label ?? r.status, label: `${o.label} · ${o.schema.dueLabel ?? 'Date'}`,
          href: `/consulting/m/${r.moduleKey}?open=${r.id}`, done: closedKeys(o.schema).includes(r.status),
        });
      }
    }
    events.sort((a, b) => +a.start - +b.start);
    return { from: q.from, to: q.to, events };
  }

  /** Figures for a date range across every operation the user can open. */
  async reports(t: TenantContext, u: AuthUser, q: RangeQuery) {
    await this.access.op(t, u, 'REPORTS');
    this.access.need(t, u, 'consult.report.read');
    const { from, to } = range(q, 3 * 366);
    const ws = await this.access.workspace(t, u);
    const has = (kind: string) => ws.ops.some((o) => o.kind === kind);
    const ops: RecordsOp[] = this.access.can(t, u, 'consult.record.read') ? await this.access.recordOps(t, u) : [];
    const scope = this.access.recordScope(t, u);
    const today = todayUtc();

    const operations = [];
    for (const o of ops) {
      const rows = await this.prisma.csRecord.findMany({
        where: { AND: [{ businessId: t.businessId, moduleKey: o.key }, scope] },
        select: { status: true, createdAt: true, updatedAt: true, dueDate: true, data: true },
      });
      const closed = closedKeys(o.schema);
      const inRange = rows.filter((r) => r.createdAt >= from && r.createdAt < to);
      const moneyFields = o.schema.fields.filter((f) => f.type === 'money');
      operations.push({
        key: o.key,
        label: o.label,
        total: rows.length,
        created: inRange.length,
        open: rows.filter((r) => !closed.includes(r.status)).length,
        closedInRange: rows.filter((r) => closed.includes(r.status) && r.updatedAt >= from && r.updatedAt < to).length,
        overdue: rows.filter((r) => !closed.includes(r.status) && r.dueDate && r.dueDate < today).length,
        byStatus: o.schema.statuses.map((s) => ({ key: s.key, label: s.label, tone: s.tone, count: rows.filter((r) => r.status === s.key).length })),
        money: moneyFields.map((f) => ({
          field: f.label,
          total: Math.round(inRange.reduce((n, r) => n + (isPlainObject(r.data) && typeof r.data[f.key] === 'number' ? (r.data[f.key] as number) : 0), 0) * 100) / 100,
        })),
      });
    }

    let meetings: unknown = null;
    if (has('MEETINGS') && this.access.can(t, u, 'consult.meeting.read')) {
      const rows = await this.prisma.csMeeting.findMany({
        where: { AND: [{ businessId: t.businessId, startAt: { gte: from, lt: to } }, this.access.meetingScope(t, u)] },
        select: { status: true, consultantUserId: true, startAt: true, endAt: true, kind: true },
      });
      const names = await this.access.names(rows.map((r) => r.consultantUserId));
      const byConsultant = new Map<string, { name: string; meetings: number; hours: number }>();
      for (const r of rows) {
        const key = r.consultantUserId ?? 'none';
        const cur = byConsultant.get(key) ?? { name: r.consultantUserId ? names.get(r.consultantUserId) ?? '—' : 'Unassigned', meetings: 0, hours: 0 };
        cur.meetings += 1;
        if (r.status === 'COMPLETED') cur.hours += (r.endAt.getTime() - r.startAt.getTime()) / 3_600_000;
        byConsultant.set(key, cur);
      }
      meetings = {
        total: rows.length,
        byStatus: ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((s) => ({ status: s, count: rows.filter((r) => r.status === s).length })),
        byKind: [...new Set(rows.map((r) => r.kind))].map((k) => ({ kind: k, count: rows.filter((r) => r.kind === k).length })),
        byConsultant: [...byConsultant.values()].map((c) => ({ ...c, hours: Math.round(c.hours * 10) / 10 })).sort((a, b) => b.meetings - a.meetings),
      };
    }

    const clients = (has('CLIENTS') || ops.some((o) => o.schema.client !== 'none')) && this.access.can(t, u, 'consult.client.read')
      ? { total: await this.prisma.customer.count({ where: { businessId: t.businessId } }), added: await this.prisma.customer.count({ where: { businessId: t.businessId, createdAt: { gte: from, lt: to } } }) }
      : null;

    let projects: unknown = null;
    if (has('PROJECTS') && this.access.can(t, u, 'consult.project.read')) {
      const pScope = this.access.projectScope(t, u);
      const [byStatus, tasksDone] = await Promise.all([
        this.prisma.project.groupBy({ by: ['status'], where: { AND: [{ businessId: t.businessId }, pScope] }, _count: { _all: true } }),
        this.prisma.task.count({ where: { businessId: t.businessId, status: 'DONE', completedAt: { gte: from, lt: to }, project: { AND: [{ businessId: t.businessId }, pScope] } } }),
      ]);
      projects = { byStatus: byStatus.map((s) => ({ status: s.status, count: s._count._all })), tasksCompleted: tasksDone };
    }

    let finance: unknown = null;
    if (this.access.can(t, u, 'finance.invoice.read')) {
      const [inv, pay] = await Promise.all([
        this.prisma.invoice.aggregate({ where: { businessId: t.businessId, issueDate: { gte: from, lt: to }, status: { notIn: ['DRAFT', 'VOID'] } }, _sum: { total: true }, _count: { _all: true } }),
        this.prisma.payment.aggregate({ where: { businessId: t.businessId, date: { gte: from, lt: to } }, _sum: { amount: true } }),
      ]);
      const spent = this.access.can(t, u, 'finance.expense.read')
        ? (await this.prisma.expense.aggregate({ where: { businessId: t.businessId, date: { gte: from, lt: to } }, _sum: { amount: true } }))._sum.amount ?? 0
        : undefined;
      finance = { invoices: inv._count._all, invoiced: inv._sum.total ?? 0, collected: pay._sum.amount ?? 0, ...(spent !== undefined ? { expenses: spent } : {}) };
    }

    return { from: q.from, to: q.to, name: ws.name, operations, meetings, clients, projects, finance, canExport: this.access.can(t, u, 'consult.report.export') };
  }

  /** The report as a table (Section, Item, Measure, Value) for CSV / Excel. Audit-logged. */
  async reportRows(t: TenantContext, u: AuthUser, q: RangeQuery & { format?: string }, meta: RequestMeta): Promise<{ name: string; rows: (string | number)[][] }> {
    this.access.need(t, u, 'consult.report.export');
    const r = await this.reports(t, u, q);
    const lines: (string | number)[][] = [['Section', 'Item', 'Measure', 'Value']];
    for (const o of r.operations) {
      lines.push([o.label, 'All', 'Total records', o.total], [o.label, 'All', `Created ${q.from} to ${q.to}`, o.created], [o.label, 'All', 'Open', o.open], [o.label, 'All', 'Overdue', o.overdue]);
      for (const s of o.byStatus) lines.push([o.label, s.label, 'Records', s.count]);
      for (const m of o.money) lines.push([o.label, m.field, `Sum (created in range)`, m.total]);
    }
    const m = r.meetings as { total: number; byStatus: { status: string; count: number }[]; byConsultant: { name: string; meetings: number; hours: number }[] } | null;
    if (m) {
      lines.push(['Meetings', 'All', 'Meetings in range', m.total]);
      for (const s of m.byStatus) lines.push(['Meetings', s.status, 'Meetings', s.count]);
      for (const c of m.byConsultant) lines.push(['Meetings', c.name, 'Meetings / hours completed', `${c.meetings} / ${c.hours}`]);
    }
    if (r.clients) lines.push(['Clients', 'All', 'Total', r.clients.total], ['Clients', 'All', 'Added in range', r.clients.added]);
    const f = r.finance as { invoices: number; invoiced: number; collected: number; expenses?: number } | null;
    if (f) {
      lines.push(['Finance', 'Invoices', 'Issued in range', f.invoices], ['Finance', 'Invoices', 'Amount invoiced', f.invoiced], ['Finance', 'Payments', 'Collected', f.collected]);
      if (f.expenses !== undefined) lines.push(['Finance', 'Expenses', 'Spent in range', f.expenses]);
    }
    await this.audit.log({ action: 'consulting.report.exported', entityType: 'Report', accountId: t.accountId, businessId: t.businessId, actorUserId: u.id, metadata: { from: q.from, to: q.to, format: q.format ?? 'csv' }, ip: meta.ip, userAgent: meta.userAgent });
    return { name: r.name, rows: lines };
  }

  // ── Organisation workspace settings (Org Admin) ──────────────────────────────
  async settings(t: TenantContext, u: AuthUser) {
    this.access.need(t, u, 'consult.settings.manage');
    const ws = await this.access.workspace(t, u);
    return {
      name: ws.name,
      subcategory: ws.subcategory,
      version: ws.version,
      publishedAt: ws.publishedAt,
      operations: ws.all.map((o) => ({ key: o.key, kind: o.kind, label: o.label, icon: o.icon, description: o.description, visible: o.visible, roles: o.roles, hidden: ws.hidden.includes(o.key) })),
    };
  }

  async updateSettings(t: TenantContext, u: AuthUser, dto: WorkspaceSettingsDto, meta: RequestMeta) {
    this.access.need(t, u, 'consult.settings.manage');
    const ws = await this.access.workspace(t, u);
    const known = new Set(ws.all.map((o) => o.key));
    const hidden = [...new Set(dto.hidden)];
    const unknown = hidden.filter((k) => !known.has(k));
    if (unknown.length) throw new BadRequestException(`Not part of this workspace: ${unknown.join(', ')}`);
    await this.prisma.$transaction(async (tx) => {
      const biz = await tx.business.findUniqueOrThrow({ where: { id: t.businessId }, select: { settings: true } });
      const settings = isPlainObject(biz.settings) ? biz.settings : {};
      const consulting = isPlainObject(settings.consulting) ? settings.consulting : {};
      await tx.business.update({ where: { id: t.businessId }, data: { settings: { ...settings, consulting: { ...consulting, hidden } } as Prisma.InputJsonValue } });
    });
    await this.audit.log({
      action: 'consulting.settings.updated', entityType: 'Business', entityId: t.businessId, accountId: t.accountId, businessId: t.businessId,
      actorUserId: u.id, metadata: { hidden: hidden.map((k) => ws.all.find((o) => o.key === k)?.label ?? k) }, ip: meta.ip, userAgent: meta.userAgent,
    });
    this.access.forget(t);
    return this.settings(t, u);
  }
}
