import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, ProjectStatus, TechProjectStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { fileStorage } from '../real-estate/storage';
import { TechAudit } from './tech-common';
import {
  OPEN_PROJECT, OPEN_TASK, PROJECT_FROM_STATUS, PROJECT_STATUS, TASK_FROM_STATUS, TechAccess, TechScope, createWithCode, optDay, pageOf, paging,
  projectStatusWhere, startOfToday, taskStatusWhere, trimOrNull, uniqIds,
} from './tech-access';
import { CreateProjectDto, ListProjectsQuery, ProjectDto, ProjectMemberDto } from './tech-work.dto';

const SORTS: Record<string, Prisma.ProjectOrderByWithRelationInput> = {
  createdAt: { createdAt: 'asc' },
  '-createdAt': { createdAt: 'desc' },
  name: { name: 'asc' },
  '-name': { name: 'desc' },
  code: { code: 'asc' },
  '-code': { code: 'desc' },
  endDate: { endDate: { sort: 'asc', nulls: 'last' } },
  '-endDate': { endDate: { sort: 'desc', nulls: 'last' } },
  progress: { progress: 'asc' },
  '-progress': { progress: 'desc' },
};
export const PROJECT_LABEL: Record<TechProjectStatus, string> = {
  PLANNING: 'Planning', NOT_STARTED: 'Not started', IN_PROGRESS: 'In progress', ON_HOLD: 'On hold', COMPLETED: 'Completed', CANCELLED: 'Cancelled',
};
const fmtDay = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : 'none');

@Injectable()
export class TechProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
    private readonly audit: TechAudit,
  ) {}

  private async find(tenant: TenantContext, scope: TechScope, id: string) {
    const p = await this.prisma.project.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.projectWhere(scope) }, include: { techProfile: true } });
    if (!p) throw new NotFoundException('Project not found');
    return p;
  }

  private async ensureProfile(tenant: TenantContext, p: { id: string; status: ProjectStatus; contractValue: number }) {
    return (
      (await this.prisma.techProjectProfile.findUnique({ where: { projectId: p.id } })) ??
      this.prisma.techProjectProfile.create({ data: { projectId: p.id, businessId: tenant.businessId, status: PROJECT_FROM_STATUS[p.status], budget: p.contractValue } })
    );
  }

  /** Task counts per project (total / open / done / overdue). */
  private async taskStats(tenant: TenantContext, projectIds: string[]) {
    if (!projectIds.length) return new Map<string, { total: number; open: number; done: number; overdue: number }>();
    const today = startOfToday();
    const [all, open, overdue] = await Promise.all([
      this.prisma.task.groupBy({ by: ['projectId'], where: { businessId: tenant.businessId, projectId: { in: projectIds } }, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ['projectId'], where: { businessId: tenant.businessId, projectId: { in: projectIds }, ...taskStatusWhere(OPEN_TASK) }, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ['projectId'], where: { businessId: tenant.businessId, projectId: { in: projectIds }, dueDate: { lt: today }, ...taskStatusWhere(OPEN_TASK) }, _count: { _all: true } }),
    ]);
    const done = await this.prisma.task.groupBy({ by: ['projectId'], where: { businessId: tenant.businessId, projectId: { in: projectIds }, ...taskStatusWhere(['DONE']) }, _count: { _all: true } });
    const m = new Map(projectIds.map((id) => [id, { total: 0, open: 0, done: 0, overdue: 0 }]));
    for (const r of all) if (r.projectId) m.get(r.projectId)!.total = r._count._all;
    for (const r of open) if (r.projectId) m.get(r.projectId)!.open = r._count._all;
    for (const r of done) if (r.projectId) m.get(r.projectId)!.done = r._count._all;
    for (const r of overdue) if (r.projectId) m.get(r.projectId)!.overdue = r._count._all;
    return m;
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListProjectsQuery) {
    const scope = await this.access.scope(tenant, user);
    const p = paging(q, 200);
    const s = q.q?.trim();
    const base: Prisma.ProjectWhereInput[] = [
      this.access.projectWhere(scope),
      s ? { OR: [{ name: { contains: s, mode: 'insensitive' } }, { code: { contains: s, mode: 'insensitive' } }, { customer: { name: { contains: s, mode: 'insensitive' } } }] } : {},
      q.priority ? { priority: q.priority } : {},
      q.customerId ? { customerId: q.customerId } : {},
      q.managerUserId ? { managerUserId: q.managerUserId } : {},
      q.memberUserId ? { OR: [{ managerUserId: q.memberUserId }, { techMembers: { some: { userId: q.memberUserId } } }] } : {},
      q.due === 'overdue' ? { AND: [{ endDate: { lt: startOfToday() } }, projectStatusWhere(OPEN_PROJECT)] } : {},
    ];
    const where: Prisma.ProjectWhereInput = {
      businessId: tenant.businessId,
      AND: [
        ...base,
        q.status ? projectStatusWhere([q.status]) : {},
        q.state === 'open' ? projectStatusWhere(OPEN_PROJECT) : q.state === 'closed' ? projectStatusWhere(['COMPLETED', 'CANCELLED']) : {},
      ],
    };
    const [rows, total, counts] = await Promise.all([
      this.prisma.project.findMany({
        where,
        orderBy: [SORTS[q.sort ?? '-createdAt'] ?? SORTS['-createdAt'], { id: 'asc' }],
        skip: p.skip,
        take: p.take,
        include: { techProfile: true, customer: { select: { id: true, name: true } }, _count: { select: { techMembers: true } } },
      }),
      this.prisma.project.count({ where }),
      Promise.all(
        (Object.keys(PROJECT_LABEL) as TechProjectStatus[]).map(async (st) => [st, await this.prisma.project.count({ where: { businessId: tenant.businessId, AND: [...base, projectStatusWhere([st])] } })] as const),
      ),
    ]);
    const [names, stats] = await Promise.all([this.access.names(rows.map((r) => r.managerUserId)), this.taskStats(tenant, rows.map((r) => r.id))]);
    return {
      ...pageOf(rows.map((r) => this.row(r, names, stats.get(r.id))), total, p),
      counts: Object.fromEntries(counts),
    };
  }

  private row(
    r: Prisma.ProjectGetPayload<{ include: { techProfile: true; customer: { select: { id: true; name: true } }; _count: { select: { techMembers: true } } } }>,
    names: Map<string, string>,
    tasks?: { total: number; open: number; done: number; overdue: number },
  ) {
    const status = r.techProfile?.status ?? PROJECT_FROM_STATUS[r.status];
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      status,
      priority: r.priority,
      customer: r.customer,
      manager: r.managerUserId ? { id: r.managerUserId, name: names.get(r.managerUserId) ?? '—' } : null,
      startDate: r.startDate,
      endDate: r.endDate,
      actualEndDate: r.techProfile?.actualEndDate ?? null,
      budget: r.techProfile?.budget ?? r.contractValue,
      progress: r.progress,
      members: r._count.techMembers,
      tasks: tasks ?? { total: 0, open: 0, done: 0, overdue: 0 },
      overdue: !!r.endDate && r.endDate < startOfToday() && OPEN_PROJECT.includes(status),
      branchId: r.branchId,
      createdAt: r.createdAt,
    };
  }

  async options(tenant: TenantContext, user: AuthUser) {
    const scope = await this.access.scope(tenant, user);
    const rows = await this.prisma.project.findMany({
      where: { businessId: tenant.businessId, AND: [this.access.projectWhere(scope), projectStatusWhere(OPEN_PROJECT)] },
      orderBy: { name: 'asc' },
      take: 300,
      select: { id: true, code: true, name: true, customerId: true },
    });
    return rows;
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    await this.find(tenant, scope, id);
    const r = await this.prisma.project.findUniqueOrThrow({
      where: { id },
      include: {
        techProfile: true,
        customer: { select: { id: true, name: true, company: true, email: true, phone: true } },
        _count: { select: { techMembers: true } },
        techMembers: { orderBy: { createdAt: 'asc' }, include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } } },
      },
    });
    const canMoney = this.access.can(tenant, user, 'tech.invoice.read') || this.access.can(tenant, user, 'tech.expense.read');
    const [names, stats, byStatus, spent, invoiced] = await Promise.all([
      this.access.names([r.managerUserId, r.techProfile?.createdByUserId]),
      this.taskStats(tenant, [id]),
      this.prisma.task.findMany({ where: { businessId: tenant.businessId, projectId: id }, select: { status: true, techProfile: { select: { status: true, estimateHours: true } } } }),
      canMoney ? this.prisma.expense.aggregate({ where: { businessId: tenant.businessId, projectId: id }, _sum: { amount: true } }) : Promise.resolve(null),
      canMoney ? this.prisma.invoice.aggregate({ where: { businessId: tenant.businessId, projectId: id, status: { in: ['SENT', 'PARTIAL', 'PAID'] } }, _sum: { total: true, amountPaid: true } }) : Promise.resolve(null),
    ]);
    const taskStatus: Record<string, number> = { TODO: 0, IN_PROGRESS: 0, IN_REVIEW: 0, DONE: 0, CANCELLED: 0 };
    for (const t of byStatus) taskStatus[t.techProfile?.status ?? TASK_FROM_STATUS[t.status]]++;
    const counted = byStatus.length - taskStatus.CANCELLED;
    const base = this.row(r, names, stats.get(id));
    const budget = base.budget;
    return {
      ...base,
      description: r.description,
      createdBy: r.techProfile?.createdByUserId ? names.get(r.techProfile.createdByUserId) ?? null : null,
      updatedAt: r.updatedAt,
      customer: r.customer,
      members: r.techMembers.map((m) => ({ id: m.id, userId: m.userId, role: m.role, name: `${m.user.firstName} ${m.user.lastName}`.trim() || m.user.email, email: m.user.email, addedAt: m.createdAt })),
      taskStatus,
      /** % of (non-cancelled) tasks done: a hint next to the manual progress. */
      taskProgress: counted ? Math.round((taskStatus.DONE / counted) * 100) : null,
      estimateHours: byStatus.reduce((n, t) => n + (t.techProfile?.estimateHours ?? 0), 0),
      finance: canMoney
        ? {
            spent: spent?._sum.amount ?? 0,
            invoiced: invoiced?._sum.total ?? 0,
            received: invoiced?._sum.amountPaid ?? 0,
            budgetUsedPct: budget > 0 ? Math.round(((spent?._sum.amount ?? 0) / budget) * 1000) / 10 : null,
          }
        : null,
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateProjectDto, meta: RequestMeta) {
    const members = dto.members ?? [];
    await this.access.assertUsers(this.prisma, tenant, [dto.managerUserId, ...members.map((m) => m.userId)]);
    await this.access.assertCustomer(this.prisma, tenant, dto.customerId);
    const branchId = this.access.defaultBranch(tenant, dto.branchId);
    await this.access.assertBranch(this.prisma, tenant, branchId);
    const s = await this.access.settings(tenant);
    const status = dto.status ?? 'PLANNING';
    const managerUserId = dto.managerUserId === undefined ? user.id : dto.managerUserId;
    const start = optDay(dto.startDate) ?? null;
    const end = optDay(dto.endDate) ?? null;
    if (start && end && end < start) throw new BadRequestException('Expected completion is before the start date');
    const project = await createWithCode(
      s.project.codePrefix,
      () => this.prisma.project.count({ where: { businessId: tenant.businessId } }),
      async (code) => !!(await this.prisma.project.findFirst({ where: { businessId: tenant.businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.$transaction(async (tx) => {
          const p = await tx.project.create({
            data: {
              businessId: tenant.businessId,
              branchId,
              code,
              name: dto.name.trim(),
              description: trimOrNull(dto.description) ?? null,
              customerId: dto.customerId ?? null,
              managerUserId,
              status: PROJECT_STATUS[status],
              priority: dto.priority ?? s.project.defaultPriority,
              startDate: start,
              endDate: end,
              contractValue: dto.budget ?? 0,
              progress: status === 'COMPLETED' ? 100 : dto.progress ?? 0,
            },
          });
          await tx.techProjectProfile.create({
            data: {
              projectId: p.id,
              businessId: tenant.businessId,
              status,
              budget: dto.budget ?? 0,
              actualEndDate: optDay(dto.actualEndDate) ?? (status === 'COMPLETED' ? startOfToday() : null),
              createdByUserId: user.id,
            },
          });
          const uniq = [...new Map(members.filter((m) => m.userId !== managerUserId).map((m) => [m.userId, m])).values()];
          if (uniq.length)
            await tx.techProjectMember.createMany({ data: uniq.map((m) => ({ businessId: tenant.businessId, projectId: p.id, userId: m.userId, role: trimOrNull(m.role) ?? null })) });
          await this.access.activity(tx, tenant, user, { entityType: 'PROJECT', entityId: p.id, customerId: p.customerId, content: `Project ${p.code} created`, metadata: { action: 'created', status } });
          return p;
        }),
    );
    await this.audit.log(tenant, user, 'Project', 'tech.project.created', project.id, meta);
    await this.access.notify(
      tenant,
      user,
      'projectCreated',
      [managerUserId, ...members.map((m) => m.userId), ...(await this.access.managers(tenant.businessId))],
      { title: `New project: ${project.code} ${project.name}`, link: `/tech/projects/${project.id}` },
      s,
    );
    return this.get(tenant, user, project.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: ProjectDto, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const before = await this.find(tenant, scope, id);
    await this.access.assertUsers(this.prisma, tenant, [dto.managerUserId]);
    await this.access.assertCustomer(this.prisma, tenant, dto.customerId);
    if (dto.branchId) await this.access.assertBranch(this.prisma, tenant, dto.branchId);
    const prof = await this.ensureProfile(tenant, before);
    const prev = prof.status;
    const next = dto.status ?? prev;
    const start = dto.startDate === undefined ? before.startDate : optDay(dto.startDate);
    const end = dto.endDate === undefined ? before.endDate : optDay(dto.endDate);
    if (start && end && end < start) throw new BadRequestException('Expected completion is before the start date');
    const completing = next === 'COMPLETED' && prev !== 'COMPLETED';
    const reopening = prev === 'COMPLETED' && next !== 'COMPLETED';
    await this.prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id },
        data: {
          name: dto.name?.trim(),
          description: trimOrNull(dto.description),
          customerId: dto.customerId,
          managerUserId: dto.managerUserId,
          branchId: dto.branchId,
          startDate: optDay(dto.startDate),
          endDate: optDay(dto.endDate),
          priority: dto.priority,
          status: dto.status ? PROJECT_STATUS[dto.status] : undefined,
          contractValue: dto.budget,
          progress: completing ? 100 : dto.progress,
        },
      });
      await tx.techProjectProfile.update({
        where: { projectId: id },
        data: {
          status: dto.status,
          budget: dto.budget,
          actualEndDate: dto.actualEndDate !== undefined ? optDay(dto.actualEndDate) : completing ? startOfToday() : reopening ? null : undefined,
        },
      });
      const changes: string[] = [];
      if (dto.status && dto.status !== prev) changes.push(`Status: ${PROJECT_LABEL[prev]} → ${PROJECT_LABEL[dto.status]}`);
      if (dto.endDate !== undefined && fmtDay(before.endDate) !== fmtDay(optDay(dto.endDate))) changes.push(`Expected completion: ${fmtDay(before.endDate)} → ${dto.endDate ?? 'none'}`);
      if (dto.budget !== undefined && dto.budget !== prof.budget) changes.push(`Budget: ${prof.budget} → ${dto.budget}`);
      if (dto.progress !== undefined && dto.progress !== before.progress) changes.push(`Progress: ${before.progress}% → ${dto.progress}%`);
      if (dto.priority && dto.priority !== before.priority) changes.push(`Priority: ${before.priority} → ${dto.priority}`);
      if (dto.managerUserId !== undefined && dto.managerUserId !== before.managerUserId) {
        const n = await this.access.names([dto.managerUserId]);
        changes.push(dto.managerUserId ? `Project manager: ${n.get(dto.managerUserId)}` : 'Project manager removed');
      }
      if (changes.length)
        await this.access.activity(tx, tenant, user, { entityType: 'PROJECT', entityId: id, customerId: dto.customerId ?? before.customerId, content: changes.join(' · '), metadata: { action: 'updated', from: prev, to: next } });
    });
    await this.audit.log(tenant, user, 'Project', 'tech.project.updated', id, meta, { fields: Object.keys(dto) });
    if (dto.managerUserId && dto.managerUserId !== before.managerUserId)
      await this.access.notify(tenant, user, 'projectCreated', [dto.managerUserId], { title: `You now manage ${before.code} ${dto.name ?? before.name}`, link: `/tech/projects/${id}` });
    return this.get(tenant, user, id);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const scope = await this.access.scope(tenant, user);
    const p = await this.find(tenant, scope, id);
    const tasks = await this.prisma.task.findMany({ where: { businessId: tenant.businessId, projectId: id }, select: { id: true } });
    const entityIds = [id, ...tasks.map((t) => t.id)];
    const files = await this.prisma.techFile.findMany({ where: { businessId: tenant.businessId, entityType: { in: ['PROJECT', 'TASK'] }, entityId: { in: entityIds } }, select: { storageKey: true } });
    // The project's tasks go with it; invoices and expenses keep their rows (project link cleared).
    await this.prisma.$transaction([
      this.prisma.techFile.deleteMany({ where: { businessId: tenant.businessId, entityType: { in: ['PROJECT', 'TASK'] }, entityId: { in: entityIds } } }),
      this.prisma.techActivity.deleteMany({ where: { businessId: tenant.businessId, entityType: { in: ['PROJECT', 'TASK'] }, entityId: { in: entityIds } } }),
      this.prisma.task.deleteMany({ where: { businessId: tenant.businessId, projectId: id } }),
      this.prisma.project.delete({ where: { id } }),
    ]);
    await Promise.all(files.map((f) => fileStorage().remove(f.storageKey)));
    await this.audit.log(tenant, user, 'Project', 'tech.project.deleted', id, meta, { code: p.code, name: p.name, tasks: tasks.length });
    return { ok: true };
  }

  // ── Members ─────────────────────────────────────────────────────────────────
  async addMember(tenant: TenantContext, user: AuthUser, id: string, dto: ProjectMemberDto) {
    const scope = await this.access.scope(tenant, user);
    const p = await this.find(tenant, scope, id);
    await this.access.assertUsers(this.prisma, tenant, [dto.userId]);
    await this.prisma.techProjectMember.upsert({
      where: { projectId_userId: { projectId: id, userId: dto.userId } },
      create: { businessId: tenant.businessId, projectId: id, userId: dto.userId, role: trimOrNull(dto.role) ?? null },
      update: { role: trimOrNull(dto.role) },
    });
    const n = await this.access.names([dto.userId]);
    await this.access.activity(this.prisma, tenant, user, { entityType: 'PROJECT', entityId: id, customerId: p.customerId, content: `${n.get(dto.userId)} added to the team${dto.role ? ` as ${dto.role}` : ''}`, metadata: { action: 'member.added', userId: dto.userId } });
    await this.access.notify(tenant, user, 'projectCreated', [dto.userId], { title: `You were added to ${p.code} ${p.name}`, link: `/tech/projects/${id}` });
    return this.get(tenant, user, id);
  }

  async removeMember(tenant: TenantContext, user: AuthUser, id: string, userId: string) {
    const scope = await this.access.scope(tenant, user);
    const p = await this.find(tenant, scope, id);
    const res = await this.prisma.techProjectMember.deleteMany({ where: { projectId: id, userId, businessId: tenant.businessId } });
    if (!res.count) throw new NotFoundException('Not a member of this project');
    const n = await this.access.names([userId]);
    await this.access.activity(this.prisma, tenant, user, { entityType: 'PROJECT', entityId: id, customerId: p.customerId, content: `${n.get(userId)} removed from the team`, metadata: { action: 'member.removed', userId } });
    return this.get(tenant, user, id);
  }

  /** Users on a project (manager + members): used for task assignment hints. */
  async teamOf(projectId: string) {
    const p = await this.prisma.project.findUnique({ where: { id: projectId }, select: { managerUserId: true, techMembers: { select: { userId: true } } } });
    return uniqIds([p?.managerUserId, ...(p?.techMembers.map((m) => m.userId) ?? [])]);
  }
}
