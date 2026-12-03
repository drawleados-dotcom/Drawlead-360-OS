import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/types';
import { CORE_DEPARTMENTS, DEPARTMENT_LABELS, defaultDepartments, effectiveModules, parseOverrides } from '../common/modules';
import { PRODUCTS, productsForIndustry, roleAppliesToIndustry } from '../common/products';
import { PLATFORM_ROLES, capabilitiesOf } from './platform-access';
import { slugify } from './admin.helpers';
import {
  CreateRoleTemplateDto,
  CreateStaffDto,
  ModuleOverridesDto,
  PlanDto,
  RoleTemplateDto,
  SubscriptionDto,
  UpdateStaffDto,
} from './admin-portal.dto';

const DAY = 86_400_000;
const TEMPLATE: Prisma.RoleWhereInput = { isSystem: true, accountId: null, businessId: null };

/**
 * Super Admin portal: plans & subscriptions, per-business modules, customer
 * role templates, platform staff and the business board. Guarded by
 * SuperAdminGuard (with per-route platform capabilities); every change is audited.
 */
@Injectable()
export class AdminPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Who am I ───────────────────────────────────────────────────────────────
  async me(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { platformRole: true } });
    const role = PLATFORM_ROLES.find((r) => r.key === u.platformRole)!;
    return { role: role.key, roleName: role.name, can: capabilitiesOf(role.key), roles: PLATFORM_ROLES };
  }

  // ── Board ──────────────────────────────────────────────────────────────────
  async board() {
    const now = Date.now();
    const [businesses, members, categories, plans] = await Promise.all([
      this.prisma.business.findMany({
        take: 50_000,
        select: {
          id: true,
          name: true,
          industryKey: true,
          status: true,
          subscriptionStatus: true,
          billingCycle: true,
          trialEndsAt: true,
          renewsAt: true,
          createdAt: true,
          planId: true,
          account: { select: { owner: { select: { isSuperAdmin: true } } } },
        },
      }),
      this.prisma.membership.groupBy({ by: ['businessId'], where: { status: 'ACTIVE', businessId: { not: null } }, _count: true }),
      this.prisma.industry.findMany({ select: { key: true, category: true } }),
      this.prisma.plan.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    const real = businesses.filter((b) => !b.account.owner.isSuperAdmin);
    const teamOf = new Map(members.map((m) => [m.businessId, m._count]));
    const catName = new Map(categories.map((i) => [i.key.split('.')[0], i.category]));
    const planOf = new Map(plans.map((p) => [p.id, p]));

    type Cat = { slug: string; name: string; businesses: number; active: number; trial: number; paying: number; suspended: number; users: number; new30: number };
    const cats = new Map<string, Cat>();
    const byStatus: Record<string, number> = {};
    const byPlan = new Map<string, { key: string; name: string; businesses: number; mrr: number; currency: string }>();
    const mrr: Record<string, number> = {};
    const productCounts: Record<string, number> = {};
    const trialsEnding: { id: string; name: string; trialEndsAt: string; industry: string | null }[] = [];
    const renewals: { id: string; name: string; renewsAt: string; plan: string | null }[] = [];

    for (const b of real) {
      const slug = b.industryKey?.split('.')[0] ?? 'none';
      const c = cats.get(slug) ?? {
        slug,
        name: slug === 'none' ? 'No industry yet' : (catName.get(slug) ?? slug),
        businesses: 0, active: 0, trial: 0, paying: 0, suspended: 0, users: 0, new30: 0,
      };
      c.businesses += 1;
      if (b.status === 'ACTIVE' || b.status === 'ONBOARDING') c.active += 1;
      if (b.status === 'SUSPENDED' || b.status === 'ARCHIVED') c.suspended += 1;
      if (b.subscriptionStatus === 'TRIAL') c.trial += 1;
      if (b.subscriptionStatus === 'ACTIVE' && b.planId) c.paying += 1;
      if (now - b.createdAt.getTime() <= 30 * DAY) c.new30 += 1;
      c.users += teamOf.get(b.id) ?? 0;
      cats.set(slug, c);

      byStatus[b.subscriptionStatus] = (byStatus[b.subscriptionStatus] ?? 0) + 1;
      const plan = b.planId ? planOf.get(b.planId) : undefined;
      const key = plan?.key ?? 'none';
      const row = byPlan.get(key) ?? { key, name: plan?.name ?? 'No plan', businesses: 0, mrr: 0, currency: plan?.currency ?? 'INR' };
      row.businesses += 1;
      if (plan && (b.subscriptionStatus === 'ACTIVE' || b.subscriptionStatus === 'PAST_DUE')) {
        const monthly = b.billingCycle === 'YEARLY' ? Number(plan.priceYearly) / 12 : Number(plan.priceMonthly);
        row.mrr += monthly;
        mrr[plan.currency] = (mrr[plan.currency] ?? 0) + monthly;
      }
      byPlan.set(key, row);

      const modules = effectiveModules(b.industryKey, plan?.departments, null);
      for (const p of modules.products) productCounts[p] = (productCounts[p] ?? 0) + 1;

      if (b.subscriptionStatus === 'TRIAL' && b.trialEndsAt && b.trialEndsAt.getTime() - now <= 7 * DAY) {
        trialsEnding.push({ id: b.id, name: b.name, trialEndsAt: b.trialEndsAt.toISOString(), industry: b.industryKey });
      }
      if (b.renewsAt && b.renewsAt.getTime() - now <= 14 * DAY && b.subscriptionStatus !== 'CANCELLED') {
        renewals.push({ id: b.id, name: b.name, renewsAt: b.renewsAt.toISOString(), plan: plan?.name ?? null });
      }
    }

    const round = (n: number) => Math.round(n * 100) / 100;
    return {
      totals: {
        businesses: real.length,
        categories: [...cats.keys()].filter((k) => k !== 'none').length,
        paying: real.filter((b) => b.subscriptionStatus === 'ACTIVE' && b.planId).length,
        trial: byStatus.TRIAL ?? 0,
        pastDue: byStatus.PAST_DUE ?? 0,
        mrr: Object.fromEntries(Object.entries(mrr).map(([k, v]) => [k, round(v)])),
      },
      categories: [...cats.values()].sort((a, b) => b.businesses - a.businesses || a.name.localeCompare(b.name)),
      subscriptionsByStatus: byStatus,
      plans: [...byPlan.values()].map((p) => ({ ...p, mrr: round(p.mrr) })).sort((a, b) => b.businesses - a.businesses),
      products: Object.entries(productCounts).map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count),
      trialsEnding: trialsEnding.sort((a, b) => a.trialEndsAt.localeCompare(b.trialEndsAt)).slice(0, 10),
      renewals: renewals.sort((a, b) => a.renewsAt.localeCompare(b.renewsAt)).slice(0, 10),
    };
  }

  // ── Plans ──────────────────────────────────────────────────────────────────
  async listPlans() {
    const plans = await this.prisma.plan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { businesses: true } } },
    });
    return plans.map((p) => ({ ...p, priceMonthly: Number(p.priceMonthly), priceYearly: Number(p.priceYearly) }));
  }

  async createPlan(actorId: string, dto: PlanDto, meta: RequestMeta) {
    if (await this.prisma.plan.findUnique({ where: { key: dto.key } })) throw new ConflictException('A plan with this key already exists');
    const plan = await this.prisma.plan.create({ data: this.planData(dto) });
    await this.log(actorId, 'platform.plan.created', 'Plan', plan.id, { key: plan.key, name: plan.name }, meta);
    return plan;
  }

  async updatePlan(actorId: string, id: string, dto: PlanDto, meta: RequestMeta) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Plan not found');
    if (dto.key !== existing.key && (await this.prisma.plan.findUnique({ where: { key: dto.key } }))) {
      throw new ConflictException('A plan with this key already exists');
    }
    const plan = await this.prisma.plan.update({ where: { id }, data: this.planData(dto) });
    await this.log(actorId, 'platform.plan.updated', 'Plan', id, { key: plan.key, name: plan.name }, meta);
    return plan;
  }

  async deletePlan(actorId: string, id: string, meta: RequestMeta) {
    const plan = await this.prisma.plan.findUnique({ where: { id }, include: { _count: { select: { businesses: true } } } });
    if (!plan) throw new NotFoundException('Plan not found');
    if (plan._count.businesses > 0) {
      throw new BadRequestException(`${plan._count.businesses} business(es) are on this plan. Move them or switch the plan off instead.`);
    }
    await this.prisma.plan.delete({ where: { id } });
    await this.log(actorId, 'platform.plan.deleted', 'Plan', id, { key: plan.key, name: plan.name }, meta);
  }

  private planData(dto: PlanDto) {
    return {
      key: dto.key,
      name: dto.name,
      description: dto.description ?? null,
      priceMonthly: dto.priceMonthly,
      priceYearly: dto.priceYearly,
      currency: dto.currency ?? 'INR',
      trialDays: dto.trialDays,
      maxUsers: dto.maxUsers ?? null,
      maxBranches: dto.maxBranches ?? null,
      departments: CORE_DEPARTMENTS.filter((d) => dto.departments.includes(d)),
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
    };
  }

  // ── Subscriptions ──────────────────────────────────────────────────────────
  async setSubscription(actorId: string, businessId: string, dto: SubscriptionDto, meta: RequestMeta) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true, name: true, accountId: true, planId: true, subscriptionStatus: true },
    });
    if (!business) throw new NotFoundException('Business not found');
    const plan = dto.planId ? await this.prisma.plan.findUnique({ where: { id: dto.planId } }) : null;
    if (dto.planId && !plan) throw new BadRequestException('Plan not found');
    // Starting a trial on a plan with no end date: use the plan's trial length.
    let trialEndsAt = dto.trialEndsAt ? new Date(dto.trialEndsAt) : null;
    if (dto.subscriptionStatus === 'TRIAL' && !trialEndsAt && plan?.trialDays) {
      trialEndsAt = new Date(Date.now() + plan.trialDays * DAY);
    }
    const updated = await this.prisma.business.update({
      where: { id: businessId },
      data: {
        planId: plan?.id ?? null,
        subscriptionStatus: dto.subscriptionStatus,
        billingCycle: dto.billingCycle,
        trialEndsAt,
        renewsAt: dto.renewsAt ? new Date(dto.renewsAt) : null,
      },
      select: { id: true, planId: true, subscriptionStatus: true, billingCycle: true, trialEndsAt: true, renewsAt: true },
    });
    await this.audit.log({
      action: 'platform.subscription.updated',
      entityType: 'Business',
      entityId: businessId,
      accountId: business.accountId,
      businessId,
      actorUserId: actorId,
      metadata: { name: business.name, plan: plan?.name ?? null, status: dto.subscriptionStatus, from: business.subscriptionStatus },
      ...meta,
    });
    return updated;
  }

  // ── Modules ────────────────────────────────────────────────────────────────
  async moduleCatalog() {
    const businesses = await this.prisma.business.findMany({
      take: 50_000,
      select: { industryKey: true, moduleOverrides: true, plan: { select: { departments: true } } },
    });
    const dept: Record<string, { on: number; overridden: number }> = {};
    const prod: Record<string, { on: number; overridden: number; byIndustry: number }> = {};
    for (const d of CORE_DEPARTMENTS) dept[d] = { on: 0, overridden: 0 };
    for (const p of PRODUCTS) prod[p.key] = { on: 0, overridden: 0, byIndustry: 0 };
    for (const b of businesses) {
      const m = effectiveModules(b.industryKey, b.plan?.departments, b.moduleOverrides);
      const o = parseOverrides(b.moduleOverrides);
      for (const d of m.departments) dept[d].on += 1;
      for (const d of Object.keys(o.departments)) dept[d].overridden += 1;
      for (const p of m.products) if (prod[p]) prod[p].on += 1;
      for (const p of Object.keys(o.products)) prod[p].overridden += 1;
      for (const p of productsForIndustry(b.industryKey)) prod[p].byIndustry += 1;
    }
    return {
      businesses: businesses.length,
      departments: CORE_DEPARTMENTS.map((key) => ({ key, name: DEPARTMENT_LABELS[key], ...dept[key] })),
      products: PRODUCTS.map((p) => ({ key: p.key, categories: p.categories, industryKeys: p.keys.length, ...prod[p.key] })),
    };
  }

  async businessModules(businessId: string) {
    const b = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { id: true, name: true, industryKey: true, moduleOverrides: true, plan: { select: { name: true, departments: true } } },
    });
    if (!b) throw new NotFoundException('Business not found');
    const effective = effectiveModules(b.industryKey, b.plan?.departments, b.moduleOverrides);
    return {
      id: b.id,
      name: b.name,
      industryKey: b.industryKey,
      plan: b.plan ? { name: b.plan.name } : null,
      defaults: { departments: [...defaultDepartments(b.plan?.departments)], products: productsForIndustry(b.industryKey) },
      overrides: parseOverrides(b.moduleOverrides),
      effective: { departments: effective.departments, products: effective.products },
    };
  }

  async setBusinessModules(actorId: string, businessId: string, dto: ModuleOverridesDto, meta: RequestMeta) {
    const b = await this.prisma.business.findUnique({ where: { id: businessId }, select: { id: true, name: true, accountId: true } });
    if (!b) throw new NotFoundException('Business not found');
    const overrides = parseOverrides(dto);
    const empty = !Object.keys(overrides.departments).length && !Object.keys(overrides.products).length;
    await this.prisma.business.update({
      where: { id: businessId },
      data: { moduleOverrides: empty ? Prisma.DbNull : (overrides as unknown as Prisma.InputJsonValue) },
    });
    await this.audit.log({
      action: 'platform.modules.updated',
      entityType: 'Business',
      entityId: businessId,
      accountId: b.accountId,
      businessId,
      actorUserId: actorId,
      metadata: { name: b.name, ...overrides } as unknown as Prisma.InputJsonValue,
      ...meta,
    });
    return this.businessModules(businessId);
  }

  // ── Customer role templates ────────────────────────────────────────────────
  async listRoleTemplates() {
    const [templates, copies] = await Promise.all([
      this.prisma.role.findMany({
        where: TEMPLATE,
        orderBy: { name: 'asc' },
        select: { id: true, slug: true, name: true, description: true, permissionsEditedAt: true, _count: { select: { permissions: true } } },
      }),
      this.prisma.role.groupBy({ by: ['slug'], where: { isSystem: true, NOT: { accountId: null } }, _count: true }),
    ]);
    const copiesOf = new Map(copies.map((c) => [c.slug, c._count]));
    const productOnly = new Map<string, string[]>();
    for (const p of PRODUCTS) for (const r of p.roles) productOnly.set(r, [...(productOnly.get(r) ?? []), p.key]);
    return templates.map((t) => ({
      ...t,
      permissions: t._count.permissions,
      businesses: copiesOf.get(t.slug) ?? 0,
      products: productOnly.get(t.slug) ?? [],
    }));
  }

  async roleTemplate(id: string) {
    const [role, catalog] = await Promise.all([
      this.prisma.role.findFirst({
        where: { id, ...TEMPLATE },
        select: { id: true, slug: true, name: true, description: true, permissionsEditedAt: true, permissions: { select: { permission: { select: { key: true } } } } },
      }),
      this.prisma.permission.findMany({ orderBy: [{ department: 'asc' }, { key: 'asc' }], select: { key: true, department: true, description: true } }),
    ]);
    if (!role) throw new NotFoundException('Role template not found');
    return { ...role, permissions: role.permissions.map((p) => p.permission.key), catalog };
  }

  async createRoleTemplate(actorId: string, dto: CreateRoleTemplateDto, meta: RequestMeta) {
    const slug = slugify(dto.name);
    if (await this.prisma.role.findFirst({ where: { ...TEMPLATE, slug } })) throw new ConflictException('A role template with this name already exists');
    const ids = await this.permissionIds(dto.permissionKeys);
    const role = await this.prisma.role.create({
      data: {
        name: dto.name,
        slug,
        description: dto.description ?? null,
        isSystem: true,
        permissionsEditedAt: new Date(),
        permissions: { create: ids.map((permissionId) => ({ permissionId })) },
      },
    });
    await this.log(actorId, 'platform.role_template.created', 'Role', role.id, { name: role.name, permissions: ids.length }, meta);
    return role;
  }

  async updateRoleTemplate(actorId: string, id: string, dto: RoleTemplateDto, meta: RequestMeta) {
    const role = await this.prisma.role.findFirst({ where: { id, ...TEMPLATE }, select: { id: true, name: true } });
    if (!role) throw new NotFoundException('Role template not found');
    const ids = await this.permissionIds(dto.permissionKeys);
    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      this.prisma.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: id, permissionId })), skipDuplicates: true }),
      this.prisma.role.update({
        where: { id },
        data: {
          ...(dto.name ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description || null } : {}),
          permissionsEditedAt: new Date(),
        },
      }),
    ]);
    await this.log(actorId, 'platform.role_template.updated', 'Role', id, { name: dto.name ?? role.name, permissions: ids.length }, meta);
    return this.roleTemplate(id);
  }

  /**
   * Pushes a template to every business: adds the role where it is missing
   * (and applies to the industry) and resets existing copies' permissions.
   */
  async applyRoleTemplate(actorId: string, id: string, meta: RequestMeta) {
    const tpl = await this.prisma.role.findFirst({ where: { id, ...TEMPLATE }, include: { permissions: true } });
    if (!tpl) throw new NotFoundException('Role template not found');
    const permissionIds = tpl.permissions.map((p) => p.permissionId);
    const [businesses, copies] = await Promise.all([
      this.prisma.business.findMany({ select: { id: true, accountId: true, industryKey: true } }),
      this.prisma.role.findMany({ where: { slug: tpl.slug, isSystem: true, NOT: { accountId: null } }, select: { id: true, businessId: true } }),
    ]);
    const has = new Set(copies.map((c) => c.businessId));
    let added = 0;
    for (const b of businesses) {
      if (has.has(b.id) || !roleAppliesToIndustry(tpl.slug, b.industryKey)) continue;
      await this.prisma.role.create({
        data: {
          name: tpl.name,
          slug: tpl.slug,
          description: tpl.description,
          isSystem: true,
          accountId: b.accountId,
          businessId: b.id,
          permissions: { create: permissionIds.map((permissionId) => ({ permissionId })) },
        },
      });
      added += 1;
    }
    for (const c of copies) {
      await this.prisma.$transaction([
        this.prisma.rolePermission.deleteMany({ where: { roleId: c.id } }),
        this.prisma.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId: c.id, permissionId })), skipDuplicates: true }),
        this.prisma.role.update({ where: { id: c.id }, data: { name: tpl.name, description: tpl.description } }),
      ]);
    }
    await this.log(actorId, 'platform.role_template.applied', 'Role', id, { name: tpl.name, added, updated: copies.length }, meta);
    return { added, updated: copies.length };
  }

  private async permissionIds(keys: string[]) {
    const unique = [...new Set(keys)];
    const rows = await this.prisma.permission.findMany({ where: { key: { in: unique } }, select: { id: true, key: true } });
    if (rows.length !== unique.length) {
      const known = new Set(rows.map((r) => r.key));
      throw new BadRequestException(`Unknown permission: ${unique.find((k) => !known.has(k))}`);
    }
    return rows.map((r) => r.id);
  }

  // ── Platform staff ─────────────────────────────────────────────────────────
  listStaff() {
    return this.prisma.user.findMany({
      where: { isSuperAdmin: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true, email: true, firstName: true, lastName: true, platformRole: true, status: true, lastLoginAt: true, createdAt: true },
    });
  }

  async createStaff(actorId: string, dto: CreateStaffDto, meta: RequestMeta) {
    const email = dto.email.trim().toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) {
      throw new ConflictException('This email already has a Drawlead login. Use a separate email for platform staff.');
    }
    const user = await this.prisma.user.create({
      data: {
        email,
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        passwordHash: await bcrypt.hash(dto.password, 10),
        isSuperAdmin: true,
        platformRole: dto.role,
        signupReview: 'APPROVED',
      },
      select: { id: true, email: true, firstName: true, lastName: true, platformRole: true, status: true, lastLoginAt: true, createdAt: true },
    });
    await this.log(actorId, 'platform.staff.created', 'User', user.id, { email, role: dto.role }, meta);
    return user;
  }

  async updateStaff(actorId: string, id: string, dto: UpdateStaffDto, meta: RequestMeta) {
    if (id === actorId) throw new BadRequestException("You can't change your own Super Admin role or status.");
    const user = await this.prisma.user.findFirst({ where: { id, isSuperAdmin: true }, select: { id: true, email: true, platformRole: true, status: true } });
    if (!user) throw new NotFoundException('Staff member not found');
    const losesOwner = user.platformRole === 'OWNER' && user.status === 'ACTIVE' && ((dto.role && dto.role !== 'OWNER') || dto.status === 'SUSPENDED');
    if (losesOwner) {
      const owners = await this.prisma.user.count({ where: { isSuperAdmin: true, platformRole: 'OWNER', status: 'ACTIVE' } });
      if (owners <= 1) throw new BadRequestException('Keep at least one active Owner.');
    }
    const updated = await this.prisma.user.update({
      where: { id },
      data: { ...(dto.role ? { platformRole: dto.role } : {}), ...(dto.status ? { status: dto.status } : {}) },
      select: { id: true, email: true, firstName: true, lastName: true, platformRole: true, status: true, lastLoginAt: true, createdAt: true },
    });
    if (dto.status === 'SUSPENDED') {
      await this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
    await this.log(actorId, 'platform.staff.updated', 'User', id, { email: user.email, from: { role: user.platformRole, status: user.status }, to: dto } as unknown as Prisma.InputJsonValue, meta);
    return updated;
  }

  private log(actorId: string, action: string, entityType: string, entityId: string, metadata: Prisma.InputJsonValue, meta: RequestMeta) {
    return this.audit.log({ action, entityType, entityId, actorUserId: actorId, metadata, ...meta });
  }
}
