import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { Db, SUBCATEGORIES, TrainingAudit, assertTrainingRefs, attendancePct, gradeFor, myStaffIds, paged, paging, readSettings, sortBy, subcategoryOf, verifyCode } from './training-common';
import { AssessmentDto, AssessmentQuery, CertificateQuery, CreateAssessmentDto, IssueCertificateDto, ResultQuery, ResultsDto, RevokeDto } from './training.dto';

@Injectable()
export class AssessmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  private async settings(tenant: TenantContext) {
    const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true, name: true } });
    return { ...readSettings(b.settings, b.industryKey), sub: subcategoryOf(b.industryKey), businessName: b.name };
  }

  private async requireAssessments(tenant: TenantContext) {
    if (!(await this.settings(tenant)).assessmentsEnabled) throw new BadRequestException('Assessments are switched off for this subcategory (Training settings)');
  }

  // ── Assessments ─────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: AssessmentQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q, 50);
    const term = q.q?.trim();
    const where: Prisma.TrainingAssessmentWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { batch: { trainerId: { in: staffIds } } } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.batchId ? { batchId: q.batchId } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(term ? { title: { contains: term, mode: 'insensitive' } } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingAssessmentOrderByWithRelationInput>(q, { scheduledAt: (d) => ({ scheduledAt: { sort: d, nulls: 'last' } }), title: (d) => ({ title: d }) }, { scheduledAt: { sort: 'desc', nulls: 'last' } });
    const [rows, total] = await Promise.all([
      this.prisma.trainingAssessment.findMany({
        where,
        orderBy,
        skip,
        take,
        include: { course: { select: { id: true, name: true } }, batch: { select: { id: true, code: true } }, results: { select: { status: true, score: true } } },
      }),
      this.prisma.trainingAssessment.count({ where }),
    ]);
    return paged(
      rows.map(({ results, ...a }) => {
        const scored = results.filter((r) => r.score != null);
        const decided = results.filter((r) => ['PASSED', 'FAILED', 'CERTIFIED'].includes(r.status));
        return {
          ...a,
          candidates: results.length,
          pending: results.filter((r) => r.status === 'PENDING' || r.status === 'SUBMITTED').length,
          evaluated: results.filter((r) => r.status === 'EVALUATED').length,
          passed: results.filter((r) => r.status === 'PASSED' || r.status === 'CERTIFIED').length,
          failed: results.filter((r) => r.status === 'FAILED').length,
          passRate: decided.length ? Math.round((decided.filter((r) => r.status !== 'FAILED').length / decided.length) * 100) : null,
          avgScore: scored.length ? Math.round((scored.reduce((n, r) => n + (r.score ?? 0), 0) / scored.length) * 10) / 10 : null,
        };
      }),
      total,
      page,
      pageSize,
    );
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateAssessmentDto, meta: RequestMeta) {
    await this.requireAssessments(tenant);
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId, batch: dto.batchId });
    if (dto.batchId) {
      const b = await this.prisma.trainingBatch.findUniqueOrThrow({ where: { id: dto.batchId }, select: { courseId: true } });
      if (b.courseId !== dto.courseId) throw new BadRequestException('That batch belongs to a different course');
    }
    const max = dto.maxScore ?? 100;
    if ((dto.passScore ?? 40) > max) throw new BadRequestException('Pass mark can’t be more than the maximum score');
    const a = await this.prisma.trainingAssessment.create({
      data: {
        businessId: tenant.businessId,
        courseId: dto.courseId,
        batchId: dto.batchId ?? null,
        title: dto.title.trim(),
        kind: dto.kind ?? 'TEST',
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        durationMins: dto.durationMins ?? null,
        maxScore: max,
        passScore: dto.passScore ?? Math.round(max * 0.4),
        isFinal: dto.isFinal ?? dto.kind === 'FINAL',
        instructions: dto.instructions ?? null,
      },
    });
    await this.audit.log(tenant, user, 'TrainingAssessment', 'training.assessment.created', a.id, meta, { title: a.title });
    return a;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: AssessmentDto, meta: RequestMeta) {
    const a = await this.prisma.trainingAssessment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Assessment not found');
    if (dto.courseId && dto.courseId !== a.courseId) throw new BadRequestException('An assessment can’t move to another course');
    await assertTrainingRefs(this.prisma, tenant, { batch: dto.batchId });
    const max = dto.maxScore ?? a.maxScore;
    if ((dto.passScore ?? a.passScore) > max) throw new BadRequestException('Pass mark can’t be more than the maximum score');
    const updated = await this.prisma.trainingAssessment.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.kind !== undefined ? { kind: dto.kind } : {}),
        ...(dto.batchId !== undefined ? { batchId: dto.batchId } : {}),
        ...(dto.scheduledAt !== undefined ? { scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null } : {}),
        ...(dto.durationMins !== undefined ? { durationMins: dto.durationMins } : {}),
        ...(dto.maxScore !== undefined ? { maxScore: dto.maxScore } : {}),
        ...(dto.passScore !== undefined ? { passScore: dto.passScore } : {}),
        ...(dto.isFinal !== undefined ? { isFinal: dto.isFinal } : {}),
        ...(dto.instructions !== undefined ? { instructions: dto.instructions } : {}),
      },
    });
    await this.audit.log(tenant, user, 'TrainingAssessment', 'training.assessment.updated', id, meta);
    return updated;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.prisma.trainingAssessment.findFirst({ where: { id, businessId: tenant.businessId }, include: { results: { where: { status: { notIn: ['PENDING'] } }, select: { id: true } } } });
    if (!a) throw new NotFoundException('Assessment not found');
    if (a.results.length) throw new ConflictException('Scores are recorded for this assessment; it can’t be deleted');
    await this.prisma.trainingAssessment.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingAssessment', 'training.assessment.deleted', id, meta, { title: a.title });
    return { ok: true };
  }

  // ── Results ─────────────────────────────────────────────────────────────────
  private async candidates(a: { courseId: string; batchId: string | null }) {
    return this.prisma.trainingEnrollment.findMany({
      where: { courseId: a.courseId, ...(a.batchId ? { batchId: a.batchId } : {}), status: { not: 'DISCONTINUED' } },
      select: { id: true, learnerId: true, learner: { select: { code: true, customer: { select: { name: true } } } } },
    });
  }

  /** Everyone sitting the assessment, with their result if recorded. */
  async roster(tenant: TenantContext, user: AuthUser, id: string) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const a = await this.prisma.trainingAssessment.findFirst({
      where: { id, businessId: tenant.businessId, ...(staffIds ? { batch: { trainerId: { in: staffIds } } } : {}) },
      include: { course: { select: { id: true, name: true } }, batch: { select: { id: true, code: true } }, results: { include: { evaluator: { select: { name: true } } } } },
    });
    if (!a) throw new NotFoundException('Assessment not found');
    const people = await this.candidates(a);
    const byLearner = new Map(a.results.map((r) => [r.learnerId, r]));
    const extra = a.results.filter((r) => !people.some((p) => p.learnerId === r.learnerId));
    const extraNames = extra.length ? await this.prisma.trainingLearner.findMany({ where: { id: { in: extra.map((r) => r.learnerId) } }, select: { id: true, code: true, customer: { select: { name: true } } } }) : [];
    const { results: _r, ...rest } = a;
    return {
      ...rest,
      rows: [
        ...people.map((p) => ({ learnerId: p.learnerId, enrollmentId: p.id, code: p.learner.code, name: p.learner.customer.name, result: byLearner.get(p.learnerId) ?? null })),
        ...extraNames.map((l) => ({ learnerId: l.id, enrollmentId: byLearner.get(l.id)?.enrollmentId ?? null, code: l.code, name: l.customer.name, result: byLearner.get(l.id) ?? null })),
      ],
    };
  }

  /**
   * Records submissions and scores. A score makes the result Evaluated;
   * publishing turns evaluated results into Passed / Failed against the pass mark.
   */
  async saveResults(tenant: TenantContext, user: AuthUser, id: string, dto: ResultsDto, meta: RequestMeta) {
    await this.requireAssessments(tenant);
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const a = await this.prisma.trainingAssessment.findFirst({ where: { id, businessId: tenant.businessId, ...(staffIds ? { batch: { trainerId: { in: staffIds } } } : {}) } });
    if (!a) throw new NotFoundException('Assessment not found');
    await assertTrainingRefs(this.prisma, tenant, { staff: dto.evaluatorId });
    const evaluatorId = dto.evaluatorId ?? staffIds?.[0] ?? null;
    const people = new Map((await this.candidates(a)).map((p) => [p.learnerId, p.id]));
    const existing = new Map((await this.prisma.trainingResult.findMany({ where: { assessmentId: id } })).map((r) => [r.learnerId, r]));
    await this.prisma.$transaction(async (tx) => {
      for (const row of dto.results) {
        if (!people.has(row.learnerId) && !existing.has(row.learnerId)) throw new BadRequestException('A learner in the list is not taking this assessment');
        if (row.score != null && row.score > a.maxScore) throw new BadRequestException(`Scores can be at most ${a.maxScore}`);
        const prev = existing.get(row.learnerId);
        if (prev?.status === 'CERTIFIED') continue; // locked while the certificate stands
        const score = row.score !== undefined ? row.score : (prev?.score ?? null);
        let status: Prisma.TrainingResultCreateInput['status'] = row.status ?? prev?.status ?? 'PENDING';
        if (row.score != null && row.score !== prev?.score) status = 'EVALUATED';
        if (row.score === null) status = row.status ?? (prev?.submittedAt ? 'SUBMITTED' : 'PENDING');
        if (dto.publish && score != null) status = score >= a.passScore ? 'PASSED' : 'FAILED';
        const pct = score != null ? (score / a.maxScore) * 100 : null;
        const data = {
          status,
          score,
          grade: pct != null ? gradeFor(pct) : null,
          remarks: row.remarks !== undefined ? row.remarks : (prev?.remarks ?? null),
          submittedAt: status === 'PENDING' ? null : (prev?.submittedAt ?? new Date()),
          evaluatedAt: score != null ? (row.score !== undefined && row.score !== prev?.score ? new Date() : (prev?.evaluatedAt ?? new Date())) : null,
          evaluatorId: score != null ? (row.score !== undefined && row.score !== prev?.score ? evaluatorId : (prev?.evaluatorId ?? evaluatorId)) : null,
        };
        await tx.trainingResult.upsert({
          where: { assessmentId_learnerId: { assessmentId: id, learnerId: row.learnerId } },
          create: { ...data, businessId: tenant.businessId, assessmentId: id, learnerId: row.learnerId, enrollmentId: people.get(row.learnerId) ?? null },
          update: data,
        });
      }
    });
    await this.audit.log(tenant, user, 'TrainingAssessment', dto.publish ? 'training.results.published' : 'training.results.saved', id, meta, { rows: dto.results.length });
    return this.roster(tenant, user, id);
  }

  async listResults(tenant: TenantContext, user: AuthUser, q: ResultQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.TrainingResultWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { assessment: { batch: { trainerId: { in: staffIds } } } } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.courseId ? { assessment: { courseId: q.courseId } } : {}),
      ...(term ? { OR: [{ learner: { customer: { name: { contains: term, mode: 'insensitive' } } } }, { assessment: { title: { contains: term, mode: 'insensitive' } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingResultOrderByWithRelationInput>(q, { score: (d) => ({ score: { sort: d, nulls: 'last' } }), updatedAt: (d) => ({ updatedAt: d }) }, { updatedAt: 'desc' });
    const [rows, total, counts] = await Promise.all([
      this.prisma.trainingResult.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          learner: { select: { id: true, code: true, customer: { select: { name: true } } } },
          assessment: { select: { id: true, title: true, kind: true, maxScore: true, passScore: true, course: { select: { name: true } } } },
          evaluator: { select: { name: true } },
        },
      }),
      this.prisma.trainingResult.count({ where }),
      this.prisma.trainingResult.groupBy({ by: ['status'], where: { businessId: tenant.businessId }, _count: true }),
    ]);
    return { ...paged(rows, total, page, pageSize), counts: Object.fromEntries(counts.map((c) => [c.status, c._count])) };
  }

  // ── Certificates ────────────────────────────────────────────────────────────
  /**
   * Course completion check for one admission: the course issues certificates,
   * the admission is completed, attendance meets the course minimum and (when
   * assessments are on) the final assessment is passed.
   */
  private async eligibility(tenant: TenantContext, enrollmentId: string, assessmentsOn: boolean, db: Db = this.prisma) {
    const e = await db.trainingEnrollment.findFirst({
      where: { id: enrollmentId, businessId: tenant.businessId },
      include: {
        course: { select: { id: true, name: true, certification: true, minAttendance: true, totalHours: true } },
        learner: { select: { id: true, code: true, customer: { select: { name: true } } } },
        batch: { select: { id: true, code: true, status: true } },
        certificates: { where: { status: 'ISSUED' }, select: { id: true, number: true } },
        results: { include: { assessment: { select: { isFinal: true, maxScore: true } } } },
      },
    });
    if (!e) throw new NotFoundException('Admission not found');
    const attendance = e.batchId ? await db.trainingAttendance.findMany({ where: { learnerId: e.learnerId, session: { batchId: e.batchId } }, select: { status: true } }) : [];
    const att = attendancePct(attendance);
    const finals = await db.trainingAssessment.count({ where: { courseId: e.courseId, isFinal: true, OR: [{ batchId: null }, { batchId: e.batchId }] } });
    const finalResult = e.results.find((r) => r.assessment.isFinal && ['PASSED', 'CERTIFIED'].includes(r.status));
    const reasons: string[] = [];
    if (!e.course.certification) reasons.push('This course doesn’t issue certificates');
    if (e.certificates.length) reasons.push(`Already certified (${e.certificates[0].number})`);
    if (e.status === 'DISCONTINUED') reasons.push('Admission discontinued');
    if (e.status !== 'COMPLETED' && e.batch?.status !== 'COMPLETED') reasons.push('Course not completed yet');
    if (att != null && att < e.course.minAttendance) reasons.push(`Attendance ${att}% (needs ${e.course.minAttendance}%)`);
    if (assessmentsOn && finals > 0 && !finalResult) reasons.push('Final assessment not passed');
    const scorePct = finalResult?.score != null ? Math.round((finalResult.score / finalResult.assessment.maxScore) * 1000) / 10 : null;
    return { e, reasons, attendancePct: att, scorePct, finalResultId: finalResult?.id ?? null };
  }

  async eligible(tenant: TenantContext, user: AuthUser) {
    const s = await this.settings(tenant);
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const enrollments = await this.prisma.trainingEnrollment.findMany({
      where: { businessId: tenant.businessId, status: { in: ['ACTIVE', 'COMPLETED'] }, course: { certification: true }, certificates: { none: { status: 'ISSUED' } }, ...(staffIds ? { batch: { trainerId: { in: staffIds } } } : {}) },
      orderBy: { admissionDate: 'desc' },
      take: 200,
      select: { id: true },
    });
    const out = [];
    for (const { id } of enrollments) {
      const r = await this.eligibility(tenant, id, s.assessmentsEnabled);
      out.push({
        enrollmentId: id,
        number: r.e.number,
        learner: { id: r.e.learner.id, code: r.e.learner.code, name: r.e.learner.customer.name },
        course: r.e.course.name,
        batch: r.e.batch?.code ?? null,
        status: r.e.status,
        attendancePct: r.attendancePct,
        scorePct: r.scorePct,
        eligible: r.reasons.length === 0,
        reasons: r.reasons,
      });
    }
    return out.sort((a, b) => Number(b.eligible) - Number(a.eligible));
  }

  async issue(tenant: TenantContext, user: AuthUser, dto: IssueCertificateDto, meta: RequestMeta) {
    const s = await this.settings(tenant);
    if (!s.certificatesEnabled) throw new BadRequestException('Certificates are switched off for this subcategory (Training settings)');
    const year = new Date().getUTCFullYear();
    const prefix = `${s.certificatePrefix}-${SUBCATEGORIES[s.sub].code}-${year}-`;
    const cert = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `training-cert-${tenant.businessId}`);
      const r = await this.eligibility(tenant, dto.enrollmentId, s.assessmentsEnabled, tx);
      if (r.reasons.length) throw new BadRequestException(`Not eligible: ${r.reasons.join('; ')}`);
      const count = await tx.trainingCertificate.count({ where: { businessId: tenant.businessId, number: { startsWith: prefix } } });
      const c = await tx.trainingCertificate.create({
        data: {
          businessId: tenant.businessId,
          number: `${prefix}${String(count + 1).padStart(4, '0')}`,
          verifyCode: verifyCode(),
          learnerId: r.e.learnerId,
          enrollmentId: r.e.id,
          courseId: r.e.courseId,
          grade: r.scorePct != null ? gradeFor(r.scorePct) : null,
          scorePct: r.scorePct,
          attendancePct: r.attendancePct,
          issuedByUserId: user.id,
        },
      });
      if (r.finalResultId) await tx.trainingResult.update({ where: { id: r.finalResultId }, data: { status: 'CERTIFIED' } });
      if (r.e.status !== 'COMPLETED') await tx.trainingEnrollment.update({ where: { id: r.e.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
      return c;
    });
    await this.audit.log(tenant, user, 'TrainingCertificate', 'training.certificate.issued', cert.id, meta, { number: cert.number });
    return this.getCertificate(tenant, cert.id);
  }

  async revoke(tenant: TenantContext, user: AuthUser, id: string, dto: RevokeDto, meta: RequestMeta) {
    const c = await this.prisma.trainingCertificate.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Certificate not found');
    if (c.status === 'REVOKED') throw new BadRequestException('Already revoked');
    await this.prisma.$transaction(async (tx) => {
      await tx.trainingCertificate.update({ where: { id }, data: { status: 'REVOKED', revokedAt: new Date(), revokeReason: dto.reason } });
      await tx.trainingResult.updateMany({ where: { enrollmentId: c.enrollmentId, status: 'CERTIFIED' }, data: { status: 'PASSED' } });
    });
    await this.audit.log(tenant, user, 'TrainingCertificate', 'training.certificate.revoked', id, meta, { reason: dto.reason });
    return this.getCertificate(tenant, id);
  }

  async listCertificates(tenant: TenantContext, user: AuthUser, q: CertificateQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.TrainingCertificateWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { enrollment: { batch: { trainerId: { in: staffIds } } } } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(term ? { OR: [{ number: { contains: term, mode: 'insensitive' } }, { verifyCode: { contains: term.toUpperCase() } }, { learner: { customer: { name: { contains: term, mode: 'insensitive' } } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingCertificateOrderByWithRelationInput>(q, { issuedAt: (d) => ({ issuedAt: d }), number: (d) => ({ number: d }) }, { issuedAt: 'desc' });
    const [rows, total] = await Promise.all([
      this.prisma.trainingCertificate.findMany({
        where,
        orderBy,
        skip,
        take,
        include: { learner: { select: { id: true, code: true, customer: { select: { name: true } } } }, course: { select: { id: true, name: true } }, enrollment: { select: { number: true, batch: { select: { code: true } } } } },
      }),
      this.prisma.trainingCertificate.count({ where }),
    ]);
    return paged(rows, total, page, pageSize);
  }

  /** Printable certificate. */
  async getCertificate(tenant: TenantContext, id: string) {
    const c = await this.prisma.trainingCertificate.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        learner: { select: { id: true, code: true, customer: { select: { name: true } } } },
        course: { select: { id: true, name: true, totalHours: true, durationWeeks: true, deliveryMode: true } },
        enrollment: { select: { number: true, admissionDate: true, completedAt: true, batch: { select: { code: true, name: true, startDate: true, endDate: true, trainer: { select: { name: true } } } } } },
        business: { select: { name: true, legalName: true } },
      },
    });
    if (!c) throw new NotFoundException('Certificate not found');
    return c;
  }

  async verify(tenant: TenantContext, code: string) {
    const c = await this.prisma.trainingCertificate.findFirst({ where: { businessId: tenant.businessId, verifyCode: code.trim().toUpperCase() }, select: { id: true } });
    if (!c) throw new NotFoundException('No certificate with that code');
    return this.getCertificate(tenant, c.id);
  }
}
