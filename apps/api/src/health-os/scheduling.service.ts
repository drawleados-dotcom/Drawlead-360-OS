import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MembershipsService } from '../memberships/memberships.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { isWellnessHealthIndustry } from '../common/products';
import { requireFields } from '../common/refs';
import { zonedDateTime, zonedDayRange, zonedParts } from '../common/timezone';
import { createPatientInvoice } from './health-billing';
import {
  AppointmentStatusDto,
  CreateAppointmentDto,
  CreateDoctorDto,
  DoctorDto,
  ListAppointmentsQuery,
  RescheduleDto,
} from './health.dto';

type Window = { day: number; start: string; end: string };

const APPT_INCLUDE = {
  patient: { select: { id: true, uhid: true, name: true, phone: true, gender: true, dob: true } },
  doctor: { select: { id: true, name: true, specialization: true, color: true } },
} satisfies Prisma.AppointmentInclude;

/** Allowed status transitions (anything → CANCELLED/NO_SHOW until completed). */
const NEXT: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ['CONFIRMED', 'CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CONFIRMED: ['CHECKED_IN', 'CANCELLED', 'NO_SHOW'],
  CHECKED_IN: ['IN_CONSULTATION', 'COMPLETED', 'CANCELLED'],
  IN_CONSULTATION: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
  NO_SHOW: [],
};

@Injectable()
export class SchedulingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly memberships: MembershipsService,
    private readonly notifications: NotificationsService,
  ) {}

  private async tz(tenant: TenantContext): Promise<string> {
    const b = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { timezone: true } });
    return b?.timezone || 'Asia/Kolkata';
  }

  // ── Doctors ────────────────────────────────────────────────────────────────
  listDoctors(tenant: TenantContext, includeInactive = false) {
    return this.prisma.doctor.findMany({
      where: { businessId: tenant.businessId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: { user: { select: { id: true, email: true } } },
    });
  }

  async createDoctor(tenant: TenantContext, user: AuthUser, dto: CreateDoctorDto, meta: RequestMeta) {
    requireFields(dto, ['name']);
    const { loginEmail, loginPassword, availability, userId, ...fields } = dto;
    if ((loginEmail && !loginPassword) || (!loginEmail && loginPassword)) {
      throw new BadRequestException('Give both a login email and a password, or neither');
    }
    const doctor = await this.prisma.$transaction(async (tx) => {
      let linkedUser = userId ?? null;
      if (loginEmail && loginPassword) {
        const [first, ...rest] = dto.name!.replace(/^Dr\.?\s*/i, '').split(' ');
        const business = await tx.business.findUnique({ where: { id: tenant.businessId }, select: { industryKey: true } });
        const g = await this.memberships.grantAccess(tx, tenant, {
          email: loginEmail,
          password: loginPassword,
          firstName: first,
          lastName: rest.join(' ') || '-',
          roleSlug: isWellnessHealthIndustry(business?.industryKey) ? 'wellness-practitioner' : 'doctor',
        });
        linkedUser = g.user.id;
      }
      return tx.doctor.create({
        data: {
          ...fields,
          name: dto.name!,
          businessId: tenant.businessId,
          userId: linkedUser,
          email: dto.email || loginEmail || null,
          availability: (availability ?? []) as unknown as Prisma.InputJsonValue,
        },
      });
    });
    await this.audit.log({
      action: 'doctor.created',
      entityType: 'Doctor',
      entityId: doctor.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { name: doctor.name },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return doctor;
  }

  async updateDoctor(tenant: TenantContext, id: string, dto: DoctorDto) {
    await this.ensureDoctor(tenant, id);
    if (dto.userId) {
      const member = await this.prisma.membership.findFirst({
        where: { userId: dto.userId, businessId: tenant.businessId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!member) throw new BadRequestException('That user is not a member of this organisation');
    }
    const { availability, ...fields } = dto;
    return this.prisma.doctor.update({
      where: { id },
      data: {
        ...fields,
        ...(availability ? { availability: availability as unknown as Prisma.InputJsonValue } : {}),
      },
    });
  }

  /** Bookable slots for a doctor on a day (availability minus booked, past excluded). */
  async slots(tenant: TenantContext, doctorId: string, date: string) {
    const doctor = await this.ensureDoctor(tenant, doctorId);
    const timeZone = await this.tz(tenant);
    const { start, end } = zonedDayRange(date, timeZone);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    const windows = ((doctor.availability as Window[]) ?? []).filter((w) => w.day === weekday);
    const booked = await this.prisma.appointment.findMany({
      where: { doctorId, startAt: { gte: start, lt: end }, status: { notIn: ['CANCELLED', 'NO_SHOW'] } },
      select: { startAt: true, endAt: true },
    });
    const step = doctor.slotMinutes * 60_000;
    const now = Date.now();
    const slots: { startAt: string; available: boolean }[] = [];
    for (const w of windows) {
      const ws = zonedDateTime(date, w.start, timeZone).getTime();
      const we = zonedDateTime(date, w.end, timeZone).getTime();
      for (let t = ws; t + step <= we; t += step) {
        const taken = booked.some((b) => b.startAt.getTime() < t + step && b.endAt.getTime() > t);
        slots.push({ startAt: new Date(t).toISOString(), available: !taken && t > now });
      }
    }
    return { doctor: { id: doctor.id, name: doctor.name, slotMinutes: doctor.slotMinutes }, timeZone, slots };
  }

  // ── Appointments ───────────────────────────────────────────────────────────
  async listAppointments(tenant: TenantContext, user: AuthUser, query: ListAppointmentsQuery) {
    const timeZone = await this.tz(tenant);
    let doctorId = query.doctorId;
    if (query.mine === 'true') {
      const me = await this.prisma.doctor.findFirst({ where: { businessId: tenant.businessId, userId: user.id }, select: { id: true } });
      if (!me) return { items: [], total: 0, page: 1, pageSize: 0, pages: 1 };
      doctorId = me.id;
    }
    const where: Prisma.AppointmentWhereInput = {
      businessId: tenant.businessId,
      ...(doctorId ? { doctorId } : {}),
      ...(query.patientId ? { patientId: query.patientId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.from || query.to
        ? {
            startAt: {
              ...(query.from ? { gte: zonedDayRange(query.from, timeZone).start } : {}),
              ...(query.to ? { lt: zonedDayRange(query.to, timeZone).end } : {}),
            },
          }
        : {}),
    };
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 200;
    const [total, items] = await Promise.all([
      this.prisma.appointment.count({ where }),
      this.prisma.appointment.findMany({
        where,
        orderBy: { startAt: 'asc' },
        include: APPT_INCLUDE,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)), timeZone };
  }

  async book(tenant: TenantContext, user: AuthUser, dto: CreateAppointmentDto, meta: RequestMeta) {
    const [patient, doctor] = await Promise.all([
      this.prisma.patient.findFirst({ where: { id: dto.patientId, businessId: tenant.businessId, anonymizedAt: null } }),
      this.ensureDoctor(tenant, dto.doctorId),
    ]);
    if (!patient) throw new BadRequestException('Patient not found');
    if (!doctor.isActive) throw new BadRequestException('This doctor is not taking appointments');
    const startAt = new Date(dto.startAt);
    const endAt = new Date(startAt.getTime() + (dto.durationMinutes ?? doctor.slotMinutes) * 60_000);
    await this.validateSlot(tenant, doctor, startAt, endAt, dto.override ?? false);

    const appt = await this.prisma.appointment.create({
      data: {
        businessId: tenant.businessId,
        patientId: patient.id,
        doctorId: doctor.id,
        startAt,
        endAt,
        type: dto.type ?? 'CONSULTATION',
        reason: dto.reason ?? null,
        notes: dto.notes ?? null,
        createdByUserId: user.id,
      },
      include: APPT_INCLUDE,
    });
    const when = startAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: await this.tz(tenant) });
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [patient.userId],
      type: 'appointment.booked',
      title: `Appointment booked with ${doctor.name}`,
      body: when,
      link: '/portal',
      dedupeKey: `booked:${appt.id}`,
    });
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [doctor.userId],
      type: 'appointment.booked',
      title: `New appointment: ${patient.name}`,
      body: when,
      link: '/health/appointments',
      dedupeKey: `booked-doc:${appt.id}`,
    });
    await this.audit.log({
      action: 'appointment.booked',
      entityType: 'Appointment',
      entityId: appt.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { patientId: patient.id, doctorId: doctor.id, startAt: startAt.toISOString() },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return appt;
  }

  async reschedule(tenant: TenantContext, id: string, dto: RescheduleDto) {
    const appt = await this.ensureAppt(tenant, id);
    if (!['SCHEDULED', 'CONFIRMED'].includes(appt.status)) {
      throw new BadRequestException('Only scheduled appointments can be rescheduled');
    }
    const doctor = await this.ensureDoctor(tenant, dto.doctorId ?? appt.doctorId);
    const startAt = new Date(dto.startAt);
    const duration = dto.durationMinutes ?? (appt.endAt.getTime() - appt.startAt.getTime()) / 60_000;
    const endAt = new Date(startAt.getTime() + duration * 60_000);
    await this.validateSlot(tenant, doctor, startAt, endAt, dto.override ?? false, id);
    return this.prisma.appointment.update({
      where: { id },
      data: { startAt, endAt, doctorId: doctor.id, reminderSentAt: null },
      include: APPT_INCLUDE,
    });
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: AppointmentStatusDto) {
    const appt = await this.ensureAppt(tenant, id);
    if (!NEXT[appt.status].includes(dto.status)) {
      throw new BadRequestException(`Cannot change an appointment from ${appt.status} to ${dto.status}`);
    }
    const data: Prisma.AppointmentUpdateInput = { status: dto.status };
    if (dto.status === 'CHECKED_IN') {
      // Daily token per doctor, in the clinic's timezone.
      const timeZone = await this.tz(tenant);
      const { start, end } = zonedDayRange(zonedParts(new Date(), timeZone).day, timeZone);
      const last = await this.prisma.appointment.aggregate({
        where: { doctorId: appt.doctorId, checkedInAt: { gte: start, lt: end } },
        _max: { token: true },
      });
      data.token = (last._max.token ?? 0) + 1;
      data.checkedInAt = new Date();
    }
    if (dto.status === 'COMPLETED') {
      data.completedAt = new Date();
      await this.prisma.patient.update({ where: { id: appt.patientId }, data: { lastVisitAt: new Date() } });
    }
    if (dto.status === 'CANCELLED') data.cancelReason = dto.cancelReason ?? null;
    if (dto.status === 'IN_CONSULTATION') {
      const me = await this.prisma.doctor.findFirst({ where: { businessId: tenant.businessId, userId: user.id }, select: { id: true } });
      if (me && me.id !== appt.doctorId && !tenant.permissions.has('health.emr.all')) {
        throw new ForbiddenException('This patient is booked with another doctor');
      }
    }
    const updated = await this.prisma.appointment.update({ where: { id }, data, include: APPT_INCLUDE });
    if (dto.status === 'CANCELLED') {
      const patient = await this.prisma.patient.findUnique({ where: { id: appt.patientId }, select: { userId: true } });
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [patient?.userId],
        type: 'appointment.cancelled',
        title: 'Your appointment was cancelled',
        body: dto.cancelReason ?? undefined,
        link: '/portal',
        dedupeKey: `cancel:${id}`,
      });
    }
    return updated;
  }

  /** OPD consultation bill (doctor's fee; follow-up fee for follow-ups). */
  async bill(tenant: TenantContext, id: string) {
    const appt = await this.ensureAppt(tenant, id);
    const doctor = await this.prisma.doctor.findUniqueOrThrow({ where: { id: appt.doctorId } });
    const fee = appt.type === 'FOLLOW_UP' && doctor.followUpFee ? doctor.followUpFee : doctor.consultationFee;
    if (!fee) throw new BadRequestException('Set the doctor’s consultation fee first');
    const already = await this.prisma.invoice.findFirst({
      where: { businessId: tenant.businessId, category: 'OPD', notes: { contains: `appt:${id}` } },
      select: { id: true, number: true },
    });
    if (already) throw new ConflictException(`Already billed (${already.number})`);
    return this.prisma.$transaction((tx) =>
      createPatientInvoice(tx, tenant, appt.patientId, 'OPD', [
        { description: `${appt.type === 'FOLLOW_UP' ? 'Follow-up' : 'Consultation'} – ${doctor.name}`, quantity: 1, rate: fee },
      ], `OPD visit appt:${id}`),
    );
  }

  /** Today's queue for the front desk / doctor. */
  async queue(tenant: TenantContext, doctorId?: string) {
    const timeZone = await this.tz(tenant);
    const { start, end } = zonedDayRange(zonedParts(new Date(), timeZone).day, timeZone);
    return this.prisma.appointment.findMany({
      where: {
        businessId: tenant.businessId,
        startAt: { gte: start, lt: end },
        status: { notIn: ['CANCELLED'] },
        ...(doctorId ? { doctorId } : {}),
      },
      orderBy: [{ startAt: 'asc' }],
      include: APPT_INCLUDE,
    });
  }

  private async validateSlot(
    tenant: TenantContext,
    doctor: { id: string; availability: Prisma.JsonValue },
    startAt: Date,
    endAt: Date,
    override: boolean,
    excludeId?: string,
  ) {
    if (startAt.getTime() < Date.now() - 5 * 60_000) throw new BadRequestException('Cannot book in the past');
    if (!override) {
      const timeZone = await this.tz(tenant);
      const s = zonedParts(startAt, timeZone);
      const e = zonedParts(endAt, timeZone);
      const windows = ((doctor.availability as Window[]) ?? []).filter((w) => w.day === s.weekday);
      const fits = s.day === e.day && windows.some((w) => s.hhmm >= w.start && e.hhmm <= w.end);
      if (!fits) {
        throw new BadRequestException('Outside the doctor’s available hours (use override to book anyway)');
      }
    }
    const clash = await this.prisma.appointment.findFirst({
      where: {
        doctorId: doctor.id,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        startAt: { lt: endAt },
        endAt: { gt: startAt },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { startAt: true, patient: { select: { name: true } } },
    });
    if (clash) {
      throw new ConflictException(`The doctor already has an appointment then (${clash.patient.name})`);
    }
  }

  private async ensureDoctor(tenant: TenantContext, id: string) {
    const d = await this.prisma.doctor.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!d) throw new NotFoundException('Doctor not found');
    return d;
  }

  private async ensureAppt(tenant: TenantContext, id: string) {
    const a = await this.prisma.appointment.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Appointment not found');
    return a;
  }
}
