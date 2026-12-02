import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DAY_MS, TrainingAudit, attendancePct, nextCode, optDay, paged, paging, sortBy, withFreshNumber } from './training-common';
import { CreateStaffDto, StaffDto, StaffQuery } from './training.dto';

function staffData(dto: StaffDto) {
  const { joinedAt, availability, ...rest } = dto;
  return {
    ...rest,
    ...(joinedAt !== undefined ? { joinedAt: optDay(joinedAt) } : {}),
    ...(availability !== undefined ? { availability: availability === null ? Prisma.JsonNull : (availability as unknown as Prisma.InputJsonValue) } : {}),
  };
}

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  async list(tenant: TenantContext, q: StaffQuery) {
    const { skip, take, page, pageSize } = paging(q, 50);
    const term = q.q?.trim();
    const where: Prisma.TrainingStaffWhereInput = {
      businessId: tenant.businessId,
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.employment ? { employment: q.employment } : {}),
      ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { role: { contains: term, mode: 'insensitive' } }, { code: { contains: term, mode: 'insensitive' } }, { specializations: { has: term } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingStaffOrderByWithRelationInput>(q, { name: (d) => ({ name: d }), code: (d) => ({ code: d }), experience: (d) => ({ experienceYears: d }) }, { code: 'asc' });
    const now = new Date();
    const monthAgo = new Date(now.getTime() - 30 * DAY_MS);
    const weekAhead = new Date(now.getTime() + 7 * DAY_MS);
    const [rows, total] = await Promise.all([
      this.prisma.trainingStaff.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          batches: { where: { status: { in: ['PLANNED', 'ONGOING'] } }, select: { id: true, code: true, name: true } },
          sessions: { where: { startAt: { gte: monthAgo, lte: weekAhead }, status: { not: 'CANCELLED' } }, select: { startAt: true, status: true, trainerAttendance: true } },
          feedback: { select: { rating: true } },
          _count: { select: { courses: true } },
        },
      }),
      this.prisma.trainingStaff.count({ where }),
    ]);
    return paged(
      rows.map(({ sessions, feedback, ...s }) => ({
        ...s,
        upcomingSessions: sessions.filter((x) => x.startAt >= now && x.status !== 'COMPLETED').length,
        deliveredLast30: sessions.filter((x) => x.startAt < now && x.status === 'COMPLETED').length,
        attendancePct: attendancePct(sessions.filter((x) => x.trainerAttendance).map((x) => ({ status: x.trainerAttendance as string }))),
        rating: feedback.length ? Math.round((feedback.reduce((n, f) => n + f.rating, 0) / feedback.length) * 10) / 10 : null,
        reviews: feedback.length,
      })),
      total,
      page,
      pageSize,
    );
  }

  async get(tenant: TenantContext, id: string) {
    const s = await this.prisma.trainingStaff.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        courses: { select: { id: true, name: true, code: true, status: true } },
        batches: { orderBy: { startDate: 'desc' }, select: { id: true, code: true, name: true, status: true, startDate: true, endDate: true, course: { select: { name: true } }, _count: { select: { enrollments: true } } } },
        sessions: { orderBy: { startAt: 'desc' }, take: 60, select: { id: true, title: true, kind: true, startAt: true, endAt: true, status: true, trainerAttendance: true, batch: { select: { code: true } } } },
        feedback: { orderBy: { createdAt: 'desc' }, take: 50, include: { learner: { select: { customer: { select: { name: true } } } }, course: { select: { name: true } } } },
        evaluations: { select: { status: true } },
      },
    });
    if (!s) throw new NotFoundException('Team member not found');
    const now = new Date();
    const all = await this.prisma.trainingSession.findMany({ where: { trainerId: id, status: { not: 'CANCELLED' } }, select: { startAt: true, endAt: true, status: true, trainerAttendance: true } });
    // Learners taught: pass rate of their assessment results and their attendance.
    const batchIds = s.batches.map((b) => b.id);
    const [learnerAttendance, results] = await Promise.all([
      this.prisma.trainingAttendance.findMany({ where: { session: { trainerId: id } }, select: { status: true } }),
      batchIds.length
        ? this.prisma.trainingResult.findMany({ where: { assessment: { batchId: { in: batchIds } }, status: { in: ['PASSED', 'FAILED', 'CERTIFIED'] } }, select: { status: true } })
        : Promise.resolve([] as { status: string }[]),
    ]);
    const hours = (list: typeof all) => Math.round(list.reduce((n, x) => n + (x.endAt.getTime() - x.startAt.getTime()) / 3_600_000, 0) * 10) / 10;
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const delivered = all.filter((x) => x.status === 'COMPLETED');
    const { feedback, evaluations: _e, ...rest } = s;
    return {
      ...rest,
      feedback,
      performance: {
        sessionsDelivered: delivered.length,
        hoursDelivered: hours(delivered),
        hoursThisMonth: hours(delivered.filter((x) => x.startAt >= monthStart)),
        upcoming: all.filter((x) => x.startAt >= now && x.status !== 'COMPLETED').length,
        upcomingHours: hours(all.filter((x) => x.startAt >= now && x.status !== 'COMPLETED')),
        trainerAttendancePct: attendancePct(all.filter((x) => x.trainerAttendance).map((x) => ({ status: x.trainerAttendance as string }))),
        learnerAttendancePct: attendancePct(learnerAttendance),
        passRate: results.length ? Math.round((results.filter((r) => r.status !== 'FAILED').length / results.length) * 100) : null,
        rating: feedback.length ? Math.round((feedback.reduce((n, f) => n + f.rating, 0) / feedback.length) * 10) / 10 : null,
        reviews: feedback.length,
        payout: s.sessionRate ? delivered.filter((x) => x.startAt >= monthStart).length * s.sessionRate : 0,
      },
    };
  }

  private async assertLogin(tenant: TenantContext, userId: string | null | undefined, exceptId?: string) {
    if (!userId) return;
    const m = await this.prisma.membership.findFirst({ where: { userId, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }] }, select: { id: true } });
    if (!m) throw new BadRequestException('That login is not a member of this business');
    const taken = await this.prisma.trainingStaff.findFirst({ where: { businessId: tenant.businessId, userId, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true } });
    if (taken) throw new ConflictException(`That login is already linked to ${taken.name}`);
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateStaffDto, meta: RequestMeta) {
    await this.assertLogin(tenant, dto.userId);
    const kind = dto.kind ?? 'TRAINER';
    const s = await withFreshNumber(async () =>
      this.prisma.trainingStaff.create({
        data: {
          ...staffData(dto),
          kind,
          name: dto.name.trim(),
          businessId: tenant.businessId,
          code: await nextCode(this.prisma, 'trainingStaff', tenant.businessId, kind === 'TRAINER' ? 'TRN-' : 'STF-', 3),
        } as Prisma.TrainingStaffUncheckedCreateInput,
      }),
    );
    await this.audit.log(tenant, user, 'TrainingStaff', 'training.staff.created', s.id, meta, { name: s.name, kind });
    return s;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: StaffDto, meta: RequestMeta) {
    const s = await this.prisma.trainingStaff.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Team member not found');
    await this.assertLogin(tenant, dto.userId, id);
    const updated = await this.prisma.trainingStaff.update({ where: { id }, data: staffData(dto) as Prisma.TrainingStaffUncheckedUpdateInput });
    await this.audit.log(tenant, user, 'TrainingStaff', 'training.staff.updated', id, meta);
    return updated;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const s = await this.prisma.trainingStaff.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { sessions: true, batches: true, courses: true } } } });
    if (!s) throw new NotFoundException('Team member not found');
    if (s._count.sessions || s._count.batches) throw new ConflictException('This person has batches or sessions; set them Inactive instead');
    await this.prisma.trainingStaff.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingStaff', 'training.staff.deleted', id, meta, { name: s.name });
    return { ok: true };
  }

  /** Logins of this business that can be linked to a trainer (for "sees own sessions"). */
  async logins(tenant: TenantContext) {
    const ms = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }], NOT: { role: { slug: { in: ['client', 'patient'] } } } },
      select: { user: { select: { id: true, firstName: true, lastName: true, email: true } }, role: { select: { name: true } } },
    });
    const seen = new Map<string, { id: string; name: string; email: string; role: string }>();
    for (const m of ms) if (!seen.has(m.user.id)) seen.set(m.user.id, { id: m.user.id, name: `${m.user.firstName} ${m.user.lastName === '-' ? '' : m.user.lastName}`.trim(), email: m.user.email, role: m.role.name });
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
}
