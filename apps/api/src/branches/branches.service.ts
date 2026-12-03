import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, TenantContext, RequestMeta } from '../common/types';
import { assertPlanLimit } from '../common/plan-limits';
import { CreateBranchDto, UpdateBranchDto } from './branches.dto';

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(tenant: TenantContext) {
    return this.prisma.branch.findMany({
      where: {
        businessId: tenant.businessId,
        ...(tenant.allowedBranchIds
          ? { id: { in: tenant.allowedBranchIds } }
          : {}),
      },
      orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
    });
  }

  async get(tenant: TenantContext, id: string) {
    const branch = await this.prisma.branch.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!branch) {
      throw new NotFoundException('Branch not found');
    }
    return branch;
  }

  async create(
    tenant: TenantContext,
    user: AuthUser,
    dto: CreateBranchDto,
    meta: RequestMeta,
  ) {
    const existing = await this.prisma.branch.findFirst({
      where: { businessId: tenant.businessId, code: dto.code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Branch code "${dto.code}" already exists`);
    }
    await assertPlanLimit(this.prisma, tenant.businessId, 'branches');

    const branch = await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.branch.updateMany({
          where: { businessId: tenant.businessId, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      return tx.branch.create({
        data: {
          businessId: tenant.businessId,
          name: dto.name,
          code: dto.code,
          city: dto.city ?? null,
          state: dto.state ?? null,
          country: dto.country ?? 'IN',
          address: dto.address ?? null,
          phone: dto.phone ?? null,
          isPrimary: dto.isPrimary ?? false,
        },
      });
    });

    await this.audit.log({
      action: 'branch.created',
      entityType: 'Branch',
      entityId: branch.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      branchId: branch.id,
      actorUserId: user.id,
      metadata: { name: branch.name, code: branch.code },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return branch;
  }

  async update(
    tenant: TenantContext,
    user: AuthUser,
    id: string,
    dto: UpdateBranchDto,
    meta: RequestMeta,
  ) {
    await this.get(tenant, id); // ensures the branch belongs to this business

    const branch = await this.prisma.branch.update({
      where: { id },
      data: {
        name: dto.name,
        city: dto.city,
        state: dto.state,
        address: dto.address,
        phone: dto.phone,
        status: dto.status,
      },
    });

    await this.audit.log({
      action: 'branch.updated',
      entityType: 'Branch',
      entityId: branch.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      branchId: branch.id,
      actorUserId: user.id,
      metadata: { changes: { ...dto } },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return branch;
  }
}
