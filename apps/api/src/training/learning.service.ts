import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { Db, TrainingAudit, assertTrainingRefs, learnerScope, myStaffIds, optDay, paged, paging, sortBy } from './training-common';
import {
  AssignmentDto,
  AssignmentQuery,
  CreateAssignmentDto,
  CreateMaterialDto,
  CreateProgressDto,
  MaterialDto,
  MaterialQuery,
  ProgressDto,
  ProgressQuery,
} from './training.dto';

/** An admission's progress = the average of its tracked items (modules, assignments, goals, milestones). */
export async function recomputeProgress(db: Db, enrollmentIds: (string | null | undefined)[]) {
  for (const id of [...new Set(enrollmentIds.filter((x): x is string => !!x))]) {
    const agg = await db.trainingProgress.aggregate({ where: { enrollmentId: id }, _avg: { progressPct: true } });
    await db.trainingEnrollment.update({ where: { id }, data: { progressPct: Math.round(agg._avg.progressPct ?? 0) } });
  }
}

/** Keeps status and % consistent: Completed = 100 %, Not started = 0 %. */
function normalise(status: string | undefined, pct: number | undefined, current?: { status: string; progressPct: number }) {
  let s = status ?? current?.status ?? 'NOT_STARTED';
  let p = pct ?? current?.progressPct ?? 0;
  if (status === 'COMPLETED') p = 100;
  else if (status === 'NOT_STARTED') p = 0;
  else if (pct !== undefined && status === undefined) {
    if (pct >= 100) s = 'COMPLETED';
    else if (pct > 0 && s === 'NOT_STARTED') s = 'IN_PROGRESS';
    else if (pct === 0 && s === 'COMPLETED') s = 'IN_PROGRESS';
  } else if (status === 'IN_PROGRESS' && p >= 100) p = 90;
  return { status: s as 'NOT_STARTED' | 'IN_PROGRESS' | 'UNDER_REVIEW' | 'COMPLETED', progressPct: p };
}

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  // ── Materials ───────────────────────────────────────────────────────────────
  async listMaterials(tenant: TenantContext, q: MaterialQuery) {
    const { skip, take, page, pageSize } = paging(q, 50);
    const term = q.q?.trim();
    const where: Prisma.TrainingMaterialWhereInput = {
      businessId: tenant.businessId,
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' } }, { module: { contains: term, mode: 'insensitive' } }, { lesson: { contains: term, mode: 'insensitive' } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingMaterialOrderByWithRelationInput[]>(
      q,
      { title: (d) => [{ title: d }], createdAt: (d) => [{ createdAt: d }], module: (d) => [{ module: d }, { sortOrder: 'asc' }] },
      [{ course: { code: 'asc' } }, { module: 'asc' }, { sortOrder: 'asc' }],
    );
    const [rows, total] = await Promise.all([
      this.prisma.trainingMaterial.findMany({ where, orderBy, skip, take, include: { course: { select: { id: true, name: true, code: true } } } }),
      this.prisma.trainingMaterial.count({ where }),
    ]);
    return paged(rows, total, page, pageSize);
  }

  async createMaterial(tenant: TenantContext, user: AuthUser, dto: CreateMaterialDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId });
    const m = await this.prisma.trainingMaterial.create({ data: { ...dto, title: dto.title.trim(), businessId: tenant.businessId } as Prisma.TrainingMaterialUncheckedCreateInput });
    await this.audit.log(tenant, user, 'TrainingMaterial', 'training.material.created', m.id, meta, { title: m.title });
    return m;
  }

  async updateMaterial(tenant: TenantContext, user: AuthUser, id: string, dto: MaterialDto, meta: RequestMeta) {
    const m = await this.prisma.trainingMaterial.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Material not found');
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId });
    const updated = await this.prisma.trainingMaterial.update({ where: { id }, data: dto as Prisma.TrainingMaterialUncheckedUpdateInput });
    await this.audit.log(tenant, user, 'TrainingMaterial', 'training.material.updated', id, meta);
    return updated;
  }

  async removeMaterial(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const m = await this.prisma.trainingMaterial.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Material not found');
    await this.prisma.trainingMaterial.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingMaterial', 'training.material.deleted', id, meta, { title: m.title });
    return { ok: true };
  }

  // ── Assignments & homework ──────────────────────────────────────────────────
  async listAssignments(tenant: TenantContext, user: AuthUser, q: AssignmentQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q, 50);
    const term = q.q?.trim();
    const where: Prisma.TrainingAssignmentWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { batch: { trainerId: { in: staffIds } } } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.batchId ? { batchId: q.batchId } : {}),
      ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' } }, { description: { contains: term, mode: 'insensitive' } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingAssignmentOrderByWithRelationInput>(q, { dueDate: (d) => ({ dueDate: { sort: d, nulls: 'last' } }), title: (d) => ({ title: d }), createdAt: (d) => ({ createdAt: d }) }, { dueDate: { sort: 'desc', nulls: 'last' } });
    const [rows, total] = await Promise.all([
      this.prisma.trainingAssignment.findMany({
        where,
        orderBy,
        skip,
        take,
        include: { course: { select: { id: true, name: true } }, batch: { select: { id: true, code: true } }, progress: { select: { status: true, score: true } } },
      }),
      this.prisma.trainingAssignment.count({ where }),
    ]);
    return paged(
      rows.map(({ progress, ...a }) => {
        const scored = progress.filter((p) => p.score != null);
        return {
          ...a,
          assigned: progress.length,
          notStarted: progress.filter((p) => p.status === 'NOT_STARTED').length,
          inProgress: progress.filter((p) => p.status === 'IN_PROGRESS').length,
          underReview: progress.filter((p) => p.status === 'UNDER_REVIEW').length,
          completed: progress.filter((p) => p.status === 'COMPLETED').length,
          avgScore: scored.length ? Math.round((scored.reduce((n, p) => n + (p.score ?? 0), 0) / scored.length) * 10) / 10 : null,
        };
      }),
      total,
      page,
      pageSize,
    );
  }

  /** Creates the assignment and gives every learner in the batch (or course) a progress item for it. */
  async createAssignment(tenant: TenantContext, user: AuthUser, dto: CreateAssignmentDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId, batch: dto.batchId });
    if (dto.batchId) {
      const b = await this.prisma.trainingBatch.findUniqueOrThrow({ where: { id: dto.batchId }, select: { courseId: true } });
      if (b.courseId !== dto.courseId) throw new BadRequestException('That batch belongs to a different course');
    }
    const a = await this.prisma.$transaction(async (tx) => {
      const created = await tx.trainingAssignment.create({
        data: { businessId: tenant.businessId, courseId: dto.courseId, batchId: dto.batchId ?? null, title: dto.title.trim(), description: dto.description ?? null, kind: dto.kind ?? 'ASSIGNMENT', dueDate: optDay(dto.dueDate) ?? null, maxScore: dto.maxScore ?? null },
      });
      const enrollments = await tx.trainingEnrollment.findMany({
        where: { businessId: tenant.businessId, courseId: dto.courseId, status: 'ACTIVE', ...(dto.batchId ? { batchId: dto.batchId } : {}) },
        select: { id: true, learnerId: true },
      });
      if (enrollments.length) {
        await tx.trainingProgress.createMany({
          data: enrollments.map((e) => ({ businessId: tenant.businessId, learnerId: e.learnerId, enrollmentId: e.id, assignmentId: created.id, kind: 'ASSIGNMENT', title: created.title, dueDate: created.dueDate })),
          skipDuplicates: true,
        });
        await recomputeProgress(tx, enrollments.map((e) => e.id));
      }
      return created;
    });
    await this.audit.log(tenant, user, 'TrainingAssignment', 'training.assignment.created', a.id, meta, { title: a.title });
    return a;
  }

  async updateAssignment(tenant: TenantContext, user: AuthUser, id: string, dto: AssignmentDto, meta: RequestMeta) {
    const a = await this.prisma.trainingAssignment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Assignment not found');
    if (dto.courseId && dto.courseId !== a.courseId) throw new BadRequestException('An assignment can’t move to another course');
    await assertTrainingRefs(this.prisma, tenant, { batch: dto.batchId });
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.trainingAssignment.update({
        where: { id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.kind !== undefined ? { kind: dto.kind } : {}),
          ...(dto.dueDate !== undefined ? { dueDate: optDay(dto.dueDate) } : {}),
          ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
          ...(dto.batchId !== undefined ? { batchId: dto.batchId } : {}),
        },
      });
      await tx.trainingProgress.updateMany({ where: { assignmentId: id }, data: { title: row.title, dueDate: row.dueDate } });
      return row;
    });
    await this.audit.log(tenant, user, 'TrainingAssignment', 'training.assignment.updated', id, meta);
    return updated;
  }

  async removeAssignment(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.prisma.trainingAssignment.findFirst({ where: { id, businessId: tenant.businessId }, include: { progress: { select: { enrollmentId: true } } } });
    if (!a) throw new NotFoundException('Assignment not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.trainingAssignment.delete({ where: { id } });
      await recomputeProgress(tx, a.progress.map((p) => p.enrollmentId));
    });
    await this.audit.log(tenant, user, 'TrainingAssignment', 'training.assignment.deleted', id, meta, { title: a.title });
    return { ok: true };
  }

  // ── Progress items ──────────────────────────────────────────────────────────
  async listProgress(tenant: TenantContext, user: AuthUser, q: ProgressQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q, 50);
    const term = q.q?.trim();
    const where: Prisma.TrainingProgressWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { learner: learnerScope(staffIds) } : {}),
      ...(q.learnerId ? { learnerId: q.learnerId } : {}),
      ...(q.enrollmentId ? { enrollmentId: q.enrollmentId } : {}),
      ...(q.assignmentId ? { assignmentId: q.assignmentId } : {}),
      ...(q.batchId ? { enrollment: { batchId: q.batchId } } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' } }, { learner: { customer: { name: { contains: term, mode: 'insensitive' } } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingProgressOrderByWithRelationInput>(
      q,
      { dueDate: (d) => ({ dueDate: { sort: d, nulls: 'last' } }), progress: (d) => ({ progressPct: d }), updatedAt: (d) => ({ updatedAt: d }), title: (d) => ({ title: d }) },
      { updatedAt: 'desc' },
    );
    const [rows, total, counts] = await Promise.all([
      this.prisma.trainingProgress.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          learner: { select: { id: true, code: true, customer: { select: { name: true } } } },
          enrollment: { select: { id: true, number: true, progressPct: true, course: { select: { name: true } }, batch: { select: { code: true } } } },
          assignment: { select: { id: true, maxScore: true } },
        },
      }),
      this.prisma.trainingProgress.count({ where }),
      this.prisma.trainingProgress.groupBy({ by: ['status'], where, _count: true }),
    ]);
    return { ...paged(rows, total, page, pageSize), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) };
  }

  async createProgress(tenant: TenantContext, user: AuthUser, dto: CreateProgressDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { learner: dto.learnerId, enrollment: dto.enrollmentId });
    if (dto.enrollmentId) {
      const e = await this.prisma.trainingEnrollment.findUniqueOrThrow({ where: { id: dto.enrollmentId }, select: { learnerId: true } });
      if (e.learnerId !== dto.learnerId) throw new BadRequestException('That admission belongs to another learner');
    }
    const n = normalise(dto.status, dto.progressPct);
    const p = await this.prisma.$transaction(async (tx) => {
      const row = await tx.trainingProgress.create({
        data: {
          businessId: tenant.businessId,
          learnerId: dto.learnerId,
          enrollmentId: dto.enrollmentId ?? null,
          kind: dto.kind,
          title: dto.title.trim(),
          ...n,
          dueDate: optDay(dto.dueDate) ?? null,
          completedAt: n.status === 'COMPLETED' ? new Date() : null,
          score: dto.score ?? null,
          submissionUrl: dto.submissionUrl ?? null,
          observation: dto.observation ?? null,
          feedback: dto.feedback ?? null,
          improvementAreas: dto.improvementAreas ?? null,
          updatedByUserId: user.id,
        },
      });
      await recomputeProgress(tx, [row.enrollmentId]);
      return row;
    });
    await this.audit.log(tenant, user, 'TrainingProgress', 'training.progress.created', p.id, meta, { kind: p.kind });
    return p;
  }

  async updateProgress(tenant: TenantContext, user: AuthUser, id: string, dto: ProgressDto, meta: RequestMeta) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const p = await this.prisma.trainingProgress.findFirst({ where: { id, businessId: tenant.businessId, ...(staffIds ? { learner: learnerScope(staffIds) } : {}) }, include: { assignment: { select: { maxScore: true } } } });
    if (!p) throw new NotFoundException('Progress item not found');
    if (dto.score != null && p.assignment?.maxScore != null && dto.score > p.assignment.maxScore) throw new BadRequestException(`Score can be at most ${p.assignment.maxScore}`);
    const n = normalise(dto.status, dto.progressPct, p);
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.trainingProgress.update({
        where: { id },
        data: {
          ...(dto.title !== undefined && !p.assignmentId ? { title: dto.title.trim() } : {}),
          ...(dto.kind !== undefined && !p.assignmentId ? { kind: dto.kind } : {}),
          ...n,
          completedAt: n.status === 'COMPLETED' ? (p.completedAt ?? new Date()) : null,
          ...(dto.dueDate !== undefined ? { dueDate: optDay(dto.dueDate) } : {}),
          ...(dto.score !== undefined ? { score: dto.score } : {}),
          ...(dto.submissionUrl !== undefined ? { submissionUrl: dto.submissionUrl } : {}),
          ...(dto.observation !== undefined ? { observation: dto.observation } : {}),
          ...(dto.feedback !== undefined ? { feedback: dto.feedback } : {}),
          ...(dto.improvementAreas !== undefined ? { improvementAreas: dto.improvementAreas } : {}),
          updatedByUserId: user.id,
        },
      });
      await recomputeProgress(tx, [row.enrollmentId]);
      return row;
    });
    await this.audit.log(tenant, user, 'TrainingProgress', 'training.progress.updated', id, meta, { status: updated.status, pct: updated.progressPct });
    return updated;
  }

  async removeProgress(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.prisma.trainingProgress.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!p) throw new NotFoundException('Progress item not found');
    if (p.assignmentId) throw new BadRequestException('This item belongs to an assignment; delete the assignment instead');
    await this.prisma.$transaction(async (tx) => {
      await tx.trainingProgress.delete({ where: { id } });
      await recomputeProgress(tx, [p.enrollmentId]);
    });
    await this.audit.log(tenant, user, 'TrainingProgress', 'training.progress.deleted', id, meta);
    return { ok: true };
  }
}
