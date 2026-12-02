import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DAY_MS, TrainingAudit, day, outstandingOf, paged, paging, paymentStatus, readSettings, sortBy, startOfTodayIst, withFreshNumber } from './training-common';
import { createFeeInvoice, recordPayment, refundInvoice } from './billing-core';
import { CreateInvoiceDto, ExpenseDto, ExpenseQuery, InstallmentPlanDto, InvoiceQuery, PaymentDto, PaymentQuery, RefundDto } from './training.dto';

/** Expense categories offered for a training business (any text is accepted). */
export const EXPENSE_CATEGORIES = ['Trainer fees', 'Venue & rent', 'Study materials', 'Software & platforms', 'Marketing', 'Certification & exams', 'Utilities', 'Travel', 'Other'];

@Injectable()
export class BillingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TrainingAudit,
  ) {}

  private feeWhere(tenant: TenantContext, q: InvoiceQuery): Prisma.TrainingFeeWhereInput {
    const term = q.q?.trim();
    const today = startOfTodayIst();
    const invoice: Prisma.InvoiceWhereInput = {
      ...(q.status === 'UNPAID' ? { status: { in: ['SENT', 'DRAFT'] }, amountPaid: 0 } : {}),
      ...(q.status === 'PARTIALLY_PAID' ? { status: 'PARTIAL' } : {}),
      ...(q.status === 'PAID' ? { status: 'PAID' } : {}),
      ...(q.overdue ? { status: { in: ['SENT', 'PARTIAL'] }, dueDate: { lt: today } } : {}),
    };
    return {
      businessId: tenant.businessId,
      ...(q.status === 'REFUNDED' ? { refundedAmount: { gt: 0 } } : q.status ? { refundedAmount: 0 } : {}),
      ...(q.kind ? { kind: q.kind } : {}),
      ...(q.courseId ? { courseId: q.courseId } : {}),
      ...(q.learnerId ? { learnerId: q.learnerId } : {}),
      ...(Object.keys(invoice).length ? { invoice } : {}),
      ...(term
        ? { OR: [{ invoice: { number: { contains: term, mode: 'insensitive' } } }, { learner: { customer: { name: { contains: term, mode: 'insensitive' } } } }] }
        : {}),
    };
  }

  // ── Invoices ────────────────────────────────────────────────────────────────
  async listInvoices(tenant: TenantContext, q: InvoiceQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const where = this.feeWhere(tenant, q);
    const orderBy = sortBy<Prisma.TrainingFeeOrderByWithRelationInput>(
      q,
      { issueDate: (d) => ({ invoice: { issueDate: d } }), dueDate: (d) => ({ invoice: { dueDate: d } }), total: (d) => ({ invoice: { total: d } }), number: (d) => ({ invoice: { number: d } }) },
      { invoice: { issueDate: 'desc' } },
    );
    const [rows, total, all] = await Promise.all([
      this.prisma.trainingFee.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          invoice: { select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true, taxAmount: true } },
          learner: { select: { id: true, code: true, type: true, customer: { select: { name: true } } } },
          course: { select: { id: true, name: true } },
          enrollment: { select: { id: true, number: true } },
        },
      }),
      this.prisma.trainingFee.count({ where }),
      this.prisma.trainingFee.findMany({ where: { businessId: tenant.businessId }, select: { refundedAmount: true, invoice: { select: { status: true, total: true, amountPaid: true, dueDate: true } } } }),
    ]);
    const today = startOfTodayIst();
    const summary = {
      billed: all.filter((f) => f.invoice.status !== 'VOID' || f.refundedAmount > 0).reduce((n, f) => n + f.invoice.total, 0),
      collected: all.reduce((n, f) => n + f.invoice.amountPaid, 0),
      outstanding: all.reduce((n, f) => n + outstandingOf(f.invoice), 0),
      overdue: all.filter((f) => outstandingOf(f.invoice) > 0 && f.invoice.dueDate && f.invoice.dueDate < today).reduce((n, f) => n + outstandingOf(f.invoice), 0),
      refunded: all.reduce((n, f) => n + f.refundedAmount, 0),
      counts: {
        UNPAID: all.filter((f) => paymentStatus(f.invoice, f.refundedAmount) === 'UNPAID' && f.invoice.status !== 'VOID').length,
        PARTIALLY_PAID: all.filter((f) => paymentStatus(f.invoice, f.refundedAmount) === 'PARTIALLY_PAID').length,
        PAID: all.filter((f) => paymentStatus(f.invoice, f.refundedAmount) === 'PAID').length,
        REFUNDED: all.filter((f) => f.refundedAmount > 0).length,
      },
    };
    return {
      ...paged(
        rows.map((f) => ({
          ...f,
          paymentStatus: paymentStatus(f.invoice, f.refundedAmount),
          outstanding: outstandingOf(f.invoice),
          overdue: outstandingOf(f.invoice) > 0 && !!f.invoice.dueDate && f.invoice.dueDate < today,
        })),
        total,
        page,
        pageSize,
      ),
      summary,
    };
  }

  /** Invoice with lines, payments and the receipt details. */
  async getInvoice(tenant: TenantContext, invoiceId: string) {
    const f = await this.prisma.trainingFee.findFirst({
      where: { invoiceId, businessId: tenant.businessId },
      include: {
        invoice: { include: { payments: { orderBy: { date: 'asc' } } } },
        learner: { select: { id: true, code: true, type: true, organization: true, customer: { select: { name: true, phone: true, email: true, address: true } } } },
        course: { select: { id: true, name: true } },
        enrollment: { select: { id: true, number: true, batch: { select: { code: true } } } },
        business: { select: { name: true, legalName: true, settings: true, industryKey: true } },
      },
    });
    if (!f) throw new NotFoundException('Invoice not found');
    const { business, ...rest } = f;
    return {
      ...rest,
      business: { name: business.name, legalName: business.legalName, paymentInstructions: readSettings(business.settings, business.industryKey).paymentInstructions },
      paymentStatus: paymentStatus(f.invoice, f.refundedAmount),
      outstanding: outstandingOf(f.invoice),
    };
  }

  async createInvoice(tenant: TenantContext, user: AuthUser, dto: CreateInvoiceDto, meta: RequestMeta) {
    const learner = await this.prisma.trainingLearner.findFirst({ where: { id: dto.learnerId, businessId: tenant.businessId }, select: { id: true, customerId: true } });
    if (!learner) throw new BadRequestException('Learner does not belong to this business');
    let courseId: string | null = null;
    if (dto.enrollmentId) {
      const e = await this.prisma.trainingEnrollment.findFirst({ where: { id: dto.enrollmentId, businessId: tenant.businessId }, select: { learnerId: true, courseId: true } });
      if (!e) throw new BadRequestException('Admission does not belong to this business');
      if (e.learnerId !== learner.id) throw new BadRequestException('That admission belongs to another learner');
      courseId = e.courseId;
    }
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
    const s = readSettings(biz.settings, biz.industryKey);
    const inv = await withFreshNumber(() =>
      this.prisma.$transaction((tx) =>
        createFeeInvoice(tx, tenant, {
          learnerId: learner.id,
          customerId: learner.customerId,
          enrollmentId: dto.enrollmentId ?? null,
          courseId,
          kind: dto.kind,
          items: dto.items,
          discount: dto.discount ?? 0,
          taxRate: dto.taxRate ?? s.taxRate,
          dueDate: dto.dueDate ? day(dto.dueDate) : undefined,
          installmentNo: dto.installmentNo ?? null,
          notes: [dto.notes, s.paymentInstructions].filter(Boolean).join('\n') || null,
        }),
      ),
    );
    await this.audit.log(tenant, user, 'Invoice', 'training.invoice.created', inv.id, meta, { number: inv.number, total: inv.total });
    return this.getInvoice(tenant, inv.id);
  }

  /**
   * Splits what is still unbilled on an admission into monthly instalment
   * invoices (fee − discount − already invoiced for that admission).
   */
  async installmentPlan(tenant: TenantContext, user: AuthUser, enrollmentId: string, dto: InstallmentPlanDto, meta: RequestMeta) {
    const e = await this.prisma.trainingEnrollment.findFirst({
      where: { id: enrollmentId, businessId: tenant.businessId },
      include: { course: { select: { name: true, taxRate: true } }, learner: { select: { customerId: true } }, fees: { include: { invoice: { select: { subtotal: true, status: true } } } } },
    });
    if (!e) throw new NotFoundException('Admission not found');
    const invoiced = e.fees.filter((f) => f.invoice.status !== 'VOID').reduce((n, f) => n + f.invoice.subtotal, 0);
    const owed = Math.max(0, e.fee * e.seats - e.discount + e.admissionFee - invoiced);
    if (owed <= 0) throw new ConflictException('Everything on this admission is already invoiced');
    const n = dto.installments;
    const base = Math.floor(owed / n);
    const step = (dto.intervalDays ?? 30) * DAY_MS;
    const first = day(dto.firstDueDate);
    const created = await withFreshNumber(() =>
      this.prisma.$transaction(async (tx) => {
        const out = [];
        const already = e.fees.filter((f) => f.kind === 'INSTALLMENT').length;
        for (let i = 0; i < n; i++) {
          const amount = i === n - 1 ? owed - base * (n - 1) : base;
          const due = new Date(first.getTime() + i * step);
          out.push(
            await createFeeInvoice(tx, tenant, {
              learnerId: e.learnerId, customerId: e.learner.customerId, enrollmentId: e.id, courseId: e.courseId, kind: 'INSTALLMENT', installmentNo: already + i + 1,
              items: [{ description: `${e.course.name}: instalment ${already + i + 1}`, quantity: 1, rate: amount }],
              taxRate: e.course.taxRate, issueDate: new Date(due.getTime() - 7 * DAY_MS), dueDate: due, notes: `Admission ${e.number}`,
            }),
          );
        }
        await tx.trainingEnrollment.update({ where: { id: e.id }, data: { paymentPlan: 'INSTALLMENTS', installments: already + n } });
        return out;
      }),
    );
    await this.audit.log(tenant, user, 'TrainingEnrollment', 'training.instalments.created', e.id, meta, { count: n, amount: owed });
    return created;
  }

  async pay(tenant: TenantContext, user: AuthUser, invoiceId: string, dto: PaymentDto, meta: RequestMeta) {
    const f = await this.prisma.trainingFee.findFirst({ where: { invoiceId, businessId: tenant.businessId }, select: { id: true } });
    if (!f) throw new NotFoundException('Invoice not found');
    const p = await this.prisma.$transaction((tx) => recordPayment(tx, tenant, user.id, invoiceId, dto));
    await this.audit.log(tenant, user, 'Invoice', 'training.payment.recorded', invoiceId, meta, { amount: dto.amount, method: dto.method });
    return { payment: p, invoice: await this.getInvoice(tenant, invoiceId) };
  }

  async refund(tenant: TenantContext, user: AuthUser, invoiceId: string, dto: RefundDto, meta: RequestMeta) {
    const p = await this.prisma.$transaction((tx) => refundInvoice(tx, tenant, user.id, invoiceId, dto));
    await this.audit.log(tenant, user, 'Invoice', 'training.refund.recorded', invoiceId, meta, { amount: dto.amount, reason: dto.reason });
    return { refund: p, invoice: await this.getInvoice(tenant, invoiceId) };
  }

  /** Cancels an invoice nobody has paid yet. */
  async voidInvoice(tenant: TenantContext, user: AuthUser, invoiceId: string, meta: RequestMeta) {
    const f = await this.prisma.trainingFee.findFirst({ where: { invoiceId, businessId: tenant.businessId }, include: { invoice: true } });
    if (!f) throw new NotFoundException('Invoice not found');
    if (f.invoice.amountPaid > 0) throw new BadRequestException('Payments are recorded on this invoice; refund them instead');
    if (f.invoice.status === 'VOID') throw new BadRequestException('Already cancelled');
    await this.prisma.invoice.update({ where: { id: invoiceId }, data: { status: 'VOID' } });
    await this.audit.log(tenant, user, 'Invoice', 'training.invoice.voided', invoiceId, meta);
    return this.getInvoice(tenant, invoiceId);
  }

  // ── Payments & receipts ─────────────────────────────────────────────────────
  async listPayments(tenant: TenantContext, q: PaymentQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.PaymentWhereInput = {
      businessId: tenant.businessId,
      invoice: { trainingFee: { isNot: null } },
      ...(q.method ? { method: q.method } : {}),
      ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + DAY_MS) } : {}) } } : {}),
      ...(term ? { OR: [{ reference: { contains: term, mode: 'insensitive' } }, { customer: { name: { contains: term, mode: 'insensitive' } } }, { invoice: { number: { contains: term, mode: 'insensitive' } } }] } : {}),
    };
    const orderBy = sortBy<Prisma.PaymentOrderByWithRelationInput>(q, { date: (d) => ({ date: d }), amount: (d) => ({ amount: d }) }, { date: 'desc' });
    const [rows, total, sum, byMethod] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy,
        skip,
        take,
        select: {
          id: true, date: true, amount: true, method: true, reference: true, note: true, createdAt: true,
          customer: { select: { name: true, trainingLearner: { select: { id: true, code: true } } } },
          invoice: { select: { id: true, number: true, total: true, amountPaid: true, trainingFee: { select: { kind: true, course: { select: { name: true } } } } } },
        },
      }),
      this.prisma.payment.count({ where }),
      this.prisma.payment.aggregate({ where, _sum: { amount: true } }),
      this.prisma.payment.groupBy({ by: ['method'], where, _sum: { amount: true } }),
    ]);
    return { ...paged(rows, total, page, pageSize), total: sum._sum.amount ?? 0, count: total, byMethod: byMethod.map((m) => ({ method: m.method ?? 'Other', amount: m._sum.amount ?? 0 })) };
  }

  // ── Operational expenses (Finance expenses) ─────────────────────────────────
  async listExpenses(tenant: TenantContext, q: ExpenseQuery) {
    const { skip, take, page, pageSize } = paging(q);
    const term = q.q?.trim();
    const where: Prisma.ExpenseWhereInput = {
      businessId: tenant.businessId,
      ...(q.category ? { category: q.category } : {}),
      ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + DAY_MS) } : {}) } } : {}),
      ...(term ? { OR: [{ description: { contains: term, mode: 'insensitive' } }, { vendor: { contains: term, mode: 'insensitive' } }, { category: { contains: term, mode: 'insensitive' } }] } : {}),
    };
    const orderBy = sortBy<Prisma.ExpenseOrderByWithRelationInput>(q, { date: (d) => ({ date: d }), amount: (d) => ({ amount: d }), category: (d) => ({ category: d }) }, { date: 'desc' });
    const [rows, total, sum, byCategory] = await Promise.all([
      this.prisma.expense.findMany({ where, orderBy, skip, take }),
      this.prisma.expense.count({ where }),
      this.prisma.expense.aggregate({ where, _sum: { amount: true } }),
      this.prisma.expense.groupBy({ by: ['category'], where, _sum: { amount: true } }),
    ]);
    return { ...paged(rows, total, page, pageSize), total: sum._sum.amount ?? 0, count: total, categories: EXPENSE_CATEGORIES, byCategory: byCategory.map((c) => ({ category: c.category, amount: c._sum.amount ?? 0 })) };
  }

  async createExpense(tenant: TenantContext, user: AuthUser, dto: ExpenseDto, meta: RequestMeta) {
    const e = await this.prisma.expense.create({
      data: { businessId: tenant.businessId, category: dto.category.trim(), amount: dto.amount, date: day(dto.date), vendor: dto.vendor ?? null, description: dto.description ?? null, paymentMethod: dto.paymentMethod ?? null, createdByUserId: user.id },
    });
    await this.audit.log(tenant, user, 'Expense', 'training.expense.created', e.id, meta, { amount: e.amount, category: e.category });
    return e;
  }

  async updateExpense(tenant: TenantContext, user: AuthUser, id: string, dto: ExpenseDto, meta: RequestMeta) {
    const e = await this.prisma.expense.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!e) throw new NotFoundException('Expense not found');
    const updated = await this.prisma.expense.update({
      where: { id },
      data: { category: dto.category.trim(), amount: dto.amount, date: day(dto.date), vendor: dto.vendor ?? null, description: dto.description ?? null, paymentMethod: dto.paymentMethod ?? null },
    });
    await this.audit.log(tenant, user, 'Expense', 'training.expense.updated', id, meta);
    return updated;
  }

  async removeExpense(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const e = await this.prisma.expense.findFirst({ where: { id, businessId: tenant.businessId }, include: { commission: { select: { id: true } } } });
    if (!e) throw new NotFoundException('Expense not found');
    if (e.commission) throw new ConflictException('This expense is linked to a commission');
    await this.prisma.expense.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Expense', 'training.expense.deleted', id, meta, { amount: e.amount });
    return { ok: true };
  }
}
