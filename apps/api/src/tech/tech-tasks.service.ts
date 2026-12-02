import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TechTaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { fileStorage } from '../real-estate/storage';
import { Db, TechAudit } from './tech-common';
import {
  OPEN_TASK, TASK_FROM_STATUS, TASK_STATUS, TechAccess, TechScope, addDays, optDay, pageOf, paging, startOfToday, taskStatusWhere, trimOrNull, uniqIds,
} from './tech-access';
import { CommentDto, CreateTaskDto, ListTasksQuery, TaskDto } from './tech-work.dto';

const SORTS: Record<string, Prisma.TaskOrderByWithRelationInput[]> = {
  createdAt: [{ createdAt: 'asc' }],
  '-createdAt': [{ createdAt: 'desc' }],
  dueDate: [{ dueDate: { sort: 'asc', nulls: 'last' } }],
  '-dueDate': [{ dueDate: { sort: 'desc', nulls: 'last' } }],
  title: [{ title: 'asc' }],
  '-title': [{ title: 'desc' }],
  // Enum order is LOW, MEDIUM, HIGH.
  priority: [{ priority: 'asc' }, { dueDate: { sort: 'asc', nulls: 'last' } }],
  '-priority': [{ priority: 'desc' }, { dueDate: { sort: 'asc', nulls: 'last' } }],
};
export const TASK_LABEL: Record<TechTaskStatus, string> = { TODO: 'To do', IN_PROGRESS: 'In progress', IN_REVIEW: 'In review', DONE: 'Done', CANCELLED: 'Cancelled' };
const fmtDay = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : 'none');

const INCLUDE = {
  techProfile: true,
  project: { select: { id: true, code: true, name: true, customerId: true, managerUserId: true } },
  techAssignees: { orderBy: { createdAt: 'asc' }, select: { userId: true } },
  _count: { select: { techComments: true } },
} satisfies Prisma.TaskInclude;
type Row = Prisma.TaskGetPayload<{ include: typeof INCLUDE }>;

@Injectable()
export class TechTasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
    private readonly audit: TechAudit,
  ) {}

  private async find(tenant: TenantContext, scope: TechScope, id: string) {
    const t = await this.prisma.task.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.taskWhere(scope) }, include: INCLUDE });
    if (!t) throw new NotFoundException('Task not found');
    return t;
  }

  private assignees(t: Row) {
    return uniqIds([...t.techAssignees.map((a) => a.userId), t.assigneeUserId]);
  }

  private row(t: Row, names: Map<string, string>) {
    const status = t.techProfile?.status ?? TASK_FROM_STATUS[t.status];
    return {
      id: t.id,
      title: t.title,
      status,
      priority: t.priority,
      category: t.techProfile?.category ?? null,
      project: t.project ? { id: t.project.id, code: t.project.code, name: t.project.name } : null,
      assignees: this.assignees(t).map((u) => ({ id: u, name: names.get(u) ?? '—' })),
      startDate: t.techProfile?.startDate ?? null,
      dueDate: t.dueDate,
      estimateHours: t.techProfile?.estimateHours ?? null,
      overdue: !!t.dueDate && t.dueDate < startOfToday() && OPEN_TASK.includes(status),
      comments: t._count.techComments,
      completedAt: t.completedAt,
      createdAt: t.createdAt,
    };
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListTasksQuery) {
    const scope = await this.access.scope(tenant, user);
    const p = paging(q, 200);
    const s = q.q?.trim();
    const today = startOfToday();
    const due: Record<string, Prisma.TaskWhereInput> = {
      overdue: { AND: [{ dueDate: { lt: today } }, taskStatusWhere(OPEN_TASK)] },
      today: { dueDate: { gte: today, lt: addDays(today, 1) } },
      week: { dueDate: { gte: today, lt: addDays(today, 7) } },
      none: { dueDate: null },
    };
    const assignee = (u: string): Prisma.TaskWhereInput => ({ OR: [{ assigneeUserId: u }, { techAssignees: { some: { userId: u } } }] });
    const base: Prisma.TaskWhereInput[] = [
      this.access.taskWhere(scope),
      s ? { OR: [{ title: { contains: s, mode: 'insensitive' } }, { description: { contains: s, mode: 'insensitive' } }, { project: { name: { contains: s, mode: 'insensitive' } } }] } : {},
      q.priority ? { priority: q.priority } : {},
      q.projectId ? { projectId: q.projectId } : {},
      q.assigneeUserId ? assignee(q.assigneeUserId) : {},
      q.mine ? assignee(user.id) : {},
      q.category ? { techProfile: { category: q.category } } : {},
      q.due ? due[q.due] : {},
    ];
    const where: Prisma.TaskWhereInput = {
      businessId: tenant.businessId,
      AND: [
        ...base,
        q.status ? taskStatusWhere([q.status]) : {},
        q.state === 'open' ? taskStatusWhere(OPEN_TASK) : q.state === 'closed' ? taskStatusWhere(['DONE', 'CANCELLED']) : {},
      ],
    };
    const [rows, total, counts] = await Promise.all([
      this.prisma.task.findMany({ where, orderBy: [...(SORTS[q.sort ?? '-createdAt'] ?? SORTS['-createdAt']), { id: 'asc' }], skip: p.skip, take: p.take, include: INCLUDE }),
      this.prisma.task.count({ where }),
      Promise.all(
        (Object.keys(TASK_LABEL) as TechTaskStatus[]).map(async (st) => [st, await this.prisma.task.count({ where: { businessId: tenant.businessId, AND: [...base, taskStatusWhere([st])] } })] as const),
      ),
    ]);
    const names = await this.access.names(rows.flatMap((r) => this.assignees(r)));
    return { ...pageOf(rows.map((r) => this.row(r, names)), total, p), counts: Object.fromEntries(counts) };
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const t = await this.find(tenant, scope, id);
    const comments = await this.prisma.techTaskComment.findMany({
      where: { taskId: id, businessId: tenant.businessId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
    });
    const names = await this.access.names([...this.assignees(t), t.techProfile?.createdByUserId, t.project?.managerUserId]);
    return {
      ...this.row(t, names),
      description: t.description,
      createdBy: t.techProfile?.createdByUserId ? names.get(t.techProfile.createdByUserId) ?? null : null,
      projectManager: t.project?.managerUserId ? names.get(t.project.managerUserId) ?? null : null,
      updatedAt: t.updatedAt,
      comments: comments.map((c) => ({
        id: c.id,
        body: c.body,
        author: { id: c.user.id, name: `${c.user.firstName} ${c.user.lastName}`.trim() || c.user.email },
        mine: c.userId === user.id,
        createdAt: c.createdAt,
        edited: c.updatedAt.getTime() - c.createdAt.getTime() > 1000,
      })),
    };
  }

  private async setAssignees(db: Db, tenant: TenantContext, taskId: string, userIds: string[]) {
    await db.techTaskAssignee.deleteMany({ where: { taskId } });
    if (userIds.length) await db.techTaskAssignee.createMany({ data: userIds.map((userId) => ({ taskId, userId, businessId: tenant.businessId })) });
    await db.task.update({ where: { id: taskId }, data: { assigneeUserId: userIds[0] ?? null } });
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateTaskDto, meta: RequestMeta) {
    const assignees = uniqIds(dto.assigneeUserIds ?? []);
    await this.access.assertUsers(this.prisma, tenant, assignees);
    const project = await this.access.assertProject(this.prisma, tenant, dto.projectId);
    if (project) {
      // You can only add tasks to projects you can see.
      const scope = await this.access.scope(tenant, user);
      if (!(await this.access.visible(tenant, scope, 'PROJECT', project.id))) throw new BadRequestException('Project does not belong to this organisation');
    }
    const s = await this.access.settings(tenant);
    const status = dto.status ?? 'TODO';
    const start = optDay(dto.startDate) ?? null;
    const dueDate = optDay(dto.dueDate) ?? null;
    if (start && dueDate && dueDate < start) throw new BadRequestException('Due date is before the start date');
    const task = await this.prisma.$transaction(async (tx) => {
      const t = await tx.task.create({
        data: {
          businessId: tenant.businessId,
          projectId: project?.id ?? null,
          title: dto.title.trim(),
          description: trimOrNull(dto.description) ?? null,
          status: TASK_STATUS[status],
          priority: dto.priority ?? s.task.defaultPriority,
          dueDate,
          completedAt: status === 'DONE' ? new Date() : null,
        },
      });
      await tx.techTaskProfile.create({
        data: { taskId: t.id, businessId: tenant.businessId, status, category: trimOrNull(dto.category) ?? null, startDate: start, estimateHours: dto.estimateHours ?? null, createdByUserId: user.id },
      });
      await this.setAssignees(tx, tenant, t.id, assignees);
      await this.access.activity(tx, tenant, user, { entityType: 'TASK', entityId: t.id, customerId: project?.customerId, content: 'Task created', metadata: { action: 'created', status } });
      return t;
    });
    await this.audit.log(tenant, user, 'Task', 'tech.task.created', task.id, meta);
    await this.access.notify(tenant, user, 'taskAssigned', assignees, { title: `Task assigned to you: ${task.title}`, body: dueDate ? `Due ${fmtDay(dueDate)}` : undefined, link: `/tech/tasks/${task.id}` }, s);
    return this.get(tenant, user, task.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: TaskDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const before = await this.find(tenant, scope, id);
    // Staff without task-creation rights may move their own tasks along, nothing more.
    if (!this.access.can(tenant, user, 'tech.task.create')) {
      const other = Object.entries(dto).filter(([k, v]) => v !== undefined && k !== 'status');
      if (other.length) throw new ForbiddenException('You can change the status of your tasks; ask your lead to change anything else');
    }
    const prevAssignees = this.assignees(before);
    const assignees = dto.assigneeUserIds ? uniqIds(dto.assigneeUserIds) : undefined;
    await this.access.assertUsers(this.prisma, tenant, assignees ?? []);
    const project = dto.projectId === undefined ? undefined : await this.access.assertProject(this.prisma, tenant, dto.projectId);
    if (project && !(await this.access.visible(tenant, scope, 'PROJECT', project.id))) throw new BadRequestException('Project does not belong to this organisation');
    const prev = before.techProfile?.status ?? TASK_FROM_STATUS[before.status];
    const start = dto.startDate === undefined ? before.techProfile?.startDate ?? null : optDay(dto.startDate);
    const dueDate = dto.dueDate === undefined ? before.dueDate : optDay(dto.dueDate);
    if (start && dueDate && dueDate < start) throw new BadRequestException('Due date is before the start date');
    const closing = dto.status && (dto.status === 'DONE') && prev !== 'DONE';
    const reopening = dto.status && dto.status !== 'DONE' && prev === 'DONE';
    await this.prisma.$transaction(async (tx) => {
      await tx.task.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          description: trimOrNull(dto.description),
          projectId: dto.projectId === undefined ? undefined : project?.id ?? null,
          priority: dto.priority,
          status: dto.status ? TASK_STATUS[dto.status] : undefined,
          dueDate: optDay(dto.dueDate),
          completedAt: closing ? new Date() : reopening ? null : undefined,
        },
      });
      await tx.techTaskProfile.upsert({
        where: { taskId: id },
        create: { taskId: id, businessId: tenant.businessId, status: dto.status ?? prev, category: trimOrNull(dto.category) ?? null, startDate: start, estimateHours: dto.estimateHours ?? null },
        update: { status: dto.status, category: trimOrNull(dto.category), startDate: optDay(dto.startDate), estimateHours: dto.estimateHours },
      });
      if (assignees) await this.setAssignees(tx, tenant, id, assignees);
      const changes: string[] = [];
      if (dto.status && dto.status !== prev) changes.push(`Status: ${TASK_LABEL[prev]} → ${TASK_LABEL[dto.status]}`);
      if (dto.dueDate !== undefined && fmtDay(before.dueDate) !== fmtDay(optDay(dto.dueDate))) changes.push(`Due date: ${fmtDay(before.dueDate)} → ${dto.dueDate ?? 'none'}`);
      if (dto.priority && dto.priority !== before.priority) changes.push(`Priority: ${before.priority} → ${dto.priority}`);
      if (assignees && assignees.join() !== prevAssignees.join()) {
        const n = await this.access.names(assignees);
        changes.push(assignees.length ? `Assigned to ${assignees.map((u) => n.get(u)).join(', ')}` : 'Unassigned');
      }
      if (changes.length)
        await this.access.activity(tx, tenant, user, { entityType: 'TASK', entityId: id, customerId: before.project?.customerId, content: changes.join(' · '), metadata: { action: 'updated', from: prev, to: dto.status ?? prev } });
    });
    await this.audit.log(tenant, user, 'Task', 'tech.task.updated', id, meta, { fields: Object.keys(dto) });
    const added = (assignees ?? []).filter((u) => !prevAssignees.includes(u));
    if (added.length) await this.access.notify(tenant, user, 'taskAssigned', added, { title: `Task assigned to you: ${dto.title ?? before.title}`, link: `/tech/tasks/${id}` });
    return this.get(tenant, user, id);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const t = await this.find(tenant, scope, id);
    const files = await this.prisma.techFile.findMany({ where: { businessId: tenant.businessId, entityType: 'TASK', entityId: id }, select: { storageKey: true } });
    await this.prisma.$transaction([
      this.prisma.techFile.deleteMany({ where: { businessId: tenant.businessId, entityType: 'TASK', entityId: id } }),
      this.prisma.techActivity.deleteMany({ where: { businessId: tenant.businessId, entityType: 'TASK', entityId: id } }),
      this.prisma.task.delete({ where: { id } }),
    ]);
    await Promise.all(files.map((f) => fileStorage().remove(f.storageKey)));
    await this.audit.log(tenant, user, 'Task', 'tech.task.deleted', id, meta, { title: t.title });
    return { ok: true };
  }

  // ── Comments ────────────────────────────────────────────────────────────────
  async addComment(tenant: TenantContext, user: AuthUser, taskId: string, dto: CommentDto) {
    const scope = await this.access.scope(tenant, user);
    await this.find(tenant, scope, taskId);
    await this.prisma.techTaskComment.create({ data: { businessId: tenant.businessId, taskId, userId: user.id, body: dto.body.trim() } });
    return this.get(tenant, user, taskId);
  }

  private async comment(tenant: TenantContext, user: AuthUser, id: string) {
    const c = await this.prisma.techTaskComment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Comment not found');
    await this.find(tenant, await this.access.scope(tenant, user), c.taskId);
    return c;
  }

  async updateComment(tenant: TenantContext, user: AuthUser, id: string, dto: CommentDto) {
    const c = await this.comment(tenant, user, id);
    if (c.userId !== user.id) throw new ForbiddenException('You can only edit your own comments');
    await this.prisma.techTaskComment.update({ where: { id }, data: { body: dto.body.trim() } });
    return this.get(tenant, user, c.taskId);
  }

  async removeComment(tenant: TenantContext, user: AuthUser, id: string) {
    const c = await this.comment(tenant, user, id);
    if (c.userId !== user.id && !this.access.can(tenant, user, 'tech.task.delete')) throw new ForbiddenException('You can only delete your own comments');
    await this.prisma.techTaskComment.delete({ where: { id } });
    return this.get(tenant, user, c.taskId);
  }
}
