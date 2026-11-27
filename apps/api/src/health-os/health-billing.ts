import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

type Db = Prisma.TransactionClient;

export interface BillLine {
  description: string;
  quantity: number;
  rate: number;
}

/**
 * Health OS bills are ordinary Finance invoices (so receivables, payments and
 * reports just work). Each patient has a linked Customer as the billing party,
 * created on first need.
 */
export async function ensurePatientCustomer(db: Db, tenant: TenantContext, patientId: string): Promise<string> {
  const patient = await db.patient.findFirst({
    where: { id: patientId, businessId: tenant.businessId },
    select: { id: true, name: true, phone: true, email: true, address: true, customerId: true },
  });
  if (!patient) throw new BadRequestException('Patient not found');
  if (patient.customerId) return patient.customerId;
  const customer = await db.customer.create({
    data: {
      businessId: tenant.businessId,
      name: patient.name,
      phone: patient.phone,
      email: patient.email,
      address: patient.address,
    },
  });
  await db.patient.update({ where: { id: patient.id }, data: { customerId: customer.id } });
  return customer.id;
}

export async function nextInvoiceNumber(db: Db, businessId: string): Promise<string> {
  return nextNumber(
    'INV-',
    4,
    () => db.invoice.count({ where: { businessId } }),
    async (n) => !!(await db.invoice.findFirst({ where: { businessId, number: n }, select: { id: true } })),
  );
}

/** Raises an issued (SENT) invoice for a patient. Health services are GST-exempt by default. */
export async function createPatientInvoice(
  db: Db,
  tenant: TenantContext,
  patientId: string,
  category: 'OPD' | 'IPD' | 'LAB' | 'PHARMACY',
  lines: BillLine[],
  notes?: string,
) {
  const items = lines.filter((l) => l.quantity > 0);
  if (items.length === 0) return null;
  const customerId = await ensurePatientCustomer(db, tenant, patientId);
  const subtotal = Math.round(items.reduce((s, l) => s + l.quantity * l.rate, 0));
  return db.invoice.create({
    data: {
      businessId: tenant.businessId,
      number: await nextInvoiceNumber(db, tenant.businessId),
      customerId,
      issueDate: new Date(),
      dueDate: new Date(),
      status: 'SENT',
      category,
      items: items as unknown as Prisma.InputJsonValue,
      subtotal,
      taxRate: 0,
      taxAmount: 0,
      total: subtotal,
      notes: notes ?? null,
    },
  });
}
