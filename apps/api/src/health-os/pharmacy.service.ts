import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { requireFields } from '../common/refs';
import { ClinicalAccessService } from './clinical-access.service';
import { createPatientInvoice } from './health-billing';
import { CreateMedicineDto, DispenseDto, MedicineDto, ReceiveBatchDto } from './health.dto';

const startOfToday = () => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

@Injectable()
export class PharmacyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ClinicalAccessService,
  ) {}

  /** Medicines with sellable stock (unexpired batches) and alerts. */
  async listMedicines(tenant: TenantContext, q?: string) {
    const today = startOfToday();
    const soon = new Date(today.getTime() + 60 * 86_400_000);
    const meds = await this.prisma.medicine.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q
          ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { genericName: { contains: q, mode: 'insensitive' } }] }
          : {}),
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      include: { batches: { where: { quantity: { gt: 0 } }, orderBy: { expiryDate: 'asc' } } },
    });
    return meds.map(({ batches, ...m }) => {
      const sellable = batches.filter((b) => b.expiryDate >= today);
      const stock = sellable.reduce((s, b) => s + b.quantity, 0);
      return {
        ...m,
        stock,
        expiredQty: batches.filter((b) => b.expiryDate < today).reduce((s, b) => s + b.quantity, 0),
        nextExpiry: sellable[0]?.expiryDate ?? null,
        expiringSoon: sellable.some((b) => b.expiryDate <= soon),
        lowStock: m.isActive && m.reorderLevel > 0 && stock <= m.reorderLevel,
        batches,
      };
    });
  }

  async createMedicine(tenant: TenantContext, dto: CreateMedicineDto) {
    requireFields(dto, ['name']);
    const clash = await this.prisma.medicine.findFirst({
      where: { businessId: tenant.businessId, name: { equals: dto.name!, mode: 'insensitive' }, strength: dto.strength ?? null },
    });
    if (clash) throw new ConflictException('This medicine already exists');
    return this.prisma.medicine.create({ data: { ...dto, name: dto.name!, businessId: tenant.businessId } });
  }

  async updateMedicine(tenant: TenantContext, id: string, dto: MedicineDto) {
    const m = await this.prisma.medicine.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Medicine not found');
    return this.prisma.medicine.update({ where: { id }, data: dto });
  }

  async receiveBatch(tenant: TenantContext, dto: ReceiveBatchDto) {
    const m = await this.prisma.medicine.findFirst({ where: { id: dto.medicineId, businessId: tenant.businessId } });
    if (!m) throw new BadRequestException('Medicine not found');
    const expiry = new Date(`${dto.expiryDate}T00:00:00Z`);
    if (expiry <= startOfToday()) throw new BadRequestException('Cannot receive an already-expired batch');
    return this.prisma.medicineBatch.create({
      data: {
        businessId: tenant.businessId,
        medicineId: m.id,
        batchNo: dto.batchNo,
        expiryDate: expiry,
        quantity: dto.quantity,
        costPrice: dto.costPrice ?? 0,
        supplier: dto.supplier ?? null,
      },
    });
  }

  /**
   * Dispense medicines FEFO (first-expiry-first-out) from unexpired batches,
   * atomically. Optionally bills the patient and updates the prescription.
   */
  async dispense(tenant: TenantContext, user: AuthUser, dto: DispenseDto, meta: RequestMeta) {
    let patientId = dto.patientId ?? null;
    let rx: { id: string; patientId: string; items: Prisma.JsonValue; status: string } | null = null;
    if (dto.prescriptionId) {
      rx = await this.prisma.prescription.findFirst({
        where: { id: dto.prescriptionId, businessId: tenant.businessId },
        select: { id: true, patientId: true, items: true, status: true },
      });
      if (!rx) throw new BadRequestException('Prescription not found');
      if (rx.status === 'CANCELLED' || rx.status === 'DISPENSED') {
        throw new BadRequestException(`Prescription is ${rx.status.toLowerCase()}`);
      }
      patientId = rx.patientId;
    }
    if (patientId) {
      const p = await this.prisma.patient.findFirst({ where: { id: patientId, businessId: tenant.businessId }, select: { id: true } });
      if (!p) throw new BadRequestException('Patient not found');
    }
    const today = startOfToday();

    const result = await this.prisma.$transaction(async (tx) => {
      const lines: { medicineId: string; batchId: string; name: string; batchNo: string; expiryDate: string; quantity: number; price: number }[] = [];
      for (const item of dto.items) {
        const med = await tx.medicine.findFirst({ where: { id: item.medicineId, businessId: tenant.businessId } });
        if (!med) throw new BadRequestException('Medicine not found');
        const batches = await tx.medicineBatch.findMany({
          where: { medicineId: med.id, quantity: { gt: 0 }, expiryDate: { gte: today } },
          orderBy: { expiryDate: 'asc' },
        });
        let need = item.quantity;
        const available = batches.reduce((s, b) => s + b.quantity, 0);
        if (available < need) {
          throw new BadRequestException(`Not enough ${med.name}: ${available} in stock (unexpired)`);
        }
        for (const b of batches) {
          if (need === 0) break;
          const take = Math.min(need, b.quantity);
          // Conditional decrement guards against a concurrent dispense.
          const res = await tx.medicineBatch.updateMany({
            where: { id: b.id, quantity: { gte: take } },
            data: { quantity: { decrement: take } },
          });
          if (res.count === 0) throw new ConflictException('Stock changed while dispensing — please retry');
          lines.push({
            medicineId: med.id,
            batchId: b.id,
            name: `${med.name}${med.strength ? ` ${med.strength}` : ''}`,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate.toISOString().slice(0, 10),
            quantity: take,
            price: med.mrp,
          });
          need -= take;
        }
      }
      const total = lines.reduce((s, l) => s + l.quantity * l.price, 0);
      let invoiceId: string | null = null;
      if (patientId && dto.bill !== false && total > 0) {
        const inv = await createPatientInvoice(
          tx,
          tenant,
          patientId,
          'PHARMACY',
          lines.map((l) => ({ description: `${l.name} (batch ${l.batchNo})`, quantity: l.quantity, rate: l.price })),
          rx ? `Pharmacy – prescription` : 'Pharmacy sale',
        );
        invoiceId = inv?.id ?? null;
      }
      const dispense = await tx.dispense.create({
        data: {
          businessId: tenant.businessId,
          prescriptionId: rx?.id ?? null,
          patientId,
          items: lines as unknown as Prisma.InputJsonValue,
          total,
          invoiceId,
          dispensedByUserId: user.id,
        },
      });
      if (rx) {
        // Fully dispensed when every prescribed quantity has been given.
        const prescribed = (rx.items as { medicineId?: string; quantity?: number }[]).filter((i) => i.medicineId && i.quantity);
        const given = await tx.dispense.findMany({ where: { prescriptionId: rx.id }, select: { items: true } });
        const totals = new Map<string, number>();
        for (const d of given) for (const l of d.items as { medicineId: string; quantity: number }[]) {
          totals.set(l.medicineId, (totals.get(l.medicineId) ?? 0) + l.quantity);
        }
        const complete = prescribed.length > 0 && prescribed.every((p) => (totals.get(p.medicineId!) ?? 0) >= p.quantity!);
        await tx.prescription.update({ where: { id: rx.id }, data: { status: complete ? 'DISPENSED' : 'PARTIALLY_DISPENSED' } });
      }
      return dispense;
    });
    if (patientId) {
      await this.access.logWrite(tenant, user, 'pharmacy.dispensed', patientId, 'Prescription', dto.prescriptionId ?? result.id, meta, { total: result.total });
    }
    return result;
  }

  listDispenses(tenant: TenantContext) {
    return this.prisma.dispense.findMany({
      where: { businessId: tenant.businessId },
      orderBy: { dispensedAt: 'desc' },
      take: 100,
      include: { patient: { select: { uhid: true, name: true } } },
    });
  }
}
