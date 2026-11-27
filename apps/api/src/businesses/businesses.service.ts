import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProvisioningService } from '../rbac/provisioning.service';
import { AccessService } from '../rbac/access.service';
import { RolesService } from '../rbac/roles.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, TenantContext, RequestMeta } from '../common/types';
import { CreateBusinessDto, UpdateBusinessDto } from './businesses.dto';

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly provisioning: ProvisioningService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly roles: RolesService,
  ) {}

  listForUser(user: AuthUser) {
    return this.access.listAccessibleBusinesses(user);
  }

  async create(user: AuthUser, dto: CreateBusinessDto, meta: RequestMeta) {
    const allowed = await this.access.canManageAccount(
      user,
      dto.accountId,
      'platform.business.manage',
    );
    if (!allowed) {
      throw new ForbiddenException(
        'You cannot create businesses in this account',
      );
    }

    const { business, branch } = await this.prisma.$transaction((tx) =>
      this.provisioning.createBusiness(tx, {
        accountId: dto.accountId,
        ownerUserId: user.id,
        name: dto.name,
        legalName: dto.legalName ?? null,
        industryKey: dto.industryKey ?? null,
        timezone: dto.timezone,
        currency: dto.currency,
        country: dto.country,
        branchName: dto.branchName,
        branchCode: dto.branchCode,
      }),
    );

    await this.audit.log({
      action: 'business.created',
      entityType: 'Business',
      entityId: business.id,
      accountId: dto.accountId,
      businessId: business.id,
      actorUserId: user.id,
      metadata: { name: business.name, primaryBranchId: branch.id },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return business;
  }

  async getCurrent(tenant: TenantContext) {
    const business = await this.prisma.business.findUnique({
      where: { id: tenant.businessId },
      include: {
        account: { select: { id: true, name: true, slug: true } },
        branches: { orderBy: { isPrimary: 'desc' } },
        _count: { select: { branches: true, memberships: true } },
      },
    });
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    return business;
  }

  async updateCurrent(
    tenant: TenantContext,
    user: AuthUser,
    dto: UpdateBusinessDto,
    meta: RequestMeta,
  ) {
    const business = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.business.update({
        where: { id: tenant.businessId },
        data: {
          name: dto.name,
          legalName: dto.legalName,
          industryKey: dto.industryKey,
          timezone: dto.timezone,
          currency: dto.currency,
          country: dto.country,
        },
      });
      // Switching industry can activate a product (e.g. Construction OS):
      // provision any role templates that now apply.
      if (dto.industryKey !== undefined) {
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_business_id', $1, true)`,
          tenant.businessId,
        );
        await this.roles.cloneTemplatesForBusiness(
          tx,
          tenant.accountId,
          tenant.businessId,
          updated.industryKey,
        );
      }
      return updated;
    });

    await this.audit.log({
      action: 'business.updated',
      entityType: 'Business',
      entityId: business.id,
      accountId: tenant.accountId,
      businessId: business.id,
      actorUserId: user.id,
      metadata: { changes: { ...dto } },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return business;
  }
}
