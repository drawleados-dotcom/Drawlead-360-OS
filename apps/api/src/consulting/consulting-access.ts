import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { OsModuleKind, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { osCategoryOf } from './os-categories';
import { RecordSchema } from './os-schema';
import { canSee, parseSnapshot, toWorkspaceOp, WorkspaceOp } from './os-runtime';

export interface Workspace {
  industryKey: string;
  name: string;
  subcategory: string;
  /** 0 = the Super Admin has not published this sub-category yet. */
  version: number;
  publishedAt: Date | null;
  /** Every published operation (for the organisation's settings page). */
  all: WorkspaceOp[];
  /** What this user may open: visible, not hidden by the organisation, allowed for their role and permissions. */
  ops: WorkspaceOp[];
  /** Operation keys the organisation switched off. */
  hidden: string[];
  roleSlugs: string[];
}

export type RecordsOp = WorkspaceOp & { schema: RecordSchema };

const WS = Symbol('consulting-workspace');

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Resolves what a Consulting OS workspace contains for the current user and
 * enforces it on every API call: an operation that is not published for the
 * business's sub-category, hidden by the organisation, or not open to the
 * user's role answers 403 even if the URL is called directly.
 */
@Injectable()
export class ConsultingAccess {
  constructor(private readonly prisma: PrismaService) {}

  can(tenant: TenantContext, user: AuthUser, perm: string): boolean {
    return user.isSuperAdmin || tenant.permissions.has(perm);
  }

  need(tenant: TenantContext, user: AuthUser, perm: string) {
    if (!this.can(tenant, user, perm)) throw new ForbiddenException('You do not have permission to do this');
  }

  /** Sees every record / meeting / project, not only their own. */
  seesAll(tenant: TenantContext, user: AuthUser): boolean {
    return this.can(tenant, user, 'consult.data.all');
  }

  async workspace(tenant: TenantContext, user: AuthUser): Promise<Workspace> {
    const memo = tenant as unknown as Record<symbol, Promise<Workspace> | undefined>;
    if (!memo[WS]) memo[WS] = this.resolve(tenant, user);
    return memo[WS]!;
  }

  /** Drops the per-request cache (after the organisation's settings change). */
  forget(tenant: TenantContext) {
    delete (tenant as unknown as Record<symbol, unknown>)[WS];
  }

  private async resolve(tenant: TenantContext, user: AuthUser): Promise<Workspace> {
    const biz = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { industryKey: true, settings: true, osConfigVersion: true } });
    const industryKey = biz?.industryKey ?? '';
    const [industry, cfg, memberships] = await Promise.all([
      this.prisma.industry.findUnique({ where: { key: industryKey }, select: { subIndustry: true } }),
      this.prisma.osConfiguration.findUnique({ where: { industryKey }, select: { id: true, publishedVersion: true, publishedAt: true, isEnabled: true } }),
      this.prisma.membership.findMany({
        where: { userId: user.id, status: 'ACTIVE', accountId: tenant.accountId, OR: [{ businessId: null }, { businessId: tenant.businessId }] },
        select: { role: { select: { slug: true } } },
      }),
    ]);
    // Each business runs the version it is pinned to; a new publish never moves it
    // (the Super Admin upgrades businesses explicitly). Unpinned businesses pin now.
    let pinned = biz?.osConfigVersion ?? null;
    if (cfg?.publishedVersion && (pinned === null || pinned > cfg.publishedVersion)) {
      pinned = cfg.publishedVersion;
      await this.prisma.business.update({ where: { id: tenant.businessId }, data: { osConfigVersion: pinned } });
    }
    const version = cfg?.publishedVersion && cfg.isEnabled && pinned
      ? await this.prisma.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: pinned } } })
      : null;
    const consulting = isPlainObject(biz?.settings) && isPlainObject(biz!.settings.consulting) ? (biz!.settings.consulting as Record<string, unknown>) : {};
    const hidden = Array.isArray(consulting.hidden) ? consulting.hidden.filter((k): k is string => typeof k === 'string') : [];
    const roleSlugs = [...new Set(memberships.map((m) => m.role.slug))];
    const all = version ? parseSnapshot(version.items).map(toWorkspaceOp) : [];
    const ctx = { roleSlugs, hidden, has: (p: string) => this.can(tenant, user, p), superAdmin: user.isSuperAdmin };
    return {
      industryKey,
      name: version?.name ?? osCategoryOf(industryKey)?.productName(industryKey) ?? 'Workspace',
      subcategory: industry?.subIndustry ?? osCategoryOf(industryKey)?.name ?? '',
      version: version?.version ?? 0,
      publishedAt: version?.publishedAt ?? null,
      all,
      ops: all.filter((op) => canSee(op, ctx)),
      hidden,
      roleSlugs,
    };
  }

  /** The user's operation of this kind (or key), or 403. */
  async op(tenant: TenantContext, user: AuthUser, kindOrKey: OsModuleKind | string): Promise<WorkspaceOp> {
    const ws = await this.workspace(tenant, user);
    const op = ws.ops.find((o) => o.kind === kindOrKey || o.key === kindOrKey);
    if (!op) throw new ForbiddenException('This operation is not enabled for your workspace or your role');
    return op;
  }

  /**
   * Client pages and the client API: open when the workspace has a Clients
   * operation, or any operation whose records link to a client (Legal &
   * Accounting and Finance register clients from their engagement or
   * application forms instead of a separate Clients page).
   */
  async clientsOp(tenant: TenantContext, user: AuthUser): Promise<void> {
    const ws = await this.workspace(tenant, user);
    if (ws.ops.some((o) => o.kind === 'CLIENTS' || (o.kind === 'RECORDS' && o.schema && o.schema.client !== 'none'))) return;
    throw new ForbiddenException('This operation is not enabled for your workspace or your role');
  }

  async hasOp(tenant: TenantContext, user: AuthUser, kind: OsModuleKind): Promise<boolean> {
    return (await this.workspace(tenant, user)).ops.some((o) => o.kind === kind);
  }

  async recordsOp(tenant: TenantContext, user: AuthUser, key: string): Promise<RecordsOp> {
    const op = await this.op(tenant, user, key);
    if (op.kind !== 'RECORDS' || !op.schema) throw new ForbiddenException('This operation is not enabled for your workspace or your role');
    return op as RecordsOp;
  }

  /** The record operations this user can open (for dashboards, calendars, client pages, reports). */
  async recordOps(tenant: TenantContext, user: AuthUser): Promise<RecordsOp[]> {
    return (await this.workspace(tenant, user)).ops.filter((o): o is RecordsOp => o.kind === 'RECORDS' && !!o.schema);
  }

  /** Records a user may see: their own (owner or creator) unless they see everything. */
  recordScope(tenant: TenantContext, user: AuthUser): Prisma.CsRecordWhereInput {
    return this.seesAll(tenant, user) ? {} : { OR: [{ ownerUserId: user.id }, { createdById: user.id }] };
  }

  meetingScope(tenant: TenantContext, user: AuthUser): Prisma.CsMeetingWhereInput {
    return this.seesAll(tenant, user) ? {} : { OR: [{ consultantUserId: user.id }, { createdById: user.id }] };
  }

  /** Projects a user may see: all, or the ones they lead, are on the team of, or have tasks in. */
  projectScope(tenant: TenantContext, user: AuthUser): Prisma.ProjectWhereInput {
    if (this.seesAll(tenant, user)) return {};
    return {
      OR: [
        { managerUserId: user.id },
        { tasks: { some: { assigneeUserId: user.id } } },
        { customFields: { path: ['team'], array_contains: [user.id] } },
      ],
    };
  }

  /** Document access: ALL_STAFF, RESTRICTED to roles, or PRIVATE (uploader + people who see everything). */
  async documentScope(tenant: TenantContext, user: AuthUser): Promise<Prisma.CsDocumentWhereInput> {
    if (this.seesAll(tenant, user)) return {};
    const { roleSlugs } = await this.workspace(tenant, user);
    return {
      OR: [
        { access: 'ALL_STAFF' },
        { uploadedById: user.id },
        { access: 'RESTRICTED', accessRoles: { hasSome: roleSlugs.length ? roleSlugs : ['-'] } },
      ],
    };
  }

  /** People of the business (active members), for owner / consultant / assignee pickers. */
  async people(tenant: TenantContext) {
    const rows = await this.prisma.membership.findMany({
      where: { status: 'ACTIVE', accountId: tenant.accountId, OR: [{ businessId: tenant.businessId }, { businessId: null }] },
      select: { user: { select: { id: true, firstName: true, lastName: true, email: true, status: true } }, role: { select: { name: true, slug: true } } },
    });
    const byId = new Map<string, { id: string; name: string; email: string; role: string; roleSlug: string }>();
    for (const r of rows) {
      if (r.user.status !== 'ACTIVE' || byId.has(r.user.id)) continue;
      byId.set(r.user.id, { id: r.user.id, name: `${r.user.firstName} ${r.user.lastName}`.trim() || r.user.email, email: r.user.email, role: r.role.name, roleSlug: r.role.slug });
    }
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async isMember(tenant: TenantContext, userId: string): Promise<boolean> {
    const n = await this.prisma.membership.count({
      where: { userId, status: 'ACTIVE', accountId: tenant.accountId, OR: [{ businessId: tenant.businessId }, { businessId: null }] },
    });
    return n > 0;
  }

  async names(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((i): i is string => !!i))];
    if (!unique.length) return new Map();
    const users = await this.prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true, email: true } });
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim() || u.email]));
  }

  /** The client must belong to this business. */
  async assertClient(tenant: TenantContext, customerId: string) {
    const c = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId }, select: { id: true, name: true } });
    if (!c) throw new BadRequestException('Client not found in this organisation');
    return c;
  }
}
