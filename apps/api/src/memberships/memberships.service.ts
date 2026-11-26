import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, TenantContext, RequestMeta } from '../common/types';
import { InviteMemberDto } from './memberships.dto';

@Injectable()
export class MembershipsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(tenant: TenantContext) {
    return this.prisma.membership.findMany({
      where: { businessId: tenant.businessId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: { id: true, email: true, firstName: true, lastName: true, status: true },
        },
        role: { select: { id: true, name: true, slug: true } },
        branch: { select: { id: true, name: true, code: true } },
      },
    });
  }

  async invite(
    tenant: TenantContext,
    actor: AuthUser,
    dto: InviteMemberDto,
    meta: RequestMeta,
  ) {
    const role = await this.prisma.role.findFirst({
      where: { id: dto.roleId, businessId: tenant.businessId },
      select: { id: true, name: true },
    });
    if (!role) {
      throw new BadRequestException('Role does not belong to this business');
    }

    if (dto.branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: dto.branchId, businessId: tenant.businessId },
        select: { id: true },
      });
      if (!branch) {
        throw new BadRequestException('Branch does not belong to this business');
      }
    }

    const email = dto.email.toLowerCase();

    const membership = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_account_id', $1, true)`,
        tenant.accountId,
      );
      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_business_id', $1, true)`,
        tenant.businessId,
      );

      let user = await tx.user.findUnique({ where: { email } });
      if (!user) {
        const tempPassword = randomBytes(24).toString('base64url');
        user = await tx.user.create({
          data: {
            email,
            passwordHash: await bcrypt.hash(tempPassword, 10),
            firstName: dto.firstName ?? 'Invited',
            lastName: dto.lastName ?? 'User',
            status: 'INVITED',
          },
        });
      }

      const existing = await tx.membership.findFirst({
        where: {
          userId: user.id,
          accountId: tenant.accountId,
          businessId: tenant.businessId,
          branchId: dto.branchId ?? null,
        },
        select: { id: true },
      });
      if (existing) {
        throw new ConflictException('User already a member of this scope');
      }

      return tx.membership.create({
        data: {
          userId: user.id,
          accountId: tenant.accountId,
          businessId: tenant.businessId,
          branchId: dto.branchId ?? null,
          roleId: dto.roleId,
          scope: dto.branchId ? 'BRANCH' : 'BUSINESS',
          status: user.status === 'INVITED' ? 'INVITED' : 'ACTIVE',
          acceptedAt: user.status === 'INVITED' ? null : new Date(),
        },
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
          role: { select: { id: true, name: true, slug: true } },
        },
      });
    });

    await this.audit.log({
      action: 'membership.invited',
      entityType: 'Membership',
      entityId: membership.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      branchId: dto.branchId ?? null,
      actorUserId: actor.id,
      metadata: { email, roleId: dto.roleId },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return membership;
  }

  async revoke(
    tenant: TenantContext,
    actor: AuthUser,
    membershipId: string,
    meta: RequestMeta,
  ) {
    const membership = await this.prisma.membership.findFirst({
      where: { id: membershipId, businessId: tenant.businessId },
    });
    if (!membership) {
      throw new NotFoundException('Membership not found');
    }

    const updated = await this.prisma.membership.update({
      where: { id: membershipId },
      data: { status: 'REVOKED' },
    });

    await this.audit.log({
      action: 'membership.revoked',
      entityType: 'Membership',
      entityId: membershipId,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: actor.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return updated;
  }
}
