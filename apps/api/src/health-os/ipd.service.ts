import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { decryptField, encryptField } from '../common/crypto';
import { nextNumber } from '../common/numbering';
import { ClinicalAccessService } from './clinical-access.service';
import { createPatientInvoice } from './health-billing';
import { AdmitDto, BedStatusDto, DischargeDto, TransferDto, WardDto } from './health.dto';

/** In-patient department: wards, beds, admissions, transfers, discharge. */
@Injectable()
export class IpdService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ClinicalAccessService,
  ) {}

  /** Bed board: every ward with its beds and current occupant. */
  async board(tenant: TenantContext) {
    const wards = await this.prisma.ward.findMany({
      where: { businessId: tenant.businessId, isActive: true },
      orderBy: { name: 'asc' },
      include: {
        beds: {
          orderBy: { label: 'asc' },
          include: {
            admissions: {
              where: { status: 'ADMITTED' },
              select: {
                id: true,
                number: true,
                admittedAt: true,
                patient: { select: { id: true, uhid: true, name: true, gender: true, dob: true } },
                doctor: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    return wards.map((w) => ({
      ...w,
      beds: w.beds.map(({ admissions, ...b }) => ({ ...b, admission: admissions[0] ?? null })),
      occupied: w.beds.filter((b) => b.status === 'OCCUPIED').length,
    }));
  }

  async createWard(tenant: TenantContext, dto: WardDto) {
    const prefix = dto.bedPrefix ?? dto.name.slice(0, 1).toUpperCase();
    return this.prisma.ward.create({
      data: {
        businessId: tenant.businessId,
        name: dto.name,
        type: dto.type ?? 'General',
        floor: dto.floor ?? null,
        dailyRate: dto.dailyRate ?? 0,
        beds: {
          create: Array.from({ length: dto.bedCount ?? 0 }, (_, i) => ({
            businessId: tenant.businessId,
            label: `${prefix}${i + 1}`,
          })),
        },
      },
      include: { beds: true },
    });
  }

  async addBed(tenant: TenantContext, wardId: string, label: string) {
    const ward = await this.prisma.ward.findFirst({ where: { id: wardId, businessId: tenant.businessId } });
    if (!ward) throw new NotFoundException('Ward not found');
    const clash = await this.prisma.bed.findFirst({ where: { wardId, label } });
    if (clash) throw new ConflictException(`Bed ${label} already exists in this ward`);
    return this.prisma.bed.create({ data: { businessId: tenant.businessId, wardId, label } });
  }

  async setBedStatus(tenant: TenantContext, id: string, dto: BedStatusDto) {
    const bed = await this.prisma.bed.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!bed) throw new NotFoundException('Bed not found');
    if (bed.status === 'OCCUPIED') throw new BadRequestException('Bed is occupied — discharge or transfer the patient first');
    return this.prisma.bed.update({ where: { id }, data: { status: dto.status } });
  }

  listAdmissions(tenant: TenantContext, status?: 'ADMITTED' | 'DISCHARGED') {
    return this.prisma.admission.findMany({
      where: { businessId: tenant.businessId, ...(status ? { status } : {}) },
      orderBy: { admittedAt: 'desc' },
      take: 200,
      select: {
        id: true,
        number: true,
        status: true,
        admittedAt: true,
        dischargedAt: true,
        patient: { select: { id: true, uhid: true, name: true } },
        doctor: { select: { name: true } },
        bed: { select: { label: true, ward: { select: { name: true } } } },
      },
    });
  }

  async admit(tenant: TenantContext, user: AuthUser, dto: AdmitDto, meta: RequestMeta) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, businessId: tenant.businessId, anonymizedAt: null },
      select: { id: true },
    });
    if (!patient) throw new BadRequestException('Patient not found');
    const already = await this.prisma.admission.findFirst({ where: { patientId: dto.patientId, status: 'ADMITTED' } });
    if (already) throw new ConflictException(`Patient is already admitted (${already.number})`);
    if (dto.doctorId) {
      const doc = await this.prisma.doctor.findFirst({ where: { id: dto.doctorId, businessId: tenant.businessId } });
      if (!doc) throw new BadRequestException('Doctor not found');
    }
    const admission = await this.prisma.$transaction(async (tx) => {
      // Claim the bed atomically: only succeeds if it is still available.
      const claimed = await tx.bed.updateMany({
        where: { id: dto.bedId, businessId: tenant.businessId, status: 'AVAILABLE' },
        data: { status: 'OCCUPIED' },
      });
      if (claimed.count === 0) throw new ConflictException('That bed is not available');
      return tx.admission.create({
        data: {
          businessId: tenant.businessId,
          number: await nextNumber(
            'IPD-',
            5,
            () => tx.admission.count({ where: { businessId: tenant.businessId } }),
            async (n) => !!(await tx.admission.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })),
          ),
          patientId: dto.patientId,
          bedId: dto.bedId,
          doctorId: dto.doctorId ?? null,
          reason: encryptField(dto.reason ?? null),
          createdByUserId: user.id,
        },
      });
    });
    await this.prisma.patient.update({ where: { id: dto.patientId }, data: { lastVisitAt: new Date() } });
    await this.access.logWrite(tenant, user, 'ipd.admitted', dto.patientId, 'Admission', admission.id, meta, { number: admission.number });
    return { ...admission, reason: decryptField(admission.reason) };
  }

  async transfer(tenant: TenantContext, user: AuthUser, id: string, dto: TransferDto, meta: RequestMeta) {
    const adm = await this.ensureActive(tenant, id);
    if (adm.bedId === dto.bedId) return adm;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.bed.updateMany({
        where: { id: dto.bedId, businessId: tenant.businessId, status: 'AVAILABLE' },
        data: { status: 'OCCUPIED' },
      });
      if (claimed.count === 0) throw new ConflictException('That bed is not available');
      if (adm.bedId) await tx.bed.update({ where: { id: adm.bedId }, data: { status: 'CLEANING' } });
      await tx.admission.update({ where: { id }, data: { bedId: dto.bedId } });
    });
    await this.access.logWrite(tenant, user, 'ipd.transferred', adm.patientId, 'Admission', id, meta);
    return { ok: true };
  }

  /** Discharge: frees the bed (to cleaning), stores the encrypted summary, optionally bills bed-days. */
  async discharge(tenant: TenantContext, user: AuthUser, id: string, dto: DischargeDto, meta: RequestMeta) {
    const adm = await this.ensureActive(tenant, id);
    const bed = adm.bedId
      ? await this.prisma.bed.findUnique({ where: { id: adm.bedId }, include: { ward: true } })
      : null;
    const days = Math.max(1, Math.ceil((Date.now() - adm.admittedAt.getTime()) / 86_400_000));
    const invoice = await this.prisma.$transaction(async (tx) => {
      await tx.admission.update({
        where: { id },
        data: { status: 'DISCHARGED', dischargedAt: new Date(), dischargeSummary: encryptField(dto.dischargeSummary ?? null) },
      });
      if (bed) await tx.bed.update({ where: { id: bed.id }, data: { status: 'CLEANING' } });
      if (dto.bill && bed && bed.ward.dailyRate > 0) {
        return createPatientInvoice(
          tx,
          tenant,
          adm.patientId,
          'IPD',
          [{ description: `Bed charges – ${bed.ward.name} (${bed.label})`, quantity: days, rate: bed.ward.dailyRate }],
          `Admission ${adm.number}`,
        );
      }
      return null;
    });
    await this.access.logWrite(tenant, user, 'ipd.discharged', adm.patientId, 'Admission', id, meta, { days });
    return { ok: true, days, invoiceId: invoice?.id ?? null, invoiceNumber: invoice?.number ?? null };
  }

  private async ensureActive(tenant: TenantContext, id: string) {
    const adm = await this.prisma.admission.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!adm) throw new NotFoundException('Admission not found');
    if (adm.status !== 'ADMITTED') throw new BadRequestException('Patient is already discharged');
    return adm;
  }
}
