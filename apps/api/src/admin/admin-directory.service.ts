import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/types';
import { AccountStatusDto, AdminListQuery, BusinessStatusDto, UserListQuery, UserStatusDto } from './admin.dto';
import {
  ACCOUNT_STATUSES,
  BUSINESS_STATUSES,
  SUBSCRIPTION_STATUSES,
  USER_STATUSES,
  accountType,
  industryLabels,
  industryWhere,
  isEnum,
  paging,
  recentActivity,
} from './admin.helpers';

const insensitive = (term: string) => ({ contains: term, mode: 'insensitive' as const });

/**
 * Platform directories (accounts, businesses, users) with search, filters,
 * paging and platform-level status changes. Every change is audited and
 * validated here; the controller is guarded by SuperAdminGuard. Super Admin
 * logins and the workspaces they own can't be suspended from these screens.
 */
@Injectable()
export class AdminDirectoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Accounts ─────────────────────────────────────────────────────────────────
  async listAccounts(q: AdminListQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.AccountWhereInput = {
      ...(term
        ? {
            OR: [
              { name: insensitive(term) },
              { owner: { email: insensitive(term) } },
              { owner: { firstName: insensitive(term) } },
              { owner: { lastName: insensitive(term) } },
            ],
          }
        : {}),
      ...(isEnum(q.status, ACCOUNT_STATUSES) ? { status: q.status } : {}),
      ...(q.industry ? { businesses: { some: industryWhere(q.industry) } } : {}),
    };
    const [total, rows, label] = await Promise.all([
      this.prisma.account.count({ where }),
      this.prisma.account.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          owner: { select: { id: true, firstName: true, lastName: true, email: true, isSuperAdmin: true } },
          businesses: { take: 1, orderBy: { createdAt: 'asc' }, select: { industryKey: true } },
          _count: { select: { businesses: true, memberships: true } },
        },
      }),
      industryLabels(this.prisma),
    ]);
    return {
      total,
      page,
      pageSize,
      rows: rows.map(({ businesses, owner, ...a }) => ({
        ...a,
        owner: { id: owner.id, firstName: owner.firstName, lastName: owner.lastName, email: owner.email },
        type: accountType(owner),
        industry: label(businesses[0]?.industryKey),
      })),
    };
  }

  async accountDetail(id: string) {
    const account = await this.prisma.account.findUnique({
      where: { id },
      include: {
        owner: {
          select: { id: true, firstName: true, lastName: true, email: true, phone: true, status: true, lastLoginAt: true, isSuperAdmin: true },
        },
        businesses: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            name: true,
            industryKey: true,
            status: true,
            createdAt: true,
            _count: { select: { branches: true, memberships: true } },
          },
        },
        _count: { select: { memberships: true, roles: true } },
      },
    });
    if (!account) throw new NotFoundException('Account not found');
    const [label, activity] = await Promise.all([
      industryLabels(this.prisma),
      recentActivity(this.prisma, { accountId: id }, 10),
    ]);
    const { owner, businesses, ...rest } = account;
    const { isSuperAdmin, ...ownerPublic } = owner;
    return {
      ...rest,
      owner: ownerPublic,
      type: accountType({ email: owner.email, isSuperAdmin }),
      businesses: businesses.map((b) => ({ ...b, industry: label(b.industryKey) })),
      activity,
    };
  }

  async setAccountStatus(actorId: string, id: string, dto: AccountStatusDto, meta: RequestMeta) {
    const account = await this.prisma.account.findUnique({
      where: { id },
      select: { id: true, name: true, status: true, owner: { select: { id: true, isSuperAdmin: true } } },
    });
    if (!account) throw new NotFoundException('Account not found');
    if (dto.status === 'SUSPENDED' && (account.owner.id === actorId || account.owner.isSuperAdmin)) {
      throw new BadRequestException("Platform admin workspaces can't be suspended.");
    }
    if (account.status === dto.status) return { id, status: dto.status };
    await this.prisma.account.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log({
      action: dto.status === 'SUSPENDED' ? 'platform.account.suspended' : 'platform.account.activated',
      entityType: 'Account',
      entityId: id,
      accountId: id,
      actorUserId: actorId,
      metadata: { name: account.name, from: account.status, to: dto.status, reason: dto.reason ?? null },
      ...meta,
    });
    return { id, status: dto.status };
  }

  // ── Businesses ───────────────────────────────────────────────────────────────
  async listBusinesses(q: AdminListQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.BusinessWhereInput = {
      ...(term
        ? {
            OR: [
              { name: insensitive(term) },
              { account: { name: insensitive(term) } },
              { account: { owner: { email: insensitive(term) } } },
            ],
          }
        : {}),
      ...(isEnum(q.status, BUSINESS_STATUSES) ? { status: q.status } : {}),
      ...(q.industry ? industryWhere(q.industry) : {}),
      ...(q.plan ? (q.plan === 'none' ? { planId: null } : { plan: { key: q.plan } }) : {}),
      ...(isEnum(q.subscription, SUBSCRIPTION_STATUSES) ? { subscriptionStatus: q.subscription } : {}),
    };
    const [total, rows, label] = await Promise.all([
      this.prisma.business.count({ where }),
      this.prisma.business.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        select: {
          id: true,
          name: true,
          industryKey: true,
          status: true,
          createdAt: true,
          subscriptionStatus: true,
          billingCycle: true,
          trialEndsAt: true,
          renewsAt: true,
          plan: { select: { id: true, key: true, name: true, priceMonthly: true, priceYearly: true, currency: true } },
          account: {
            select: { id: true, name: true, status: true, workspaceUrl: true, owner: { select: { firstName: true, lastName: true, email: true } } },
          },
          _count: { select: { branches: true, memberships: true } },
        },
      }),
      industryLabels(this.prisma),
    ]);
    return {
      total,
      page,
      pageSize,
      rows: rows.map((b) => ({
        ...b,
        plan: b.plan ? { ...b.plan, priceMonthly: Number(b.plan.priceMonthly), priceYearly: Number(b.plan.priceYearly) } : null,
        industry: label(b.industryKey),
      })),
    };
  }

  async businessDetail(id: string) {
    const business = await this.prisma.business.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        legalName: true,
        industryKey: true,
        status: true,
        timezone: true,
        currency: true,
        country: true,
        osConfigVersion: true,
        createdAt: true,
        subscriptionStatus: true,
        billingCycle: true,
        trialEndsAt: true,
        renewsAt: true,
        planId: true,
        account: {
          select: { id: true, name: true, status: true, workspaceUrl: true, owner: { select: { firstName: true, lastName: true, email: true, phone: true } } },
        },
        branches: { orderBy: { createdAt: 'asc' }, select: { id: true, name: true, code: true, city: true, status: true, isPrimary: true } },
        _count: { select: { memberships: true, customers: true, leads: true, projects: true, employees: true } },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    const [label, os, activity] = await Promise.all([
      industryLabels(this.prisma),
      business.industryKey
        ? this.prisma.osConfiguration.findUnique({
            where: { industryKey: business.industryKey },
            select: { name: true, publishedVersion: true, isEnabled: true },
          })
        : null,
      recentActivity(this.prisma, { businessId: id }, 10),
    ]);
    return {
      ...business,
      industry: label(business.industryKey),
      os: os ? { ...os, pinnedVersion: business.osConfigVersion ?? os.publishedVersion } : null,
      activity,
    };
  }

  async setBusinessStatus(actorId: string, id: string, dto: BusinessStatusDto, meta: RequestMeta) {
    const business = await this.prisma.business.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        status: true,
        accountId: true,
        account: { select: { owner: { select: { id: true, isSuperAdmin: true } } } },
      },
    });
    if (!business) throw new NotFoundException('Business not found');
    const owner = business.account.owner;
    if (dto.status !== 'ACTIVE' && (owner.id === actorId || owner.isSuperAdmin)) {
      throw new BadRequestException("Platform admin businesses can't be suspended or archived.");
    }
    if (business.status === dto.status) return { id, status: dto.status };
    await this.prisma.business.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log({
      action: `platform.business.${dto.status === 'ACTIVE' ? 'activated' : dto.status.toLowerCase()}`,
      entityType: 'Business',
      entityId: id,
      accountId: business.accountId,
      businessId: id,
      actorUserId: actorId,
      metadata: { name: business.name, from: business.status, to: dto.status, reason: dto.reason ?? null },
      ...meta,
    });
    return { id, status: dto.status };
  }

  // ── Users ────────────────────────────────────────────────────────────────────
  async listUsers(q: UserListQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.UserWhereInput = {
      ...(term
        ? {
            OR: [
              { email: insensitive(term) },
              { firstName: insensitive(term) },
              { lastName: insensitive(term) },
              { phone: { contains: term } },
            ],
          }
        : {}),
      // Platform Super Admin logins are never listed here (BOSS Events shows customers only).
      isSuperAdmin: false,
      ...(isEnum(q.status, USER_STATUSES) ? { status: q.status } : {}),
      ...(q.noEvent && { eventRegistrations: { none: {} } }),
      ...(q.createdBefore && { createdAt: { lt: new Date(q.createdBefore) } }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        // Never select passwordHash or tokens.
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          signupSeconds: true,
          status: true,
          isSuperAdmin: true,
          lastLoginAt: true,
          createdAt: true,
          ownedAccounts: { select: { name: true } },
          memberships: {
            where: { status: 'ACTIVE' },
            orderBy: { createdAt: 'asc' },
            take: 3,
            select: {
              role: { select: { name: true } },
              account: { select: { name: true } },
              business: { select: { name: true } },
            },
          },
          _count: { select: { memberships: true } },
        },
      }),
    ]);
    return { total, page, pageSize, rows };
  }

  async setUserStatus(actorId: string, id: string, dto: UserStatusDto, meta: RequestMeta) {
    if (id === actorId) throw new BadRequestException("You can't change your own login's status.");
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, status: true, isSuperAdmin: true },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.isSuperAdmin) throw new BadRequestException("Super Admin logins can't be deactivated here.");
    if (user.status === dto.status) return { id, status: dto.status };
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: { status: dto.status } });
      // Sign the user out everywhere; tenant routes also re-check status on every request.
      if (dto.status !== 'ACTIVE') {
        await tx.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      }
    });
    await this.audit.log({
      action: dto.status === 'ACTIVE' ? 'platform.user.activated' : 'platform.user.deactivated',
      entityType: 'User',
      entityId: id,
      actorUserId: actorId,
      metadata: { email: user.email, from: user.status, to: dto.status, reason: dto.reason ?? null },
      ...meta,
    });
    return { id, status: dto.status };
  }
}
