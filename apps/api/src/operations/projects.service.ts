import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { assertRefs, toDate } from '../common/refs';
import { emptyCost, projectCosts } from '../common/project-costs';
import {
  CreateMilestoneDto,
  CreateProjectDto,
  ListProjectsQuery,
  UpdateMilestoneDto,
  UpdateProjectDto,
} from './operations.dto';

type Db = Prisma.TransactionClient | PrismaService;

/** Costs, budgets and contract values are finance data, hidden from field staff. */
export function canSeeFinancials(tenant: TenantContext): boolean {
  return (
    tenant.permissions.has('finance.budget.read') ||
    tenant.permissions.has('management.report.read')
  );
}

const PERSON = { select: { id: true, firstName: true, lastName: true, email: true } };

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Next free project code: PRJ-0001, PRJ-0002… */
  static async nextCode(db: Db, businessId: string): Promise<string> {
    let n = (await db.project.count({ where: { businessId } })) + 1;
    for (;;) {
      const code = `PRJ-${String(n).padStart(4, '0')}`;
      const taken = await db.project.findFirst({ where: { businessId, code }, select: { id: true } });
      if (!taken) return code;
      n += 1;
    }
  }

  async list(tenant: TenantContext, query: ListProjectsQuery) {
    const projects = await this.prisma.project.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { code: { contains: query.q, mode: 'insensitive' } },
                { location: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        customer: { select: { id: true, name: true } },
        manager: PERSON,
        budgetLines: { select: { amount: true } },
        _count: { select: { milestones: true, tasks: true, employees: true } },
      },
    });

    if (!canSeeFinancials(tenant)) {
      return projects.map(({ budgetLines: _b, ...p }) => ({
        ...p,
        contractValue: null,
        budget: null,
        actualCost: null,
      }));
    }
    const costs = await projectCosts(this.prisma, tenant.businessId, projects.map((p) => p.id));
    return projects.map(({ budgetLines, ...p }) => ({
      ...p,
      budget: budgetLines.reduce((s, b) => s + b.amount, 0),
      actualCost: (costs.get(p.id) ?? emptyCost()).total,
    }));
  }

  async get(tenant: TenantContext, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        manager: PERSON,
        branch: { select: { id: true, name: true, code: true } },
        milestones: { orderBy: [{ sortOrder: 'asc' }, { dueDate: 'asc' }, { createdAt: 'asc' }] },
        budgetLines: { orderBy: { category: 'asc' } },
        employees: {
          where: { status: 'ACTIVE' },
          select: { id: true, name: true, designation: true, phone: true },
          orderBy: { name: 'asc' },
        },
        _count: { select: { tasks: true } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');

    if (!canSeeFinancials(tenant)) {
      const openTasks = await this.prisma.task.count({
        where: { businessId: tenant.businessId, projectId: id, status: { not: 'DONE' } },
      });
      return {
        ...project,
        contractValue: null,
        budgetLines: [],
        milestones: project.milestones.map((m) => ({ ...m, billingAmount: null })),
        financials: null,
        openTasks,
      };
    }

    const [costs, invoiced, received, openTasks] = await Promise.all([
      projectCosts(this.prisma, tenant.businessId, [id]),
      this.prisma.invoice.aggregate({
        where: { businessId: tenant.businessId, projectId: id, status: { not: 'VOID' } },
        _sum: { total: true, amountPaid: true },
      }),
      this.prisma.payment.aggregate({
        where: { businessId: tenant.businessId, projectId: id },
        _sum: { amount: true },
      }),
      this.prisma.task.count({
        where: { businessId: tenant.businessId, projectId: id, status: { not: 'DONE' } },
      }),
    ]);

    const cost = costs.get(id) ?? emptyCost();
    const budget = project.budgetLines.reduce((s, b) => s + b.amount, 0);
    return {
      ...project,
      financials: {
        contractValue: project.contractValue,
        budget,
        actualCost: cost.total,
        costByCategory: cost.byCategory,
        invoiced: invoiced._sum.total ?? 0,
        received: received._sum.amount ?? 0,
        outstanding: (invoiced._sum.total ?? 0) - (invoiced._sum.amountPaid ?? 0),
        margin: project.contractValue - cost.total,
      },
      openTasks,
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateProjectDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, {
      customerId: dto.customerId,
      memberUserId: dto.managerUserId,
      branchId: dto.branchId,
    });
    const project = await this.prisma.project.create({
      data: {
        businessId: tenant.businessId,
        branchId: dto.branchId ?? null,
        code: dto.code?.trim() || (await ProjectsService.nextCode(this.prisma, tenant.businessId)),
        name: dto.name,
        description: dto.description ?? null,
        customerId: dto.customerId ?? null,
        managerUserId: dto.managerUserId ?? null,
        status: dto.status ?? 'PLANNING',
        startDate: toDate(dto.startDate) ?? null,
        endDate: toDate(dto.endDate) ?? null,
        contractValue: dto.contractValue ?? 0,
        location: dto.location ?? null,
        customFields: (dto.customFields as Prisma.InputJsonValue) ?? Prisma.JsonNull,
      },
    });
    await this.audit.log({
      action: 'project.created',
      entityType: 'Project',
      entityId: project.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { code: project.code, name: project.name },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return project;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateProjectDto) {
    await this.ensure(tenant, id);
    await assertRefs(this.prisma, tenant, {
      customerId: dto.customerId,
      memberUserId: dto.managerUserId,
    });
    return this.prisma.project.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        customerId: dto.customerId,
        managerUserId: dto.managerUserId,
        status: dto.status,
        startDate: toDate(dto.startDate),
        endDate: toDate(dto.endDate),
        contractValue: dto.contractValue,
        location: dto.location,
        progress: dto.progress ?? (dto.status === 'COMPLETED' ? 100 : undefined),
        customFields:
          dto.customFields !== undefined ? (dto.customFields as Prisma.InputJsonValue) : undefined,
      },
    });
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const project = await this.ensure(tenant, id);
    await this.prisma.project.delete({ where: { id } });
    await this.audit.log({
      action: 'project.deleted',
      entityType: 'Project',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { code: project.code, name: project.name },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }

  // ── Milestones ─────────────────────────────────────────────────────────────
  async addMilestone(tenant: TenantContext, projectId: string, dto: CreateMilestoneDto) {
    await this.ensure(tenant, projectId);
    const count = await this.prisma.milestone.count({ where: { projectId } });
    const milestone = await this.prisma.milestone.create({
      data: {
        businessId: tenant.businessId,
        projectId,
        name: dto.name,
        dueDate: toDate(dto.dueDate) ?? null,
        billingAmount: dto.billingAmount ?? null,
        sortOrder: dto.sortOrder ?? count,
      },
    });
    await this.syncProgress(projectId);
    return milestone;
  }

  async updateMilestone(tenant: TenantContext, id: string, dto: UpdateMilestoneDto) {
    const existing = await this.prisma.milestone.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!existing) throw new NotFoundException('Milestone not found');
    const milestone = await this.prisma.milestone.update({
      where: { id },
      data: {
        name: dto.name,
        dueDate: toDate(dto.dueDate),
        status: dto.status,
        billingAmount: dto.billingAmount,
        sortOrder: dto.sortOrder,
        completedAt:
          dto.status === undefined
            ? undefined
            : dto.status === 'DONE'
              ? existing.completedAt ?? new Date()
              : null,
      },
    });
    await this.syncProgress(existing.projectId);
    return milestone;
  }

  async removeMilestone(tenant: TenantContext, id: string) {
    const existing = await this.prisma.milestone.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!existing) throw new NotFoundException('Milestone not found');
    await this.prisma.milestone.delete({ where: { id } });
    await this.syncProgress(existing.projectId);
    return { ok: true };
  }

  /** Progress follows milestones: % of milestones marked done. */
  private async syncProgress(projectId: string) {
    const [total, done] = await Promise.all([
      this.prisma.milestone.count({ where: { projectId } }),
      this.prisma.milestone.count({ where: { projectId, status: 'DONE' } }),
    ]);
    if (total === 0) return;
    await this.prisma.project.update({
      where: { id: projectId },
      data: { progress: Math.round((done / total) * 100) },
    });
  }

  private async ensure(tenant: TenantContext, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }
}
