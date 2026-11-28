import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, PurchaseOrderStatus, QcStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { assertRefs, toDay, todayIn } from '../common/refs';
import { attendanceCost } from '../common/costing';

// ── DTOs ──────────────────────────────────────────────────────────────────────

export class PoLineDto {
  @IsUUID() itemId!: string;
  @IsNumber() @IsPositive() @Max(1_000_000) quantity!: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000_000) unitCost?: number;
}

export class CreatePurchaseOrderDto {
  @IsOptional() @IsUUID() projectId?: string;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
  @IsOptional() @IsDateString() neededBy?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PoLineDto)
  lines!: PoLineDto[];
}

export class PurchaseOrderStatusDto {
  @IsEnum(PurchaseOrderStatus) status!: PurchaseOrderStatus;
  @IsOptional() @IsString() @MaxLength(160) vendor?: string;
}

export class CreateQcDto {
  @IsUUID() projectId!: string;
  @IsOptional() @IsUUID() milestoneId?: string;
  @IsString() @Length(1, 160) title!: string;
  @IsOptional() @IsString() @MaxLength(120) area?: string;
  @IsOptional() @IsDateString() scheduledFor?: string;
}

export class QcResultDto {
  @IsIn(['PASSED', 'FAILED']) status!: 'PASSED' | 'FAILED';
  @IsOptional() @IsString() @MaxLength(1000) remarks?: string;
}

/** Allowed purchase-order transitions (the procurement flow). */
const PO_NEXT: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  REQUESTED: ['APPROVED', 'CANCELLED'],
  APPROVED: ['ORDERED', 'CANCELLED'],
  ORDERED: ['RECEIVED', 'CANCELLED'],
  RECEIVED: [],
  CANCELLED: [],
};

const q3 = (n: number) => Math.round(n * 1000) / 1000;
const DAY = 86_400_000;

const PO_INCLUDE = {
  project: { select: { id: true, code: true, name: true } },
  lines: { include: { item: { select: { id: true, name: true, unit: true, quantity: true } } } },
} satisfies Prisma.PurchaseOrderInclude;

/**
 * Construction operations split by team: planning (schedule health),
 * procurement (PO flow → stock), materials (in Inventory), labour (crew +
 * attendance per site) and QC (inspections → rework tasks), plus a combined
 * team-flow summary and activity feed for the overview.
 */
@Injectable()
export class TeamsService {
  constructor(private readonly prisma: PrismaService) {}

  private async today(tenant: TenantContext) {
    const biz = await this.prisma.business.findUnique({ where: { id: tenant.businessId }, select: { timezone: true } });
    return toDay(todayIn(biz?.timezone));
  }

  // ── Planning ────────────────────────────────────────────────────────────────
  async planning(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const now = Date.now();
    const projects = await this.prisma.project.findMany({
      where: { businessId, status: { in: ['PLANNING', 'ACTIVE', 'ON_HOLD'] } },
      orderBy: [{ status: 'asc' }, { endDate: 'asc' }],
      include: {
        milestones: { orderBy: [{ sortOrder: 'asc' }, { dueDate: 'asc' }] },
        tasks: { where: { status: { not: 'DONE' } }, select: { dueDate: true } },
      },
    });
    return projects.map(({ tasks, milestones, ...p }) => {
      const start = p.startDate?.getTime();
      const end = p.endDate?.getTime();
      // Where progress "should" be if work ran evenly from start to end.
      const expected =
        start && end && end > start ? Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100))) : null;
      const lateMilestones = milestones.filter((m) => m.status !== 'DONE' && m.dueDate && m.dueDate.getTime() < now).length;
      const gap = expected == null ? 0 : expected - p.progress;
      const health =
        p.status === 'PLANNING' ? 'NOT_STARTED' : gap > 20 || lateMilestones > 1 ? 'DELAYED' : gap > 8 || lateMilestones ? 'AT_RISK' : 'ON_TRACK';
      return {
        ...p,
        milestones,
        expectedProgress: expected,
        daysLeft: end ? Math.ceil((end - now) / DAY) : null,
        openTasks: tasks.length,
        overdueTasks: tasks.filter((t) => t.dueDate && t.dueDate.getTime() < now).length,
        lateMilestones,
        health,
      };
    });
  }

  // ── Procurement ─────────────────────────────────────────────────────────────
  async listOrders(tenant: TenantContext) {
    const orders = await this.prisma.purchaseOrder.findMany({
      where: { businessId: tenant.businessId },
      orderBy: { createdAt: 'desc' },
      include: PO_INCLUDE,
      take: 200,
    });
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const sum = (s: PurchaseOrderStatus) => orders.filter((o) => o.status === s).reduce((n, o) => n + o.total, 0);
    const count = (s: PurchaseOrderStatus) => orders.filter((o) => o.status === s).length;
    return {
      summary: {
        requested: { count: count('REQUESTED'), value: sum('REQUESTED') },
        approved: { count: count('APPROVED'), value: sum('APPROVED') },
        ordered: { count: count('ORDERED'), value: sum('ORDERED') },
        receivedThisMonth: orders
          .filter((o) => o.status === 'RECEIVED' && o.receivedAt && o.receivedAt >= monthStart)
          .reduce((n, o) => n + o.total, 0),
      },
      orders,
    };
  }

  private async nextNumber(tx: Prisma.TransactionClient, businessId: string) {
    const n = await tx.purchaseOrder.count({ where: { businessId } });
    for (let i = n + 1; ; i++) {
      const number = `PO-${String(i).padStart(4, '0')}`;
      if (!(await tx.purchaseOrder.findFirst({ where: { businessId, number }, select: { id: true } }))) return number;
    }
  }

  async createOrder(tenant: TenantContext, user: AuthUser, dto: CreatePurchaseOrderDto) {
    await assertRefs(this.prisma, tenant, { projectId: dto.projectId });
    const ids = [...new Set(dto.lines.map((l) => l.itemId))];
    const items = await this.prisma.inventoryItem.findMany({
      where: { businessId: tenant.businessId, id: { in: ids } },
      select: { id: true, unitCost: true },
    });
    if (items.length !== ids.length) throw new BadRequestException('One or more items do not belong to this business');
    const cost = new Map(items.map((i) => [i.id, i.unitCost]));
    const lines = dto.lines.map((l) => {
      const unitCost = l.unitCost ?? cost.get(l.itemId) ?? 0;
      return { itemId: l.itemId, quantity: q3(l.quantity), unitCost, total: Math.round(l.quantity * unitCost) };
    });
    return this.prisma.$transaction(async (tx) =>
      tx.purchaseOrder.create({
        data: {
          businessId: tenant.businessId,
          number: await this.nextNumber(tx, tenant.businessId),
          projectId: dto.projectId ?? null,
          vendor: dto.vendor ?? null,
          neededBy: dto.neededBy ? toDay(dto.neededBy) : null,
          note: dto.note ?? null,
          total: lines.reduce((n, l) => n + l.total, 0),
          requestedByUserId: user.id,
          lines: { create: lines.map((l) => ({ ...l, businessId: tenant.businessId })) },
        },
        include: PO_INCLUDE,
      }),
    );
  }

  /** One request covering every low-stock item, topped up to twice its reorder level. */
  async reorderLowStock(tenant: TenantContext, user: AuthUser) {
    const items = await this.prisma.inventoryItem.findMany({
      where: { businessId: tenant.businessId, isActive: true, reorderLevel: { gt: 0 } },
    });
    const low = items.filter((i) => i.quantity <= i.reorderLevel);
    // Skip items already on an open request / order.
    const open = await this.prisma.purchaseOrderLine.findMany({
      where: { businessId: tenant.businessId, order: { status: { in: ['REQUESTED', 'APPROVED', 'ORDERED'] } } },
      select: { itemId: true },
    });
    const pending = new Set(open.map((l) => l.itemId));
    const lines = low
      .filter((i) => !pending.has(i.id))
      .map((i) => ({ itemId: i.id, quantity: q3(Math.max(1, i.reorderLevel * 2 - i.quantity)) }));
    if (lines.length === 0) throw new BadRequestException('Nothing to reorder: low-stock items are already requested');
    return this.createOrder(tenant, user, { lines, note: 'Auto-raised for low-stock materials' });
  }

  async setOrderStatus(tenant: TenantContext, user: AuthUser, id: string, dto: PurchaseOrderStatusDto) {
    const order = await this.prisma.purchaseOrder.findFirst({
      where: { id, businessId: tenant.businessId },
      include: { lines: true },
    });
    if (!order) throw new NotFoundException('Purchase order not found');
    if (!PO_NEXT[order.status].includes(dto.status)) {
      throw new BadRequestException(`Cannot move a ${order.status.toLowerCase()} order to ${dto.status.toLowerCase()}`);
    }
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      // Guard against a concurrent transition.
      const moved = await tx.purchaseOrder.updateMany({
        where: { id, status: order.status },
        data: {
          status: dto.status,
          ...(dto.vendor !== undefined ? { vendor: dto.vendor || null } : {}),
          ...(dto.status === 'APPROVED' ? { approvedAt: now, approvedByUserId: user.id } : {}),
          ...(dto.status === 'ORDERED' ? { orderedAt: now } : {}),
          ...(dto.status === 'RECEIVED' ? { receivedAt: now } : {}),
        },
      });
      if (moved.count === 0) throw new ConflictException('Order changed while saving — please retry');

      if (dto.status === 'RECEIVED') {
        // Delivery: stock IN for every line, at the PO price, against the site.
        for (const l of order.lines) {
          await tx.inventoryItem.update({
            where: { id: l.itemId },
            data: { quantity: { increment: l.quantity }, ...(l.unitCost ? { unitCost: l.unitCost } : {}) },
          });
          await tx.stockMovement.create({
            data: {
              businessId: tenant.businessId,
              itemId: l.itemId,
              projectId: order.projectId,
              type: 'IN',
              quantity: l.quantity,
              unitCost: l.unitCost,
              totalCost: l.total,
              supplier: dto.vendor || order.vendor,
              note: `Received against ${order.number}`,
              actorUserId: user.id,
            },
          });
        }
      }
      return tx.purchaseOrder.findUniqueOrThrow({ where: { id }, include: PO_INCLUDE });
    });
  }

  // ── Labour ──────────────────────────────────────────────────────────────────
  async labour(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const today = await this.today(tenant);
    const weekStart = new Date(today.getTime() - 6 * DAY);
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    const seeWages = tenant.permissions.has('hr.payroll.read');

    const [projects, employees, records] = await Promise.all([
      this.prisma.project.findMany({
        where: { businessId, status: { in: ['PLANNING', 'ACTIVE', 'ON_HOLD'] } },
        select: { id: true, code: true, name: true, status: true, location: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.employee.findMany({
        where: { businessId, status: 'ACTIVE' },
        select: { id: true, name: true, designation: true, projectId: true, wageType: true, wageRate: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.attendance.findMany({
        where: { businessId, date: { gte: monthStart < weekStart ? monthStart : weekStart, lte: today } },
        select: { employeeId: true, date: true, status: true, overtimeHours: true, projectId: true },
      }),
    ]);
    const emp = new Map(employees.map((e) => [e.id, e]));
    const todayKey = today.getTime();
    const todays = new Map(records.filter((r) => r.date.getTime() === todayKey).map((r) => [r.employeeId, r]));

    const site = (projectId: string | null) => {
      const crew = employees.filter((e) => e.projectId === projectId);
      const count = (s: string) => crew.filter((e) => todays.get(e.id)?.status === s).length;
      const monthCost = records
        .filter((r) => r.date >= monthStart && (r.projectId ?? emp.get(r.employeeId)?.projectId ?? null) === projectId)
        .reduce((n, r) => {
          const e = emp.get(r.employeeId);
          return e ? n + attendanceCost(e, r) : n;
        }, 0);
      return {
        crew: crew.map((e) => ({
          id: e.id,
          name: e.name,
          designation: e.designation,
          today: todays.get(e.id)?.status ?? null,
        })),
        present: count('PRESENT') + count('HALF_DAY'),
        absent: count('ABSENT'),
        leave: count('LEAVE'),
        unmarked: crew.filter((e) => !todays.has(e.id)).length,
        monthCost: seeWages ? monthCost : null,
      };
    };

    const trend = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart.getTime() + i * DAY);
      const day = records.filter((r) => r.date.getTime() === d.getTime());
      return {
        date: d.toISOString().slice(0, 10),
        present: day.filter((r) => r.status === 'PRESENT' || r.status === 'HALF_DAY').length,
        absent: day.filter((r) => r.status === 'ABSENT' || r.status === 'LEAVE').length,
      };
    });

    const sites = projects.map((p) => ({ project: p, ...site(p.id) }));
    const unassigned = site(null);
    const all = [...sites, unassigned];
    return {
      date: today.toISOString().slice(0, 10),
      totals: {
        crew: employees.length,
        present: all.reduce((n, s) => n + s.present, 0),
        absent: all.reduce((n, s) => n + s.absent + s.leave, 0),
        unmarked: all.reduce((n, s) => n + s.unmarked, 0),
        monthCost: seeWages ? all.reduce((n, s) => n + (s.monthCost ?? 0), 0) : null,
      },
      trend,
      sites,
      unassigned: unassigned.crew.length ? unassigned : null,
    };
  }

  // ── Quality control ─────────────────────────────────────────────────────────
  async listQc(tenant: TenantContext) {
    const rows = await this.prisma.qcInspection.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ status: 'asc' }, { scheduledFor: 'asc' }, { createdAt: 'desc' }],
      include: {
        project: { select: { id: true, code: true, name: true } },
        milestone: { select: { id: true, name: true } },
        reworkTask: { select: { id: true, title: true, status: true, dueDate: true } },
      },
      take: 300,
    });
    const passed = rows.filter((r) => r.status === 'PASSED').length;
    const failed = rows.filter((r) => r.status === 'FAILED').length;
    return {
      summary: {
        scheduled: rows.filter((r) => r.status === 'SCHEDULED').length,
        passed,
        failed,
        openRework: rows.filter((r) => r.reworkTask && r.reworkTask.status !== 'DONE').length,
        passRate: passed + failed ? Math.round((passed / (passed + failed)) * 100) : null,
      },
      inspections: rows,
    };
  }

  async createQc(tenant: TenantContext, dto: CreateQcDto) {
    await assertRefs(this.prisma, tenant, { projectId: dto.projectId });
    if (dto.milestoneId) {
      const ms = await this.prisma.milestone.findFirst({
        where: { id: dto.milestoneId, projectId: dto.projectId, businessId: tenant.businessId },
        select: { id: true },
      });
      if (!ms) throw new BadRequestException('Milestone does not belong to this project');
    }
    return this.prisma.qcInspection.create({
      data: {
        businessId: tenant.businessId,
        projectId: dto.projectId,
        milestoneId: dto.milestoneId ?? null,
        title: dto.title,
        area: dto.area ?? null,
        scheduledFor: dto.scheduledFor ? toDay(dto.scheduledFor) : null,
      },
    });
  }

  /** Records a result. FAILED raises a HIGH-priority rework task; PASSED closes it. */
  async recordQc(tenant: TenantContext, user: AuthUser, id: string, dto: QcResultDto) {
    const row = await this.prisma.qcInspection.findFirst({
      where: { id, businessId: tenant.businessId },
      include: { reworkTask: { select: { id: true, status: true } } },
    });
    if (!row) throw new NotFoundException('Inspection not found');
    return this.prisma.$transaction(async (tx) => {
      let reworkTaskId = row.reworkTaskId;
      if (dto.status === 'FAILED' && (!row.reworkTask || row.reworkTask.status === 'DONE')) {
        const task = await tx.task.create({
          data: {
            businessId: tenant.businessId,
            projectId: row.projectId,
            title: `Rework: ${row.title}`.slice(0, 200),
            description: [row.area && `Area: ${row.area}`, dto.remarks && `QC remarks: ${dto.remarks}`].filter(Boolean).join('\n') || null,
            priority: 'HIGH',
            dueDate: new Date(Date.now() + 3 * DAY),
          },
        });
        reworkTaskId = task.id;
      }
      if (dto.status === 'PASSED' && row.reworkTask && row.reworkTask.status !== 'DONE') {
        await tx.task.update({ where: { id: row.reworkTask.id }, data: { status: 'DONE', completedAt: new Date() } });
      }
      return tx.qcInspection.update({
        where: { id },
        data: {
          status: dto.status as QcStatus,
          remarks: dto.remarks ?? row.remarks,
          inspectedAt: new Date(),
          inspectorUserId: user.id,
          reworkTaskId,
        },
      });
    });
  }

  // ── Team flow + activity (overview) ─────────────────────────────────────────
  async teams(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const today = await this.today(tenant);
    const weekAgo = new Date(Date.now() - 7 * DAY);
    const [planning, poGroups, items, issuedWeek, crew, presentToday, qcGroups, openRework] = await Promise.all([
      this.planning(tenant),
      this.prisma.purchaseOrder.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true }, _sum: { total: true } }),
      this.prisma.inventoryItem.findMany({ where: { businessId, isActive: true }, select: { quantity: true, reorderLevel: true, unitCost: true } }),
      this.prisma.stockMovement.aggregate({ where: { businessId, type: 'OUT', date: { gte: weekAgo } }, _sum: { totalCost: true } }),
      this.prisma.employee.count({ where: { businessId, status: 'ACTIVE' } }),
      this.prisma.attendance.count({ where: { businessId, date: today, status: { in: ['PRESENT', 'HALF_DAY'] } } }),
      this.prisma.qcInspection.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true } }),
      this.prisma.qcInspection.count({ where: { businessId, status: 'FAILED', reworkTask: { status: { not: 'DONE' } } } }),
    ]);
    const po = (s: PurchaseOrderStatus) => poGroups.find((g) => g.status === s);
    const qc = (s: QcStatus) => qcGroups.find((g) => g.status === s)?._count._all ?? 0;
    const passed = qc('PASSED');
    const failed = qc('FAILED');
    return {
      planning: {
        projects: planning.length,
        onTrack: planning.filter((p) => p.health === 'ON_TRACK').length,
        atRisk: planning.filter((p) => p.health === 'AT_RISK').length,
        delayed: planning.filter((p) => p.health === 'DELAYED').length,
        lateMilestones: planning.reduce((n, p) => n + p.lateMilestones, 0),
      },
      procurement: {
        requested: po('REQUESTED')?._count._all ?? 0,
        approved: po('APPROVED')?._count._all ?? 0,
        ordered: po('ORDERED')?._count._all ?? 0,
        pendingValue: (['REQUESTED', 'APPROVED', 'ORDERED'] as const).reduce((n, s) => n + (po(s)?._sum.total ?? 0), 0),
      },
      materials: {
        items: items.length,
        lowStock: items.filter((i) => i.reorderLevel > 0 && i.quantity <= i.reorderLevel).length,
        stockValue: Math.round(items.reduce((n, i) => n + i.quantity * i.unitCost, 0)),
        issuedThisWeek: issuedWeek._sum.totalCost ?? 0,
      },
      labour: { crew, presentToday },
      qc: { scheduled: qc('SCHEDULED'), passed, failed, openRework, passRate: passed + failed ? Math.round((passed / (passed + failed)) * 100) : null },
      activity: await this.activity(tenant),
    };
  }

  /** Latest events across the teams, newest first. */
  private async activity(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [orders, moves, qcs, milestones] = await Promise.all([
      this.prisma.purchaseOrder.findMany({
        where: { businessId },
        orderBy: { updatedAt: 'desc' },
        take: 8,
        select: { id: true, number: true, status: true, total: true, vendor: true, updatedAt: true, project: { select: { code: true } } },
      }),
      this.prisma.stockMovement.findMany({
        where: { businessId, type: 'OUT' },
        orderBy: { createdAt: 'desc' },
        take: 8,
        select: { id: true, quantity: true, createdAt: true, item: { select: { name: true, unit: true } }, project: { select: { code: true } } },
      }),
      this.prisma.qcInspection.findMany({
        where: { businessId, inspectedAt: { not: null } },
        orderBy: { inspectedAt: 'desc' },
        take: 8,
        select: { id: true, title: true, status: true, inspectedAt: true, project: { select: { code: true } } },
      }),
      this.prisma.milestone.findMany({
        where: { businessId, completedAt: { not: null } },
        orderBy: { completedAt: 'desc' },
        take: 8,
        select: { id: true, name: true, completedAt: true, project: { select: { code: true } } },
      }),
    ]);
    const events = [
      ...orders.map((o) => ({
        id: `po-${o.id}`,
        team: 'PROCUREMENT' as const,
        at: o.updatedAt,
        text: `${o.number} ${o.status.toLowerCase()}${o.vendor ? ` · ${o.vendor}` : ''}`,
        meta: o.project?.code ?? null,
        tone: o.status === 'RECEIVED' ? 'good' : o.status === 'CANCELLED' ? 'bad' : 'info',
        amount: o.total,
      })),
      ...moves.map((m) => ({
        id: `mv-${m.id}`,
        team: 'MATERIALS' as const,
        at: m.createdAt,
        text: `Issued ${m.quantity} ${m.item.unit} ${m.item.name}`,
        meta: m.project?.code ?? null,
        tone: 'info',
        amount: null,
      })),
      ...qcs.map((q) => ({
        id: `qc-${q.id}`,
        team: 'QC' as const,
        at: q.inspectedAt!,
        text: `${q.title} ${q.status === 'PASSED' ? 'passed' : 'failed — rework raised'}`,
        meta: q.project.code,
        tone: q.status === 'PASSED' ? 'good' : 'bad',
        amount: null,
      })),
      ...milestones.map((m) => ({
        id: `ms-${m.id}`,
        team: 'PLANNING' as const,
        at: m.completedAt!,
        text: `Milestone done: ${m.name}`,
        meta: m.project.code,
        tone: 'good',
        amount: null,
      })),
    ];
    return events.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 12);
  }
}
