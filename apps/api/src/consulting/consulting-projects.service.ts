import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Project, Task } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';
import { ConsultingAccess, isPlainObject } from './consulting-access';
import { CreateProjectDto, CreateTaskDto, ProjectDto, ProjectQuery, TaskDto, TaskQuery } from './consulting.dto';

const day = (s: string | null | undefined) => (s ? new Date(`${s}T00:00:00Z`) : null);
const dayOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');

const teamOf = (p: Pick<Project, 'customFields'>): string[] =>
  isPlainObject(p.customFields) && Array.isArray(p.customFields.team) ? (p.customFields.team as unknown[]).filter((x): x is string => typeof x === 'string') : [];

/**
 * Projects & Tasks on the platform's Project / Task tables (the same rows the
 * shared Operations and Finance departments see). Project team members are
 * kept in Project.customFields.team; progress follows the tasks.
 */
@Injectable()
export class ConsultingProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ConsultingAccess,
    private readonly notifications: NotificationsService,
  ) {}

  private async gate(t: TenantContext, u: AuthUser, manage = false) {
    await this.access.op(t, u, 'PROJECTS');
    this.access.need(t, u, manage ? 'consult.project.manage' : 'consult.project.read');
  }

  async list(t: TenantContext, u: AuthUser, q: ProjectQuery) {
    await this.gate(t, u);
    const term = q.q?.trim();
    const where: Prisma.ProjectWhereInput = {
      AND: [
        { businessId: t.businessId },
        this.access.projectScope(t, u),
        ...(q.status ? [{ status: q.status }] : []),
        ...(q.clientId ? [{ customerId: q.clientId }] : []),
        ...(term ? [{ OR: [{ name: { contains: term, mode: 'insensitive' as const } }, { code: { contains: term, mode: 'insensitive' as const } }, { customer: { name: { contains: term, mode: 'insensitive' as const } } }] }] : []),
      ],
    };
    const pageSize = q.pageSize ?? 25;
    const page = q.page ?? 1;
    const [rows, total] = await Promise.all([
      this.prisma.project.findMany({ where, orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize, include: { customer: { select: { id: true, name: true } } } }),
      this.prisma.project.count({ where }),
    ]);
    const counts = rows.length
      ? await this.prisma.task.groupBy({ by: ['projectId', 'status'], where: { businessId: t.businessId, projectId: { in: rows.map((r) => r.id) } }, _count: { _all: true } })
      : [];
    const overdue = rows.length
      ? await this.prisma.task.groupBy({ by: ['projectId'], where: { businessId: t.businessId, projectId: { in: rows.map((r) => r.id) }, status: { not: 'DONE' }, dueDate: { lt: todayUtc() } }, _count: { _all: true } })
      : [];
    const names = await this.access.names(rows.map((r) => r.managerUserId));
    return {
      rows: rows.map((p) => {
        const mine = counts.filter((c) => c.projectId === p.id);
        const totalTasks = mine.reduce((n, c) => n + c._count._all, 0);
        return {
          ...this.view(p, names),
          tasks: { total: totalTasks, done: mine.find((c) => c.status === 'DONE')?._count._all ?? 0, overdue: overdue.find((o) => o.projectId === p.id)?._count._all ?? 0 },
        };
      }),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      canManage: this.access.can(t, u, 'consult.project.manage'),
    };
  }

  private view(p: Project & { customer: { id: string; name: string } | null }, names: Map<string, string>) {
    return {
      id: p.id,
      code: p.code,
      name: p.name,
      description: p.description,
      customer: p.customer,
      manager: p.managerUserId ? { id: p.managerUserId, name: names.get(p.managerUserId) ?? '—' } : null,
      team: teamOf(p),
      status: p.status,
      priority: p.priority,
      startDate: dayOf(p.startDate),
      endDate: dayOf(p.endDate),
      contractValue: p.contractValue,
      progress: p.progress,
      overdue: !!p.endDate && p.endDate < todayUtc() && !['COMPLETED', 'CANCELLED'].includes(p.status),
      updatedAt: p.updatedAt,
    };
  }

  private async findVisible(t: TenantContext, u: AuthUser, id: string) {
    const p = await this.prisma.project.findFirst({ where: { AND: [{ id, businessId: t.businessId }, this.access.projectScope(t, u)] }, include: { customer: { select: { id: true, name: true } } } });
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  async get(t: TenantContext, u: AuthUser, id: string) {
    await this.gate(t, u);
    const p = await this.findVisible(t, u, id);
    const tasks = await this.prisma.task.findMany({ where: { businessId: t.businessId, projectId: id }, orderBy: [{ status: 'asc' }, { dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }] });
    const names = await this.access.names([p.managerUserId, ...teamOf(p), ...tasks.map((x) => x.assigneeUserId)]);
    return {
      project: { ...this.view(p, names), teamMembers: teamOf(p).map((id) => ({ id, name: names.get(id) ?? '—' })) },
      tasks: tasks.map((x) => this.taskView(x, names)),
      canManage: this.access.can(t, u, 'consult.project.manage'),
    };
  }

  private async people(t: TenantContext, ids: (string | null | undefined)[]) {
    for (const id of new Set(ids.filter((x): x is string => !!x))) {
      if (!(await this.access.isMember(t, id))) throw new BadRequestException('Everyone on a project must be a member of this organisation');
    }
  }

  async create(t: TenantContext, u: AuthUser, dto: CreateProjectDto) {
    await this.gate(t, u, true);
    if (dto.customerId) await this.access.assertClient(t, dto.customerId);
    const team = [...new Set(dto.team ?? [])];
    await this.people(t, [dto.managerUserId, ...team]);
    const start = day(dto.startDate);
    const end = day(dto.endDate);
    if (start && end && end < start) throw new BadRequestException('The end date is before the start date');
    const code = await nextNumber('PRJ-', 4, () => this.prisma.project.count({ where: { businessId: t.businessId } }), async (c) => !!(await this.prisma.project.findFirst({ where: { businessId: t.businessId, code: c }, select: { id: true } })));
    const p = await this.prisma.project.create({
      data: {
        businessId: t.businessId,
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        customerId: dto.customerId ?? null,
        managerUserId: dto.managerUserId === undefined ? u.id : dto.managerUserId,
        status: dto.status ?? 'PLANNING',
        priority: dto.priority ?? 'MEDIUM',
        startDate: start,
        endDate: end,
        contractValue: dto.contractValue ?? 0,
        progress: dto.progress ?? 0,
        customFields: { team } as Prisma.InputJsonValue,
      },
    });
    await this.notifyPeople(t, u, [p.managerUserId, ...team], `Added to project ${p.code}: ${p.name}`, `/consulting/projects/${p.id}`);
    return this.get(t, u, p.id);
  }

  async update(t: TenantContext, u: AuthUser, id: string, dto: ProjectDto) {
    await this.gate(t, u, true);
    const p = await this.findVisible(t, u, id);
    if (dto.customerId) await this.access.assertClient(t, dto.customerId);
    const oldTeam = teamOf(p);
    const team = dto.team !== undefined ? [...new Set(dto.team)] : oldTeam;
    await this.people(t, [dto.managerUserId, ...team.filter((x) => !oldTeam.includes(x))]);
    const start = dto.startDate !== undefined ? day(dto.startDate) : p.startDate;
    const end = dto.endDate !== undefined ? day(dto.endDate) : p.endDate;
    if (start && end && end < start) throw new BadRequestException('The end date is before the start date');
    const hasTasks = (await this.prisma.task.count({ where: { projectId: id } })) > 0;
    const fields = isPlainObject(p.customFields) ? p.customFields : {};
    await this.prisma.project.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.customerId !== undefined ? { customerId: dto.customerId } : {}),
        ...(dto.managerUserId !== undefined ? { managerUserId: dto.managerUserId } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.contractValue !== undefined ? { contractValue: dto.contractValue } : {}),
        ...(dto.progress !== undefined && !hasTasks ? { progress: dto.progress } : {}),
        startDate: start,
        endDate: end,
        customFields: { ...fields, team } as Prisma.InputJsonValue,
      },
    });
    const added = [dto.managerUserId !== p.managerUserId ? dto.managerUserId : null, ...team.filter((x) => !oldTeam.includes(x))];
    await this.notifyPeople(t, u, added, `Added to project ${p.code}: ${dto.name ?? p.name}`, `/consulting/projects/${id}`);
    return this.get(t, u, id);
  }

  async remove(t: TenantContext, u: AuthUser, id: string) {
    await this.gate(t, u, true);
    await this.findVisible(t, u, id);
    const invoices = await this.prisma.invoice.count({ where: { projectId: id } });
    if (invoices) throw new BadRequestException('This project has invoices. Set it to Cancelled or Completed instead of deleting it.');
    await this.prisma.$transaction([
      this.prisma.task.deleteMany({ where: { businessId: t.businessId, projectId: id } }),
      this.prisma.project.delete({ where: { id } }),
    ]);
    return { ok: true };
  }

  // ── Tasks ───────────────────────────────────────────────────────────────────
  private taskView(x: Task, names: Map<string, string>) {
    return {
      id: x.id,
      projectId: x.projectId,
      title: x.title,
      description: x.description,
      status: x.status,
      priority: x.priority,
      assignee: x.assigneeUserId ? { id: x.assigneeUserId, name: names.get(x.assigneeUserId) ?? '—' } : null,
      dueDate: dayOf(x.dueDate),
      overdue: x.status !== 'DONE' && !!x.dueDate && x.dueDate < todayUtc(),
      completedAt: x.completedAt,
    };
  }

  /** Tasks across the user's projects (all, or only theirs). */
  async tasks(t: TenantContext, u: AuthUser, q: TaskQuery) {
    await this.gate(t, u);
    const where: Prisma.TaskWhereInput = {
      AND: [
        { businessId: t.businessId, project: { AND: [{ businessId: t.businessId }, this.access.projectScope(t, u)] } },
        // Project scope already limits people without "see everything" to their own projects.
        ...(q.mine ? [{ assigneeUserId: u.id }] : []),
        ...(q.status ? [{ status: q.status }] : []),
        ...(q.overdue ? [{ status: { not: 'DONE' as const }, dueDate: { lt: todayUtc() } }] : []),
        ...(q.q?.trim() ? [{ title: { contains: q.q.trim(), mode: 'insensitive' as const } }] : []),
      ],
    };
    const pageSize = q.pageSize ?? 50;
    const page = q.page ?? 1;
    const [rows, total] = await Promise.all([
      this.prisma.task.findMany({ where, orderBy: [{ status: 'asc' }, { dueDate: { sort: 'asc', nulls: 'last' } }], skip: (page - 1) * pageSize, take: pageSize, include: { project: { select: { id: true, name: true, code: true } } } }),
      this.prisma.task.count({ where }),
    ]);
    const names = await this.access.names(rows.map((r) => r.assigneeUserId));
    return { rows: rows.map((r) => ({ ...this.taskView(r, names), project: r.project })), total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  async createTask(t: TenantContext, u: AuthUser, projectId: string, dto: CreateTaskDto) {
    await this.gate(t, u, true);
    await this.findVisible(t, u, projectId);
    await this.people(t, [dto.assigneeUserId]);
    const task = await this.prisma.$transaction(async (tx) => {
      const x = await tx.task.create({
        data: {
          businessId: t.businessId,
          projectId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          status: dto.status ?? 'TODO',
          priority: dto.priority ?? 'MEDIUM',
          assigneeUserId: dto.assigneeUserId ?? null,
          dueDate: day(dto.dueDate),
          completedAt: dto.status === 'DONE' ? new Date() : null,
        },
      });
      await this.recomputeProgress(tx, projectId);
      return x;
    });
    await this.notifyPeople(t, u, [task.assigneeUserId], `Task assigned: ${task.title}`, `/consulting/projects/${projectId}`);
    return this.get(t, u, projectId);
  }

  async updateTask(t: TenantContext, u: AuthUser, taskId: string, dto: TaskDto) {
    await this.gate(t, u);
    const x = await this.prisma.task.findFirst({ where: { id: taskId, businessId: t.businessId } });
    if (!x || !x.projectId) throw new NotFoundException('Task not found');
    await this.findVisible(t, u, x.projectId);
    const manager = this.access.can(t, u, 'consult.project.manage');
    if (!manager) {
      // Assignees without project rights may only move their own task's status.
      const onlyStatus = Object.keys(dto).every((k) => k === 'status');
      if (x.assigneeUserId !== u.id || !onlyStatus) throw new ForbiddenException('You can only update the status of tasks assigned to you');
    }
    if (dto.assigneeUserId) await this.people(t, [dto.assigneeUserId]);
    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id: taskId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
          ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
          ...(dto.assigneeUserId !== undefined ? { assigneeUserId: dto.assigneeUserId } : {}),
          ...(dto.dueDate !== undefined ? { dueDate: day(dto.dueDate) } : {}),
          ...(dto.status !== undefined ? { status: dto.status, completedAt: dto.status === 'DONE' ? x.completedAt ?? new Date() : null } : {}),
        },
      });
      await this.recomputeProgress(tx, x.projectId!);
    });
    if (dto.assigneeUserId && dto.assigneeUserId !== x.assigneeUserId) {
      await this.notifyPeople(t, u, [dto.assigneeUserId], `Task assigned: ${dto.title ?? x.title}`, `/consulting/projects/${x.projectId}`);
    }
    return this.get(t, u, x.projectId);
  }

  async removeTask(t: TenantContext, u: AuthUser, taskId: string) {
    await this.gate(t, u, true);
    const x = await this.prisma.task.findFirst({ where: { id: taskId, businessId: t.businessId } });
    if (!x || !x.projectId) throw new NotFoundException('Task not found');
    await this.findVisible(t, u, x.projectId);
    await this.prisma.$transaction(async (tx) => {
      await tx.task.delete({ where: { id: taskId } });
      await this.recomputeProgress(tx, x.projectId!);
    });
    return this.get(t, u, x.projectId);
  }

  private async recomputeProgress(tx: Prisma.TransactionClient, projectId: string) {
    const [total, done] = await Promise.all([tx.task.count({ where: { projectId } }), tx.task.count({ where: { projectId, status: 'DONE' } })]);
    if (total > 0) await tx.project.update({ where: { id: projectId }, data: { progress: Math.round((done / total) * 100) } });
  }

  private async notifyPeople(t: TenantContext, u: AuthUser, ids: (string | null | undefined)[], title: string, link: string) {
    const to = ids.filter((x): x is string => !!x && x !== u.id);
    if (to.length) await this.notifications.notify({ businessId: t.businessId, userIds: to, type: 'consulting.project', title, link });
  }
}
