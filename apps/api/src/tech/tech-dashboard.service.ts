import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import {
  EntityType, OPEN_LEAD, OPEN_PROJECT, OPEN_TASK, PROJECT_FROM_STATUS, TASK_FROM_STATUS, TechAccess, TechScope, addDays, leadStatusWhere,
  projectStatusWhere, startOfToday, taskStatusWhere, uniqIds,
} from './tech-access';

const monthStart = (d: Date, back = 0) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1));

/**
 * The dashboard. Every figure is limited to the modules the caller may read and
 * to the records their data scope shows; money needs the finance permissions.
 */
@Injectable()
export class TechDashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
  ) {}

  async get(tenant: TenantContext, user: AuthUser) {
    const scope = await this.access.scope(tenant, user);
    const can = (p: string) => this.access.can(tenant, user, p);
    const b = tenant.businessId;
    const today = startOfToday();
    const now = new Date();
    const cust = can('tech.customer.read');
    const lead = can('tech.lead.read');
    const proj = can('tech.project.read');
    const task = can('tech.task.read');
    const emp = can('tech.employee.read');
    const money = can('tech.invoice.read');
    const spend = can('tech.expense.read');

    const L = { businessId: b, ...this.access.leadWhere(scope) };
    const P = { businessId: b, ...this.access.projectWhere(scope) };
    const T = { businessId: b, ...this.access.taskWhere(scope) };
    const and = <W>(...w: W[]) => ({ AND: w });
    const none = Promise.resolve(null);

    const [customers, leadsTotal, leadsOpen, followUpsDue, projectsTotal, projectsActive, projectsCompleted, tasksPending, tasksOverdue, myTasksDue, employees] = await Promise.all([
      cust ? this.prisma.customer.count({ where: { businessId: b, ...this.access.customerWhere(scope) } }) : none,
      lead ? this.prisma.lead.count({ where: L }) : none,
      lead ? this.prisma.lead.count({ where: and<Prisma.LeadWhereInput>(L, leadStatusWhere(OPEN_LEAD)) }) : none,
      lead ? this.prisma.lead.count({ where: and<Prisma.LeadWhereInput>(L, leadStatusWhere(OPEN_LEAD), { followUpAt: { lt: addDays(today, 1) } }) }) : none,
      proj ? this.prisma.project.count({ where: P }) : none,
      proj ? this.prisma.project.count({ where: and<Prisma.ProjectWhereInput>(P, projectStatusWhere(['IN_PROGRESS'])) }) : none,
      proj ? this.prisma.project.count({ where: and<Prisma.ProjectWhereInput>(P, projectStatusWhere(['COMPLETED'])) }) : none,
      task ? this.prisma.task.count({ where: and<Prisma.TaskWhereInput>(T, taskStatusWhere(OPEN_TASK)) }) : none,
      task ? this.prisma.task.count({ where: and<Prisma.TaskWhereInput>(T, taskStatusWhere(OPEN_TASK), { dueDate: { lt: today } }) }) : none,
      task
        ? this.prisma.task.count({
            where: and<Prisma.TaskWhereInput>(T, taskStatusWhere(OPEN_TASK), { dueDate: { lt: addDays(today, 3) } }, { OR: [{ assigneeUserId: user.id }, { techAssignees: { some: { userId: user.id } } }] }),
          })
        : none,
      emp ? this.prisma.employee.count({ where: { businessId: b, status: 'ACTIVE', ...(scope.branches ? { branchId: { in: scope.branches } } : {}) } }) : none,
    ]);

    // ── Money (last 6 months) ──────────────────────────────────────────────────
    const from6 = monthStart(today, 5);
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = monthStart(today, 5 - i);
      return { month: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }), revenue: 0, expenses: 0 };
    });
    const byMonth = new Map(months.map((m) => [m.month, m]));
    let revenue: { thisMonth: number; lastMonth: number; outstanding: number; overdueInvoices: number } | null = null;
    if (money) {
      const [payments, open] = await Promise.all([
        this.prisma.payment.findMany({ where: { businessId: b, date: { gte: from6 } }, select: { amount: true, date: true } }),
        this.prisma.invoice.findMany({ where: { businessId: b, status: { in: ['SENT', 'PARTIAL'] } }, select: { total: true, amountPaid: true, dueDate: true } }),
      ]);
      for (const p of payments) {
        const m = byMonth.get(p.date.toISOString().slice(0, 7));
        if (m) m.revenue += p.amount;
      }
      revenue = {
        thisMonth: months[5].revenue,
        lastMonth: months[4].revenue,
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        overdueInvoices: open.filter((i) => i.dueDate && i.dueDate < today && i.total > i.amountPaid).length,
      };
    }
    let expenses: { thisMonth: number; lastMonth: number; byCategory: { category: string; amount: number }[] } | null = null;
    if (spend) {
      const rows = await this.prisma.expense.findMany({ where: { businessId: b, date: { gte: from6 } }, select: { amount: true, date: true, category: true } });
      const cats = new Map<string, number>();
      for (const e of rows) {
        const key = e.date.toISOString().slice(0, 7);
        const m = byMonth.get(key);
        if (m) m.expenses += e.amount;
        if (key === months[5].month) cats.set(e.category, (cats.get(e.category) ?? 0) + e.amount);
      }
      expenses = {
        thisMonth: months[5].expenses,
        lastMonth: months[4].expenses,
        byCategory: [...cats.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount),
      };
    }

    const [deadlines, projectPerformance, employeePerformance, recent] = await Promise.all([
      this.deadlines(tenant, user, scope, { lead, proj, task }),
      proj ? this.projectPerformance(tenant, scope) : Promise.resolve(null),
      task ? this.employeePerformance(tenant, scope) : Promise.resolve(null),
      this.recentActivity(tenant, user, scope),
    ]);

    return {
      generatedAt: now,
      dataScope: scope.dataScope,
      counts: {
        customers,
        leads: leadsTotal,
        openLeads: leadsOpen,
        followUpsDue,
        projects: projectsTotal,
        activeProjects: projectsActive,
        completedProjects: projectsCompleted,
        pendingTasks: tasksPending,
        overdueTasks: tasksOverdue,
        myTasksDueSoon: myTasksDue,
        employees,
      },
      revenue,
      expenses,
      chart: money || spend ? months.map((m) => ({ ...m, revenue: money ? m.revenue : null, expenses: spend ? m.expenses : null })) : null,
      deadlines,
      projectPerformance,
      employeePerformance,
      recentActivity: recent,
    };
  }

  /** Overdue and upcoming: tasks (14 days), project completions (30 days), lead follow-ups (7 days). */
  private async deadlines(tenant: TenantContext, user: AuthUser, scope: TechScope, c: { lead: boolean; proj: boolean; task: boolean }) {
    const b = tenant.businessId;
    const today = startOfToday();
    const [tasks, projects, followUps] = await Promise.all([
      c.task
        ? this.prisma.task.findMany({
            where: { businessId: b, AND: [this.access.taskWhere(scope), taskStatusWhere(OPEN_TASK), { dueDate: { lt: addDays(today, 14) } }] },
            orderBy: { dueDate: 'asc' },
            take: 12,
            select: { id: true, title: true, dueDate: true, priority: true, assigneeUserId: true, project: { select: { code: true } } },
          })
        : [],
      c.proj
        ? this.prisma.project.findMany({
            where: { businessId: b, AND: [this.access.projectWhere(scope), projectStatusWhere(OPEN_PROJECT), { endDate: { lt: addDays(today, 30) } }] },
            orderBy: { endDate: 'asc' },
            take: 8,
            select: { id: true, code: true, name: true, endDate: true, progress: true, managerUserId: true },
          })
        : [],
      c.lead
        ? this.prisma.techLeadFollowUp.findMany({
            where: { businessId: b, status: 'PENDING', dueAt: { lt: addDays(today, 7) }, lead: { AND: [this.access.leadWhere(scope), leadStatusWhere(OPEN_LEAD)] } },
            orderBy: { dueAt: 'asc' },
            take: 8,
            select: { id: true, dueAt: true, mode: true, assignedUserId: true, lead: { select: { id: true, name: true, company: true } } },
          })
        : [],
    ]);
    const names = await this.access.names([...tasks.map((t) => t.assigneeUserId), ...projects.map((p) => p.managerUserId), ...followUps.map((f) => f.assignedUserId)]);
    const items = [
      ...tasks.map((t) => ({ kind: 'TASK' as const, id: t.id, title: t.title, sub: t.project?.code ?? null, due: t.dueDate!, who: t.assigneeUserId ? names.get(t.assigneeUserId) ?? null : null, link: `/tech/tasks/${t.id}`, mine: t.assigneeUserId === user.id })),
      ...projects.map((p) => ({ kind: 'PROJECT' as const, id: p.id, title: `${p.code} ${p.name}`, sub: `${p.progress}% done`, due: p.endDate!, who: p.managerUserId ? names.get(p.managerUserId) ?? null : null, link: `/tech/projects/${p.id}`, mine: p.managerUserId === user.id })),
      ...followUps.map((f) => ({ kind: 'FOLLOW_UP' as const, id: f.id, title: `${f.mode.charAt(0)}${f.mode.slice(1).toLowerCase()}: ${f.lead.name}`, sub: f.lead.company, due: f.dueAt, who: f.assignedUserId ? names.get(f.assignedUserId) ?? null : null, link: `/tech/leads/${f.lead.id}`, mine: f.assignedUserId === user.id })),
    ].sort((a, b) => a.due.getTime() - b.due.getTime());
    return items.slice(0, 15).map((i) => ({ ...i, overdue: i.kind === 'FOLLOW_UP' ? i.due < new Date() : i.due < today }));
  }

  /** Open projects: progress against time used; health on track / at risk / delayed. */
  private async projectPerformance(tenant: TenantContext, scope: TechScope) {
    const today = startOfToday();
    const rows = await this.prisma.project.findMany({
      where: { businessId: tenant.businessId, AND: [this.access.projectWhere(scope), projectStatusWhere(['NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'PLANNING'])] },
      orderBy: [{ endDate: { sort: 'asc', nulls: 'last' } }],
      take: 8,
      select: { id: true, code: true, name: true, progress: true, startDate: true, endDate: true, status: true, techProfile: { select: { status: true } } },
    });
    const ids = rows.map((r) => r.id);
    const tasks = ids.length
      ? await this.prisma.task.findMany({ where: { businessId: tenant.businessId, projectId: { in: ids } }, select: { projectId: true, status: true, dueDate: true, techProfile: { select: { status: true } } } })
      : [];
    return rows.map((r) => {
      const ts = tasks.filter((t) => t.projectId === r.id);
      const st = (t: (typeof ts)[number]) => t.techProfile?.status ?? TASK_FROM_STATUS[t.status];
      const counted = ts.filter((t) => st(t) !== 'CANCELLED');
      const done = counted.filter((t) => st(t) === 'DONE').length;
      const overdue = counted.filter((t) => OPEN_TASK.includes(st(t)) && t.dueDate && t.dueDate < today).length;
      let timeUsed: number | null = null;
      if (r.startDate && r.endDate && r.endDate > r.startDate)
        timeUsed = Math.max(0, Math.min(100, Math.round(((today.getTime() - r.startDate.getTime()) / (r.endDate.getTime() - r.startDate.getTime())) * 100)));
      const health = r.endDate && r.endDate < today ? 'DELAYED' : timeUsed != null && timeUsed - r.progress > 20 ? 'AT_RISK' : overdue > 2 ? 'AT_RISK' : 'ON_TRACK';
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        status: r.techProfile?.status ?? PROJECT_FROM_STATUS[r.status],
        progress: r.progress,
        timeUsed,
        endDate: r.endDate,
        tasks: { total: counted.length, done, overdue },
        health,
      };
    });
  }

  /** Per person: tasks completed in the last 30 days, open and overdue (visible tasks only). */
  private async employeePerformance(tenant: TenantContext, scope: TechScope) {
    const today = startOfToday();
    const since = addDays(today, -30);
    const rows = await this.prisma.task.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [this.access.taskWhere(scope), { OR: [taskStatusWhere(OPEN_TASK), { completedAt: { gte: since } }] }],
      },
      select: { status: true, dueDate: true, completedAt: true, assigneeUserId: true, techProfile: { select: { status: true } }, techAssignees: { select: { userId: true } } },
      take: 5000,
    });
    const per = new Map<string, { completed: number; onTime: number; open: number; overdue: number }>();
    for (const t of rows) {
      const st = t.techProfile?.status ?? TASK_FROM_STATUS[t.status];
      for (const u of uniqIds([...t.techAssignees.map((a) => a.userId), t.assigneeUserId])) {
        const p = per.get(u) ?? { completed: 0, onTime: 0, open: 0, overdue: 0 };
        if (st === 'DONE' && t.completedAt && t.completedAt >= since) {
          p.completed++;
          if (!t.dueDate || t.completedAt < addDays(t.dueDate, 1)) p.onTime++;
        } else if (OPEN_TASK.includes(st)) {
          p.open++;
          if (t.dueDate && t.dueDate < today) p.overdue++;
        }
        per.set(u, p);
      }
    }
    const names = await this.access.names([...per.keys()]);
    return [...per.entries()]
      .map(([id, p]) => ({ id, name: names.get(id) ?? '—', ...p, onTimeRate: p.completed ? Math.round((p.onTime / p.completed) * 100) : null }))
      .sort((a, b) => b.completed - a.completed || a.overdue - b.overdue)
      .slice(0, 10);
  }

  /** Latest history across the records the caller can see. */
  private async recentActivity(tenant: TenantContext, user: AuthUser, scope: TechScope) {
    const types = (['CUSTOMER', 'LEAD', 'PROJECT', 'TASK'] as EntityType[]).filter((t) =>
      this.access.can(tenant, user, `tech.${({ CUSTOMER: 'customer', LEAD: 'lead', PROJECT: 'project', TASK: 'task' } as const)[t]}.read`),
    );
    if (!types.length) return [];
    const rows = await this.prisma.techActivity.findMany({
      where: { businessId: tenant.businessId, entityType: { in: types } },
      orderBy: { occurredAt: 'desc' },
      take: scope.all ? 15 : 120,
    });
    let visible = rows;
    if (!scope.all || scope.branches) {
      const ids = (t: EntityType) => uniqIds(rows.filter((r) => r.entityType === t).map((r) => r.entityId));
      const b = tenant.businessId;
      const [c, l, p, t] = await Promise.all([
        this.prisma.customer.findMany({ where: { businessId: b, id: { in: ids('CUSTOMER') }, ...this.access.customerWhere(scope) }, select: { id: true } }),
        this.prisma.lead.findMany({ where: { businessId: b, id: { in: ids('LEAD') }, ...this.access.leadWhere(scope) }, select: { id: true } }),
        this.prisma.project.findMany({ where: { businessId: b, id: { in: ids('PROJECT') }, ...this.access.projectWhere(scope) }, select: { id: true } }),
        this.prisma.task.findMany({ where: { businessId: b, id: { in: ids('TASK') }, ...this.access.taskWhere(scope) }, select: { id: true } }),
      ]);
      const ok = new Set([...c, ...l, ...p, ...t].map((x) => x.id));
      visible = rows.filter((r) => ok.has(r.entityId)).slice(0, 15);
    }
    const titles = await this.titles(tenant, visible);
    const names = await this.access.names(visible.map((r) => r.actorUserId));
    return visible.map((r) => ({
      id: r.id,
      entityType: r.entityType,
      entityId: r.entityId,
      title: titles.get(r.entityId) ?? null,
      kind: r.kind,
      subject: r.subject,
      content: r.content,
      actor: r.actorUserId ? names.get(r.actorUserId) ?? null : null,
      occurredAt: r.occurredAt,
    }));
  }

  private async titles(tenant: TenantContext, rows: { entityType: string; entityId: string }[]) {
    const ids = (t: string) => uniqIds(rows.filter((r) => r.entityType === t).map((r) => r.entityId));
    const b = tenant.businessId;
    const [c, l, p, t] = await Promise.all([
      this.prisma.customer.findMany({ where: { businessId: b, id: { in: ids('CUSTOMER') } }, select: { id: true, name: true } }),
      this.prisma.lead.findMany({ where: { businessId: b, id: { in: ids('LEAD') } }, select: { id: true, name: true } }),
      this.prisma.project.findMany({ where: { businessId: b, id: { in: ids('PROJECT') } }, select: { id: true, code: true, name: true } }),
      this.prisma.task.findMany({ where: { businessId: b, id: { in: ids('TASK') } }, select: { id: true, title: true } }),
    ]);
    return new Map<string, string>([
      ...c.map((x) => [x.id, x.name] as [string, string]),
      ...l.map((x) => [x.id, x.name] as [string, string]),
      ...p.map((x) => [x.id, `${x.code} ${x.name}`] as [string, string]),
      ...t.map((x) => [x.id, x.title] as [string, string]),
    ]);
  }
}

