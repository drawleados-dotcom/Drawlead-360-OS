import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { decryptFields, encryptFields } from '../common/crypto';
import { nextNumber } from '../common/numbering';
import { ClinicalAccessService } from './clinical-access.service';
import { CreateEncounterDto, CreatePrescriptionDto, EncounterDto, VitalsDto } from './health.dto';

const ENC_FIELDS = ['chiefComplaint', 'history', 'examination', 'diagnosis', 'plan'] as const;
type EncField = (typeof ENC_FIELDS)[number];

/**
 * Electronic medical records: consultations (encounters), vitals and
 * prescriptions. Narrative fields are encrypted at rest; every read goes
 * through ClinicalAccessService (care-team check + audit).
 */
@Injectable()
export class ClinicalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ClinicalAccessService,
  ) {}

  /** Full clinical timeline for a patient (EMR view). */
  async record(tenant: TenantContext, user: AuthUser, patientId: string, meta: RequestMeta, reason?: string) {
    await this.access.assertClinicalRead(tenant, user, patientId, 'medical-record', meta, reason);
    const businessId = tenant.businessId;
    const [encounters, vitals, prescriptions, labOrders, admissions] = await Promise.all([
      this.prisma.encounter.findMany({
        where: { businessId, patientId },
        orderBy: { visitAt: 'desc' },
        include: { doctor: { select: { id: true, name: true, specialization: true } } },
      }),
      this.prisma.vitalSign.findMany({ where: { businessId, patientId }, orderBy: { recordedAt: 'desc' }, take: 30 }),
      this.prisma.prescription.findMany({
        where: { businessId, patientId },
        orderBy: { issuedAt: 'desc' },
        include: { doctor: { select: { name: true } } },
      }),
      this.prisma.labOrder.findMany({
        where: { businessId, patientId },
        orderBy: { createdAt: 'desc' },
        include: { items: true, doctor: { select: { name: true } } },
      }),
      this.prisma.admission.findMany({
        where: { businessId, patientId },
        orderBy: { admittedAt: 'desc' },
        include: { bed: { include: { ward: { select: { name: true } } } }, doctor: { select: { name: true } } },
      }),
    ]);
    return {
      encounters: encounters.map((e) => decryptFields(e, [...ENC_FIELDS])),
      vitals,
      prescriptions,
      labOrders,
      admissions: admissions.map((a) => decryptFields(a, ['reason', 'dischargeSummary'])),
    };
  }

  // ── Encounters ─────────────────────────────────────────────────────────────
  async createEncounter(tenant: TenantContext, user: AuthUser, dto: CreateEncounterDto, meta: RequestMeta) {
    const doctor = await this.requireDoctor(tenant, user);
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, businessId: tenant.businessId, anonymizedAt: null },
      select: { id: true },
    });
    if (!patient) throw new BadRequestException('Patient not found');
    if (dto.appointmentId) {
      const appt = await this.prisma.appointment.findFirst({
        where: { id: dto.appointmentId, businessId: tenant.businessId, patientId: dto.patientId },
        include: { encounter: { select: { id: true } } },
      });
      if (!appt) throw new BadRequestException('Appointment not found for this patient');
      if (appt.encounter) return this.getEncounter(tenant, user, appt.encounter.id, meta);
      if (['SCHEDULED', 'CONFIRMED', 'CHECKED_IN'].includes(appt.status)) {
        await this.prisma.appointment.update({ where: { id: appt.id }, data: { status: 'IN_CONSULTATION' } });
      }
    }
    if (dto.admissionId) {
      const adm = await this.prisma.admission.findFirst({
        where: { id: dto.admissionId, businessId: tenant.businessId, patientId: dto.patientId },
        select: { id: true },
      });
      if (!adm) throw new BadRequestException('Admission not found for this patient');
    }
    const { patientId, appointmentId, admissionId, followUpDate, ...notes } = dto;
    const encounter = await this.prisma.encounter.create({
      data: {
        businessId: tenant.businessId,
        patientId,
        doctorId: doctor.id,
        appointmentId: appointmentId ?? null,
        admissionId: admissionId ?? null,
        followUpDate: followUpDate ? new Date(`${followUpDate}T00:00:00Z`) : null,
        createdByUserId: user.id,
        ...encryptFields(notes as Record<EncField, string | undefined>, [...ENC_FIELDS]),
      },
    });
    await this.prisma.patient.update({ where: { id: patientId }, data: { lastVisitAt: new Date() } });
    await this.access.logWrite(tenant, user, 'emr.encounter_created', patientId, 'Encounter', encounter.id, meta);
    return { ...decryptFields(encounter, [...ENC_FIELDS]), doctor: { id: doctor.id, name: doctor.name } };
  }

  async getEncounter(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta, reason?: string) {
    const e = await this.prisma.encounter.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        doctor: { select: { id: true, name: true, specialization: true, registrationNo: true } },
        patient: { select: { id: true, uhid: true, name: true, dob: true, gender: true, allergies: true, bloodGroup: true } },
        prescriptions: true,
        labOrders: { include: { items: true } },
      },
    });
    if (!e) throw new NotFoundException('Consultation not found');
    await this.access.assertClinicalRead(tenant, user, e.patientId, 'encounter', meta, reason);
    return decryptFields(e, [...ENC_FIELDS]);
  }

  async updateEncounter(tenant: TenantContext, user: AuthUser, id: string, dto: EncounterDto, meta: RequestMeta) {
    const e = await this.prisma.encounter.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!e) throw new NotFoundException('Consultation not found');
    if (e.status === 'SIGNED') throw new BadRequestException('Signed notes are locked. Add a new consultation note instead.');
    const doctor = await this.requireDoctor(tenant, user);
    if (doctor.id !== e.doctorId) throw new ForbiddenException('Only the treating doctor can edit this note');
    const { followUpDate, ...notes } = dto;
    const updated = await this.prisma.encounter.update({
      where: { id },
      data: {
        ...encryptFields(notes as Record<EncField, string | undefined>, [...ENC_FIELDS]),
        ...(followUpDate !== undefined ? { followUpDate: followUpDate ? new Date(`${followUpDate}T00:00:00Z`) : null } : {}),
      },
    });
    await this.access.logWrite(tenant, user, 'emr.encounter_updated', e.patientId, 'Encounter', id, meta, { fields: Object.keys(dto).join(',') });
    return decryptFields(updated, [...ENC_FIELDS]);
  }

  /** Sign & lock the note; completes the linked appointment. */
  async signEncounter(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const e = await this.prisma.encounter.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!e) throw new NotFoundException('Consultation not found');
    const doctor = await this.requireDoctor(tenant, user);
    if (doctor.id !== e.doctorId) throw new ForbiddenException('Only the treating doctor can sign this note');
    if (e.status === 'SIGNED') return decryptFields(e, [...ENC_FIELDS]);
    const signed = await this.prisma.encounter.update({ where: { id }, data: { status: 'SIGNED', signedAt: new Date() } });
    if (e.appointmentId) {
      await this.prisma.appointment.updateMany({
        where: { id: e.appointmentId, status: { in: ['CHECKED_IN', 'IN_CONSULTATION'] } },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    }
    await this.access.logWrite(tenant, user, 'emr.encounter_signed', e.patientId, 'Encounter', id, meta);
    return decryptFields(signed, [...ENC_FIELDS]);
  }

  // ── Vitals ─────────────────────────────────────────────────────────────────
  async recordVitals(tenant: TenantContext, user: AuthUser, dto: VitalsDto, meta: RequestMeta) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, businessId: tenant.businessId },
      select: { id: true },
    });
    if (!patient) throw new BadRequestException('Patient not found');
    if (dto.admissionId) {
      const adm = await this.prisma.admission.findFirst({ where: { id: dto.admissionId, businessId: tenant.businessId, patientId: dto.patientId } });
      if (!adm) throw new BadRequestException('Admission not found for this patient');
    }
    const v = await this.prisma.vitalSign.create({
      data: { ...dto, businessId: tenant.businessId, recordedByUserId: user.id },
    });
    await this.access.logWrite(tenant, user, 'emr.vitals_recorded', dto.patientId, 'Patient', dto.patientId, meta);
    return v;
  }

  // ── Prescriptions ──────────────────────────────────────────────────────────
  async createPrescription(tenant: TenantContext, user: AuthUser, dto: CreatePrescriptionDto, meta: RequestMeta) {
    const doctor = await this.requireDoctor(tenant, user);
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, businessId: tenant.businessId, anonymizedAt: null },
      select: { id: true, allergies: true },
    });
    if (!patient) throw new BadRequestException('Patient not found');
    if (dto.encounterId) {
      const enc = await this.prisma.encounter.findFirst({ where: { id: dto.encounterId, businessId: tenant.businessId, patientId: dto.patientId } });
      if (!enc) throw new BadRequestException('Consultation not found for this patient');
    }
    const medIds = dto.items.map((i) => i.medicineId).filter(Boolean) as string[];
    if (medIds.length) {
      const found = await this.prisma.medicine.count({ where: { id: { in: medIds }, businessId: tenant.businessId } });
      if (found !== new Set(medIds).size) throw new BadRequestException('Unknown medicine in prescription');
    }
    const rx = await this.prisma.$transaction(async (tx) =>
      tx.prescription.create({
        data: {
          businessId: tenant.businessId,
          number: await nextNumber(
            'RX-',
            5,
            () => tx.prescription.count({ where: { businessId: tenant.businessId } }),
            async (n) => !!(await tx.prescription.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })),
          ),
          patientId: dto.patientId,
          doctorId: doctor.id,
          encounterId: dto.encounterId ?? null,
          items: dto.items as unknown as Prisma.InputJsonValue,
          advice: dto.advice ?? null,
        },
        include: { doctor: { select: { name: true, registrationNo: true, qualification: true } } },
      }),
    );
    await this.access.logWrite(tenant, user, 'emr.prescription_created', dto.patientId, 'Prescription', rx.id, meta, { number: rx.number });
    return { ...rx, allergyWarning: patient.allergies || null };
  }

  /** Pharmacy queue / lookup. Pharmacists read prescriptions without EMR access. */
  listPrescriptions(tenant: TenantContext, status?: string, patientId?: string) {
    return this.prisma.prescription.findMany({
      where: {
        businessId: tenant.businessId,
        ...(status ? { status: status as Prisma.EnumPrescriptionStatusFilter['equals'] } : {}),
        ...(patientId ? { patientId } : {}),
      },
      orderBy: { issuedAt: 'desc' },
      take: 200,
      include: {
        patient: { select: { id: true, uhid: true, name: true, allergies: true } },
        doctor: { select: { name: true } },
      },
    });
  }

  async getPrescription(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const rx = await this.prisma.prescription.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        patient: { select: { id: true, uhid: true, name: true, dob: true, gender: true, allergies: true } },
        doctor: { select: { name: true, registrationNo: true, qualification: true, specialization: true } },
        dispenses: { orderBy: { dispensedAt: 'desc' } },
        business: { select: { name: true } },
      },
    });
    if (!rx) throw new NotFoundException('Prescription not found');
    await this.access.logWrite(tenant, user, 'emr.prescription_viewed', rx.patientId, 'Prescription', id, meta);
    return rx;
  }

  async cancelPrescription(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const rx = await this.prisma.prescription.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!rx) throw new NotFoundException('Prescription not found');
    if (rx.status !== 'ACTIVE') throw new BadRequestException('Only undispensed prescriptions can be cancelled');
    const doctor = await this.requireDoctor(tenant, user);
    if (doctor.id !== rx.doctorId) throw new ForbiddenException('Only the prescribing doctor can cancel');
    await this.access.logWrite(tenant, user, 'emr.prescription_cancelled', rx.patientId, 'Prescription', id, meta);
    return this.prisma.prescription.update({ where: { id }, data: { status: 'CANCELLED' } });
  }

  /** Clinical writes need a doctor profile linked to the signed-in user. */
  private async requireDoctor(tenant: TenantContext, user: AuthUser) {
    const doctor = await this.access.doctorFor(tenant, user);
    if (!doctor) {
      throw new ForbiddenException('Only a doctor (a login linked to a doctor profile) can write clinical notes or prescriptions');
    }
    return doctor;
  }
}
