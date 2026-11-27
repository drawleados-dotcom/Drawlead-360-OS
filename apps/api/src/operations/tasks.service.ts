import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { assertRefs, toDate } from '../common/refs';
import { CreateTaskDto, ListTasksQuery, UpdateTaskDto } from './operations.dto';

const INCLUDE = {
  project: { select: { id: true, name: true, code: true } },
  assignee: { select: { id: true, firstName: true, lastName: true } },
};

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  list(tenant: TenantContext, user: AuthUser, query: ListTasksQuery) {
    return this.prisma.task.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.mine === 'true'
          ? { assigneeUserId: user.id }
          : query.assigneeUserId
            ? { assigneeUserId: query.assigneeUserId }
            : {}),
      },
      orderBy: [{ status: 'asc' }, { dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
      include: INCLUDE,
      take: 500,
    });
  }

  async create(tenant: TenantContext, dto: CreateTaskDto) {
    await assertRefs(this.prisma, tenant, {
      projectId: dto.projectId,
      memberUserId: dto.assigneeUserId,
    });
    return this.prisma.task.create({
      data: {
        businessId: tenant.businessId,
        title: dto.title,
        description: dto.description ?? null,
        projectId: dto.projectId ?? null,
        assigneeUserId: dto.assigneeUserId ?? null,
        status: dto.status ?? 'TODO',
        priority: dto.priority ?? 'MEDIUM',
        dueDate: toDate(dto.dueDate) ?? null,
        completedAt: dto.status === 'DONE' ? new Date() : null,
      },
      include: INCLUDE,
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdateTaskDto) {
    const existing = await this.prisma.task.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!existing) throw new NotFoundException('Task not found');
    await assertRefs(this.prisma, tenant, {
      projectId: dto.projectId,
      memberUserId: dto.assigneeUserId,
    });
    return this.prisma.task.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        projectId: dto.projectId,
        assigneeUserId: dto.assigneeUserId,
        status: dto.status,
        priority: dto.priority,
        dueDate: toDate(dto.dueDate),
        completedAt:
          dto.status === undefined
            ? undefined
            : dto.status === 'DONE'
              ? existing.completedAt ?? new Date()
              : null,
      },
      include: INCLUDE,
    });
  }

  async remove(tenant: TenantContext, id: string) {
    const existing = await this.prisma.task.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!existing) throw new NotFoundException('Task not found');
    await this.prisma.task.delete({ where: { id } });
    return { ok: true };
  }
}
