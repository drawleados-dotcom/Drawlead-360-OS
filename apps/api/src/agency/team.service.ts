import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgencyAudit, assertAgencyRefs, optDay, pct, uniq } from './agency-common';
import { MemberDto } from './agency.dto';

const DAY = 86_400_000;

@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AgencyAudit,
  ) {}

  /** Team with workload and 30-day performance. */
  async list(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const members = await this.prisma.agencyMember.findMany({
      where: { businessId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: {
        user: { select: { id: true, email: true } },
        _count: { select: { managedClients: true } },
        managedCampaigns: { where: { status: { in: ['PLANNING', 'ACTIVE', 'PAUSED'] } }, select: { id: true } },
        campaignSeats: { where: { campaign: { status: { in: ['PLANNING', 'ACTIVE', 'PAUSED'] } } }, select: { campaignId: true } },
      },
    });
    const userIds = members.map((m) => m.userId).filter((x): x is string => !!x);
    const memberIds = members.map((m) => m.id);
    const since = new Date(Date.now() - 30 * DAY);
    const [open, overdue, done, onTime, posts, assets] = await Promise.all([
      this.prisma.task.groupBy({ by: ['assigneeUserId'], where: { businessId, assigneeUserId: { in: userIds }, status: { not: 'DONE' } }, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ['assigneeUserId'], where: { businessId, assigneeUserId: { in: userIds }, status: { not: 'DONE' }, dueDate: { lt: new Date() } }, _count: { _all: true } }),
      this.prisma.task.groupBy({ by: ['assigneeUserId'], where: { businessId, assigneeUserId: { in: userIds }, status: 'DONE', completedAt: { gte: since } }, _count: { _all: true } }),
      // On time = completed on or before the due date (tasks without a due date count as on time).
      this.prisma.$queryRaw<{ assigneeUserId: string; n: bigint }[]>(Prisma.sql`
        SELECT "assigneeUserId", COUNT(*)::bigint AS n FROM tasks
        WHERE "businessId" = ${businessId}::uuid AND status = 'DONE' AND "completedAt" >= ${since}
          AND ("dueDate" IS NULL OR "completedAt" <= "dueDate" + interval '1 day')
          AND "assigneeUserId" IS NOT NULL
        GROUP BY "assigneeUserId"`),
      this.prisma.socialPost.groupBy({ by: ['ownerId'], where: { businessId, ownerId: { in: memberIds }, status: 'PUBLISHED', publishedAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.creativeAsset.groupBy({ by: ['ownerId'], where: { businessId, ownerId: { in: memberIds }, status: 'APPROVED', approvedAt: { gte: since } }, _count: { _all: true } }),
    ]);
    const m = <K extends string>(rows: ({ _count: { _all: number } } & Record<K, string | null>)[], key: K) =>
      new Map(rows.map((r) => [r[key], r._count._all]));
    const openBy = m(open, 'assigneeUserId');
    const overdueBy = m(overdue, 'assigneeUserId');
    const doneBy = m(done, 'assigneeUserId');
    const onTimeBy = new Map(onTime.map((r) => [r.assigneeUserId, Number(r.n)]));
    const postsBy = m(posts, 'ownerId');
    const assetsBy = m(assets, 'ownerId');
    return members.map(({ managedCampaigns, campaignSeats, ...mem }) => {
      const uid = mem.userId ?? '';
      const doneN = doneBy.get(uid) ?? 0;
      const openN = openBy.get(uid) ?? 0;
      return {
        ...mem,
        skills: (mem.skills as string[] | null) ?? [],
        activeCampaigns: new Set([...managedCampaigns.map((c) => c.id), ...campaignSeats.map((c) => c.campaignId)]).size,
        clients: mem._count.managedClients,
        tasks: { open: openN, overdue: overdueBy.get(uid) ?? 0, done30: doneN, onTimePct: pct(onTimeBy.get(uid) ?? 0, doneN) },
        posts30: postsBy.get(mem.id) ?? 0,
        approved30: assetsBy.get(mem.id) ?? 0,
        // Rough load: ~4 open tasks per 10 weekly hours is "full".
        loadPct: mem.weeklyCapacity ? Math.min(150, Math.round((openN / Math.max(1, mem.weeklyCapacity / 2.5)) * 100)) : null,
      };
    });
  }

  options(tenant: TenantContext) {
    return this.prisma.agencyMember.findMany({
      where: { businessId: tenant.businessId, isActive: true },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, color: true, specialty: true, userId: true, availability: true },
    });
  }

  private data(dto: MemberDto) {
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.email !== undefined ? { email: dto.email || null } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone || null } : {}),
      ...(dto.userId !== undefined ? { userId: dto.userId } : {}),
      ...(dto.employeeId !== undefined ? { employeeId: dto.employeeId } : {}),
      ...(dto.specialty !== undefined ? { specialty: dto.specialty } : {}),
      ...(dto.title !== undefined ? { title: dto.title || null } : {}),
      ...(dto.color !== undefined ? { color: dto.color } : {}),
      ...(dto.availability !== undefined ? { availability: dto.availability } : {}),
      ...(dto.availableFrom !== undefined ? { availableFrom: optDay(dto.availableFrom) } : {}),
      ...(dto.weeklyCapacity !== undefined ? { weeklyCapacity: dto.weeklyCapacity } : {}),
      ...(dto.skills !== undefined ? { skills: uniq(dto.skills) } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: MemberDto, meta: RequestMeta) {
    if (!dto.name?.trim()) throw new BadRequestException('name is required');
    await assertAgencyRefs(this.prisma, tenant, { userId: dto.userId, employeeId: dto.employeeId });
    try {
      const row = await this.prisma.agencyMember.create({ data: { ...this.data(dto), name: dto.name.trim(), businessId: tenant.businessId } });
      await this.audit.log(tenant, user, 'AgencyMember', 'agency.member_added', row.id, meta, { name: row.name, specialty: row.specialty });
      return row;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('This login already has a team profile');
      throw e;
    }
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: MemberDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    await assertAgencyRefs(this.prisma, tenant, { userId: dto.userId, employeeId: dto.employeeId });
    if (dto.availability && dto.availability !== 'ON_LEAVE' && dto.availableFrom === undefined) dto.availableFrom = null;
    try {
      const row = await this.prisma.agencyMember.update({ where: { id }, data: this.data(dto) });
      await this.audit.log(tenant, user, 'AgencyMember', 'agency.member_updated', id, meta, { fields: Object.keys(dto) });
      return row;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('This login already has a team profile');
      throw e;
    }
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const mem = await this.ensure(tenant, id);
    const used = await this.prisma.agencyMember.findUniqueOrThrow({
      where: { id },
      select: { _count: { select: { managedClients: true, managedCampaigns: true, campaignSeats: true, posts: true, assets: true } } },
    });
    if (Object.values(used._count).some((n) => n > 0)) {
      throw new ConflictException('This person has clients, campaigns or work on record. Deactivate them instead.');
    }
    await this.prisma.agencyMember.delete({ where: { id } });
    await this.audit.log(tenant, user, 'AgencyMember', 'agency.member_removed', id, meta, { name: mem.name });
    return { ok: true };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const m = await this.prisma.agencyMember.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Team member not found');
    return m;
  }
}
