import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MembershipsService } from '../memberships/memberships.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';
import { requireFields } from '../common/refs';
import { ConsentDto, CreatePatientDto, ListPatientsQuery, PatientDto, PortalAccessDto } from './health.dto';

/** India: MCI / NMC regulations require medical records be kept ≥ 3 years. */
export const DEFAULT_RETENTION_YEARS = 3;

const LIST_SELECT = {
  id: true,
  uhid: true,
  name: true,
  dob: true,
  gender: true,
  phone: true,
  bloodGroup: true,
  lastVisitAt: true,
  anonymizedAt: true,
  createdAt: true,
  userId: true,
} satisfies Prisma.PatientSelect;

export function ageFrom(dob: Date | null): number | null {
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly memberships: MembershipsService,
  ) {}

  async list(tenant: TenantContext, query: ListPatientsQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const q = query.q?.trim();
    const where: Prisma.PatientWhereInput = {
      businessId: tenant.businessId,
      anonymizedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { uhid: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q } },
              { abhaNumber: { contains: q } },
            ],
          }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.patient.count({ where }),
      this.prisma.patient.findMany({
        where,
        orderBy: [{ lastVisitAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: LIST_SELECT,
      }),
    ]);
    return {
      items: items.map((p) => ({ ...p, age: ageFrom(p.dob), hasPortal: !!p.userId, userId: undefined })),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /** Demographics + administrative summary (non-clinical). */
  async get(tenant: TenantContext, id: string) {
    const patient = await this.prisma.patient.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        user: { select: { id: true, email: true } },
        consents: { orderBy: { recordedAt: 'desc' } },
        _count: { select: { appointments: true, encounters: true, admissions: true, labOrders: true, prescriptions: true } },
      },
    });
    if (!patient) throw new NotFoundException('Patient not found');
    const [upcoming, activeAdmission, balance] = await Promise.all([
      this.prisma.appointment.findMany({
        where: { businessId: tenant.businessId, patientId: id, startAt: { gte: new Date() }, status: { in: ['SCHEDULED', 'CONFIRMED'] } },
        orderBy: { startAt: 'asc' },
        take: 5,
        include: { doctor: { select: { id: true, name: true, specialization: true } } },
      }),
      this.prisma.admission.findFirst({
        where: { businessId: tenant.businessId, patientId: id, status: 'ADMITTED' },
        include: { bed: { include: { ward: { select: { name: true } } } }, doctor: { select: { name: true } } },
      }),
      patient.customerId
        ? this.prisma.invoice.aggregate({
            where: { businessId: tenant.businessId, customerId: patient.customerId, status: { in: ['SENT', 'PARTIAL'] } },
            _sum: { total: true, amountPaid: true },
          })
        : null,
    ]);
    // Latest consent decision per type.
    const consentState: Record<string, { granted: boolean; recordedAt: Date }> = {};
    for (const c of [...patient.consents].reverse()) {
      consentState[c.type] = { granted: c.granted && !c.withdrawnAt, recordedAt: c.recordedAt };
    }
    return {
      ...patient,
      age: ageFrom(patient.dob),
      consentState,
      upcoming,
      activeAdmission: activeAdmission ? { ...activeAdmission, reason: undefined, dischargeSummary: undefined } : null,
      outstanding: balance ? (balance._sum.total ?? 0) - (balance._sum.amountPaid ?? 0) : 0,
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreatePatientDto, meta: RequestMeta) {
    requireFields(dto, ['name']);
    if (dto.phone) {
      const dupe = await this.prisma.patient.findFirst({
        where: { businessId: tenant.businessId, phone: dto.phone, name: { equals: dto.name, mode: 'insensitive' }, anonymizedAt: null },
        select: { uhid: true },
      });
      if (dupe) throw new ConflictException(`This patient looks already registered (${dupe.uhid})`);
    }
    const { consentTreatment, consentDataProcessing, consentCommunication, ...fields } = dto;
    const patient = await this.prisma.$transaction(async (tx) => {
      const uhid = await nextNumber(
        'UHID-',
        6,
        () => tx.patient.count({ where: { businessId: tenant.businessId } }),
        async (c) => !!(await tx.patient.findFirst({ where: { businessId: tenant.businessId, uhid: c }, select: { id: true } })),
      );
      const customer = await tx.customer.create({
        data: { businessId: tenant.businessId, name: dto.name!, phone: dto.phone ?? null, email: dto.email || null, address: dto.address ?? null },
      });
      const created = await tx.patient.create({
        data: {
          ...this.clean(fields),
          name: dto.name!,
          businessId: tenant.businessId,
          uhid,
          customerId: customer.id,
        },
      });
      const consents: Prisma.PatientConsentCreateManyInput[] = [];
      const add = (type: 'TREATMENT' | 'DATA_PROCESSING' | 'COMMUNICATION', v?: boolean) => {
        if (v !== undefined)
          consents.push({ businessId: tenant.businessId, patientId: created.id, type, granted: v, method: 'At registration', recordedByUserId: user.id });
      };
      add('TREATMENT', consentTreatment);
      add('DATA_PROCESSING', consentDataProcessing);
      add('COMMUNICATION', consentCommunication);
      if (consents.length) await tx.patientConsent.createMany({ data: consents });
      return created;
    });
    await this.audit.log({
      action: 'patient.registered',
      entityType: 'Patient',
      entityId: patient.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { uhid: patient.uhid },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return patient;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: PatientDto, meta: RequestMeta) {
    const existing = await this.ensure(tenant, id);
    if (existing.anonymizedAt) throw new BadRequestException('This record has been anonymised');
    const patient = await this.prisma.patient.update({ where: { id }, data: this.clean(dto) });
    if (patient.customerId && (dto.name || dto.phone !== undefined || dto.email !== undefined)) {
      await this.prisma.customer.update({
        where: { id: patient.customerId },
        data: { name: patient.name, phone: patient.phone, email: patient.email, address: patient.address },
      });
    }
    await this.audit.log({
      action: 'patient.updated',
      entityType: 'Patient',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { fields: Object.keys(dto) },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return patient;
  }

  /** DPDP: record a consent decision (grant or withdraw) — history is kept. */
  async recordConsent(tenant: TenantContext, user: AuthUser, id: string, dto: ConsentDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    if (!dto.granted) {
      await this.prisma.patientConsent.updateMany({
        where: { patientId: id, type: dto.type, granted: true, withdrawnAt: null },
        data: { withdrawnAt: new Date() },
      });
    }
    const consent = await this.prisma.patientConsent.create({
      data: {
        businessId: tenant.businessId,
        patientId: id,
        type: dto.type,
        granted: dto.granted,
        purpose: dto.purpose ?? null,
        method: dto.method ?? 'In person',
        recordedByUserId: user.id,
      },
    });
    await this.audit.log({
      action: dto.granted ? 'consent.granted' : 'consent.withdrawn',
      entityType: 'Patient',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { type: dto.type },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return consent;
  }

  async grantPortal(tenant: TenantContext, user: AuthUser, id: string, dto: PortalAccessDto, meta: RequestMeta) {
    const patient = await this.ensure(tenant, id);
    if (patient.userId) throw new ConflictException('This patient already has portal access');
    const [first, ...rest] = patient.name.split(' ');
    const granted = await this.prisma.$transaction(async (tx) => {
      const g = await this.memberships.grantAccess(tx, tenant, {
        email: dto.email,
        password: dto.password,
        firstName: first,
        lastName: rest.join(' ') || '-',
        roleSlug: 'patient',
      });
      const clash = await tx.patient.findFirst({ where: { businessId: tenant.businessId, userId: g.user.id }, select: { id: true } });
      if (clash) throw new ConflictException('That login is already linked to another patient');
      await tx.patient.update({ where: { id }, data: { userId: g.user.id, email: patient.email ?? dto.email.toLowerCase() } });
      return g;
    });
    await this.audit.log({
      action: 'patient.portal_granted',
      entityType: 'Patient',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { email: dto.email.toLowerCase() },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { userId: granted.user.id, email: granted.user.email };
  }

  async revokePortal(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const patient = await this.ensure(tenant, id);
    if (!patient.userId) throw new NotFoundException('No portal access to revoke');
    await this.prisma.$transaction([
      this.prisma.patient.update({ where: { id }, data: { userId: null } }),
      this.prisma.membership.updateMany({
        where: { userId: patient.userId, businessId: tenant.businessId, role: { slug: 'patient' } },
        data: { status: 'REVOKED' },
      }),
    ]);
    await this.audit.log({
      action: 'patient.portal_revoked',
      entityType: 'Patient',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }

  /** Who viewed / changed this patient's records (privacy officer view). */
  async accessLog(tenant: TenantContext, id: string) {
    await this.ensure(tenant, id);
    return this.prisma.auditLog.findMany({
      where: { businessId: tenant.businessId, entityId: id, entityType: { in: ['Patient', 'Encounter', 'Prescription', 'LabOrder', 'Admission'] } },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
    });
  }

  /**
   * DPDP right to erasure, balanced with the legal duty to retain medical
   * records: only allowed once the retention period since the last activity has
   * passed. Identifiers are replaced; clinical rows stay for statistics but can
   * no longer be tied to a person.
   */
  async anonymize(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const patient = await this.ensure(tenant, id);
    if (patient.anonymizedAt) throw new BadRequestException('Already anonymised');
    const business = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { settings: true } });
    const years =
      ((business?.settings as { health?: { retentionYears?: number } } | null)?.health?.retentionYears) ?? DEFAULT_RETENTION_YEARS;
    const lastActivity = patient.lastVisitAt ?? patient.updatedAt;
    const eligibleFrom = new Date(lastActivity);
    eligibleFrom.setFullYear(eligibleFrom.getFullYear() + years);
    if (eligibleFrom > new Date()) {
      throw new BadRequestException(
        `Medical records must be retained for ${years} years after the last visit — erasure possible from ${eligibleFrom.toISOString().slice(0, 10)}.`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.patient.update({
        where: { id },
        data: {
          name: `Anonymised ${patient.uhid}`,
          dob: null,
          phone: null,
          email: null,
          address: null,
          emergencyName: null,
          emergencyPhone: null,
          abhaNumber: null,
          policyNumber: null,
          userId: null,
          anonymizedAt: new Date(),
        },
      });
      await tx.encounter.updateMany({
        where: { patientId: id },
        data: { chiefComplaint: null, history: null, examination: null, plan: null },
      });
      if (patient.customerId) {
        await tx.customer.update({ where: { id: patient.customerId }, data: { name: `Anonymised ${patient.uhid}`, phone: null, email: null, address: null } });
      }
    });
    await this.audit.log({
      action: 'patient.anonymized',
      entityType: 'Patient',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { uhid: patient.uhid, retentionYears: years },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }

  private clean(dto: PatientDto) {
    return {
      ...dto,
      email: dto.email === '' ? null : dto.email?.toLowerCase(),
      dob: dto.dob === undefined ? undefined : dto.dob ? new Date(`${dto.dob}T00:00:00.000Z`) : null,
    };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const patient = await this.prisma.patient.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }
}
