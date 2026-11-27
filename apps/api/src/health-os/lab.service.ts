import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';
import { requireFields } from '../common/refs';
import { ClinicalAccessService } from './clinical-access.service';
import { createPatientInvoice } from './health-billing';
import { CreateLabOrderDto, CreateLabTestDto, LabResultsDto, LabStatusDto, LabTestDto, ListLabOrdersQuery } from './health.dto';

const ORDER_INCLUDE = {
  patient: { select: { id: true, uhid: true, name: true, dob: true, gender: true } },
  doctor: { select: { id: true, name: true } },
  items: true,
};

@Injectable()
export class LabService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ClinicalAccessService,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Test catalog ───────────────────────────────────────────────────────────
  listTests(tenant: TenantContext) {
    return this.prisma.labTest.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ isActive: 'desc' }, { category: 'asc' }, { name: 'asc' }],
    });
  }

  async createTest(tenant: TenantContext, dto: CreateLabTestDto) {
    requireFields(dto, ['code', 'name']);
    const clash = await this.prisma.labTest.findFirst({ where: { businessId: tenant.businessId, code: dto.code! } });
    if (clash) throw new ConflictException(`Test code ${dto.code} already exists`);
    return this.prisma.labTest.create({ data: { ...dto, code: dto.code!, name: dto.name!, businessId: tenant.businessId } });
  }

  async updateTest(tenant: TenantContext, id: string, dto: LabTestDto) {
    const t = await this.prisma.labTest.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!t) throw new NotFoundException('Test not found');
    return this.prisma.labTest.update({ where: { id }, data: dto });
  }

  // ── Orders ─────────────────────────────────────────────────────────────────
  listOrders(tenant: TenantContext, query: ListLabOrdersQuery) {
    return this.prisma.labOrder.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.status ? { status: query.status } : { status: { not: 'CANCELLED' } }),
        ...(query.patientId ? { patientId: query.patientId } : {}),
      },
      orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
      take: 300,
      include: ORDER_INCLUDE,
    });
  }

  async getOrder(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const order = await this.prisma.labOrder.findFirst({
      where: { id, businessId: tenant.businessId },
      include: { ...ORDER_INCLUDE, business: { select: { name: true } } },
    });
    if (!order) throw new NotFoundException('Lab order not found');
    await this.access.logWrite(tenant, user, 'lab.report_viewed', order.patientId, 'LabOrder', id, meta);
    return order;
  }

  async createOrder(tenant: TenantContext, user: AuthUser, dto: CreateLabOrderDto, meta: RequestMeta) {
    const patient = await this.prisma.patient.findFirst({
      where: { id: dto.patientId, businessId: tenant.businessId, anonymizedAt: null },
      select: { id: true },
    });
    if (!patient) throw new BadRequestException('Patient not found');
    const tests = await this.prisma.labTest.findMany({
      where: { id: { in: dto.testIds }, businessId: tenant.businessId, isActive: true },
    });
    if (tests.length !== new Set(dto.testIds).size) throw new BadRequestException('Unknown or inactive test selected');
    if (dto.encounterId) {
      const enc = await this.prisma.encounter.findFirst({ where: { id: dto.encounterId, businessId: tenant.businessId, patientId: dto.patientId } });
      if (!enc) throw new BadRequestException('Consultation not found for this patient');
    }
    const doctor = await this.access.doctorFor(tenant, user);

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.labOrder.create({
        data: {
          businessId: tenant.businessId,
          number: await nextNumber(
            'LAB-',
            5,
            () => tx.labOrder.count({ where: { businessId: tenant.businessId } }),
            async (n) => !!(await tx.labOrder.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })),
          ),
          patientId: dto.patientId,
          doctorId: doctor?.id ?? null,
          encounterId: dto.encounterId ?? null,
          priority: dto.priority ?? 'ROUTINE',
          notes: dto.notes ?? null,
          orderedByUserId: user.id,
          items: {
            create: tests.map((t) => ({
              businessId: tenant.businessId,
              testId: t.id,
              name: t.name,
              unit: t.unit,
              normalRange: t.normalRange,
              price: t.price,
            })),
          },
        },
        include: ORDER_INCLUDE,
      });
      if (dto.bill) {
        const inv = await createPatientInvoice(
          tx,
          tenant,
          dto.patientId,
          'LAB',
          tests.map((t) => ({ description: `Lab: ${t.name}`, quantity: 1, rate: t.price })),
          `Lab order ${created.number}`,
        );
        if (inv) await tx.labOrder.update({ where: { id: created.id }, data: { invoiceId: inv.id } });
      }
      return created;
    });
    await this.access.logWrite(tenant, user, 'lab.ordered', dto.patientId, 'LabOrder', order.id, meta, { number: order.number });
    const labStaff = await this.notifications.usersWithRole(tenant.businessId, ['lab-technician']);
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: labStaff,
      type: 'lab.ordered',
      title: `${order.priority === 'URGENT' ? 'URGENT ' : ''}Lab order ${order.number}`,
      body: `${order.patient.name} · ${tests.map((t) => t.name).join(', ')}`,
      link: '/health/lab',
      dedupeKey: `lab-new:${order.id}`,
    });
    return order;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: LabStatusDto) {
    const order = await this.ensure(tenant, id);
    if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
      throw new BadRequestException(`Order is already ${order.status.toLowerCase()}`);
    }
    return this.prisma.labOrder.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === 'SAMPLE_COLLECTED' ? { collectedAt: new Date() } : {}),
      },
      include: ORDER_INCLUDE,
    });
  }

  /** Enter results; completing notifies the ordering doctor (and the patient). */
  async saveResults(tenant: TenantContext, user: AuthUser, id: string, dto: LabResultsDto, meta: RequestMeta) {
    const order = await this.ensure(tenant, id);
    if (order.status === 'CANCELLED') throw new BadRequestException('Order is cancelled');
    if (order.status === 'COMPLETED') throw new BadRequestException('Report already finalised');
    const itemIds = new Set(
      (await this.prisma.labOrderItem.findMany({ where: { orderId: id }, select: { id: true } })).map((i) => i.id),
    );
    for (const r of dto.results) if (!itemIds.has(r.itemId)) throw new BadRequestException('Result for an item not in this order');

    await this.prisma.$transaction([
      ...dto.results.map((r) =>
        this.prisma.labOrderItem.update({
          where: { id: r.itemId },
          data: { result: r.result ?? null, flag: r.flag ?? null, remarks: r.remarks ?? null },
        }),
      ),
      this.prisma.labOrder.update({
        where: { id },
        data: dto.complete
          ? { status: 'COMPLETED', reportedAt: new Date(), reportedByUserId: user.id, collectedAt: order.collectedAt ?? new Date() }
          : { status: 'IN_PROGRESS' },
      }),
    ]);
    if (dto.complete) {
      const missing = await this.prisma.labOrderItem.count({ where: { orderId: id, OR: [{ result: null }, { result: '' }] } });
      if (missing > 0) {
        await this.prisma.labOrder.update({ where: { id }, data: { status: 'IN_PROGRESS', reportedAt: null, reportedByUserId: null } });
        throw new BadRequestException(`${missing} test(s) still have no result`);
      }
      const full = await this.prisma.labOrder.findUniqueOrThrow({
        where: { id },
        include: { patient: { select: { name: true, userId: true } }, doctor: { select: { userId: true } }, items: true },
      });
      const critical = full.items.some((i) => i.flag === 'CRITICAL');
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [full.doctor?.userId],
        type: critical ? 'lab.critical' : 'lab.ready',
        title: `${critical ? 'CRITICAL ' : ''}Lab report ready: ${full.patient.name}`,
        body: full.items.map((i) => i.name).join(', '),
        link: `/health/patients/${full.patientId}`,
        dedupeKey: `lab-ready:${id}`,
      });
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [full.patient.userId],
        type: 'lab.ready',
        title: 'Your lab report is ready',
        body: full.items.map((i) => i.name).join(', '),
        link: '/portal',
        dedupeKey: `lab-ready-pt:${id}`,
      });
      await this.access.logWrite(tenant, user, 'lab.reported', full.patientId, 'LabOrder', id, meta, { critical });
    }
    return this.prisma.labOrder.findUniqueOrThrow({ where: { id }, include: ORDER_INCLUDE });
  }

  private async ensure(tenant: TenantContext, id: string) {
    const o = await this.prisma.labOrder.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!o) throw new NotFoundException('Lab order not found');
    return o;
  }
}
