import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import {
  TrainingAudit,
  assertTrainingRefs,
  attendancePct,
  learnerScope,
  myStaffIds,
  nextCode,
  optDay,
  outstandingOf,
  paged,
  paging,
  paymentStatus,
  sortBy,
  withFreshNumber,
} from './training-common';
import { CreateLearnerDto, DocumentDto, FeedbackDto, FeedbackQuery, LearnerDto, LearnerQuery } from './training.dto';

export interface LearnerDocument {
  name: string;
  url: string;
  addedAt: string;
}
const docsOf = (v: Prisma.JsonValue | null): LearnerDocument[] => (Array.isArray(v) ? (v as unknown as LearnerDocument[]) : []);

function profileData(dto: LearnerDto) {
  const { name: _n, phone: _p, email: _e, address: _a, dateOfBirth, ...rest } = dto;
  return { ...rest, ...(dateOfBirth !== undefined ? { dateOfBirth: optDay(dateOfBirth) } : {}) };
}

@Injectable()
export class LearnersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: LearnerQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.TrainingLearnerWhereInput = {
      businessId: tenant.businessId,
      ...learnerScope(staffIds),
      ...(q.status ? { status: q.status } : {}),
      ...(q.type ? { type: q.type } : {}),
      ...(q.courseId || q.batchId ? { enrollments: { some: { ...(q.courseId ? { courseId: q.courseId } : {}), ...(q.batchId ? { batchId: q.batchId } : {}) } } } : {}),
      ...(term
        ? {
            OR: [
              { code: { contains: term, mode: 'insensitive' } },
              { organization: { contains: term, mode: 'insensitive' } },
              { customer: { name: { contains: term, mode: 'insensitive' } } },
              { customer: { phone: { contains: term } } },
              { customer: { email: { contains: term, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const orderBy = sortBy<Prisma.TrainingLearnerOrderByWithRelationInput>(
      q,
      { name: (d) => ({ customer: { name: d } }), code: (d) => ({ code: d }), joinedAt: (d) => ({ joinedAt: d }), status: (d) => ({ status: d }) },
      { joinedAt: 'desc' },
    );
    const [rows, total, counts] = await Promise.all([
      this.prisma.trainingLearner.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          customer: { select: { name: true, phone: true, email: true } },
          enrollments: { orderBy: { admissionDate: 'desc' }, select: { id: true, status: true, progressPct: true, course: { select: { id: true, name: true } }, batch: { select: { id: true, code: true } } } },
          attendance: { select: { status: true } },
          fees: { select: { refundedAmount: true, invoice: { select: { status: true, total: true, amountPaid: true } } } },
        },
      }),
      this.prisma.trainingLearner.count({ where }),
      this.prisma.trainingLearner.groupBy({ by: ['status'], where: { businessId: tenant.businessId, ...learnerScope(staffIds) }, _count: true }),
    ]);
    return {
      ...paged(
        rows.map(({ attendance, fees, enrollments, customer, ...l }) => ({
          ...l,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          courses: enrollments.map((e) => ({ enrollmentId: e.id, id: e.course.id, name: e.course.name, batch: e.batch?.code ?? null, status: e.status, progressPct: e.progressPct })),
          progressPct: enrollments.length ? Math.round(enrollments.reduce((n, e) => n + e.progressPct, 0) / enrollments.length) : 0,
          attendancePct: attendancePct(attendance),
          outstanding: fees.reduce((n, f) => n + outstandingOf(f.invoice), 0),
        })),
        total,
        page,
        pageSize,
      ),
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
    };
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const l = await this.prisma.trainingLearner.findFirst({
      where: { id, businessId: tenant.businessId, ...learnerScope(staffIds) },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true, address: true, company: true } },
        lead: { select: { id: true, name: true, createdAt: true, source: { select: { name: true } } } },
        enrollments: {
          orderBy: { admissionDate: 'desc' },
          include: { course: { select: { id: true, name: true, code: true, minAttendance: true } }, batch: { select: { id: true, name: true, code: true, trainer: { select: { name: true } } } } },
        },
        attendance: {
          orderBy: { session: { startAt: 'desc' } },
          take: 200,
          select: { id: true, status: true, note: true, session: { select: { id: true, title: true, startAt: true, batch: { select: { code: true } } } } },
        },
        progress: { orderBy: [{ status: 'asc' }, { dueDate: 'asc' }], include: { assignment: { select: { title: true, maxScore: true } } } },
        results: { orderBy: { createdAt: 'desc' }, include: { assessment: { select: { title: true, kind: true, maxScore: true, passScore: true, course: { select: { name: true } } } } } },
        certificates: { orderBy: { issuedAt: 'desc' }, include: { course: { select: { name: true } } } },
        fees: {
          orderBy: { createdAt: 'desc' },
          include: { invoice: { select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true } }, course: { select: { name: true } } },
        },
        feedback: { orderBy: { createdAt: 'desc' }, include: { trainer: { select: { name: true } }, course: { select: { name: true } } } },
        sessions: { where: { kind: 'COACHING' }, orderBy: { startAt: 'desc' }, take: 30, select: { id: true, title: true, startAt: true, status: true } },
      },
    });
    if (!l) throw new NotFoundException('Learner not found');
    const payments = await this.prisma.payment.findMany({
      where: { businessId: tenant.businessId, customerId: l.customerId },
      orderBy: { date: 'desc' },
      take: 100,
      select: { id: true, date: true, amount: true, method: true, reference: true, note: true, invoice: { select: { number: true } } },
    });
    // Attendance per admission (sessions of the admission's batch).
    const perEnrollment = await Promise.all(
      l.enrollments.map(async (e) => {
        const rows = e.batchId ? await this.prisma.trainingAttendance.findMany({ where: { learnerId: l.id, session: { batchId: e.batchId } }, select: { status: true } }) : [];
        return [e.id, attendancePct(rows)] as const;
      }),
    );
    const att = new Map(perEnrollment);
    const { customer, attendance, fees, ...rest } = l;
    return {
      ...rest,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      customerId: customer.id,
      documents: docsOf(l.documents),
      enrollments: l.enrollments.map((e) => ({ ...e, attendancePct: att.get(e.id) ?? null })),
      attendance,
      attendancePct: attendancePct(attendance),
      attendanceCounts: ['PRESENT', 'LATE', 'ABSENT', 'EXCUSED'].map((s) => [s, attendance.filter((a) => a.status === s).length]),
      invoices: fees.map((f) => ({ ...f.invoice, kind: f.kind, course: f.course?.name ?? null, refundedAmount: f.refundedAmount, paymentStatus: paymentStatus(f.invoice, f.refundedAmount), outstanding: outstandingOf(f.invoice) })),
      payments,
      totals: {
        billed: fees.filter((f) => f.invoice.status !== 'VOID' || f.refundedAmount > 0).reduce((n, f) => n + f.invoice.total, 0),
        paid: payments.reduce((n, p) => n + p.amount, 0),
        outstanding: fees.reduce((n, f) => n + outstandingOf(f.invoice), 0),
      },
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateLearnerDto, meta: RequestMeta) {
    const learner = await withFreshNumber(() =>
      this.prisma.$transaction(async (tx) => {
        const c = await tx.customer.create({
          data: { businessId: tenant.businessId, name: dto.name.trim(), phone: dto.phone ?? null, email: dto.email ?? null, address: dto.address ?? null, company: dto.organization ?? null },
        });
        return tx.trainingLearner.create({
          data: { ...profileData(dto), businessId: tenant.businessId, customerId: c.id, code: await nextCode(tx, 'trainingLearner', tenant.businessId, 'LRN-', 4) },
        });
      }),
    );
    await this.audit.log(tenant, user, 'TrainingLearner', 'training.learner.created', learner.id, meta);
    return learner;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: LearnerDto, meta: RequestMeta) {
    const l = await this.prisma.trainingLearner.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!l) throw new NotFoundException('Learner not found');
    await this.prisma.$transaction(async (tx) => {
      const contact = {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
        ...(dto.organization !== undefined ? { company: dto.organization } : {}),
      };
      if (Object.keys(contact).length) await tx.customer.update({ where: { id: l.customerId }, data: contact });
      await tx.trainingLearner.update({ where: { id }, data: profileData(dto) });
    });
    await this.audit.log(tenant, user, 'TrainingLearner', 'training.learner.updated', id, meta);
    return this.get(tenant, user, id);
  }

  /** Only a learner with no admissions or invoices can be deleted; otherwise mark them Discontinued. */
  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const l = await this.prisma.trainingLearner.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { enrollments: true, fees: true } } } });
    if (!l) throw new NotFoundException('Learner not found');
    if (l._count.enrollments || l._count.fees) throw new ConflictException('This learner has admissions or invoices; set the status to Discontinued instead');
    await this.prisma.$transaction(async (tx) => {
      await tx.trainingLearner.delete({ where: { id } });
      const used = await tx.customer.findUnique({ where: { id: l.customerId }, select: { _count: { select: { invoices: true, payments: true, leads: true } } } });
      if (used && !used._count.invoices && !used._count.payments && !used._count.leads) await tx.customer.delete({ where: { id: l.customerId } });
    });
    await this.audit.log(tenant, user, 'TrainingLearner', 'training.learner.deleted', id, meta);
    return { ok: true };
  }

  async addDocument(tenant: TenantContext, user: AuthUser, id: string, dto: DocumentDto, meta: RequestMeta) {
    const l = await this.prisma.trainingLearner.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!l) throw new NotFoundException('Learner not found');
    const docs = docsOf(l.documents);
    if (docs.length >= 50) throw new BadRequestException('At most 50 documents per learner');
    docs.push({ name: dto.name.trim(), url: dto.url.trim(), addedAt: new Date().toISOString() });
    await this.prisma.trainingLearner.update({ where: { id }, data: { documents: docs as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'TrainingLearner', 'training.learner.document.added', id, meta, { name: dto.name });
    return docs;
  }

  async removeDocument(tenant: TenantContext, user: AuthUser, id: string, index: number, meta: RequestMeta) {
    const l = await this.prisma.trainingLearner.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!l) throw new NotFoundException('Learner not found');
    const docs = docsOf(l.documents);
    if (index < 0 || index >= docs.length) throw new NotFoundException('Document not found');
    const [removed] = docs.splice(index, 1);
    await this.prisma.trainingLearner.update({ where: { id }, data: { documents: docs as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'TrainingLearner', 'training.learner.document.removed', id, meta, { name: removed.name });
    return docs;
  }

  // ── Learner feedback ────────────────────────────────────────────────────────
  async listFeedback(tenant: TenantContext, user: AuthUser, q: FeedbackQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.TrainingFeedbackWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { trainerId: { in: staffIds } } : {}),
      ...(q.trainerId ? { trainerId: q.trainerId } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.learnerId ? { learnerId: q.learnerId } : {}),
      ...(q.rating ? { rating: q.rating } : {}),
      ...(term ? { OR: [{ comment: { contains: term, mode: 'insensitive' } }, { learner: { customer: { name: { contains: term, mode: 'insensitive' } } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingFeedbackOrderByWithRelationInput>(q, { createdAt: (d) => ({ createdAt: d }), rating: (d) => ({ rating: d }) }, { createdAt: 'desc' });
    const [rows, total, avg] = await Promise.all([
      this.prisma.trainingFeedback.findMany({
        where,
        orderBy,
        skip,
        take,
        include: { learner: { select: { id: true, customer: { select: { name: true } } } }, trainer: { select: { id: true, name: true } }, course: { select: { id: true, name: true } } },
      }),
      this.prisma.trainingFeedback.count({ where }),
      this.prisma.trainingFeedback.aggregate({ where, _avg: { rating: true } }),
    ]);
    return { ...paged(rows, total, page, pageSize), average: avg._avg.rating ? Math.round(avg._avg.rating * 10) / 10 : null };
  }

  async createFeedback(tenant: TenantContext, user: AuthUser, dto: FeedbackDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { learner: dto.learnerId, course: dto.courseId, staff: dto.trainerId, session: dto.sessionId });
    const f = await this.prisma.trainingFeedback.create({
      data: { businessId: tenant.businessId, learnerId: dto.learnerId, courseId: dto.courseId ?? null, trainerId: dto.trainerId ?? null, sessionId: dto.sessionId ?? null, rating: dto.rating, comment: dto.comment ?? null },
    });
    await this.audit.log(tenant, user, 'TrainingFeedback', 'training.feedback.created', f.id, meta, { rating: dto.rating });
    return f;
  }

  async removeFeedback(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const f = await this.prisma.trainingFeedback.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!f) throw new NotFoundException('Feedback not found');
    await this.prisma.trainingFeedback.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingFeedback', 'training.feedback.deleted', id, meta);
    return { ok: true };
  }

  /** Trainers may only open learners they teach. */
  async assertVisible(tenant: TenantContext, user: AuthUser, learnerId: string) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    if (!staffIds) return;
    const ok = await this.prisma.trainingLearner.findFirst({ where: { id: learnerId, businessId: tenant.businessId, ...learnerScope(staffIds) }, select: { id: true } });
    if (!ok) throw new ForbiddenException('This learner is not in your batches');
  }
}

