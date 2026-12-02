import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { zonedParts } from '../common/timezone';
import { DAY_MS, Db, IST_MS, TrainingAudit, assertTrainingRefs, attendancePct, day, myStaffIds, paged, paging, requireAny, sortBy } from './training-common';
import { AttendanceDto, AttendanceReportQuery, CancelSessionDto, CreateSessionDto, RescheduleDto, SessionDto, SessionQuery, SessionStatusDto } from './training.dto';

const OPEN = ['SCHEDULED', 'RESCHEDULED', 'IN_PROGRESS'] as const;
const DAY_NAMES = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Availability {
  days: number[];
  from: string;
  to: string;
}

const sessionInclude = {
  batch: { select: { id: true, code: true, name: true } },
  course: { select: { id: true, name: true, code: true } },
  trainer: { select: { id: true, name: true } },
  learner: { select: { id: true, code: true, customer: { select: { name: true } } } },
  lead: { select: { id: true, name: true, phone: true } },
  _count: { select: { attendance: true } },
} satisfies Prisma.TrainingSessionInclude;

@Injectable()
export class ScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  private async tz(tenant: TenantContext) {
    const b = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { timezone: true } });
    return b?.timezone ?? 'Asia/Kolkata';
  }

  // ── Calendar & list ─────────────────────────────────────────────────────────
  async list(tenant: TenantContext, user: AuthUser, q: SessionQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const term = q.q?.trim();
    const now = new Date();
    const where: Prisma.TrainingSessionWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { trainerId: { in: staffIds } } : {}),
      ...(q.batchId ? { batchId: q.batchId } : {}),
      ...(q.trainerId ? { trainerId: q.trainerId } : {}),
      ...(q.learnerId ? { OR: [{ learnerId: q.learnerId }, { batch: { enrollments: { some: { learnerId: q.learnerId } } } }] } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.from || q.to ? { startAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lt: new Date(q.to) } : {}) } } : {}),
      ...(q.when === 'upcoming' ? { startAt: { gte: now }, status: { in: [...OPEN] } } : {}),
      ...(q.when === 'past' ? { startAt: { lt: now } } : {}),
      ...(term ? { AND: [{ OR: [{ title: { contains: term, mode: 'insensitive' } }, { topic: { contains: term, mode: 'insensitive' } }, { batch: { code: { contains: term, mode: 'insensitive' } } }] }] } : {}),
    };
    // Calendar view: everything in the visible range.
    if (q.from && q.to) {
      const rows = await this.prisma.trainingSession.findMany({ where, orderBy: { startAt: 'asc' }, take: 1000, include: sessionInclude });
      return { rows, total: rows.length, page: 1, pageSize: rows.length, pages: 1 };
    }
    const { skip, take, page, pageSize } = paging(q);
    const orderBy = sortBy<Prisma.TrainingSessionOrderByWithRelationInput>(q, { startAt: (d) => ({ startAt: d }), title: (d) => ({ title: d }), status: (d) => ({ status: d }) }, q.when === 'upcoming' ? { startAt: 'asc' } : { startAt: 'desc' });
    const [rows, total] = await Promise.all([
      this.prisma.trainingSession.findMany({ where, orderBy, skip, take, include: sessionInclude }),
      this.prisma.trainingSession.count({ where }),
    ]);
    return paged(rows, total, page, pageSize);
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId, ...(staffIds ? { trainerId: { in: staffIds } } : {}) }, include: sessionInclude });
    if (!s) throw new NotFoundException('Session not found');
    return s;
  }

  // ── Clash & availability checks ─────────────────────────────────────────────
  async assertNoClashes(db: Db, tenant: TenantContext, s: { id?: string; trainerId?: string | null; room?: string | null; mode?: string; startAt: Date; endAt: Date }) {
    const overlap = { businessId: tenant.businessId, status: { in: [...OPEN] }, startAt: { lt: s.endAt }, endAt: { gt: s.startAt }, ...(s.id ? { id: { not: s.id } } : {}) };
    if (s.trainerId) {
      const t = await db.trainingSession.findFirst({ where: { ...overlap, trainerId: s.trainerId }, select: { title: true, startAt: true, trainer: { select: { name: true } } } });
      if (t) throw new ConflictException(`${t.trainer?.name ?? 'The trainer'} already has “${t.title}” at that time`);
    }
    // Online rooms can host parallel sessions; physical rooms can't.
    if (s.room && s.mode !== 'ONLINE' && !/online|virtual/i.test(s.room)) {
      const r = await db.trainingSession.findFirst({ where: { ...overlap, room: s.room, mode: { not: 'ONLINE' } }, select: { title: true } });
      if (r) throw new ConflictException(`${s.room} is booked for “${r.title}” at that time`);
    }
  }

  /** Warnings (not errors) when a session falls outside the trainer's availability. */
  private async availabilityWarnings(tenant: TenantContext, trainerId: string | null | undefined, startAt: Date, endAt: Date): Promise<string[]> {
    if (!trainerId) return [];
    const t = await this.prisma.trainingStaff.findFirst({ where: { id: trainerId, businessId: tenant.businessId }, select: { name: true, availability: true, status: true } });
    if (!t) return [];
    const out: string[] = [];
    if (t.status !== 'ACTIVE') out.push(`${t.name} is marked ${t.status.toLowerCase().replace('_', ' ')}`);
    const a = t.availability as unknown as Availability | null;
    if (a?.days?.length) {
      const tz = await this.tz(tenant);
      const start = zonedParts(startAt, tz);
      const end = zonedParts(endAt, tz);
      const wd = start.weekday === 0 ? 7 : start.weekday;
      if (!a.days.includes(wd)) out.push(`${t.name} is not available on ${DAY_NAMES[wd]}s`);
      else if (start.hhmm < a.from || end.hhmm > a.to) out.push(`${t.name} is available ${a.from}–${a.to}`);
    }
    return out;
  }

  // ── Create / edit ───────────────────────────────────────────────────────────
  async create(tenant: TenantContext, user: AuthUser, dto: CreateSessionDto, meta: RequestMeta) {
    await assertTrainingRefs(this.prisma, tenant, { batch: dto.batchId, course: dto.courseId, staff: dto.trainerId, learner: dto.learnerId, lead: dto.leadId });
    const kind = dto.kind ?? 'CLASS';
    const batch = dto.batchId ? await this.prisma.trainingBatch.findUniqueOrThrow({ where: { id: dto.batchId } }) : null;
    if (batch && (batch.status === 'COMPLETED' || batch.status === 'CANCELLED')) throw new BadRequestException(`Batch ${batch.code} is ${batch.status.toLowerCase()}`);
    if (kind === 'CLASS' && !batch) throw new BadRequestException('Pick the batch for a class');
    if (kind === 'COACHING' && !dto.learnerId) throw new BadRequestException('Pick the learner for a one-to-one coaching session');
    if ((kind === 'DEMO' || kind === 'COUNSELLING') && !dto.leadId && !dto.learnerId) throw new BadRequestException('Pick the enquiry for a demo or counselling session');
    const base = {
      businessId: tenant.businessId,
      kind,
      title: dto.title.trim(),
      topic: dto.topic ?? null,
      batchId: batch?.id ?? null,
      courseId: dto.courseId ?? batch?.courseId ?? null,
      trainerId: dto.trainerId !== undefined ? dto.trainerId : (batch?.trainerId ?? null),
      learnerId: dto.learnerId ?? null,
      leadId: dto.leadId ?? null,
      mode: dto.mode ?? batch?.deliveryMode ?? 'OFFLINE',
      room: dto.room !== undefined ? dto.room : (batch?.venue ?? null),
      meetingLink: dto.meetingLink !== undefined ? dto.meetingLink : (batch?.meetingLink ?? null),
      notes: dto.notes ?? null,
      createdByUserId: user.id,
    };
    const starts = this.occurrences(new Date(dto.startAt), dto, await this.tz(tenant));
    const seriesId = starts.length > 1 ? randomUUID() : null;
    const created = await this.prisma.$transaction(async (tx) => {
      // One schedule change at a time per business, so two clashing bookings can't both pass the check.
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `training-schedule-${tenant.businessId}`);
      const rows = [];
      for (const startAt of starts) {
        const endAt = new Date(startAt.getTime() + dto.durationMins * 60_000);
        await this.assertNoClashes(tx, tenant, { trainerId: base.trainerId, room: base.room, mode: base.mode, startAt, endAt });
        rows.push(await tx.trainingSession.create({ data: { ...base, startAt, endAt, seriesId } }));
      }
      return rows;
    });
    const warnings = await this.availabilityWarnings(tenant, base.trainerId, created[0].startAt, created[0].endAt);
    await this.audit.log(tenant, user, 'TrainingSession', 'training.session.created', created[0].id, meta, { count: created.length, kind });
    return { sessions: created, warnings };
  }

  /** Start times for a one-off or recurring session (weekdays 1 = Monday … 7 = Sunday). */
  private occurrences(first: Date, dto: CreateSessionDto, tz: string): Date[] {
    const count = dto.repeat && dto.repeat !== 'NONE' ? (dto.repeatCount ?? 1) : 1;
    if (count <= 1) return [first];
    if (dto.repeat === 'DAILY') return Array.from({ length: count }, (_, i) => new Date(first.getTime() + i * DAY_MS));
    const firstWd = zonedParts(first, tz).weekday || 7;
    const days = dto.weekdays?.length ? dto.weekdays : [firstWd];
    const out: Date[] = [];
    for (let i = 0; out.length < count && i < 400; i++) {
      const d = new Date(first.getTime() + i * DAY_MS);
      const wd = zonedParts(d, tz).weekday || 7;
      if (days.includes(wd)) out.push(d);
    }
    return out;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: SessionDto, meta: RequestMeta) {
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Session not found');
    if (s.status === 'CANCELLED') throw new BadRequestException('This session is cancelled');
    await assertTrainingRefs(this.prisma, tenant, { batch: dto.batchId, course: dto.courseId, staff: dto.trainerId, learner: dto.learnerId, lead: dto.leadId });
    if (dto.startAt || dto.durationMins) throw new BadRequestException('Use Reschedule to change the time');
    const next = { trainerId: dto.trainerId !== undefined ? dto.trainerId : s.trainerId, room: dto.room !== undefined ? dto.room : s.room, mode: dto.mode ?? s.mode };
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `training-schedule-${tenant.businessId}`);
      if (s.status !== 'COMPLETED') await this.assertNoClashes(tx, tenant, { id, ...next, startAt: s.startAt, endAt: s.endAt });
      return tx.trainingSession.update({
        where: { id },
        data: {
          ...(dto.kind !== undefined ? { kind: dto.kind } : {}),
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.topic !== undefined ? { topic: dto.topic } : {}),
          ...(dto.batchId !== undefined ? { batchId: dto.batchId } : {}),
          ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
          ...(dto.learnerId !== undefined ? { learnerId: dto.learnerId } : {}),
          ...(dto.leadId !== undefined ? { leadId: dto.leadId } : {}),
          ...(dto.meetingLink !== undefined ? { meetingLink: dto.meetingLink } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          trainerId: next.trainerId,
          room: next.room,
          mode: next.mode,
        },
      });
    });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.session.updated', id, meta);
    return { session: updated, warnings: await this.availabilityWarnings(tenant, updated.trainerId, updated.startAt, updated.endAt) };
  }

  async reschedule(tenant: TenantContext, user: AuthUser, id: string, dto: RescheduleDto, meta: RequestMeta) {
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Session not found');
    if (s.status === 'COMPLETED' || s.status === 'CANCELLED') throw new BadRequestException(`A ${s.status.toLowerCase()} session can’t be rescheduled`);
    const startAt = new Date(dto.startAt);
    const endAt = new Date(startAt.getTime() + (dto.durationMins ?? Math.round((s.endAt.getTime() - s.startAt.getTime()) / 60_000)) * 60_000);
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `training-schedule-${tenant.businessId}`);
      await this.assertNoClashes(tx, tenant, { id, trainerId: s.trainerId, room: s.room, mode: s.mode, startAt, endAt });
      return tx.trainingSession.update({
        where: { id },
        data: { startAt, endAt, status: 'RESCHEDULED', originalStartAt: s.originalStartAt ?? s.startAt, rescheduleReason: dto.reason ?? null },
      });
    });
    if (s.leadId) await this.prisma.lead.updateMany({ where: { id: s.leadId, stage: { notIn: ['WON', 'LOST'] } }, data: { followUpAt: startAt } });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.session.rescheduled', id, meta, { from: s.startAt.toISOString(), to: startAt.toISOString() });
    return { session: updated, warnings: await this.availabilityWarnings(tenant, updated.trainerId, startAt, endAt) };
  }

  async cancel(tenant: TenantContext, user: AuthUser, id: string, dto: CancelSessionDto, meta: RequestMeta) {
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Session not found');
    if (s.status === 'COMPLETED') throw new BadRequestException('A completed session can’t be cancelled');
    const where: Prisma.TrainingSessionWhereInput =
      dto.following && s.seriesId
        ? { businessId: tenant.businessId, seriesId: s.seriesId, startAt: { gte: s.startAt }, status: { in: ['SCHEDULED', 'RESCHEDULED'] } }
        : { id };
    const res = await this.prisma.trainingSession.updateMany({ where, data: { status: 'CANCELLED', cancelReason: dto.reason } });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.session.cancelled', id, meta, { count: res.count, reason: dto.reason });
    return { cancelled: res.count };
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: SessionStatusDto, meta: RequestMeta) {
    const s = await this.assertOwnSession(tenant, user, id);
    if (s.status === 'CANCELLED') throw new BadRequestException('This session is cancelled');
    if (dto.status !== 'SCHEDULED' && s.startAt.getTime() > Date.now() + 60 * 60_000) throw new BadRequestException('This session hasn’t started yet');
    const updated = await this.prisma.trainingSession.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.session.status', id, meta, { status: dto.status });
    return updated;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { attendance: true } } } });
    if (!s) throw new NotFoundException('Session not found');
    if (s._count.attendance) throw new ConflictException('Attendance is recorded for this session; cancel it instead');
    await this.prisma.trainingSession.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.session.deleted', id, meta);
    return { ok: true };
  }

  /** Trainers (no "all data") can only work on their own sessions. */
  private async assertOwnSession(tenant: TenantContext, user: AuthUser, id: string) {
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Session not found');
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    if (staffIds && (!s.trainerId || !staffIds.includes(s.trainerId))) throw new ForbiddenException('This is not your session');
    return s;
  }

  // ── Attendance ──────────────────────────────────────────────────────────────
  /** Learners expected in a session with their attendance (if marked). */
  async roster(tenant: TenantContext, user: AuthUser, id: string) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const s = await this.prisma.trainingSession.findFirst({ where: { id, businessId: tenant.businessId, ...(staffIds ? { trainerId: { in: staffIds } } : {}) }, include: sessionInclude });
    if (!s) throw new NotFoundException('Session not found');
    const marked = await this.prisma.trainingAttendance.findMany({ where: { sessionId: id }, select: { learnerId: true, status: true, note: true, markedAt: true } });
    const learners = await this.expected(s);
    const map = new Map(marked.map((m) => [m.learnerId, m]));
    const extra = marked.filter((m) => !learners.some((l) => l.id === m.learnerId)).map((m) => m.learnerId);
    const extraRows = extra.length ? await this.prisma.trainingLearner.findMany({ where: { id: { in: extra } }, select: { id: true, code: true, customer: { select: { name: true } } } }) : [];
    return {
      session: s,
      learners: [...learners, ...extraRows].map((l) => ({ id: l.id, code: l.code, name: l.customer.name, status: map.get(l.id)?.status ?? null, note: map.get(l.id)?.note ?? null })),
    };
  }

  private async expected(s: { batchId: string | null; learnerId: string | null; startAt: Date }) {
    if (s.learnerId) return this.prisma.trainingLearner.findMany({ where: { id: s.learnerId }, select: { id: true, code: true, customer: { select: { name: true } } } });
    if (!s.batchId) return [];
    // Everyone admitted to the batch on or before the session day, except discontinued learners.
    return this.prisma.trainingLearner.findMany({
      where: { enrollments: { some: { batchId: s.batchId, status: { not: 'DISCONTINUED' }, admissionDate: { lte: day(new Date(s.startAt.getTime() + IST_MS).toISOString()) } } } },
      orderBy: { customer: { name: 'asc' } },
      select: { id: true, code: true, customer: { select: { name: true } } },
    });
  }

  async markAttendance(tenant: TenantContext, user: AuthUser, id: string, dto: AttendanceDto, meta: RequestMeta) {
    requireAny(tenant, user, ['training.attendance.mark', 'training.schedule.manage']);
    const s = await this.assertOwnSession(tenant, user, id);
    if (s.status === 'CANCELLED') throw new BadRequestException('This session is cancelled');
    if (s.startAt.getTime() > Date.now() + 60 * 60_000) throw new BadRequestException('Attendance can be marked once the session starts');
    const allowed = new Set((await this.expected(s)).map((l) => l.id));
    const existing = new Set((await this.prisma.trainingAttendance.findMany({ where: { sessionId: id }, select: { learnerId: true } })).map((a) => a.learnerId));
    for (const r of dto.records) if (!allowed.has(r.learnerId) && !existing.has(r.learnerId)) throw new BadRequestException('A learner in the list is not part of this session');
    await this.prisma.$transaction(async (tx) => {
      for (const r of dto.records) {
        await tx.trainingAttendance.upsert({
          where: { sessionId_learnerId: { sessionId: id, learnerId: r.learnerId } },
          create: { businessId: tenant.businessId, sessionId: id, learnerId: r.learnerId, status: r.status, note: r.note ?? null, markedByUserId: user.id },
          update: { status: r.status, note: r.note ?? null, markedByUserId: user.id, markedAt: new Date() },
        });
      }
      await tx.trainingSession.update({
        where: { id },
        data: {
          ...(dto.trainerAttendance !== undefined ? { trainerAttendance: dto.trainerAttendance } : {}),
          ...(dto.complete ? { status: 'COMPLETED' } : s.status === 'SCHEDULED' || s.status === 'RESCHEDULED' ? { status: 'IN_PROGRESS' } : {}),
        },
      });
    });
    await this.audit.log(tenant, user, 'TrainingSession', 'training.attendance.marked', id, meta, { records: dto.records.length });
    return this.roster(tenant, user, id);
  }

  /** Attendance % per learner and per batch, plus trainer attendance, for a period. */
  async report(tenant: TenantContext, user: AuthUser, q: AttendanceReportQuery) {
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const sessionWhere: Prisma.TrainingSessionWhereInput = {
      businessId: tenant.businessId,
      ...(staffIds ? { trainerId: { in: staffIds } } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.batchId ? { batchId: q.batchId } : {}),
      ...(q.from || q.to ? { startAt: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + DAY_MS) } : {}) } } : {}),
    };
    const [rows, sessions] = await Promise.all([
      this.prisma.trainingAttendance.findMany({
        where: { businessId: tenant.businessId, session: sessionWhere },
        select: { status: true, learner: { select: { id: true, code: true, customer: { select: { name: true } } } }, session: { select: { batch: { select: { id: true, code: true, name: true } } } } },
      }),
      this.prisma.trainingSession.findMany({ where: { ...sessionWhere, status: { not: 'CANCELLED' }, startAt: { ...(sessionWhere.startAt as object), lte: new Date() } }, select: { trainerAttendance: true, status: true, trainer: { select: { id: true, name: true } } } }),
    ]);
    const byLearner = new Map<string, { id: string; code: string; name: string; rows: { status: string }[] }>();
    const byBatch = new Map<string, { id: string; code: string; name: string; rows: { status: string }[] }>();
    for (const r of rows) {
      const l = byLearner.get(r.learner.id) ?? { id: r.learner.id, code: r.learner.code, name: r.learner.customer.name, rows: [] };
      l.rows.push(r);
      byLearner.set(r.learner.id, l);
      if (r.session.batch) {
        const b = byBatch.get(r.session.batch.id) ?? { ...r.session.batch, rows: [] };
        b.rows.push(r);
        byBatch.set(r.session.batch.id, b);
      }
    }
    const count = (list: { status: string }[]) => ({
      present: list.filter((x) => x.status === 'PRESENT').length,
      late: list.filter((x) => x.status === 'LATE').length,
      absent: list.filter((x) => x.status === 'ABSENT').length,
      excused: list.filter((x) => x.status === 'EXCUSED').length,
      pct: attendancePct(list),
    });
    const trainers = new Map<string, { id: string; name: string; rows: { status: string }[]; delivered: number }>();
    for (const s of sessions) {
      if (!s.trainer) continue;
      const t = trainers.get(s.trainer.id) ?? { ...s.trainer, rows: [], delivered: 0 };
      if (s.trainerAttendance) t.rows.push({ status: s.trainerAttendance });
      if (s.status === 'COMPLETED') t.delivered += 1;
      trainers.set(s.trainer.id, t);
    }
    return {
      overall: count(rows),
      learners: [...byLearner.values()].map(({ rows: r, ...l }) => ({ ...l, sessions: r.length, ...count(r) })).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)),
      batches: [...byBatch.values()].map(({ rows: r, ...b }) => ({ ...b, records: r.length, ...count(r) })),
      trainers: [...trainers.values()].map(({ rows: r, ...t }) => ({ ...t, marked: r.length, ...count(r) })),
    };
  }
}
