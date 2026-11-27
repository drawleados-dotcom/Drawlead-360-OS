import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { RbacModule } from '../rbac/rbac.module';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { RequirePermissions, Tenant } from '../common/decorators';
import { TenantContext } from '../common/types';
import { toDay, todayIn } from '../common/refs';
import { attendanceCost } from '../common/costing';
import { emptyCost, projectCosts } from '../common/project-costs';
import { productsForIndustry } from '../common/products';

export class MonthlyQuery {
  @IsOptional() @IsInt() @Min(1) @Max(24) months?: number;
}

@Injectable()
export class ManagementService {
  constructor(private readonly prisma: PrismaService) {}

  /** The 360° executive snapshot across every department. */
  async overview(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { name: true, industryKey: true, timezone: true, currency: true },
    });
    const today = toDay(todayIn(business.timezone));
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    const [
      leadsOpen,
      wonMonth,
      projectsByStatus,
      activeProjects,
      receivable,
      receivedMonth,
      expensesMonth,
      employees,
      presentToday,
      items,
      openTasks,
      overdueTasks,
    ] = await Promise.all([
      this.prisma.lead.aggregate({
        where: { businessId, stage: { in: ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL'] } },
        _count: { _all: true },
        _sum: { value: true },
      }),
      this.prisma.lead.aggregate({
        where: { businessId, stage: 'WON', updatedAt: { gte: monthStart } },
        _count: { _all: true },
        _sum: { value: true },
      }),
      this.prisma.project.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true } }),
      this.prisma.project.findMany({
        where: { businessId, status: 'ACTIVE' },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          code: true,
          name: true,
          progress: true,
          contractValue: true,
          endDate: true,
          location: true,
          customer: { select: { name: true } },
          budgetLines: { select: { amount: true } },
        },
      }),
      this.prisma.invoice.aggregate({
        where: { businessId, status: { in: ['SENT', 'PARTIAL'] } },
        _sum: { total: true, amountPaid: true },
      }),
      this.prisma.payment.aggregate({ where: { businessId, date: { gte: monthStart } }, _sum: { amount: true } }),
      this.prisma.expense.aggregate({ where: { businessId, date: { gte: monthStart } }, _sum: { amount: true } }),
      this.prisma.employee.count({ where: { businessId, status: 'ACTIVE' } }),
      this.prisma.attendance.count({
        where: { businessId, date: today, status: { in: ['PRESENT', 'HALF_DAY'] } },
      }),
      this.prisma.inventoryItem.findMany({
        where: { businessId, isActive: true },
        select: { quantity: true, reorderLevel: true, unitCost: true },
      }),
      this.prisma.task.count({ where: { businessId, status: { not: 'DONE' } } }),
      this.prisma.task.count({ where: { businessId, status: { not: 'DONE' }, dueDate: { lt: today } } }),
    ]);

    const costs = await projectCosts(this.prisma, businessId, activeProjects.map((p) => p.id));
    const projects: Record<string, number> = {};
    for (const row of projectsByStatus) projects[row.status] = row._count._all;

    return {
      business: {
        name: business.name,
        industryKey: business.industryKey,
        currency: business.currency,
        products: productsForIndustry(business.industryKey),
      },
      sales: {
        openLeads: leadsOpen._count._all,
        pipelineValue: leadsOpen._sum.value ?? 0,
        wonThisMonth: wonMonth._count._all,
        wonValueThisMonth: wonMonth._sum.value ?? 0,
      },
      operations: {
        projects,
        openTasks,
        overdueTasks,
        lowStock: items.filter((i) => i.reorderLevel > 0 && i.quantity <= i.reorderLevel).length,
        stockValue: Math.round(items.reduce((s, i) => s + i.quantity * i.unitCost, 0)),
      },
      finance: {
        receivables: (receivable._sum.total ?? 0) - (receivable._sum.amountPaid ?? 0),
        receivedThisMonth: receivedMonth._sum.amount ?? 0,
        expensesThisMonth: expensesMonth._sum.amount ?? 0,
      },
      hr: { activeEmployees: employees, presentToday },
      activeProjects: activeProjects.map(({ budgetLines, ...p }) => {
        const cost = costs.get(p.id) ?? emptyCost();
        const budget = budgetLines.reduce((s, b) => s + b.amount, 0);
        return {
          ...p,
          budget,
          actualCost: cost.total,
          budgetUsedPct: budget > 0 ? Math.round((cost.total / budget) * 100) : null,
          overdue: !!p.endDate && p.endDate < today,
        };
      }),
    };
  }

  /** Per-project profitability: contract, budget, cost, billing, collections. */
  async projectReport(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const projects = await this.prisma.project.findMany({
      where: { businessId },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        progress: true,
        contractValue: true,
        customer: { select: { name: true } },
        budgetLines: { select: { amount: true } },
      },
    });
    const ids = projects.map((p) => p.id);
    const [costs, invoiced, received] = await Promise.all([
      projectCosts(this.prisma, businessId, ids),
      this.prisma.invoice.groupBy({
        by: ['projectId'],
        where: { businessId, projectId: { in: ids }, status: { not: 'VOID' } },
        _sum: { total: true },
      }),
      this.prisma.payment.groupBy({
        by: ['projectId'],
        where: { businessId, projectId: { in: ids } },
        _sum: { amount: true },
      }),
    ]);
    return projects.map(({ budgetLines, ...p }) => {
      const cost = costs.get(p.id) ?? emptyCost();
      const billed = invoiced.find((r) => r.projectId === p.id)?._sum.total ?? 0;
      const collected = received.find((r) => r.projectId === p.id)?._sum.amount ?? 0;
      return {
        ...p,
        budget: budgetLines.reduce((s, b) => s + b.amount, 0),
        actualCost: cost.total,
        costByCategory: cost.byCategory,
        invoiced: billed,
        received: collected,
        outstanding: billed - collected,
        grossMargin: p.contractValue - cost.total,
        marginPct: p.contractValue > 0 ? Math.round(((p.contractValue - cost.total) / p.contractValue) * 100) : null,
      };
    });
  }

  /** Month-by-month cash in vs costs (expenses + materials issued + labour). */
  async monthlyReport(tenant: TenantContext, months = 6) {
    const businessId = tenant.businessId;
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1));
    const [payments, expenses, materials, attendance, invoices] = await Promise.all([
      this.prisma.payment.findMany({ where: { businessId, date: { gte: start } }, select: { date: true, amount: true } }),
      this.prisma.expense.findMany({ where: { businessId, date: { gte: start } }, select: { date: true, amount: true } }),
      this.prisma.stockMovement.findMany({
        where: { businessId, type: 'OUT', date: { gte: start } },
        select: { date: true, totalCost: true },
      }),
      this.prisma.attendance.findMany({
        where: { businessId, date: { gte: start }, status: { in: ['PRESENT', 'HALF_DAY'] } },
        select: { date: true, status: true, overtimeHours: true, employee: { select: { wageType: true, wageRate: true } } },
      }),
      this.prisma.invoice.findMany({
        where: { businessId, issueDate: { gte: start }, status: { not: 'VOID' } },
        select: { issueDate: true, total: true },
      }),
    ]);

    const key = (d: Date) => d.toISOString().slice(0, 7);
    const rows = new Map<string, { month: string; invoiced: number; received: number; expenses: number; materials: number; labour: number }>();
    for (let i = 0; i < months; i++) {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
      rows.set(key(d), { month: key(d), invoiced: 0, received: 0, expenses: 0, materials: 0, labour: 0 });
    }
    const bump = (d: Date, field: 'invoiced' | 'received' | 'expenses' | 'materials' | 'labour', amount: number) => {
      const row = rows.get(key(d));
      if (row) row[field] += amount;
    };
    invoices.forEach((r) => bump(r.issueDate, 'invoiced', r.total));
    payments.forEach((r) => bump(r.date, 'received', r.amount));
    expenses.forEach((r) => bump(r.date, 'expenses', r.amount));
    materials.forEach((r) => bump(r.date, 'materials', r.totalCost));
    attendance.forEach((r) => bump(r.date, 'labour', attendanceCost(r.employee, r)));

    return [...rows.values()].map((r) => {
      const costs = r.expenses + r.materials + r.labour;
      return { ...r, costs, net: r.received - costs };
    });
  }
}

@ApiTags('management')
@ApiBearerAuth()
@Controller('management')
@UseGuards(TenantGuard, PermissionsGuard)
export class ManagementController {
  constructor(private readonly management: ManagementService) {}

  @Get('overview')
  @RequirePermissions('management.dashboard.view')
  overview(@Tenant() tenant: TenantContext) {
    return this.management.overview(tenant);
  }

  @Get('reports/projects')
  @RequirePermissions('management.report.read')
  projects(@Tenant() tenant: TenantContext) {
    return this.management.projectReport(tenant);
  }

  @Get('reports/monthly')
  @RequirePermissions('management.report.read')
  monthly(@Tenant() tenant: TenantContext, @Query() query: MonthlyQuery) {
    return this.management.monthlyReport(tenant, query.months ?? 6);
  }
}

@Module({
  imports: [RbacModule],
  providers: [ManagementService],
  controllers: [ManagementController],
})
export class ManagementModule {}
