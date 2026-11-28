import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InvoiceStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { assertRefs, toDate, toDay, todayIn } from '../common/refs';
import { emptyCost, projectCosts } from '../common/project-costs';
import { COST_CATEGORIES } from '../common/costing';
import {
  CreateExpenseDto,
  CreateInvoiceDto,
  CreatePaymentDto,
  InvoiceItemDto,
  ListExpensesQuery,
  ListInvoicesQuery,
  ListPaymentsQuery,
  SetBudgetDto,
  UpdateExpenseDto,
  UpdateInvoiceDto,
} from './finance.dto';

type Db = Prisma.TransactionClient;

const OPEN_INVOICE: InvoiceStatus[] = ['SENT', 'PARTIAL'];

function totals(items: InvoiceItemDto[], taxRate: number) {
  const subtotal = Math.round(items.reduce((s, i) => s + i.quantity * i.rate, 0));
  const taxAmount = Math.round((subtotal * taxRate) / 100);
  return { subtotal, taxAmount, total: subtotal + taxAmount };
}

/** Status implied by how much has been paid (manual DRAFT/SENT/VOID otherwise). */
function paidStatus(current: InvoiceStatus, total: number, paid: number): InvoiceStatus {
  if (current === 'VOID') return 'VOID';
  if (total > 0 && paid >= total) return 'PAID';
  if (paid > 0) return 'PARTIAL';
  return current === 'PAID' || current === 'PARTIAL' ? 'SENT' : current;
}

const INVOICE_INCLUDE = {
  customer: { select: { id: true, name: true, email: true, phone: true, address: true } },
  project: { select: { id: true, name: true, code: true } },
};

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Overview ───────────────────────────────────────────────────────────────
  async overview(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: { timezone: true },
    });
    const today = toDay(todayIn(business?.timezone));
    const monthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));

    const [invoicedMonth, receivedMonth, open, overdue, expensesMonth, byCategory, recentPayments] =
      await Promise.all([
        this.prisma.invoice.aggregate({
          where: { businessId, status: { not: 'VOID' }, issueDate: { gte: monthStart } },
          _sum: { total: true },
        }),
        this.prisma.payment.aggregate({
          where: { businessId, date: { gte: monthStart } },
          _sum: { amount: true },
        }),
        this.prisma.invoice.aggregate({
          where: { businessId, status: { in: OPEN_INVOICE } },
          _sum: { total: true, amountPaid: true },
          _count: { _all: true },
        }),
        this.prisma.invoice.aggregate({
          where: { businessId, status: { in: OPEN_INVOICE }, dueDate: { lt: today } },
          _sum: { total: true, amountPaid: true },
          _count: { _all: true },
        }),
        this.prisma.expense.aggregate({
          where: { businessId, date: { gte: monthStart } },
          _sum: { amount: true },
        }),
        this.prisma.expense.groupBy({
          by: ['category'],
          where: { businessId, date: { gte: monthStart } },
          _sum: { amount: true },
        }),
        this.prisma.payment.findMany({
          where: { businessId },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 5,
          include: {
            customer: { select: { id: true, name: true } },
            invoice: { select: { id: true, number: true } },
          },
        }),
      ]);

    return {
      month: {
        invoiced: invoicedMonth._sum.total ?? 0,
        received: receivedMonth._sum.amount ?? 0,
        expenses: expensesMonth._sum.amount ?? 0,
      },
      receivables: {
        amount: (open._sum.total ?? 0) - (open._sum.amountPaid ?? 0),
        count: open._count._all,
      },
      overdue: {
        amount: (overdue._sum.total ?? 0) - (overdue._sum.amountPaid ?? 0),
        count: overdue._count._all,
      },
      expensesByCategory: byCategory
        .map((c) => ({ category: c.category, amount: c._sum.amount ?? 0 }))
        .sort((a, b) => b.amount - a.amount),
      recentPayments,
      ...(await this.overviewExtras(businessId, today)),
    };
  }

  /** Six-month cash trend, receivables ageing and the open invoices to chase next. */
  private async overviewExtras(businessId: string, today: Date) {
    const start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
    const [inv, pay, exp, open] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { businessId, status: { not: 'VOID' }, issueDate: { gte: start } },
        select: { issueDate: true, total: true },
      }),
      this.prisma.payment.findMany({ where: { businessId, date: { gte: start } }, select: { date: true, amount: true } }),
      this.prisma.expense.findMany({ where: { businessId, date: { gte: start } }, select: { date: true, amount: true } }),
      this.prisma.invoice.findMany({
        where: { businessId, status: { in: OPEN_INVOICE } },
        select: {
          id: true,
          number: true,
          dueDate: true,
          total: true,
          amountPaid: true,
          status: true,
          customer: { select: { id: true, name: true } },
          project: { select: { id: true, code: true } },
        },
        orderBy: { dueDate: 'asc' },
      }),
    ]);
    const key = (d: Date) => d.toISOString().slice(0, 7);
    const months = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
      return { month: key(d), invoiced: 0, received: 0, expenses: 0 };
    });
    const row = (d: Date) => months.find((m) => m.month === key(d));
    inv.forEach((r) => { const m = row(r.issueDate); if (m) m.invoiced += r.total; });
    pay.forEach((r) => { const m = row(r.date); if (m) m.received += r.amount; });
    exp.forEach((r) => { const m = row(r.date); if (m) m.expenses += r.amount; });

    const aging = { current: 0, d1_30: 0, d31_60: 0, d61_90: 0, d90: 0 };
    for (const o of open) {
      const bal = o.total - o.amountPaid;
      const late = o.dueDate ? Math.floor((today.getTime() - o.dueDate.getTime()) / 86_400_000) : 0;
      if (late <= 0) aging.current += bal;
      else if (late <= 30) aging.d1_30 += bal;
      else if (late <= 60) aging.d31_60 += bal;
      else if (late <= 90) aging.d61_90 += bal;
      else aging.d90 += bal;
    }
    return {
      trend: months,
      aging,
      openInvoices: open.slice(0, 6).map((o) => ({
        id: o.id,
        number: o.number,
        status: o.status,
        dueDate: o.dueDate,
        balance: o.total - o.amountPaid,
        total: o.total,
        customer: o.customer,
        project: o.project,
      })),
    };
  }

  // ── Budgets ────────────────────────────────────────────────────────────────
  /** Budget vs actual for every non-cancelled project. */
  async listBudgets(tenant: TenantContext) {
    const projects = await this.prisma.project.findMany({
      where: { businessId: tenant.businessId, status: { not: 'CANCELLED' } },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        contractValue: true,
        budgetLines: { select: { category: true, amount: true } },
      },
    });
    const costs = await projectCosts(this.prisma, tenant.businessId, projects.map((p) => p.id));
    return projects.map(({ budgetLines, ...p }) => {
      const actual = costs.get(p.id) ?? emptyCost();
      const budget = budgetLines.reduce((s, b) => s + b.amount, 0);
      return {
        ...p,
        budget,
        actual: actual.total,
        variance: budget - actual.total,
        usedPct: budget > 0 ? Math.round((actual.total / budget) * 100) : null,
      };
    });
  }

  async getBudget(tenant: TenantContext, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, businessId: tenant.businessId },
      select: {
        id: true,
        code: true,
        name: true,
        contractValue: true,
        budgetLines: { select: { category: true, amount: true } },
      },
    });
    if (!project) throw new NotFoundException('Project not found');
    const actual = (await projectCosts(this.prisma, tenant.businessId, [projectId])).get(projectId) ?? emptyCost();

    const categories = new Set<string>([
      ...COST_CATEGORIES,
      ...project.budgetLines.map((b) => b.category),
      ...Object.keys(actual.byCategory),
    ]);
    const lines = [...categories].map((category) => {
      const budget = project.budgetLines.find((b) => b.category === category)?.amount ?? 0;
      const spent = actual.byCategory[category] ?? 0;
      return { category, budget, actual: spent, variance: budget - spent };
    });
    const budget = lines.reduce((s, l) => s + l.budget, 0);
    return {
      project: { id: project.id, code: project.code, name: project.name, contractValue: project.contractValue },
      lines,
      totals: { budget, actual: actual.total, variance: budget - actual.total },
    };
  }

  /** Replaces a project's budget lines. Zero-amount lines are dropped. */
  async setBudget(tenant: TenantContext, projectId: string, dto: SetBudgetDto) {
    await assertRefs(this.prisma, tenant, { projectId });
    const seen = new Set<string>();
    for (const l of dto.lines) {
      if (seen.has(l.category)) throw new BadRequestException(`Duplicate category: ${l.category}`);
      seen.add(l.category);
    }
    await this.prisma.$transaction([
      this.prisma.budgetLine.deleteMany({ where: { projectId, businessId: tenant.businessId } }),
      this.prisma.budgetLine.createMany({
        data: dto.lines
          .filter((l) => l.amount > 0)
          .map((l) => ({ businessId: tenant.businessId, projectId, category: l.category, amount: l.amount })),
      }),
    ]);
    return this.getBudget(tenant, projectId);
  }

  // ── Expenses ───────────────────────────────────────────────────────────────
  listExpenses(tenant: TenantContext, query: ListExpensesQuery) {
    return this.prisma.expense.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.category ? { category: query.category } : {}),
        ...(query.from || query.to
          ? { date: { ...(query.from ? { gte: new Date(query.from) } : {}), ...(query.to ? { lte: new Date(query.to) } : {}) } }
          : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: { project: { select: { id: true, name: true, code: true } } },
      take: 500,
    });
  }

  async createExpense(tenant: TenantContext, user: AuthUser, dto: CreateExpenseDto) {
    await assertRefs(this.prisma, tenant, { projectId: dto.projectId });
    return this.prisma.expense.create({
      data: {
        businessId: tenant.businessId,
        projectId: dto.projectId ?? null,
        category: dto.category,
        amount: dto.amount,
        date: new Date(dto.date),
        vendor: dto.vendor ?? null,
        description: dto.description ?? null,
        paymentMethod: dto.paymentMethod ?? null,
        createdByUserId: user.id,
      },
      include: { project: { select: { id: true, name: true, code: true } } },
    });
  }

  async updateExpense(tenant: TenantContext, id: string, dto: UpdateExpenseDto) {
    await this.ensure('expense', tenant, id);
    await assertRefs(this.prisma, tenant, { projectId: dto.projectId });
    return this.prisma.expense.update({
      where: { id },
      data: {
        category: dto.category,
        amount: dto.amount,
        date: dto.date ? new Date(dto.date) : undefined,
        projectId: dto.projectId,
        vendor: dto.vendor,
        description: dto.description,
        paymentMethod: dto.paymentMethod,
      },
      include: { project: { select: { id: true, name: true, code: true } } },
    });
  }

  async removeExpense(tenant: TenantContext, id: string) {
    await this.ensure('expense', tenant, id);
    await this.prisma.expense.delete({ where: { id } });
    return { ok: true };
  }

  // ── Invoices ───────────────────────────────────────────────────────────────
  listInvoices(tenant: TenantContext, query: ListInvoicesQuery) {
    return this.prisma.invoice.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.projectId ? { projectId: query.projectId } : {}),
      },
      orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
      include: INVOICE_INCLUDE,
      take: 500,
    });
  }

  async getInvoice(tenant: TenantContext, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        ...INVOICE_INCLUDE,
        payments: { orderBy: { date: 'desc' } },
        business: { select: { name: true, legalName: true, currency: true } },
      },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  async createInvoice(tenant: TenantContext, user: AuthUser, dto: CreateInvoiceDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId, projectId: dto.projectId });
    if (dto.projectId) await this.ensureProjectCustomer(tenant, dto.projectId, dto.customerId);
    const taxRate = dto.taxRate ?? 0;

    const invoice = await this.prisma.$transaction(async (tx) => {
      const number = await this.nextInvoiceNumber(tx, tenant.businessId);
      return tx.invoice.create({
        data: {
          businessId: tenant.businessId,
          number,
          customerId: dto.customerId,
          projectId: dto.projectId ?? null,
          issueDate: new Date(dto.issueDate),
          dueDate: toDate(dto.dueDate) ?? null,
          status: dto.status ?? 'DRAFT',
          items: dto.items as unknown as Prisma.InputJsonValue,
          taxRate,
          ...totals(dto.items, taxRate),
          notes: dto.notes ?? null,
        },
        include: INVOICE_INCLUDE,
      });
    });

    await this.audit.log({
      action: 'invoice.created',
      entityType: 'Invoice',
      entityId: invoice.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { number: invoice.number, total: invoice.total },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return invoice;
  }

  async updateInvoice(tenant: TenantContext, id: string, dto: UpdateInvoiceDto) {
    const invoice = await this.ensure('invoice', tenant, id);
    if (invoice.status === 'VOID') throw new BadRequestException('A void invoice cannot be edited');
    if (dto.status === 'VOID' && invoice.amountPaid > 0) {
      throw new BadRequestException('Remove the payments before voiding this invoice');
    }

    const items = (dto.items ?? (invoice.items as unknown as InvoiceItemDto[])) ?? [];
    const taxRate = dto.taxRate ?? invoice.taxRate;
    const t = totals(items, taxRate);
    if (t.total < invoice.amountPaid) {
      throw new BadRequestException('Total cannot be less than the amount already paid');
    }
    const requested = (dto.status ?? invoice.status) as InvoiceStatus;
    return this.prisma.invoice.update({
      where: { id },
      data: {
        issueDate: dto.issueDate ? new Date(dto.issueDate) : undefined,
        dueDate: toDate(dto.dueDate),
        items: dto.items ? (dto.items as unknown as Prisma.InputJsonValue) : undefined,
        taxRate,
        ...t,
        notes: dto.notes,
        status: paidStatus(requested, t.total, invoice.amountPaid),
      },
      include: INVOICE_INCLUDE,
    });
  }

  async removeInvoice(tenant: TenantContext, id: string) {
    const invoice = await this.ensure('invoice', tenant, id);
    if (invoice.status !== 'DRAFT' || invoice.amountPaid > 0) {
      throw new BadRequestException('Only unpaid draft invoices can be deleted — void it instead');
    }
    await this.prisma.invoice.delete({ where: { id } });
    return { ok: true };
  }

  // ── Payments ───────────────────────────────────────────────────────────────
  listPayments(tenant: TenantContext, query: ListPaymentsQuery) {
    return this.prisma.payment.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.customerId ? { customerId: query.customerId } : {}),
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.invoiceId ? { invoiceId: query.invoiceId } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        customer: { select: { id: true, name: true } },
        project: { select: { id: true, name: true, code: true } },
        invoice: { select: { id: true, number: true } },
      },
      take: 500,
    });
  }

  async createPayment(tenant: TenantContext, user: AuthUser, dto: CreatePaymentDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, {
      invoiceId: dto.invoiceId,
      customerId: dto.customerId,
      projectId: dto.projectId,
    });

    const payment = await this.prisma.$transaction(async (tx) => {
      let customerId = dto.customerId;
      let projectId = dto.projectId ?? null;
      if (dto.invoiceId) {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: dto.invoiceId } });
        if (invoice.status === 'VOID') throw new BadRequestException('Cannot pay a void invoice');
        if (invoice.status === 'DRAFT') {
          // Taking money against a draft issues it.
          await tx.invoice.update({ where: { id: invoice.id }, data: { status: 'SENT' } });
        }
        const balance = invoice.total - invoice.amountPaid;
        if (dto.amount > balance) {
          throw new BadRequestException(`Amount exceeds the invoice balance (${balance})`);
        }
        customerId = invoice.customerId;
        projectId = invoice.projectId;
        const paid = invoice.amountPaid + dto.amount;
        // Conditional on the balance we checked, so concurrent payments can't overpay.
        const updated = await tx.invoice.updateMany({
          where: { id: invoice.id, amountPaid: invoice.amountPaid },
          data: { amountPaid: paid, status: paidStatus('SENT', invoice.total, paid) },
        });
        if (updated.count === 0) {
          throw new ConflictException('Invoice changed while saving — please retry');
        }
      }
      if (!customerId) throw new BadRequestException('customerId or invoiceId is required');

      return tx.payment.create({
        data: {
          businessId: tenant.businessId,
          invoiceId: dto.invoiceId ?? null,
          customerId,
          projectId,
          amount: dto.amount,
          date: new Date(dto.date),
          method: dto.method ?? null,
          reference: dto.reference ?? null,
          note: dto.note ?? null,
          createdByUserId: user.id,
        },
        include: {
          customer: { select: { id: true, name: true } },
          invoice: { select: { id: true, number: true, status: true } },
        },
      });
    });

    await this.audit.log({
      action: 'payment.recorded',
      entityType: 'Payment',
      entityId: payment.id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { amount: payment.amount, invoiceId: payment.invoiceId },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return payment;
  }

  async removePayment(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const payment = await this.ensure('payment', tenant, id);
    await this.prisma.$transaction(async (tx) => {
      if (payment.invoiceId) {
        const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: payment.invoiceId } });
        const paid = Math.max(invoice.amountPaid - payment.amount, 0);
        const updated = await tx.invoice.updateMany({
          where: { id: invoice.id, amountPaid: invoice.amountPaid },
          data: { amountPaid: paid, status: paidStatus(invoice.status, invoice.total, paid) },
        });
        if (updated.count === 0) {
          throw new ConflictException('Invoice changed while saving — please retry');
        }
      }
      await tx.payment.delete({ where: { id } });
    });
    await this.audit.log({
      action: 'payment.deleted',
      entityType: 'Payment',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata: { amount: payment.amount, invoiceId: payment.invoiceId },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }

  // ── Internals ──────────────────────────────────────────────────────────────
  private async nextInvoiceNumber(db: Db, businessId: string): Promise<string> {
    let n = (await db.invoice.count({ where: { businessId } })) + 1;
    for (;;) {
      const number = `INV-${String(n).padStart(4, '0')}`;
      const taken = await db.invoice.findFirst({ where: { businessId, number }, select: { id: true } });
      if (!taken) return number;
      n += 1;
    }
  }

  private async ensureProjectCustomer(tenant: TenantContext, projectId: string, customerId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, businessId: tenant.businessId },
      select: { customerId: true },
    });
    if (project?.customerId && project.customerId !== customerId) {
      throw new ConflictException('This project belongs to a different customer');
    }
  }

  private async ensure(kind: 'expense', tenant: TenantContext, id: string): Promise<{ id: string }>;
  private async ensure(kind: 'invoice', tenant: TenantContext, id: string): Promise<Prisma.InvoiceGetPayload<object>>;
  private async ensure(kind: 'payment', tenant: TenantContext, id: string): Promise<Prisma.PaymentGetPayload<object>>;
  private async ensure(kind: 'expense' | 'invoice' | 'payment', tenant: TenantContext, id: string) {
    const where = { id, businessId: tenant.businessId };
    const row =
      kind === 'expense'
        ? await this.prisma.expense.findFirst({ where, select: { id: true } })
        : kind === 'invoice'
          ? await this.prisma.invoice.findFirst({ where })
          : await this.prisma.payment.findFirst({ where });
    if (!row) throw new NotFoundException(`${kind[0].toUpperCase()}${kind.slice(1)} not found`);
    return row;
  }
}
