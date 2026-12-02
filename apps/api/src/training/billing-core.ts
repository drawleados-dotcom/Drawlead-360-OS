import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext } from '../common/types';
import { DAY_MS, day, invoiceTotals, nextInvoiceNumber } from './training-common';

/**
 * Fee invoices are Finance invoices (category TRAINING) with a TrainingFee row
 * linking them to the learner, admission and course. Payments are Finance
 * payments; a refund is a negative payment and closes the invoice.
 */
export interface FeeInvoiceInput {
  learnerId: string;
  customerId: string;
  enrollmentId?: string | null;
  courseId?: string | null;
  kind: string;
  items: { description: string; quantity: number; rate: number }[];
  discount?: number;
  taxRate: number;
  issueDate?: Date;
  dueDate?: Date | null;
  installmentNo?: number | null;
  notes?: string | null;
}

export async function createFeeInvoice(tx: Prisma.TransactionClient, tenant: TenantContext, input: FeeInvoiceInput) {
  if (!input.items.length) throw new BadRequestException('Add at least one fee line');
  const discount = Math.max(0, input.discount ?? 0);
  const t = invoiceTotals(input.items, discount, input.taxRate);
  if (discount > t.gross) throw new BadRequestException('Discount cannot be more than the fee');
  const items = input.items.map((l) => ({ description: l.description, quantity: l.quantity, rate: l.rate }));
  if (discount > 0) items.push({ description: 'Discount', quantity: 1, rate: -discount });
  const issueDate = input.issueDate ?? new Date();
  const invoice = await tx.invoice.create({
    data: {
      businessId: tenant.businessId,
      number: await nextInvoiceNumber(tx, tenant.businessId),
      customerId: input.customerId,
      issueDate,
      dueDate: input.dueDate === undefined ? new Date(issueDate.getTime() + 7 * DAY_MS) : input.dueDate,
      status: 'SENT',
      category: 'TRAINING',
      items: items as unknown as Prisma.InputJsonValue,
      subtotal: t.subtotal,
      taxRate: input.taxRate,
      taxAmount: t.taxAmount,
      total: t.total,
      notes: input.notes ?? null,
    },
  });
  await tx.trainingFee.create({
    data: {
      businessId: tenant.businessId,
      invoiceId: invoice.id,
      learnerId: input.learnerId,
      enrollmentId: input.enrollmentId ?? null,
      courseId: input.courseId ?? null,
      kind: input.kind,
      installmentNo: input.installmentNo ?? null,
      discount,
    },
  });
  return invoice;
}

/** Records a payment against an invoice; never more than what is due. */
export async function recordPayment(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  userId: string,
  invoiceId: string,
  p: { amount: number; method: string; reference?: string | null; date?: string; note?: string | null },
) {
  const inv = await tx.invoice.findFirst({ where: { id: invoiceId, businessId: tenant.businessId } });
  if (!inv) throw new BadRequestException('Invoice not found');
  if (inv.status === 'VOID') throw new BadRequestException('This invoice is closed');
  const due = inv.total - inv.amountPaid;
  if (due <= 0) throw new BadRequestException('This invoice is already paid');
  if (p.amount > due) throw new BadRequestException(`Only ${due} is due on ${inv.number}`);
  const paid = inv.amountPaid + p.amount;
  // Optimistic update: a concurrent payment changes amountPaid and this matches nothing.
  const moved = await tx.invoice.updateMany({ where: { id: inv.id, amountPaid: inv.amountPaid }, data: { amountPaid: paid, status: paid >= inv.total ? 'PAID' : 'PARTIAL' } });
  if (!moved.count) throw new ConflictException('Another payment was just recorded; reload and try again');
  return tx.payment.create({
    data: {
      businessId: tenant.businessId,
      invoiceId: inv.id,
      customerId: inv.customerId,
      amount: p.amount,
      date: p.date ? day(p.date) : new Date(),
      method: p.method,
      reference: p.reference ?? null,
      note: p.note ?? null,
      createdByUserId: userId,
    },
  });
}

/** Refunds part or all of what was paid; the invoice is closed (nothing more to collect). */
export async function refundInvoice(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  userId: string,
  invoiceId: string,
  r: { amount: number; method: string; reason: string },
) {
  const inv = await tx.invoice.findFirst({ where: { id: invoiceId, businessId: tenant.businessId }, include: { trainingFee: true } });
  if (!inv || !inv.trainingFee) throw new BadRequestException('Fee invoice not found');
  if (r.amount > inv.amountPaid) throw new BadRequestException(`Only ${inv.amountPaid} has been paid on ${inv.number}`);
  const left = inv.amountPaid - r.amount;
  const moved = await tx.invoice.updateMany({ where: { id: inv.id, amountPaid: inv.amountPaid }, data: { amountPaid: left, status: 'VOID' } });
  if (!moved.count) throw new ConflictException('This invoice just changed; reload and try again');
  await tx.trainingFee.update({
    where: { id: inv.trainingFee.id },
    data: { refundedAmount: inv.trainingFee.refundedAmount + r.amount, refundReason: r.reason, refundedAt: new Date() },
  });
  return tx.payment.create({
    data: {
      businessId: tenant.businessId,
      invoiceId: inv.id,
      customerId: inv.customerId,
      amount: -r.amount,
      date: new Date(),
      method: r.method,
      note: `Refund: ${r.reason}`,
      createdByUserId: userId,
    },
  });
}

/** Fee invoices for a new admission: one invoice, or the fee split into instalments. */
export async function raiseAdmissionInvoices(
  tx: Prisma.TransactionClient,
  tenant: TenantContext,
  e: { id: string; number: string; learnerId: string; courseId: string; fee: number; discount: number; admissionFee: number; paymentPlan: string; installments: number; admissionDate: Date; seats: number },
  course: { name: string; taxRate: number },
  customerId: string,
  corporate: boolean,
  notes?: string,
) {
  const seats = Math.max(1, e.seats);
  const feeLine = { description: `${course.name}: course fee${seats > 1 ? ` (${seats} participants)` : ''}`, quantity: seats, rate: e.fee };
  const admission = e.admissionFee > 0 ? [{ description: 'Admission / registration fee', quantity: 1, rate: e.admissionFee }] : [];
  const invoices = [];
  if (e.paymentPlan !== 'INSTALLMENTS' || e.installments <= 1) {
    invoices.push(
      await createFeeInvoice(tx, tenant, {
        learnerId: e.learnerId, customerId, enrollmentId: e.id, courseId: e.courseId, kind: corporate ? 'CORPORATE' : 'COURSE_FEE',
        items: [feeLine, ...admission], discount: e.discount, taxRate: course.taxRate, issueDate: e.admissionDate,
        dueDate: new Date(e.admissionDate.getTime() + 7 * DAY_MS), notes: [`Admission ${e.number}`, notes].filter(Boolean).join('\n'),
      }),
    );
    return invoices;
  }
  // Instalments: the course fee (after discount) split evenly, the admission fee on the first one.
  const net = Math.max(0, e.fee * seats - e.discount);
  const n = e.installments;
  const base = Math.floor(net / n);
  for (let i = 0; i < n; i++) {
    const amount = i === n - 1 ? net - base * (n - 1) : base;
    const issue = new Date(e.admissionDate.getTime() + i * 30 * DAY_MS);
    invoices.push(
      await createFeeInvoice(tx, tenant, {
        learnerId: e.learnerId, customerId, enrollmentId: e.id, courseId: e.courseId, kind: 'INSTALLMENT', installmentNo: i + 1,
        items: [{ description: `${course.name}: instalment ${i + 1} of ${n}`, quantity: 1, rate: amount }, ...(i === 0 ? admission : [])],
        taxRate: course.taxRate, issueDate: issue, dueDate: new Date(issue.getTime() + 7 * DAY_MS),
        notes: [`Admission ${e.number} · instalment ${i + 1} of ${n}`, notes].filter(Boolean).join('\n'),
      }),
    );
  }
  return invoices;
}

/** Used by the dashboard, reports and the sample data. */
export const OPEN_INVOICE: ('SENT' | 'PARTIAL')[] = ['SENT', 'PARTIAL'];

