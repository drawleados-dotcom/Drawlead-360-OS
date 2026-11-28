import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgencyAccess, AgencyAudit, AgencyScope, assertAgencyRefs, createWithCode, optDate, optDay } from './agency-common';
import { ListProjectsQuery, ListTasksQuery, ProjectDto, TaskDto } from './agency.dto';

const USER = { select: { id: true, firstName: true, lastName: true } } as const;

/**
 * Marketing projects & the task board, on the generic Operations tables
 * (Project / Task) linked to clients and campaigns.
 */
@Injectable()
export class WorkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
    private readonly notifications: NotificationsService,
  ) {}

  private projectWhere(scope: AgencyScope): Prisma.ProjectWhereInput {
    if (scope.all) return {};
    return {
      OR: [
        { managerUserId: scope.userId },
        { campaign: this.access.campaignWhere(scope) },
        { customer: { agencyClient: this.access.clientWhere(scope) } },
        { tasks: { some: { assigneeUserId: scope.userId } } },
      ],
    };
  }

  private taskWhere(scope: AgencyScope): Prisma.TaskWhereInput {
    if (scope.all) return {};
    return {
      OR: [
        { assigneeUserId: scope.userId },
        { campaign: this.access.campaignWhere(scope) },
        { project: { OR: [{ managerUserId: scope.userId }, { campaign: this.access.campaignWhere(scope) }] } },
      ],
    };
  }

  // ── Projects ──────────────────────────────────────────────────────────────
  async projects(tenant: TenantContext, user: AuthUser, q: ListProjectsQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.project.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [this.projectWhere(scope), s ? { OR: [{ name: { contains: s, mode: 'insensitive' } }, { code: { contains: s, mode: 'insensitive' } }] } : {}],
        ...(q.status ? { status: q.status } : {}),
        ...(q.campaignId ? { campaignId: q.campaignId } : {}),
        ...(q.clientId ? { customer: { agencyClient: { id: q.clientId } } } : {}),
      },
      orderBy: [{ status: 'asc' }, { endDate: { sort: 'asc', nulls: 'last' } }],
      include: {
        customer: { select: { id: true, name: true, agencyClient: { select: { id: true, code: true } } } },
        campaign: { select: { id: true, code: true, name: true } },
        manager: USER,
      },
    });
    const counts = rows.length
      ? await this.prisma.task.groupBy({ by: ['projectId', 'status'], where: { projectId: { in: rows.map((r) => r.id) } }, _count: { _all: true } })
      : [];
    const overdue = rows.length
      ? await this.prisma.task.groupBy({
          by: ['projectId'],
          where: { projectId: { in: rows.map((r) => r.id) }, status: { not: 'DONE' }, dueDate: { lt: new Date() } },
          _count: { _all: true },
        })
      : [];
    const od = new Map(overdue.map((o) => [o.projectId, o._count._all]));
    return rows.map((p) => {
      const mine = counts.filter((c) => c.projectId === p.id);
      const total = mine.reduce((n, c) => n + c._count._all, 0);
      const done = mine.find((c) => c.status === 'DONE')?._count._all ?? 0;
      return {
        ...p,
        client: p.customer?.agencyClient ? { id: p.customer.agencyClient.id, code: p.customer.agencyClient.code, name: p.customer.name } : null,
        customer: undefined,
        tasks: { total, done, open: total - done, overdue: od.get(p.id) ?? 0 },
        // Progress follows the task list when there is one.
        progress: total ? Math.round((done / total) * 100) : p.progress,
      };
    });
  }

  private async projectRefs(tenant: TenantContext, dto: ProjectDto) {
    await assertAgencyRefs(this.prisma, tenant, { clientId: dto.clientId, campaignId: dto.campaignId, userId: dto.managerUserId });
    let customerId: string | null | undefined;
    if (dto.clientId !== undefined) {
      customerId = dto.clientId ? (await this.prisma.agencyClient.findUniqueOrThrow({ where: { id: dto.clientId }, select: { customerId: true } })).customerId : null;
    }
    if (dto.campaignId) {
      const c = await this.prisma.adCampaign.findUniqueOrThrow({ where: { id: dto.campaignId }, select: { clientId: true, client: { select: { customerId: true } } } });
      if (dto.clientId && c.clientId !== dto.clientId) throw new BadRequestException('The campaign belongs to another client');
      customerId = c.client.customerId;
    }
    return customerId;
  }

  private projectData(dto: ProjectDto) {
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.campaignId !== undefined ? { campaignId: dto.campaignId } : {}),
      ...(dto.managerUserId !== undefined ? { managerUserId: dto.managerUserId } : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
      ...(dto.startDate !== undefined ? { startDate: optDay(dto.startDate) } : {}),
      ...(dto.endDate !== undefined ? { endDate: optDay(dto.endDate) } : {}),
      ...(dto.contractValue !== undefined ? { contractValue: dto.contractValue } : {}),
    };
  }

  async createProject(tenant: TenantContext, user: AuthUser, dto: ProjectDto, meta: RequestMeta) {
    if (!dto.name?.trim()) throw new BadRequestException('name is required');
    const customerId = await this.projectRefs(tenant, dto);
    const businessId = tenant.businessId;
    const p = await createWithCode(
      'PRJ-',
      () => this.prisma.project.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.project.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.project.create({
          data: { ...this.projectData(dto), name: dto.name!.trim(), businessId, code, customerId: customerId ?? null, managerUserId: dto.managerUserId ?? user.id },
        }),
    );
    await this.audit.log(tenant, user, 'Project', 'project.created', p.id, meta, { code: p.code, name: p.name });
    return p;
  }

  async updateProject(tenant: TenantContext, user: AuthUser, id: string, dto: ProjectDto, meta: RequestMeta) {
    await this.ensureProject(tenant, user, id);
    const customerId = await this.projectRefs(tenant, dto);
    const p = await this.prisma.project.update({
      where: { id },
      data: { ...this.projectData(dto), ...(customerId !== undefined ? { customerId } : {}) },
    });
    await this.audit.log(tenant, user, 'Project', 'project.updated', id, meta, { fields: Object.keys(dto) });
    return p;
  }

  async removeProject(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.ensureProject(tenant, user, id);
    await this.prisma.project.delete({ where: { id } }); // tasks keep living on the board (projectId → null)
    await this.audit.log(tenant, user, 'Project', 'project.deleted', id, meta, { code: p.code, name: p.name });
    return { ok: true };
  }

  // ── Tasks (board) ─────────────────────────────────────────────────────────
  async tasks(tenant: TenantContext, user: AuthUser, q: ListTasksQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.task.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [this.taskWhere(scope), s ? { title: { contains: s, mode: 'insensitive' } } : {}],
        ...(q.projectId ? { projectId: q.projectId } : {}),
        ...(q.campaignId ? { campaignId: q.campaignId } : {}),
        ...(q.mine ? { assigneeUserId: user.id } : q.assigneeUserId ? { assigneeUserId: q.assigneeUserId } : {}),
        ...(q.priority ? { priority: q.priority } : {}),
        // Done cards older than 30 days drop off the board.
        OR: [{ status: { not: 'DONE' } }, { completedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }, { completedAt: null }],
      },
      orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: 600,
      include: {
        assignee: USER,
        project: { select: { id: true, code: true, name: true } },
        campaign: { select: { id: true, code: true, name: true, client: { select: { customer: { select: { name: true } } } } } },
      },
    });
    return rows.map(({ campaign, ...t }) => ({
      ...t,
      campaign: campaign ? { id: campaign.id, code: campaign.code, name: campaign.name, clientName: campaign.client.customer.name } : null,
      overdue: t.status !== 'DONE' && !!t.dueDate && t.dueDate < new Date(),
    }));
  }

  /** People tasks can be assigned to: active members of this business. */
  async people(tenant: TenantContext) {
    const rows = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], role: { slug: { not: 'client' } } },
      distinct: ['userId'],
      select: { user: { select: { id: true, firstName: true, lastName: true, email: true } }, role: { select: { name: true } } },
    });
    const members = await this.prisma.agencyMember.findMany({ where: { businessId: tenant.businessId, userId: { not: null } }, select: { userId: true, color: true, specialty: true } });
    const byUser = new Map(members.map((m) => [m.userId, m]));
    return rows
      .map((r) => ({ ...r.user, role: r.role.name, color: byUser.get(r.user.id)?.color ?? null, specialty: byUser.get(r.user.id)?.specialty ?? null }))
      .sort((a, b) => a.firstName.localeCompare(b.firstName));
  }

  private async taskRefs(tenant: TenantContext, user: AuthUser, dto: TaskDto) {
    await assertAgencyRefs(this.prisma, tenant, { projectId: dto.projectId, campaignId: dto.campaignId, userId: dto.assigneeUserId });
    const scope = await this.access.scope(tenant, user);
    if (dto.campaignId && !scope.all) {
      const ok = await this.prisma.adCampaign.findFirst({ where: { id: dto.campaignId, ...this.access.campaignWhere(scope) }, select: { id: true } });
      if (!ok) throw new NotFoundException('Campaign not found');
    }
    // A task in a campaign project inherits the campaign.
    if (dto.projectId && dto.campaignId === undefined) {
      const p = await this.prisma.project.findUniqueOrThrow({ where: { id: dto.projectId }, select: { campaignId: true } });
      if (p.campaignId) dto.campaignId = p.campaignId;
    }
  }

  async createTask(tenant: TenantContext, user: AuthUser, dto: TaskDto, meta: RequestMeta) {
    if (!dto.title?.trim()) throw new BadRequestException('title is required');
    await this.taskRefs(tenant, user, dto);
    const t = await this.prisma.task.create({
      data: {
        businessId: tenant.businessId,
        title: dto.title.trim(),
        description: dto.description || null,
        projectId: dto.projectId ?? null,
        campaignId: dto.campaignId ?? null,
        assigneeUserId: dto.assigneeUserId ?? null,
        status: dto.status ?? 'TODO',
        priority: dto.priority ?? 'MEDIUM',
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        completedAt: dto.status === 'DONE' ? new Date() : null,
      },
    });
    await this.audit.log(tenant, user, 'Task', 'task.created', t.id, meta, { title: t.title });
    if (t.assigneeUserId) await this.notifyAssigned(tenant, user, t);
    return t;
  }

  async updateTask(tenant: TenantContext, user: AuthUser, id: string, dto: TaskDto, meta: RequestMeta) {
    const existing = await this.ensureTask(tenant, user, id);
    await this.taskRefs(tenant, user, dto);
    const t = await this.prisma.task.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description || null } : {}),
        ...(dto.projectId !== undefined ? { projectId: dto.projectId } : {}),
        ...(dto.campaignId !== undefined ? { campaignId: dto.campaignId } : {}),
        ...(dto.assigneeUserId !== undefined ? { assigneeUserId: dto.assigneeUserId } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.dueDate !== undefined ? { dueDate: optDate(dto.dueDate) } : {}),
        ...(dto.status !== undefined
          ? { status: dto.status, completedAt: dto.status === 'DONE' ? (existing.completedAt ?? new Date()) : null }
          : {}),
      },
    });
    await this.audit.log(tenant, user, 'Task', 'task.updated', id, meta, { fields: Object.keys(dto), status: t.status });
    if (dto.assigneeUserId && dto.assigneeUserId !== existing.assigneeUserId) await this.notifyAssigned(tenant, user, t);
    return t;
  }

  async removeTask(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const t = await this.ensureTask(tenant, user, id);
    await this.prisma.task.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Task', 'task.deleted', id, meta, { title: t.title });
    return { ok: true };
  }

  private notifyAssigned(tenant: TenantContext, user: AuthUser, t: { id: string; title: string; assigneeUserId: string | null; dueDate: Date | null }) {
    if (!t.assigneeUserId || t.assigneeUserId === user.id) return;
    return this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [t.assigneeUserId],
      type: 'task.assigned',
      title: `New task: ${t.title}`,
      body: t.dueDate ? `Due ${t.dueDate.toISOString().slice(0, 10)}` : undefined,
      link: '/agency/projects',
      dedupeKey: `task-assign:${t.id}:${t.assigneeUserId}`,
    });
  }

  private async ensureProject(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const p = await this.prisma.project.findFirst({ where: { id, businessId: tenant.businessId, ...this.projectWhere(scope) } });
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  private async ensureTask(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const t = await this.prisma.task.findFirst({ where: { id, businessId: tenant.businessId, ...this.taskWhere(scope) } });
    if (!t) throw new NotFoundException('Task not found');
    return t;
  }
}
