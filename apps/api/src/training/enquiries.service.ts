import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LeadStage, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import {
  DAY_MS,
  TrainingAudit,
  assertTrainingRefs,
  day,
  nextAdmissionNumber,
  nextCode,
  paged,
  paging,
  sortBy,
  startOfTodayIst,
  todayDate,
  userNames,
  withFreshNumber,
} from './training-common';
import { ScheduleService } from './schedule.service';
import { raiseAdmissionInvoices, recordPayment } from './billing-core';
import { AdmissionTermsDto, AdmitDto, CreateEnquiryDto, DemoDto, EnquiryDto, EnquiryQuery, EnrollmentDto, EnrollmentQuery, FollowUpDto, UpdateEnrollmentDto } from './training.dto';

/** Enquiry statuses are Sales lead stages with training labels. */
export const ENQUIRY_LABEL: Record<LeadStage, string> = {
  NEW: 'New Enquiry',
  CONTACTED: 'Follow Up',
  QUALIFIED: 'Demo Scheduled',
  PROPOSAL: 'Interested',
  WON: 'Admission Confirmed',
  LOST: 'Not Interested',
};

interface EnquiryFields {
  courseId?: string | null;
  learnerType?: string;
  preferredMode?: string | null;
  background?: string | null;
}

const fieldsOf = (v: Prisma.JsonValue | null): EnquiryFields => (v && typeof v === 'object' && !Array.isArray(v) ? (v as EnquiryFields) : {});

@Injectable()
export class EnquiriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
    private readonly schedule: ScheduleService,
  ) {}

  // ── Enquiries ───────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, q: EnquiryQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const now = new Date();
    const where: Prisma.LeadWhereInput = {
      businessId: tenant.businessId,
      ...(q.status ? { stage: q.status } : {}),
      ...(q.sourceId ? { sourceId: q.sourceId } : {}),
      ...(q.courseId ? { customFields: { path: ['courseId'], equals: q.courseId } } : {}),
      ...(q.followUp === 'due' ? { followUpAt: { lte: now }, stage: { notIn: ['WON', 'LOST'] } } : {}),
      ...(q.followUp === 'upcoming' ? { followUpAt: { gt: now } } : {}),
      ...(q.followUp === 'none' ? { followUpAt: null, stage: { notIn: ['WON', 'LOST'] } } : {}),
      ...(term
        ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { phone: { contains: term } }, { email: { contains: term, mode: 'insensitive' } }, { company: { contains: term, mode: 'insensitive' } }] }
        : {}),
    };
    const orderBy = sortBy<Prisma.LeadOrderByWithRelationInput>(
      q,
      { createdAt: (d) => ({ createdAt: d }), name: (d) => ({ name: d }), followUpAt: (d) => ({ followUpAt: { sort: d, nulls: 'last' } }), status: (d) => ({ stage: d }) },
      { createdAt: 'desc' },
    );
    const [rows, total, counts] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        orderBy,
        skip,
        take,
        select: {
          id: true, name: true, phone: true, email: true, company: true, stage: true, followUpAt: true, createdAt: true, convertedAt: true, customFields: true, value: true,
          source: { select: { id: true, name: true } },
          trainingSessions: { where: { startAt: { gte: now }, status: { in: ['SCHEDULED', 'RESCHEDULED'] } }, orderBy: { startAt: 'asc' }, take: 1, select: { id: true, kind: true, startAt: true } },
          trainingEnrollments: { select: { id: true, number: true, learnerId: true } },
        },
      }),
      this.prisma.lead.count({ where }),
      this.prisma.lead.groupBy({ by: ['stage'], where: { businessId: tenant.businessId }, _count: true }),
    ]);
    const courses = await this.courseNames(tenant, rows.map((r) => fieldsOf(r.customFields).courseId));
    return {
      ...paged(
        rows.map(({ customFields, trainingSessions, trainingEnrollments, stage, ...r }) => {
          const f = fieldsOf(customFields);
          return {
            ...r,
            status: stage,
            course: f.courseId ? (courses.get(f.courseId) ?? null) : null,
            learnerType: f.learnerType ?? 'INDIVIDUAL',
            preferredMode: f.preferredMode ?? null,
            nextSession: trainingSessions[0] ?? null,
            admission: trainingEnrollments[0] ?? null,
          };
        }),
        total,
        page,
        pageSize,
      ),
      counts: Object.fromEntries(counts.map((c) => [c.stage, c._count])),
    };
  }

  private async courseNames(tenant: TenantContext, ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (!unique.length) return new Map<string, { id: string; name: string; code: string }>();
    const rows = await this.prisma.trainingCourse.findMany({ where: { businessId: tenant.businessId, id: { in: unique } }, select: { id: true, name: true, code: true } });
    return new Map(rows.map((r) => [r.id, r]));
  }

  async get(tenant: TenantContext, id: string) {
    const lead = await this.prisma.lead.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        source: { select: { id: true, name: true } },
        activities: { orderBy: { createdAt: 'desc' }, take: 100 },
        trainingSessions: { orderBy: { startAt: 'desc' }, include: { trainer: { select: { id: true, name: true } } } },
        trainingEnrollments: { include: { course: { select: { id: true, name: true } }, batch: { select: { id: true, name: true, code: true } } } },
        trainingLearners: { select: { id: true, code: true } },
      },
    });
    if (!lead) throw new NotFoundException('Enquiry not found');
    const f = fieldsOf(lead.customFields);
    const course = f.courseId ? await this.prisma.trainingCourse.findFirst({ where: { id: f.courseId, businessId: tenant.businessId }, select: { id: true, name: true, code: true, fee: true, admissionFee: true } }) : null;
    const names = await userNames(this.prisma, lead.activities.map((a) => a.actorUserId));
    const { stage, customFields: _cf, trainingSessions, trainingEnrollments, trainingLearners, activities, ...rest } = lead;
    return {
      ...rest,
      status: stage,
      course,
      learnerType: f.learnerType ?? 'INDIVIDUAL',
      preferredMode: f.preferredMode ?? null,
      background: f.background ?? null,
      activities: activities.map((a) => ({ ...a, actor: a.actorUserId ? (names.get(a.actorUserId) ?? null) : null })),
      sessions: trainingSessions,
      admissions: trainingEnrollments,
      learner: trainingLearners[0] ?? null,
    };
  }

  private fields(dto: EnquiryDto, current: EnquiryFields = {}): EnquiryFields {
    return {
      ...current,
      ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
      ...(dto.learnerType !== undefined ? { learnerType: dto.learnerType } : {}),
      ...(dto.preferredMode !== undefined ? { preferredMode: dto.preferredMode } : {}),
      ...(dto.background !== undefined ? { background: dto.background } : {}),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateEnquiryDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId, source: dto.sourceId });
    if (dto.status === 'WON') throw new BadRequestException('Confirm the admission from the enquiry to mark it Admission Confirmed');
    const lead = await this.prisma.lead.create({
      data: {
        businessId: tenant.businessId,
        branchId: tenant.branchId,
        name: dto.name.trim(),
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        company: dto.company ?? null,
        sourceId: dto.sourceId ?? null,
        stage: dto.status ?? 'NEW',
        value: dto.value ?? null,
        notes: dto.notes ?? null,
        followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : null,
        ownerUserId: user.id,
        customFields: this.fields(dto) as Prisma.InputJsonValue,
        activities: { create: { businessId: tenant.businessId, type: 'CREATED', content: 'Enquiry created', actorUserId: user.id } },
      },
    });
    await this.audit.log(tenant, user, 'Lead', 'training.enquiry.created', lead.id, meta);
    return this.get(tenant, lead.id);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: EnquiryDto, meta: RequestMeta) {
    const lead = await this.prisma.lead.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!lead) throw new NotFoundException('Enquiry not found');
    await assertTrainingRefs(this.prisma, tenant, { course: dto.courseId, source: dto.sourceId });
    if (dto.status === 'WON' && lead.stage !== 'WON') throw new BadRequestException('Use “Confirm admission” to mark an enquiry Admission Confirmed');
    if (lead.stage === 'WON' && dto.status && dto.status !== 'WON') throw new BadRequestException('This enquiry already has a confirmed admission');
    await this.prisma.$transaction(async (tx) => {
      await tx.lead.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.email !== undefined ? { email: dto.email } : {}),
          ...(dto.company !== undefined ? { company: dto.company } : {}),
          ...(dto.sourceId !== undefined ? { sourceId: dto.sourceId } : {}),
          ...(dto.status !== undefined ? { stage: dto.status } : {}),
          ...(dto.value !== undefined ? { value: dto.value } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(dto.lostReason !== undefined ? { lostReason: dto.lostReason } : {}),
          ...(dto.followUpAt !== undefined ? { followUpAt: dto.followUpAt ? new Date(dto.followUpAt) : null } : {}),
          customFields: this.fields(dto, fieldsOf(lead.customFields)) as Prisma.InputJsonValue,
        },
      });
      if (dto.status && dto.status !== lead.stage) {
        await tx.activity.create({ data: { businessId: tenant.businessId, leadId: id, type: 'STAGE_CHANGE', content: `${ENQUIRY_LABEL[lead.stage]} → ${ENQUIRY_LABEL[dto.status]}`, actorUserId: user.id } });
      }
    });
    await this.audit.log(tenant, user, 'Lead', 'training.enquiry.updated', id, meta);
    return this.get(tenant, id);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const lead = await this.prisma.lead.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true, _count: { select: { trainingEnrollments: true } } } });
    if (!lead) throw new NotFoundException('Enquiry not found');
    if (lead._count.trainingEnrollments) throw new ConflictException('This enquiry has an admission; it can’t be deleted');
    await this.prisma.lead.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Lead', 'training.enquiry.deleted', id, meta);
    return { ok: true };
  }

  async followUp(tenant: TenantContext, user: AuthUser, id: string, dto: FollowUpDto, meta: RequestMeta) {
    const lead = await this.prisma.lead.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!lead) throw new NotFoundException('Enquiry not found');
    if (dto.status === 'WON') throw new BadRequestException('Use “Confirm admission” to mark an enquiry Admission Confirmed');
    await this.prisma.$transaction(async (tx) => {
      await tx.activity.create({ data: { businessId: tenant.businessId, leadId: id, type: dto.type, content: dto.note, actorUserId: user.id } });
      const stage = dto.status ?? (lead.stage === 'NEW' ? 'CONTACTED' : lead.stage);
      await tx.lead.update({
        where: { id },
        data: { stage: lead.stage === 'WON' ? 'WON' : stage, ...(dto.nextFollowUpAt !== undefined ? { followUpAt: dto.nextFollowUpAt ? new Date(dto.nextFollowUpAt) : null } : {}) },
      });
      if (lead.stage !== 'WON' && stage !== lead.stage) {
        await tx.activity.create({ data: { businessId: tenant.businessId, leadId: id, type: 'STAGE_CHANGE', content: `${ENQUIRY_LABEL[lead.stage]} → ${ENQUIRY_LABEL[stage]}`, actorUserId: user.id } });
      }
    });
    await this.audit.log(tenant, user, 'Lead', 'training.enquiry.followup', id, meta, { type: dto.type });
    return this.get(tenant, id);
  }

  /** Books a demo class or counselling session for an enquiry (shows on the calendar). */
  async scheduleDemo(tenant: TenantContext, user: AuthUser, id: string, dto: DemoDto, meta: RequestMeta) {
    const lead = await this.prisma.lead.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!lead) throw new NotFoundException('Enquiry not found');
    const courseId = dto.courseId ?? fieldsOf(lead.customFields).courseId ?? null;
    await assertTrainingRefs(this.prisma, tenant, { staff: dto.trainerId, course: courseId });
    const startAt = new Date(dto.startAt);
    const session = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', `training-schedule-${tenant.businessId}`);
      await this.schedule.assertNoClashes(tx, tenant, {
        trainerId: dto.trainerId, room: dto.room, mode: dto.mode ?? 'OFFLINE',
        startAt, endAt: new Date(startAt.getTime() + dto.durationMins * 60_000),
      });
      const s = await tx.trainingSession.create({
        data: {
          businessId: tenant.businessId,
          kind: dto.kind,
          title: `${dto.kind === 'DEMO' ? 'Demo class' : 'Counselling'}: ${lead.name}`,
          leadId: id,
          courseId,
          trainerId: dto.trainerId ?? null,
          startAt,
          endAt: new Date(startAt.getTime() + dto.durationMins * 60_000),
          mode: dto.mode ?? 'OFFLINE',
          room: dto.room ?? null,
          meetingLink: dto.meetingLink ?? null,
          notes: dto.notes ?? null,
          createdByUserId: user.id,
        },
      });
      const stage: LeadStage = lead.stage === 'WON' || lead.stage === 'PROPOSAL' ? lead.stage : 'QUALIFIED';
      await tx.lead.update({ where: { id }, data: { stage, followUpAt: startAt } });
      await tx.activity.create({
        data: { businessId: tenant.businessId, leadId: id, type: 'MEETING', content: `${dto.kind === 'DEMO' ? 'Demo class' : 'Counselling session'} booked for ${startAt.toISOString()}`, actorUserId: user.id },
      });
      if (stage !== lead.stage)
        await tx.activity.create({ data: { businessId: tenant.businessId, leadId: id, type: 'STAGE_CHANGE', content: `${ENQUIRY_LABEL[lead.stage]} → ${ENQUIRY_LABEL[stage]}`, actorUserId: user.id } });
      return s;
    });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.demo.scheduled', session.id, meta, { enquiry: id });
    return this.get(tenant, id);
  }

  /**
   * Admission: enquiry → learner (Sales customer + learner profile) → admission
   * to a course and batch → fee invoice(s) → optional first payment. The
   * enquiry becomes "Admission Confirmed" and is linked to the learner.
   */
  async admit(tenant: TenantContext, user: AuthUser, id: string, dto: AdmitDto, meta: RequestMeta) {
    const lead = await this.prisma.lead.findFirst({ where: { id, businessId: tenant.businessId }, include: { trainingEnrollments: { select: { id: true } } } });
    if (!lead) throw new NotFoundException('Enquiry not found');
    if (lead.trainingEnrollments.length) throw new ConflictException('This enquiry is already admitted');
    if (lead.stage === 'LOST') throw new BadRequestException('Re-open the enquiry (change its status) before confirming an admission');
    const f = fieldsOf(lead.customFields);
    const result = await withFreshNumber(() =>
      this.prisma.$transaction(async (tx) => {
        let customerId = lead.customerId;
        if (customerId && !(await tx.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId }, select: { id: true } }))) customerId = null;
        if (!customerId) {
          const c = await tx.customer.create({ data: { businessId: tenant.businessId, name: lead.name, phone: lead.phone, email: lead.email, company: lead.company } });
          customerId = c.id;
        }
        let learner = await tx.trainingLearner.findUnique({ where: { customerId } });
        if (!learner) {
          const type = dto.learnerType ?? (f.learnerType === 'CORPORATE' ? 'CORPORATE' : 'INDIVIDUAL');
          learner = await tx.trainingLearner.create({
            data: {
              businessId: tenant.businessId,
              customerId,
              code: await nextCode(tx, 'trainingLearner', tenant.businessId, 'LRN-', 4),
              type,
              organization: dto.organization ?? lead.company ?? null,
              education: dto.education ?? f.background ?? null,
              occupation: dto.occupation ?? null,
              objectives: dto.objectives ?? null,
              leadId: id,
            },
          });
        }
        const enrollment = await this.createAdmission(tx, tenant, user, learner.id, customerId, learner.type === 'CORPORATE', dto, id);
        await tx.lead.update({ where: { id }, data: { stage: 'WON', customerId, convertedAt: new Date(), followUpAt: null } });
        await tx.activity.create({ data: { businessId: tenant.businessId, leadId: id, type: 'CONVERTED', content: `Admission ${enrollment.number} confirmed`, actorUserId: user.id } });
        if (lead.stage !== 'WON')
          await tx.activity.create({ data: { businessId: tenant.businessId, leadId: id, type: 'STAGE_CHANGE', content: `${ENQUIRY_LABEL[lead.stage]} → ${ENQUIRY_LABEL.WON}`, actorUserId: user.id } });
        return { learnerId: learner.id, enrollment };
      }, { timeout: 30_000 }),
    );
    await this.audit.log(tenant, user, 'TrainingEnrollment', 'training.admission.confirmed', result.enrollment.id, meta, { enquiry: id, number: result.enrollment.number });
    return result;
  }

  /** Creates the admission (+ invoices + first payment) inside a transaction. */
  async createAdmission(
    tx: Prisma.TransactionClient,
    tenant: TenantContext,
    user: AuthUser,
    learnerId: string,
    customerId: string,
    corporate: boolean,
    dto: AdmissionTermsDto,
    leadId: string | null,
  ) {
    const course = await tx.trainingCourse.findFirst({ where: { id: dto.courseId, businessId: tenant.businessId } });
    if (!course) throw new BadRequestException('Course does not belong to this business');
    if (course.status === 'ARCHIVED' || course.status === 'DRAFT') throw new BadRequestException(`“${course.name}” is ${course.status.toLowerCase()}; publish it before admitting learners`);
    const seats = dto.seats ?? 1;
    if (dto.batchId) {
      const batch = await tx.trainingBatch.findFirst({ where: { id: dto.batchId, businessId: tenant.businessId } });
      if (!batch) throw new BadRequestException('Batch does not belong to this business');
      if (batch.courseId !== course.id) throw new BadRequestException('That batch belongs to a different course');
      if (batch.status === 'COMPLETED' || batch.status === 'CANCELLED') throw new BadRequestException(`Batch ${batch.code} is ${batch.status.toLowerCase()}`);
      // Serialise admissions per batch so the last seat can't be taken twice.
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `training-batch-${batch.id}`);
      const used = await tx.trainingEnrollment.aggregate({ where: { batchId: batch.id, status: { in: ['ACTIVE', 'ON_HOLD'] } }, _sum: { seats: true } });
      if ((used._sum.seats ?? 0) + seats > batch.capacity) throw new ConflictException(`Batch ${batch.code} is full (${batch.capacity} seats)`);
    }
    const fee = dto.fee ?? course.fee;
    const discount = dto.discount ?? 0;
    if (discount > fee * seats) throw new BadRequestException('Discount cannot be more than the course fee');
    const admissionDate = dto.admissionDate ? day(dto.admissionDate) : todayDate();
    const enrollment = await tx.trainingEnrollment.create({
      data: {
        businessId: tenant.businessId,
        number: await nextAdmissionNumber(tx, tenant.businessId),
        learnerId,
        courseId: course.id,
        batchId: dto.batchId ?? null,
        leadId,
        admissionDate,
        seats,
        fee,
        discount,
        admissionFee: dto.admissionFee ?? course.admissionFee,
        paymentPlan: dto.paymentPlan ?? 'FULL',
        installments: dto.paymentPlan === 'INSTALLMENTS' ? (dto.installments ?? 2) : 1,
        notes: dto.notes ?? null,
      },
    });
    await tx.trainingLearner.update({ where: { id: learnerId }, data: { status: 'ACTIVE' } });
    if (dto.raiseInvoice !== false) {
      const invoices = await raiseAdmissionInvoices(tx, tenant, enrollment, course, customerId, corporate);
      if (dto.payment) await recordPayment(tx, tenant, user.id, invoices[0].id, { ...dto.payment, note: dto.payment.note ?? 'Paid at admission' });
    }
    return enrollment;
  }

  // ── Admissions (all enrollments) ────────────────────────────────────────────
  async listAdmissions(tenant: TenantContext, q: EnrollmentQuery, staffIds: string[] | null) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.TrainingEnrollmentWhereInput = {
      businessId: tenant.businessId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.batchId ? { batchId: q.batchId } : {}),
      ...(staffIds ? { batch: { trainerId: { in: staffIds } } } : {}),
      ...(term ? { OR: [{ number: { contains: term, mode: 'insensitive' } }, { learner: { customer: { name: { contains: term, mode: 'insensitive' } } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.TrainingEnrollmentOrderByWithRelationInput>(
      q,
      { admissionDate: (d) => ({ admissionDate: d }), number: (d) => ({ number: d }), progress: (d) => ({ progressPct: d }), fee: (d) => ({ fee: d }) },
      { admissionDate: 'desc' },
    );
    const [rows, total] = await Promise.all([
      this.prisma.trainingEnrollment.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          learner: { select: { id: true, code: true, type: true, customer: { select: { name: true, phone: true } } } },
          course: { select: { id: true, name: true, code: true } },
          batch: { select: { id: true, name: true, code: true } },
          lead: { select: { id: true, source: { select: { name: true } } } },
          fees: { select: { refundedAmount: true, invoice: { select: { total: true, amountPaid: true, status: true } } } },
        },
      }),
      this.prisma.trainingEnrollment.count({ where }),
    ]);
    return paged(
      rows.map(({ fees, ...r }) => {
        const billed = fees.filter((f) => f.invoice.status !== 'VOID').reduce((n, f) => n + f.invoice.total, 0);
        const paid = fees.reduce((n, f) => n + f.invoice.amountPaid, 0);
        return { ...r, billed, paid, outstanding: fees.filter((f) => f.invoice.status === 'SENT' || f.invoice.status === 'PARTIAL').reduce((n, f) => n + f.invoice.total - f.invoice.amountPaid, 0) };
      }),
      total,
      page,
      pageSize,
    );
  }

  async createEnrollment(tenant: TenantContext, user: AuthUser, dto: EnrollmentDto, meta: RequestMeta) {
    const learner = await this.prisma.trainingLearner.findFirst({ where: { id: dto.learnerId, businessId: tenant.businessId } });
    if (!learner) throw new BadRequestException('Learner does not belong to this business');
    const e = await withFreshNumber(() =>
      this.prisma.$transaction((tx) => this.createAdmission(tx, tenant, user, learner.id, learner.customerId, learner.type === 'CORPORATE', dto, null), { timeout: 30_000 }),
    );
    await this.audit.log(tenant, user, 'TrainingEnrollment', 'training.admission.created', e.id, meta, { number: e.number });
    return e;
  }

  async updateEnrollment(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateEnrollmentDto, meta: RequestMeta) {
    const e = await this.prisma.trainingEnrollment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!e) throw new NotFoundException('Admission not found');
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.batchId && dto.batchId !== e.batchId) {
        const batch = await tx.trainingBatch.findFirst({ where: { id: dto.batchId, businessId: tenant.businessId } });
        if (!batch) throw new BadRequestException('Batch does not belong to this business');
        if (batch.courseId !== e.courseId) throw new BadRequestException('That batch belongs to a different course');
        await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `training-batch-${batch.id}`);
        const used = await tx.trainingEnrollment.aggregate({ where: { batchId: batch.id, status: { in: ['ACTIVE', 'ON_HOLD'] } }, _sum: { seats: true } });
        if ((used._sum.seats ?? 0) + (dto.seats ?? e.seats) > batch.capacity) throw new ConflictException(`Batch ${batch.code} is full (${batch.capacity} seats)`);
      }
      const row = await tx.trainingEnrollment.update({
        where: { id },
        data: {
          ...(dto.batchId !== undefined ? { batchId: dto.batchId } : {}),
          ...(dto.status !== undefined ? { status: dto.status, completedAt: dto.status === 'COMPLETED' ? (e.completedAt ?? new Date()) : null } : {}),
          ...(dto.discount !== undefined ? { discount: dto.discount } : {}),
          ...(dto.seats !== undefined ? { seats: dto.seats } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
        },
      });
      // The learner's status follows their admissions: active if any is running, completed when all are.
      if (dto.status) {
        const all = await tx.trainingEnrollment.findMany({ where: { learnerId: e.learnerId }, select: { status: true } });
        const status = all.some((x) => x.status === 'ACTIVE')
          ? 'ACTIVE'
          : all.some((x) => x.status === 'ON_HOLD')
            ? 'ON_HOLD'
            : all.every((x) => x.status === 'DISCONTINUED')
              ? 'DISCONTINUED'
              : 'COMPLETED';
        await tx.trainingLearner.update({ where: { id: e.learnerId }, data: { status } });
      }
      return row;
    });
    await this.audit.log(tenant, user, 'TrainingEnrollment', 'training.admission.updated', id, meta, dto as unknown as Prisma.InputJsonValue);
    return updated;
  }

  async removeEnrollment(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const e = await this.prisma.trainingEnrollment.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { fees: true, certificates: true } } } });
    if (!e) throw new NotFoundException('Admission not found');
    if (e._count.fees || e._count.certificates) throw new ConflictException('This admission has invoices or a certificate; mark it Discontinued instead');
    await this.prisma.trainingEnrollment.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingEnrollment', 'training.admission.deleted', id, meta, { number: e.number });
    return { ok: true };
  }

  /** Follow-ups due today or overdue (dashboard). */
  async dueFollowUps(tenant: TenantContext) {
    const end = new Date(startOfTodayIst().getTime() + DAY_MS);
    return this.prisma.lead.findMany({
      where: { businessId: tenant.businessId, stage: { notIn: ['WON', 'LOST'] }, followUpAt: { lt: end } },
      orderBy: { followUpAt: 'asc' },
      take: 8,
      select: { id: true, name: true, phone: true, stage: true, followUpAt: true },
    });
  }
}
