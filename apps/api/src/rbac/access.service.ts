import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { effectiveModules } from '../common/modules';

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves the tenant context for a user acting on a given business, unioning
   * permissions from every membership that applies (account-wide + business +
   * branch). Throws if the user has no access.
   */
  async resolveContext(
    user: AuthUser,
    businessId: string,
    branchId?: string | null,
  ): Promise<TenantContext> {
    const [business, actor] = await Promise.all([
      this.prisma.business.findUnique({
        where: { id: businessId },
        select: {
          id: true,
          accountId: true,
          industryKey: true,
          status: true,
          moduleOverrides: true,
          plan: { select: { departments: true } },
          account: { select: { status: true } },
        },
      }),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { status: true } }),
    ]);
    // Access tokens live for minutes; this makes a platform suspension take effect on the next request.
    if (!actor || actor.status !== 'ACTIVE') {
      throw new UnauthorizedException('This login is not active');
    }
    if (!business) {
      throw new NotFoundException('Business not found');
    }
    if (
      !user.isSuperAdmin &&
      (business.status === 'SUSPENDED' ||
        business.status === 'ARCHIVED' ||
        business.account.status === 'SUSPENDED' ||
        business.account.status === 'CANCELLED')
    ) {
      throw new ForbiddenException('This workspace has been suspended by the platform administrator');
    }

    const memberships = await this.prisma.membership.findMany({
      where: {
        userId: user.id,
        status: 'ACTIVE',
        accountId: business.accountId,
        OR: [{ businessId: null }, { businessId }],
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });

    if (memberships.length === 0 && !user.isSuperAdmin) {
      throw new ForbiddenException('You do not have access to this business');
    }

    // Departments switched off by the plan or the Super Admin grant nothing here.
    const modules = effectiveModules(business.industryKey, business.plan?.departments, business.moduleOverrides);
    const permissions = new Set<string>();
    let allBranches = user.isSuperAdmin;
    const branchIds = new Set<string>();
    for (const m of memberships) {
      for (const rp of m.role.permissions) {
        if (modules.disabledDepartments.has(rp.permission.department)) continue;
        permissions.add(rp.permission.key);
      }
      if (!m.branchId) {
        allBranches = true;
      } else {
        branchIds.add(m.branchId);
      }
    }
    const allowedBranchIds = allBranches ? null : [...branchIds];

    let resolvedBranchId: string | null = null;
    if (branchId) {
      const branch = await this.prisma.branch.findFirst({
        where: { id: branchId, businessId },
        select: { id: true },
      });
      if (!branch) {
        throw new NotFoundException('Branch not found in this business');
      }
      if (allowedBranchIds && !allowedBranchIds.includes(branchId)) {
        throw new ForbiddenException('You do not have access to this branch');
      }
      resolvedBranchId = branchId;
    }

    return {
      accountId: business.accountId,
      businessId,
      branchId: resolvedBranchId,
      permissions,
      allowedBranchIds,
      products: modules.products,
    };
  }

  /** Businesses the user can open (for the business switcher). */
  async listAccessibleBusinesses(user: AuthUser) {
    if (user.isSuperAdmin) {
      return this.prisma.business.findMany({
        orderBy: { name: 'asc' },
        take: 500,
        include: { account: { select: { id: true, name: true } } },
      });
    }

    const memberships = await this.prisma.membership.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      select: { accountId: true, businessId: true },
    });
    const accountWide = [
      ...new Set(memberships.filter((m) => !m.businessId).map((m) => m.accountId)),
    ];
    const businessIds = [
      ...new Set(
        memberships
          .filter((m) => m.businessId)
          .map((m) => m.businessId as string),
      ),
    ];

    return this.prisma.business.findMany({
      where: {
        OR: [{ accountId: { in: accountWide } }, { id: { in: businessIds } }],
      },
      orderBy: { name: 'asc' },
      include: { account: { select: { id: true, name: true } } },
    });
  }

  /** Accounts the user owns or belongs to. */
  async listAccessibleAccounts(user: AuthUser) {
    if (user.isSuperAdmin) {
      return this.prisma.account.findMany({ orderBy: { name: 'asc' }, take: 500 });
    }
    const memberships = await this.prisma.membership.findMany({
      where: { userId: user.id, status: 'ACTIVE' },
      select: { accountId: true },
    });
    const accountIds = [...new Set(memberships.map((m) => m.accountId))];
    return this.prisma.account.findMany({
      where: { id: { in: accountIds } },
      orderBy: { name: 'asc' },
    });
  }

  /** True if the user has an account-wide membership granting a permission. */
  async canManageAccount(
    user: AuthUser,
    accountId: string,
    permissionKey: string,
  ): Promise<boolean> {
    if (user.isSuperAdmin) return true;
    const membership = await this.prisma.membership.findFirst({
      where: {
        userId: user.id,
        accountId,
        businessId: null,
        status: 'ACTIVE',
      },
      include: {
        role: { include: { permissions: { include: { permission: true } } } },
      },
    });
    if (!membership) return false;
    return membership.role.permissions.some(
      (rp) => rp.permission.key === permissionKey,
    );
  }
}
