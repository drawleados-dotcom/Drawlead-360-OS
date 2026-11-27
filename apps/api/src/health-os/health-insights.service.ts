import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { decryptFields } from '../common/crypto';
import { zonedDayRange, zonedParts } from '../common/timezone';
import { DEFAULT_RETENTION_YEARS, ageFrom } from './patients.service';
import { HealthSettingsDto } from './health.dto';

/** Health OS dashboard, reports, settings and the patient portal view. */
@Injectable()
export class HealthInsightsService {
  constructor(private readonly prisma: PrismaService) {}

  private async business(tenant: TenantContext) {
    return this.prisma.business.findUniqueOrThrow({
      where: { id: tenant.businessId },
      select: { name: true, timezone: true, settings: true, currency: true },
    });
  }

  async dashboard(tenant: TenantContext, user: AuthUser) {
    const b = await this.business(tenant);
    const tz = b.timezone || 'Asia/Kolkata';
    const today = zonedParts(new Date(), tz).day;
    const { start, end } = zonedDayRange(today, tz);
    const businessId = tenant.businessId;
    const me = await this.prisma.doctor.findFirst({ where: { businessId, userId: user.id }, select: { id: true, name: true } });

    const [apptByStatus, newPatients, totalPatients, beds, admitted, labPending, labUrgent, rxPending, revenueToday, medicines, queue] =
      await Promise.all([
        this.prisma.appointment.groupBy({
          by: ['status'],
          where: { businessId, startAt: { gte: start, lt: end } },
          _count: { _all: true },
        }),
        this.prisma.patient.count({ where: { businessId, createdAt: { gte: start, lt: end } } }),
        this.prisma.patient.count({ where: { businessId, anonymizedAt: null } }),
        this.prisma.bed.groupBy({ by: ['status'], where: { businessId, ward: { isActive: true } }, _count: { _all: true } }),
        this.prisma.admission.count({ where: { businessId, status: 'ADMITTED' } }),
        this.prisma.labOrder.count({ where: { businessId, status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'IN_PROGRESS'] } } }),
        this.prisma.labOrder.count({ where: { businessId, priority: 'URGENT', status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'IN_PROGRESS'] } } }),
        this.prisma.prescription.count({ where: { businessId, status: { in: ['ACTIVE', 'PARTIALLY_DISPENSED'] } } }),
        this.prisma.payment.aggregate({ where: { businessId, date: { gte: start, lt: end } }, _sum: { amount: true } }),
        this.prisma.medicine.findMany({
          where: { businessId, isActive: true },
          select: { reorderLevel: true, batches: { where: { quantity: { gt: 0 } }, select: { quantity: true, expiryDate: true } } },
        }),
        this.prisma.appointment.findMany({
          where: { businessId, startAt: { gte: start, lt: end }, status: { notIn: ['CANCELLED'] }, ...(me ? { doctorId: me.id } : {}) },
          orderBy: { startAt: 'asc' },
          take: 12,
          include: {
            patient: { select: { id: true, uhid: true, name: true } },
            doctor: { select: { id: true, name: true, color: true } },
          },
        }),
      ]);

    const appts: Record<string, number> = {};
    for (const r of apptByStatus) appts[r.status] = r._count._all;
    const bedCounts: Record<string, number> = {};
    for (const r of beds) bedCounts[r.status] = r._count._all;
    const totalBeds = Object.values(bedCounts).reduce((s, n) => s + n, 0);
    const now = new Date();
    const in30 = new Date(now.getTime() + 30 * 86_400_000);
    let lowStock = 0;
    let expiring = 0;
    for (const m of medicines) {
      const stock = m.batches.filter((x) => x.expiryDate >= now).reduce((s, x) => s + x.quantity, 0);
      if (m.reorderLevel > 0 && stock <= m.reorderLevel) lowStock += 1;
      if (m.batches.some((x) => x.expiryDate <= in30)) expiring += 1;
    }
    return {
      today,
      myDoctor: me,
      appointments: {
        total: Object.entries(appts).filter(([s]) => s !== 'CANCELLED').reduce((s, [, n]) => s + n, 0),
        waiting: (appts.CHECKED_IN ?? 0) + (appts.IN_CONSULTATION ?? 0),
        completed: appts.COMPLETED ?? 0,
        noShow: appts.NO_SHOW ?? 0,
        byStatus: appts,
      },
      patients: { total: totalPatients, newToday: newPatients },
      beds: { total: totalBeds, occupied: bedCounts.OCCUPIED ?? 0, available: bedCounts.AVAILABLE ?? 0, admitted },
      lab: { pending: labPending, urgent: labUrgent },
      pharmacy: { pendingPrescriptions: rxPending, lowStock, expiring },
      revenueToday: revenueToday._sum.amount ?? 0,
      queue,
    };
  }

  /** Patient statistics + business numbers for a period. */
  async reports(tenant: TenantContext, days = 30) {
    const businessId = tenant.businessId;
    const since = new Date(Date.now() - days * 86_400_000);
    const [patients, newPatients, appts, byDoctor, revenueByCat, admissions, discharged, labDone, encounters] = await Promise.all([
      this.prisma.patient.findMany({ where: { businessId, anonymizedAt: null }, select: { gender: true, dob: true } }),
      this.prisma.patient.count({ where: { businessId, createdAt: { gte: since } } }),
      this.prisma.appointment.groupBy({ by: ['status'], where: { businessId, startAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.appointment.groupBy({
        by: ['doctorId'],
        where: { businessId, startAt: { gte: since }, status: 'COMPLETED' },
        _count: { _all: true },
      }),
      this.prisma.invoice.groupBy({
        by: ['category'],
        where: { businessId, issueDate: { gte: since }, status: { not: 'VOID' } },
        _sum: { total: true, amountPaid: true },
      }),
      this.prisma.admission.count({ where: { businessId, admittedAt: { gte: since } } }),
      this.prisma.admission.findMany({
        where: { businessId, dischargedAt: { gte: since } },
        select: { admittedAt: true, dischargedAt: true },
      }),
      this.prisma.labOrder.count({ where: { businessId, reportedAt: { gte: since } } }),
      this.prisma.encounter.findMany({ where: { businessId, visitAt: { gte: since } }, select: { diagnosis: true } }),
    ]);
    const doctors = await this.prisma.doctor.findMany({
      where: { id: { in: byDoctor.map((d) => d.doctorId) } },
      select: { id: true, name: true, specialization: true },
    });
    const ageBands: Record<string, number> = { '0-12': 0, '13-17': 0, '18-35': 0, '36-60': 0, '60+': 0, Unknown: 0 };
    const gender: Record<string, number> = {};
    for (const p of patients) {
      gender[p.gender] = (gender[p.gender] ?? 0) + 1;
      const a = ageFrom(p.dob);
      const band = a == null ? 'Unknown' : a <= 12 ? '0-12' : a <= 17 ? '13-17' : a <= 35 ? '18-35' : a <= 60 ? '36-60' : '60+';
      ageBands[band] += 1;
    }
    const status: Record<string, number> = {};
    for (const r of appts) status[r.status] = r._count._all;
    const totalAppts = Object.values(status).reduce((s, n) => s + n, 0);
    const alos = discharged.length
      ? discharged.reduce((s, a) => s + (a.dischargedAt!.getTime() - a.admittedAt.getTime()) / 86_400_000, 0) / discharged.length
      : null;
    // Top diagnoses (decrypted in memory — never leaves this report as raw notes).
    const dx = new Map<string, number>();
    for (const e of encounters) {
      const d = decryptFields(e, ['diagnosis']).diagnosis?.split(/[,;\n]/)[0]?.trim();
      if (d) dx.set(d, (dx.get(d) ?? 0) + 1);
    }
    return {
      days,
      patients: { total: patients.length, new: newPatients, gender, ageBands },
      appointments: {
        total: totalAppts,
        byStatus: status,
        noShowRate: totalAppts ? Math.round(((status.NO_SHOW ?? 0) / totalAppts) * 100) : 0,
        byDoctor: byDoctor
          .map((r) => ({ doctor: doctors.find((d) => d.id === r.doctorId) ?? null, completed: r._count._all }))
          .sort((a, b) => b.completed - a.completed),
      },
      revenue: revenueByCat.map((r) => ({ category: r.category ?? 'Other', billed: r._sum.total ?? 0, collected: r._sum.amountPaid ?? 0 })),
      ipd: { admissions, discharges: discharged.length, avgLengthOfStayDays: alos == null ? null : Math.round(alos * 10) / 10 },
      lab: { reportsIssued: labDone },
      topDiagnoses: [...dx.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([diagnosis, count]) => ({ diagnosis, count })),
    };
  }

  async getSettings(tenant: TenantContext) {
    const b = await this.business(tenant);
    const health = ((b.settings as Record<string, unknown> | null)?.health ?? {}) as { retentionYears?: number; reminderHours?: number[] };
    return {
      retentionYears: health.retentionYears ?? DEFAULT_RETENTION_YEARS,
      reminderHours: health.reminderHours ?? [24, 2],
      encryption: process.env.HEALTH_DATA_KEY ? 'configured' : process.env.NODE_ENV === 'production' ? 'missing' : 'development-key',
    };
  }

  async updateSettings(tenant: TenantContext, dto: HealthSettingsDto) {
    const b = await this.business(tenant);
    const settings = (b.settings as Record<string, unknown> | null) ?? {};
    const health = { ...((settings.health as object) ?? {}), ...dto };
    await this.prisma.business.update({
      where: { id: tenant.businessId },
      data: { settings: { ...settings, health } as Prisma.InputJsonValue },
    });
    return this.getSettings(tenant);
  }

  /** Recent sensitive-record access across the organisation (privacy officer). */
  accessAudit(tenant: TenantContext, onlyBreakGlass: boolean) {
    return this.prisma.auditLog.findMany({
      where: {
        businessId: tenant.businessId,
        action: onlyBreakGlass ? 'emr.break_glass' : { startsWith: 'emr.' },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
    });
  }

  /** Patient portal: the signed-in patient's own records only. */
  async portal(tenant: TenantContext, user: AuthUser) {
    const patient = await this.prisma.patient.findFirst({
      where: { businessId: tenant.businessId, userId: user.id, anonymizedAt: null },
    });
    const b = await this.business(tenant);
    if (!patient) return { business: { name: b.name, currency: b.currency }, patient: null };
    const [appointments, prescriptions, labOrders, invoices, doctors] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { patientId: patient.id },
        orderBy: { startAt: 'desc' },
        take: 30,
        select: {
          id: true, startAt: true, status: true, type: true, reason: true, token: true,
          doctor: { select: { name: true, specialization: true } },
        },
      }),
      this.prisma.prescription.findMany({
        where: { patientId: patient.id, status: { not: 'CANCELLED' } },
        orderBy: { issuedAt: 'desc' },
        select: { id: true, number: true, issuedAt: true, items: true, advice: true, status: true, doctor: { select: { name: true, registrationNo: true } } },
      }),
      this.prisma.labOrder.findMany({
        where: { patientId: patient.id, status: 'COMPLETED' },
        orderBy: { reportedAt: 'desc' },
        select: { id: true, number: true, reportedAt: true, items: { select: { name: true, result: true, unit: true, normalRange: true, flag: true } } },
      }),
      patient.customerId
        ? this.prisma.invoice.findMany({
            where: { customerId: patient.customerId, status: { notIn: ['DRAFT', 'VOID'] } },
            orderBy: { issueDate: 'desc' },
            select: { id: true, number: true, issueDate: true, category: true, total: true, amountPaid: true, status: true, items: true },
          })
        : [],
      this.prisma.doctor.findMany({
        where: { businessId: tenant.businessId, isActive: true },
        select: { id: true, name: true, specialization: true, consultationFee: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return {
      business: { name: b.name, currency: b.currency },
      patient: {
        uhid: patient.uhid, name: patient.name, dob: patient.dob, gender: patient.gender, bloodGroup: patient.bloodGroup,
        allergies: patient.allergies, phone: patient.phone, abhaNumber: patient.abhaNumber,
      },
      appointments,
      prescriptions,
      labReports: labOrders,
      invoices,
      doctors,
      balance: invoices.reduce((s, i) => s + (i.total - i.amountPaid), 0),
    };
  }
}
