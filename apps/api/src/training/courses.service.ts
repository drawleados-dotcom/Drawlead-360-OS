import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { TrainingAudit, assertTrainingRefs, attendancePct, day, myStaffIds, nextCode, optDay, paged, paging, readSettings, sortBy, withFreshNumber } from './training-common';
import { BatchDto, BatchQuery, CourseDto, CourseQuery, CourseStatusDto, CreateBatchDto, CreateCourseDto } from './training.dto';

/** Allowed course status moves (publishing, running, finishing, archiving, re-opening). */
const COURSE_FLOW: Record<string, string[]> = {
  DRAFT: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['DRAFT', 'ACTIVE', 'ARCHIVED'],
  ACTIVE: ['PUBLISHED', 'COMPLETED', 'ARCHIVED'],
  COMPLETED: ['ACTIVE', 'ARCHIVED'],
  ARCHIVED: ['DRAFT', 'PUBLISHED'],
};

function courseData(dto: CourseDto) {
  const { curriculum, packages, ...rest } = dto;
  return {
    ...rest,
    ...(curriculum !== undefined ? { curriculum: curriculum as unknown as Prisma.InputJsonValue } : {}),
    ...(packages !== undefined ? { packages: packages as unknown as Prisma.InputJsonValue } : {}),
  };
}

@Injectable()
export class CoursesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  // ── Courses & programs ──────────────────────────────────────────────────────
  async list(tenant: TenantContext, q: CourseQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.TrainingCourseWhereInput = {
      businessId: tenant.businessId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.category ? { category: q.category } : {}),
      ...(q.mode ? { deliveryMode: q.mode } : {}),
      ...(q.format ? { format: q.format } : {}),
      ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { code: { contains: term, mode: 'insensitive' } }, { category: { contains: term, mode: 'insensitive' } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingCourseOrderByWithRelationInput>(
      q,
      { name: (d) => ({ name: d }), code: (d) => ({ code: d }), fee: (d) => ({ fee: d }), status: (d) => ({ status: d }), createdAt: (d) => ({ createdAt: d }) },
      { code: 'asc' },
    );
    const [rows, total, counts] = await Promise.all([
      this.prisma.trainingCourse.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          leadTrainer: { select: { id: true, name: true } },
          _count: { select: { batches: true, materials: true, assessments: true } },
          enrollments: { select: { status: true } },
          fees: { select: { invoice: { select: { amountPaid: true } } } },
        },
      }),
      this.prisma.trainingCourse.count({ where }),
      this.prisma.trainingCourse.groupBy({ by: ['status'], where: { businessId: tenant.businessId }, _count: true }),
    ]);
    return {
      ...paged(
        rows.map(({ enrollments, fees, curriculum, ...c }) => ({
          ...c,
          modules: Array.isArray(curriculum) ? curriculum.length : 0,
          learners: enrollments.length,
          activeLearners: enrollments.filter((e) => e.status === 'ACTIVE').length,
          completedLearners: enrollments.filter((e) => e.status === 'COMPLETED').length,
          collected: fees.reduce((n, f) => n + f.invoice.amountPaid, 0),
        })),
        total,
        page,
        pageSize,
      ),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    };
  }

  async get(tenant: TenantContext, id: string) {
    const c = await this.prisma.trainingCourse.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        leadTrainer: { select: { id: true, name: true, role: true } },
        batches: { orderBy: { startDate: 'desc' }, include: { trainer: { select: { id: true, name: true } }, _count: { select: { enrollments: true, sessions: true } } } },
        materials: { orderBy: [{ module: 'asc' }, { sortOrder: 'asc' }] },
        assignments: { orderBy: { dueDate: 'asc' }, select: { id: true, title: true, kind: true, dueDate: true, batch: { select: { code: true } } } },
        assessments: { orderBy: { scheduledAt: 'asc' }, select: { id: true, title: true, kind: true, scheduledAt: true, isFinal: true, maxScore: true, passScore: true } },
        enrollments: {
          orderBy: { admissionDate: 'desc' },
          select: { id: true, number: true, status: true, progressPct: true, admissionDate: true, learner: { select: { id: true, code: true, customer: { select: { name: true } } } }, batch: { select: { code: true } } },
        },
        fees: { select: { invoice: { select: { total: true, amountPaid: true, status: true } } } },
        feedback: { select: { rating: true } },
      },
    });
    if (!c) throw new NotFoundException('Course not found');
    const attendance = await this.prisma.trainingAttendance.findMany({ where: { businessId: tenant.businessId, session: { courseId: id } }, select: { status: true } });
    const { fees, feedback, ...rest } = c;
    return {
      ...rest,
      stats: {
        learners: c.enrollments.length,
        active: c.enrollments.filter((e) => e.status === 'ACTIVE').length,
        completed: c.enrollments.filter((e) => e.status === 'COMPLETED').length,
        billed: fees.filter((f) => f.invoice.status !== 'VOID').reduce((n, f) => n + f.invoice.total, 0),
        collected: fees.reduce((n, f) => n + f.invoice.amountPaid, 0),
        attendancePct: attendancePct(attendance),
        rating: feedback.length ? Math.round((feedback.reduce((n, f) => n + f.rating, 0) / feedback.length) * 10) / 10 : null,
      },
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateCourseDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { staff: dto.leadTrainerId });
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    const s = readSettings(biz.settings, biz.industryKey);
    const course = await withFreshNumber(async () =>
      this.prisma.trainingCourse.create({
        data: {
          taxRate: s.taxRate,
          minAttendance: s.minAttendance,
          ...courseData(dto),
          name: dto.name.trim(),
          businessId: tenant.businessId,
          code: await nextCode(this.prisma, 'trainingCourse', tenant.businessId, 'CRS-', 3),
          ...(dto.status === 'PUBLISHED' || dto.status === 'ACTIVE' ? { publishedAt: new Date() } : {}),
        },
      }),
    );
    await this.audit.log(tenant, user, 'TrainingCourse', 'training.course.created', course.id, meta, { name: course.name });
    return course;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: CourseDto, meta: RequestMeta) {
    const c = await this.prisma.trainingCourse.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Course not found');
    await assertTrainingRefs(this.prisma, tenant, { staff: dto.leadTrainerId });
    if (dto.status && dto.status !== c.status) this.checkFlow(c.status, dto.status);
    const updated = await this.prisma.trainingCourse.update({ where: { id }, data: { ...courseData(dto), ...this.statusStamps(c, dto.status) } });
    await this.audit.log(tenant, user, 'TrainingCourse', 'training.course.updated', id, meta);
    return updated;
  }

  private checkFlow(from: string, to: string) {
    if (!COURSE_FLOW[from]?.includes(to)) throw new BadRequestException(`A ${from.toLowerCase()} course can’t be moved to ${to.toLowerCase()}`);
  }

  private statusStamps(c: { publishedAt: Date | null }, status?: string) {
    if (!status) return {};
    return {
      ...(status === 'PUBLISHED' || status === 'ACTIVE' ? { publishedAt: c.publishedAt ?? new Date() } : {}),
      archivedAt: status === 'ARCHIVED' ? new Date() : null,
    };
  }

  /** Publish, run, complete, archive or re-open a course. */
  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: CourseStatusDto, meta: RequestMeta) {
    const c = await this.prisma.trainingCourse.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Course not found');
    if (c.status === dto.status) return c;
    this.checkFlow(c.status, dto.status);
    if (dto.status === 'ARCHIVED') {
      const running = await this.prisma.trainingBatch.count({ where: { courseId: id, status: { in: ['PLANNED', 'ONGOING'] } } });
      if (running) throw new ConflictException('Finish or cancel this course’s running batches before archiving it');
    }
    const updated = await this.prisma.trainingCourse.update({ where: { id }, data: { status: dto.status, ...this.statusStamps(c, dto.status) } });
    await this.audit.log(tenant, user, 'TrainingCourse', `training.course.${dto.status.toLowerCase()}`, id, meta);
    return updated;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const c = await this.prisma.trainingCourse.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { enrollments: true, batches: true, fees: true } } } });
    if (!c) throw new NotFoundException('Course not found');
    if (c._count.enrollments || c._count.batches || c._count.fees) throw new ConflictException('This course has batches, admissions or invoices; archive it instead');
    await this.prisma.trainingCourse.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingCourse', 'training.course.deleted', id, meta, { name: c.name });
    return { ok: true };
  }

  // ── Batches ─────────────────────────────────────────────────────────────────
  async listBatches(tenant: TenantContext, user: AuthUser, q: BatchQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q, 50);
    const term = q.q?.trim();
    const where: Prisma.TrainingBatchWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { trainerId: { in: staffIds } } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.trainerId ? { trainerId: q.trainerId } : {}),
      ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { code: { contains: term, mode: 'insensitive' } }, { course: { name: { contains: term, mode: 'insensitive' } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingBatchOrderByWithRelationInput>(q, { startDate: (d) => ({ startDate: d }), code: (d) => ({ code: d }), name: (d) => ({ name: d }) }, { startDate: 'desc' });
    const now = new Date();
    const [rows, total] = await Promise.all([
      this.prisma.trainingBatch.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          course: { select: { id: true, name: true, code: true, sessionsPlanned: true } },
          trainer: { select: { id: true, name: true } },
          enrollments: { where: { status: { in: ['ACTIVE', 'ON_HOLD', 'COMPLETED'] } }, select: { seats: true, status: true } },
          sessions: { where: { status: { not: 'CANCELLED' } }, select: { status: true, startAt: true } },
        },
      }),
      this.prisma.trainingBatch.count({ where }),
    ]);
    const perBatch = await Promise.all(rows.map((r) => this.prisma.trainingAttendance.findMany({ where: { session: { batchId: r.id } }, select: { status: true } })));
    return paged(
      rows.map(({ enrollments, sessions, ...b }, i) => ({
        ...b,
        // Seats held by learners still in the batch (completed learners free their seat).
        seatsUsed: enrollments.filter((e) => e.status !== 'COMPLETED').reduce((n, e) => n + e.seats, 0),
        learners: enrollments.length,
        sessionsDone: sessions.filter((s) => s.status === 'COMPLETED').length,
        sessionsUpcoming: sessions.filter((s) => s.startAt >= now && s.status !== 'COMPLETED').length,
        attendancePct: attendancePct(perBatch[i]),
      })),
      total,
      page,
      pageSize,
    );
  }

  async getBatch(tenant: TenantContext, user: AuthUser, id: string) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const b = await this.prisma.trainingBatch.findFirst({
      where: { id, businessId: tenant.businessId, ...(staffIds ? { trainerId: { in: staffIds } } : {}) },
      include: {
        course: { select: { id: true, name: true, code: true } },
        trainer: { select: { id: true, name: true } },
        enrollments: { orderBy: { admissionDate: 'asc' }, include: { learner: { select: { id: true, code: true, customer: { select: { name: true, phone: true } } } } } },
        sessions: { orderBy: { startAt: 'asc' }, select: { id: true, title: true, startAt: true, endAt: true, status: true, trainer: { select: { name: true } } } },
      },
    });
    if (!b) throw new NotFoundException('Batch not found');
    const att = await this.prisma.trainingAttendance.findMany({ where: { session: { batchId: id } }, select: { learnerId: true, status: true } });
    return {
      ...b,
      enrollments: b.enrollments.map((e) => ({ ...e, attendancePct: attendancePct(att.filter((a) => a.learnerId === e.learnerId)) })),
      attendancePct: attendancePct(att),
    };
  }

  private batchData(dto: BatchDto) {
    const { startDate, endDate, ...rest } = dto;
    return { ...rest, ...(startDate !== undefined ? { startDate: day(startDate) } : {}), ...(endDate !== undefined ? { endDate: optDay(endDate) } : {}) };
  }

  async createBatch(tenant: TenantContext, user: AuthUser, dto: CreateBatchDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId, staff: dto.trainerId });
    const course = await this.prisma.trainingCourse.findUniqueOrThrow({ where: { id: dto.courseId } });
    if (course.status === 'ARCHIVED') throw new BadRequestException('This course is archived');
    if (dto.endDate && dto.endDate < dto.startDate) throw new BadRequestException('End date must be after the start date');
    const batch = await withFreshNumber(async () =>
      this.prisma.trainingBatch.create({
        data: {
          capacity: course.capacity,
          deliveryMode: course.deliveryMode,
          ...this.batchData(dto),
          name: dto.name.trim(),
          businessId: tenant.businessId,
          code: await nextCode(this.prisma, 'trainingBatch', tenant.businessId, 'BAT-', 3),
        } as Prisma.TrainingBatchUncheckedCreateInput,
      }),
    );
    await this.audit.log(tenant, user, 'TrainingBatch', 'training.batch.created', batch.id, meta, { code: batch.code });
    return batch;
  }

  async updateBatch(tenant: TenantContext, user: AuthUser, id: string, dto: BatchDto, meta: RequestMeta) {
    const b = await this.prisma.trainingBatch.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { enrollments: true } } } });
    if (!b) throw new NotFoundException('Batch not found');
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId, staff: dto.trainerId });
    if (dto.courseId && dto.courseId !== b.courseId && b._count.enrollments) throw new ConflictException('Learners are admitted to this batch; its course can’t change');
    if (dto.capacity !== undefined) {
      const used = await this.prisma.trainingEnrollment.aggregate({ where: { batchId: id, status: { in: ['ACTIVE', 'ON_HOLD'] } }, _sum: { seats: true } });
      if ((used._sum.seats ?? 0) > dto.capacity) throw new BadRequestException(`${used._sum.seats} seats are already taken`);
    }
    const start = dto.startDate ?? b.startDate.toISOString().slice(0, 10);
    const end = dto.endDate === undefined ? b.endDate?.toISOString().slice(0, 10) : dto.endDate;
    if (end && end < start) throw new BadRequestException('End date must be after the start date');
    const updated = await this.prisma.trainingBatch.update({ where: { id }, data: this.batchData(dto) });
    await this.audit.log(tenant, user, 'TrainingBatch', 'training.batch.updated', id, meta);
    return updated;
  }

  async removeBatch(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const b = await this.prisma.trainingBatch.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { enrollments: true } } } });
    if (!b) throw new NotFoundException('Batch not found');
    if (b._count.enrollments) throw new ConflictException('Learners are admitted to this batch; cancel it instead');
    const attended = await this.prisma.trainingAttendance.count({ where: { session: { batchId: id } } });
    if (attended) throw new ConflictException('Attendance is recorded for this batch; cancel it instead');
    await this.prisma.trainingBatch.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingBatch', 'training.batch.deleted', id, meta, { code: b.code });
    return { ok: true };
  }
}
