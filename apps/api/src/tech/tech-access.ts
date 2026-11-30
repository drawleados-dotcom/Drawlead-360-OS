import { BadRequestException, Injectable } from '@nestjs/common';
import { LeadStage, Prisma, ProjectStatus, TaskStatus, TechActivityKind, TechLeadStatus, TechProjectStatus, TechTaskStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';
import { Db, TechEvent, TechSettings, readSettings } from './tech-common';

/** Matches nothing (used when a scope has no users). */
export const NO_MATCH = '00000000-0000-0000-0000-000000000000';

// ── Status mapping: tech statuses ↔ the platform enums kept in step ───────────
export const LEAD_STAGE: Record<TechLeadStatus, LeadStage> = {
  NEW: 'NEW', CONTACTED: 'CONTACTED', QUALIFIED: 'QUALIFIED', PROPOSAL: 'PROPOSAL', NEGOTIATION: 'PROPOSAL', CONVERTED: 'WON', LOST: 'LOST',
};
export const LEAD_FROM_STAGE: Record<LeadStage, TechLeadStatus> = {
  NEW: 'NEW', CONTACTED: 'CONTACTED', QUALIFIED: 'QUALIFIED', PROPOSAL: 'PROPOSAL', WON: 'CONVERTED', LOST: 'LOST',
};
export const PROJECT_STATUS: Record<TechProjectStatus, ProjectStatus> = {
  PLANNING: 'PLANNING', NOT_STARTED: 'PLANNING', IN_PROGRESS: 'ACTIVE', ON_HOLD: 'ON_HOLD', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED',
};
export const PROJECT_FROM_STATUS: Record<ProjectStatus, TechProjectStatus> = {
  PLANNING: 'PLANNING', ACTIVE: 'IN_PROGRESS', ON_HOLD: 'ON_HOLD', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED',
};
export const TASK_STATUS: Record<TechTaskStatus, TaskStatus> = {
  TODO: 'TODO', IN_PROGRESS: 'IN_PROGRESS', IN_REVIEW: 'IN_PROGRESS', DONE: 'DONE', CANCELLED: 'DONE',
};
export const TASK_FROM_STATUS: Record<TaskStatus, TechTaskStatus> = { TODO: 'TODO', IN_PROGRESS: 'IN_PROGRESS', DONE: 'DONE' };

export const OPEN_LEAD: TechLeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION'];
export const OPEN_PROJECT: TechProjectStatus[] = ['PLANNING', 'NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD'];
export const OPEN_TASK: TechTaskStatus[] = ['TODO', 'IN_PROGRESS', 'IN_REVIEW'];

/**
 * Filter by a tech status. Rows made by other modules may have no profile yet;
 * for those the platform status stands in.
 */
export function leadStatusWhere(statuses: TechLeadStatus[]): Prisma.LeadWhereInput {
  return { OR: [{ techProfile: { status: { in: statuses } } }, { techProfile: null, stage: { in: [...new Set(statuses.map((s) => LEAD_STAGE[s]))] } }] };
}
export function projectStatusWhere(statuses: TechProjectStatus[]): Prisma.ProjectWhereInput {
  return { OR: [{ techProfile: { status: { in: statuses } } }, { techProfile: null, status: { in: [...new Set(statuses.map((s) => PROJECT_STATUS[s]))] } }] };
}
export function taskStatusWhere(statuses: TechTaskStatus[]): Prisma.TaskWhereInput {
  return { OR: [{ techProfile: { status: { in: statuses } } }, { techProfile: null, status: { in: [...new Set(statuses.map((s) => TASK_STATUS[s]))] } }] };
}

// ── Small helpers ─────────────────────────────────────────────────────────────
export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);
export const startOfToday = () => day(new Date().toISOString());
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
export const uniqIds = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];
export const trimOrNull = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() ? v.trim() : null);

export function paging(q: { page?: number; pageSize?: number }, max = 100) {
  const pageSize = Math.min(max, Math.max(1, q.pageSize ?? 25));
  const page = Math.max(1, q.page ?? 1);
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize };
}
export const pageOf = <T>(rows: T[], total: number, p: { page: number; pageSize: number }) => ({
  rows,
  total,
  page: p.page,
  pageSize: p.pageSize,
  pages: Math.max(1, Math.ceil(total / p.pageSize)),
});

/**
 * Creates a row with the next free code (CUS-0001…). Two simultaneous creates
 * can pick the same code; the unique index rejects one and we retry.
 */
export async function createWithCode<T>(prefix: string, count: () => Promise<number>, taken: (code: string) => Promise<boolean>, create: (code: string) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const code = await nextNumber(prefix, 4, count, taken);
    try {
      return await create(code);
    } catch (e) {
      if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

/**
 * Who sees what inside an organisation.
 * - all:   tech.data.all (or platform admin): every record.
 * - users: the people whose records the caller sees. Own scope is just the
 *          caller; tech.data.department adds colleagues in the same department.
 * - branches: a branch-scoped login also limits records to its branches
 *          (records the caller owns or is assigned to stay visible).
 */
export interface TechScope {
  all: boolean;
  dataScope: 'ALL' | 'DEPARTMENT' | 'OWN';
  userId: string;
  users: string[];
  branches: string[] | null;
}

export type EntityType = 'CUSTOMER' | 'LEAD' | 'PROJECT' | 'TASK';

@Injectable()
export class TechAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  can(tenant: TenantContext, user: AuthUser, perm: string) {
    return user.isSuperAdmin || tenant.permissions.has(perm);
  }

  async scope(tenant: TenantContext, user: AuthUser): Promise<TechScope> {
    const branches = user.isSuperAdmin ? null : tenant.allowedBranchIds;
    if (this.can(tenant, user, 'tech.data.all')) return { all: true, dataScope: 'ALL', userId: user.id, users: [user.id], branches };
    if (!this.can(tenant, user, 'tech.data.department')) return { all: false, dataScope: 'OWN', userId: user.id, users: [user.id], branches };
    // Colleagues in the same department (employee records with a login).
    const mine = await this.prisma.employee.findMany({
      where: { businessId: tenant.businessId, userId: user.id, department: { not: null } },
      select: { department: true },
    });
    const depts = uniqIds(mine.map((m) => m.department?.trim()));
    const colleagues = depts.length
      ? await this.prisma.employee.findMany({
          where: { businessId: tenant.businessId, userId: { not: null }, department: { in: depts, mode: 'insensitive' } },
          select: { userId: true },
        })
      : [];
    return { all: false, dataScope: 'DEPARTMENT', userId: user.id, users: uniqIds([user.id, ...colleagues.map((c) => c.userId)]), branches };
  }

  // ── Visibility filters ──────────────────────────────────────────────────────
  leadWhere(s: TechScope): Prisma.LeadWhereInput {
    const and: Prisma.LeadWhereInput[] = [];
    const mine = (u: string[]): Prisma.LeadWhereInput[] => [
      { ownerUserId: { in: u } },
      { techProfile: { createdByUserId: { in: u } } },
      { techFollowUps: { some: { assignedUserId: { in: u } } } },
    ];
    if (!s.all) and.push({ OR: mine(s.users) });
    if (s.branches) and.push({ OR: [{ branchId: { in: s.branches } }, ...mine([s.userId])] });
    return and.length ? { AND: and } : {};
  }

  projectWhere(s: TechScope): Prisma.ProjectWhereInput {
    const and: Prisma.ProjectWhereInput[] = [];
    const mine = (u: string[]): Prisma.ProjectWhereInput[] => [
      { managerUserId: { in: u } },
      { techMembers: { some: { userId: { in: u } } } },
      { techProfile: { createdByUserId: { in: u } } },
      { tasks: { some: { OR: [{ assigneeUserId: { in: u } }, { techAssignees: { some: { userId: { in: u } } } }] } } },
    ];
    if (!s.all) and.push({ OR: mine(s.users) });
    if (s.branches) and.push({ OR: [{ branchId: { in: s.branches } }, ...mine([s.userId])] });
    return and.length ? { AND: and } : {};
  }

  taskWhere(s: TechScope): Prisma.TaskWhereInput {
    const and: Prisma.TaskWhereInput[] = [];
    const mine = (u: string[]): Prisma.TaskWhereInput[] => [
      { assigneeUserId: { in: u } },
      { techAssignees: { some: { userId: { in: u } } } },
      { techProfile: { createdByUserId: { in: u } } },
      { project: { managerUserId: { in: u } } },
    ];
    if (!s.all) and.push({ OR: mine(s.users) });
    if (s.branches) and.push({ OR: [{ project: { branchId: { in: s.branches } } }, ...mine([s.userId])] });
    return and.length ? { AND: and } : {};
  }

  customerWhere(s: TechScope): Prisma.CustomerWhereInput {
    const and: Prisma.CustomerWhereInput[] = [];
    const mine = (u: string[]): Prisma.CustomerWhereInput[] => [
      { techProfile: { ownerUserId: { in: u } } },
      { techProfile: { createdByUserId: { in: u } } },
      { projects: { some: { OR: [{ managerUserId: { in: u } }, { techMembers: { some: { userId: { in: u } } } }] } } },
      { leads: { some: { ownerUserId: { in: u } } } },
    ];
    if (!s.all) and.push({ OR: mine(s.users) });
    if (s.branches) and.push({ OR: [{ techProfile: { branchId: { in: s.branches } } }, ...mine([s.userId])] });
    return and.length ? { AND: and } : {};
  }

  /** Is this record visible to the caller? (404 for anything else, never 403, so ids don't leak.) */
  async visible(tenant: TenantContext, s: TechScope, type: EntityType, id: string): Promise<boolean> {
    const businessId = tenant.businessId;
    switch (type) {
      case 'CUSTOMER':
        return !!(await this.prisma.customer.findFirst({ where: { id, businessId, ...this.customerWhere(s) }, select: { id: true } }));
      case 'LEAD':
        return !!(await this.prisma.lead.findFirst({ where: { id, businessId, ...this.leadWhere(s) }, select: { id: true } }));
      case 'PROJECT':
        return !!(await this.prisma.project.findFirst({ where: { id, businessId, ...this.projectWhere(s) }, select: { id: true } }));
      case 'TASK':
        return !!(await this.prisma.task.findFirst({ where: { id, businessId, ...this.taskWhere(s) }, select: { id: true } }));
    }
  }

  // ── References supplied by the client ───────────────────────────────────────
  /** Users must hold an active membership of this business (or account-wide). */
  async assertUsers(db: Db, tenant: TenantContext, ids: (string | null | undefined)[]) {
    const want = uniqIds(ids);
    if (!want.length) return;
    const rows = await db.membership.findMany({
      where: { userId: { in: want }, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }] },
      select: { userId: true },
    });
    const ok = new Set(rows.map((r) => r.userId));
    if (want.some((u) => !ok.has(u))) throw new BadRequestException('That person is not a member of this organisation');
  }

  async assertCustomer(db: Db, tenant: TenantContext, id: string | null | undefined) {
    if (!id) return;
    const c = await db.customer.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!c) throw new BadRequestException('Customer does not belong to this organisation');
  }

  async assertProject(db: Db, tenant: TenantContext, id: string | null | undefined) {
    if (!id) return null;
    const p = await db.project.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true, customerId: true, branchId: true } });
    if (!p) throw new BadRequestException('Project does not belong to this organisation');
    return p;
  }

  async assertBranch(db: Db, tenant: TenantContext, id: string | null | undefined) {
    if (!id) return;
    const b = await db.branch.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!b) throw new BadRequestException('Branch does not belong to this organisation');
    if (tenant.allowedBranchIds && !tenant.allowedBranchIds.includes(id)) throw new BadRequestException('You cannot add records to that branch');
  }

  /** Branch for a new record: the chosen one, else the active branch, else the caller's only branch. */
  defaultBranch(tenant: TenantContext, chosen?: string | null): string | null {
    if (chosen) return chosen;
    if (tenant.branchId) return tenant.branchId;
    return tenant.allowedBranchIds?.length === 1 ? tenant.allowedBranchIds[0] : null;
  }

  // ── People ──────────────────────────────────────────────────────────────────
  async names(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
    const want = uniqIds(ids);
    if (!want.length) return new Map();
    const users = await this.prisma.user.findMany({ where: { id: { in: want } }, select: { id: true, firstName: true, lastName: true, email: true } });
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim() || u.email]));
  }

  /** Active members of the organisation, for assignment pickers. */
  async people(tenant: TenantContext) {
    const rows = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }] },
      select: { userId: true, role: { select: { name: true, slug: true } }, user: { select: { firstName: true, lastName: true, email: true, status: true } } },
    });
    const byUser = new Map<string, { id: string; name: string; email: string; roles: string[] }>();
    for (const r of rows) {
      if (r.user.status !== 'ACTIVE') continue;
      const p = byUser.get(r.userId) ?? { id: r.userId, name: `${r.user.firstName} ${r.user.lastName}`.trim() || r.user.email, email: r.user.email, roles: [] };
      if (!p.roles.includes(r.role.name)) p.roles.push(r.role.name);
      byUser.set(r.userId, p);
    }
    return [...byUser.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  async settings(tenant: TenantContext): Promise<TechSettings> {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    return readSettings(b.settings, b.industryKey);
  }

  // ── History & notifications ─────────────────────────────────────────────────
  activity(
    db: Db,
    tenant: TenantContext,
    user: AuthUser | null,
    a: { entityType: EntityType; entityId: string; customerId?: string | null; kind?: TechActivityKind; subject?: string | null; content: string; metadata?: Prisma.InputJsonValue },
  ) {
    return db.techActivity.create({
      data: {
        businessId: tenant.businessId,
        entityType: a.entityType,
        entityId: a.entityId,
        customerId: a.customerId ?? (a.entityType === 'CUSTOMER' ? a.entityId : null),
        kind: a.kind ?? 'SYSTEM',
        subject: a.subject ?? null,
        content: a.content,
        metadata: a.metadata,
        actorUserId: user?.id ?? null,
      },
    });
  }

  /** In-app notification, if the organisation has the event switched on. The actor is never notified. */
  async notify(
    tenant: TenantContext,
    actor: AuthUser | null,
    event: TechEvent,
    userIds: (string | null | undefined)[],
    n: { title: string; body?: string; link?: string; dedupeKey?: string },
    settings?: TechSettings,
  ) {
    const s = settings ?? (await this.settings(tenant));
    if (s.notifications[event] === false) return 0;
    const to = uniqIds(userIds).filter((u) => u !== actor?.id);
    if (!to.length) return 0;
    return this.notifications.notify({ businessId: tenant.businessId, userIds: to, type: `tech.${event}`, ...n });
  }

  managers(businessId: string) {
    return this.notifications.usersWithRole(businessId, ['owner', 'admin', 'tech-branch-manager']);
  }
}
