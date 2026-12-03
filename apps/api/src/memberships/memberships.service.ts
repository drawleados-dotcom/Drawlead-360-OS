import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, TenantContext, RequestMeta } from '../common/types';
import { assertPlanLimit } from '../common/plan-limits';
import { InviteMemberDto } from './memberships.dto';

type Db = Prisma.TransactionClient;

export interface GrantAccessParams {
  email: string;
  firstName?: string;
  lastName?: string;
  /**
   * Optional starting password. When given for a NEW user the login is active
   * immediately (the admin shares the password); otherwise the user is created
   * as INVITED.
   */
  password?: string;
  /** Business-scoped role id, or a role slug resolved within the business. */
  roleId?: string;
  roleSlug?: string;
  branchId?: string | null;
}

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

  /**
   * Finds or creates the user for `email` and gives them a membership in the
   * active business with the given role. Runs inside the caller's transaction
   * so other modules (employee logins, client portal) can reuse it atomically.
   */
  async grantAccess(db: Db, tenant: TenantContext, params: GrantAccessParams) {
    await db.$executeRawUnsafe(
      `SELECT set_config('app.current_account_id', $1, true)`,
      tenant.accountId,
    );
    await db.$executeRawUnsafe(
      `SELECT set_config('app.current_business_id', $1, true)`,
      tenant.businessId,
    );

    const role = await db.role.findFirst({
      where: params.roleId
        ? { id: params.roleId, businessId: tenant.businessId }
        : { slug: params.roleSlug, businessId: tenant.businessId },
      select: { id: true, name: true, slug: true },
    });
    if (!role) {
      throw new BadRequestException('Role does not belong to this business');
    }

    if (params.branchId) {
      const branch = await db.branch.findFirst({
        where: { id: params.branchId, businessId: tenant.businessId },
        select: { id: true },
      });
      if (!branch) {
        throw new BadRequestException('Branch does not belong to this business');
      }
    }

    const email = params.email.toLowerCase();
    let user = await db.user.findUnique({ where: { email } });
    if (!user) {
      const activate = !!params.password;
      user = await db.user.create({
        data: {
          email,
          passwordHash: await bcrypt.hash(
            params.password ?? randomBytes(24).toString('base64url'),
            10,
          ),
          firstName: params.firstName ?? 'Invited',
          lastName: params.lastName ?? 'User',
          status: activate ? 'ACTIVE' : 'INVITED',
        },
      });
    }

    const existing = await db.membership.findFirst({
      where: {
        userId: user.id,
        accountId: tenant.accountId,
        businessId: tenant.businessId,
        branchId: params.branchId ?? null,
      },
      select: { id: true, status: true },
    });
    if (existing && existing.status !== 'REVOKED') {
      throw new ConflictException('User already a member of this scope');
    }

    const active = user.status === 'ACTIVE';
    const data = {
      roleId: role.id,
      status: active ? ('ACTIVE' as const) : ('INVITED' as const),
      acceptedAt: active ? new Date() : null,
    };
    const include = {
      user: { select: { id: true, email: true, firstName: true, lastName: true, status: true } },
      role: { select: { id: true, name: true, slug: true } },
    };

    const membership = existing
      ? // Re-granting a revoked membership reactivates it with the new role.
        await db.membership.update({ where: { id: existing.id }, data, include })
      : await db.membership.create({
          data: {
            ...data,
            userId: user.id,
            accountId: tenant.accountId,
            businessId: tenant.businessId,
            branchId: params.branchId ?? null,
            scope: params.branchId ? 'BRANCH' : 'BUSINESS',
          },
          include,
        });

    return { user, role, membership };
  }

  async invite(
    tenant: TenantContext,
    actor: AuthUser,
    dto: InviteMemberDto,
    meta: RequestMeta,
  ) {
    await assertPlanLimit(this.prisma, tenant.businessId, 'users');
    const { membership } = await this.prisma.$transaction((tx) =>
      this.grantAccess(tx, tenant, dto),
    );

    await this.audit.log({
      action: 'membership.invited',
      entityType: 'Membership',
      entityId: membership.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      branchId: dto.branchId ?? null,
      actorUserId: actor.id,
      metadata: { email: dto.email.toLowerCase(), roleId: dto.roleId },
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
