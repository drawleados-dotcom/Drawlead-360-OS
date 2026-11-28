import { InvoiceStatus, Prisma } from '@prisma/client';
import { toDay, todayIn } from '../common/refs';

/**
 * Finance + HR sample data for construction demo businesses, layered on the
 * operations data (ensureDemoOperations): clients for every project, a
 * completed project with six months of history, running-account (RA) bills in
 * every state with their payments, expenses by category, project budgets and a
 * full month of crew attendance for the wage sheet. Idempotent per business.
 */
const DAY = 86_400_000;
const GST = 18;

export async function ensureDemoBackOffice(
  tx: Prisma.TransactionClient,
  p: { businessId: string; ownerUserId: string; industryKey: string; subIndustry: string },
): Promise<void> {
  if (!p.industryKey.startsWith('construction.')) return;
  const businessId = p.businessId;
  await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, businessId);
  const [invoices, expenses] = await Promise.all([
    tx.invoice.count({ where: { businessId } }),
    tx.expense.count({ where: { businessId } }),
  ]);
  if (invoices > 0 || expenses > 0) return;

  const projects = await tx.project.findMany({
    where: { businessId, code: { in: ['PRJ-101', 'PRJ-102', 'PRJ-103'] } },
    select: { id: true, code: true },
  });
  const byCode = new Map(projects.map((x) => [x.code, x.id]));
  const P1 = byCode.get('PRJ-101');
  const P2 = byCode.get('PRJ-102');
  const P3 = byCode.get('PRJ-103');
  if (!P1 || !P2 || !P3) return; // operations demo data not present

  const sub = p.subIndustry;
  const now = Date.now();
  const at = (d: number) => new Date(now + d * DAY);
  const biz = await tx.business.findUnique({ where: { id: businessId }, select: { timezone: true } });
  const today = toDay(todayIn(biz?.timezone));
  const branch = await tx.branch.findFirst({ where: { businessId }, orderBy: { isPrimary: 'desc' }, select: { id: true } });

  // ── Clients ────────────────────────────────────────────────────────────────
  const client = (name: string, company: string, phone: string, email: string, address: string) =>
    tx.customer.create({ data: { businessId, name, company, phone, email, address } });
  const [cGreen, cArjun, cSterling, cLakshmi] = await Promise.all([
    client('Green Meadows Developers', 'Green Meadows Developers Pvt Ltd', '+91 90001 11111', 'accounts@greenmeadows.example', 'Vadavalli, Coimbatore'),
    client('Arjun Nair', 'Arjun Family Villa', '+91 90000 99999', 'arjun.nair@example.com', 'RS Puram, Coimbatore'),
    client('Sterling Logistics', 'Sterling Logistics LLP', '+91 90001 00000', 'projects@sterling.example', 'Coimbatore Bypass'),
    client('Lakshmi Textiles', 'Lakshmi Textiles', '+91 90000 88888', 'finance@lakshmitex.example', 'Tirupur'),
  ]);
  await tx.project.update({ where: { id: P1 }, data: { customerId: cGreen.id } });
  await tx.project.update({ where: { id: P2 }, data: { customerId: cArjun.id } });
  await tx.project.update({ where: { id: P3 }, data: { customerId: cSterling.id } });

  // A completed job with six months of history (trends, profitability).
  const P0 = (
    await tx.project.create({
      data: {
        businessId,
        branchId: branch?.id ?? null,
        code: 'PRJ-100',
        name: `Lakshmi Textiles Showroom – ${sub}`.slice(0, 160),
        description: `${sub} works for the Lakshmi Textiles showroom.`,
        customerId: cLakshmi.id,
        managerUserId: p.ownerUserId,
        status: 'COMPLETED',
        startDate: toDay(at(-175)),
        endDate: toDay(at(-35)),
        contractValue: 1800000,
        location: 'Tirupur',
        progress: 100,
        milestones: {
          create: [
            ['Design & approvals', -160],
            ['Material procurement', -120],
            [`${sub} execution`, -70],
            ['QC & handover', -36],
          ].map(([name, d], i) => ({
            businessId,
            name: name as string,
            dueDate: toDay(at(d as number)),
            status: 'DONE' as const,
            completedAt: at((d as number) - 1),
            sortOrder: i,
            billingAmount: 450000,
          })),
        },
      },
    })
  ).id;

  // ── Budgets (budget vs actual) ─────────────────────────────────────────────
  const split: [string, number][] = [
    ['Materials', 0.36],
    ['Labour', 0.2],
    ['Equipment', 0.08],
    ['Subcontract', 0.12],
    ['Overheads', 0.05],
  ];
  const contract: [string, number][] = [
    [P0, 1800000],
    [P1, 4800000],
    [P2, 2500000],
    [P3, 8000000],
  ];
  await tx.budgetLine.createMany({
    data: contract.flatMap(([projectId, value]) =>
      split.map(([category, share]) => ({ businessId, projectId, category, amount: Math.round((value * share) / 1000) * 1000 })),
    ),
  });

  // ── Invoices (RA bills) + payments ─────────────────────────────────────────
  type Bill = {
    project: string;
    customer: string;
    title: string;
    amount: number;
    issued: number;
    dueIn: number;
    status: InvoiceStatus;
    paid?: [daysAfterIssue: number, share: number, method: string][];
  };
  const bills: Bill[] = [
    // PRJ-100: monthly RA bills, all collected.
    ...[-165, -135, -105, -75, -45].map((d, i): Bill => ({
      project: P0,
      customer: cLakshmi.id,
      title: `RA Bill ${i + 1} – ${['Design & approvals', 'Material procurement', `${sub} execution (part 1)`, `${sub} execution (part 2)`, 'QC & handover'][i]}`,
      amount: 360000,
      issued: d,
      dueIn: 15,
      status: 'PAID',
      paid: [[10 + (i % 3) * 3, 1, i % 2 ? 'UPI' : 'Bank transfer']],
    })),
    { project: P1, customer: cGreen.id, title: 'RA Bill 1 – Design & approvals', amount: 480000, issued: -40, dueIn: 15, status: 'PAID', paid: [[12, 1, 'Bank transfer']] },
    { project: P1, customer: cGreen.id, title: 'RA Bill 2 – Material procurement', amount: 960000, issued: -18, dueIn: 15, status: 'PARTIAL', paid: [[9, 0.6, 'Cheque']] },
    { project: P1, customer: cGreen.id, title: `RA Bill 3 – ${sub} execution (50%)`, amount: 1200000, issued: -2, dueIn: 15, status: 'SENT' },
    { project: P2, customer: cArjun.id, title: 'Mobilisation advance (10%)', amount: 250000, issued: -44, dueIn: 7, status: 'PAID', paid: [[3, 1, 'UPI']] },
    { project: P2, customer: cArjun.id, title: 'RA Bill 1 – Design & approvals', amount: 250000, issued: -28, dueIn: 10, status: 'SENT' },
    { project: P3, customer: cSterling.id, title: 'Advance on award (10%)', amount: 800000, issued: 0, dueIn: 15, status: 'DRAFT' },
  ];
  for (const [i, b] of bills.entries()) {
    const taxAmount = Math.round((b.amount * GST) / 100);
    const total = b.amount + taxAmount;
    const payments = (b.paid ?? []).map(([after, share, method], j) => ({
      amount: Math.round(total * share),
      date: at(b.issued + after),
      method,
      reference: `${method === 'Cheque' ? 'CHQ' : method === 'UPI' ? 'UPI' : 'NEFT'}${String(482910 + i * 37 + j).slice(-6)}`,
    }));
    const amountPaid = payments.reduce((n, x) => n + x.amount, 0);
    await tx.invoice.create({
      data: {
        businessId,
        number: `INV-${String(i + 1).padStart(4, '0')}`,
        customerId: b.customer,
        projectId: b.project,
        issueDate: toDay(at(b.issued)),
        dueDate: toDay(at(b.issued + b.dueIn)),
        status: b.status,
        items: [{ description: b.title, quantity: 1, rate: b.amount }] as Prisma.InputJsonValue,
        subtotal: b.amount,
        taxRate: GST,
        taxAmount,
        total,
        amountPaid,
        notes: b.status === 'DRAFT' ? 'To be raised on signing the work order.' : null,
        createdAt: at(b.issued),
        payments: {
          create: payments.map((x) => ({
            businessId,
            customerId: b.customer,
            projectId: b.project,
            amount: x.amount,
            date: x.date,
            method: x.method,
            reference: x.reference,
            createdByUserId: p.ownerUserId,
            createdAt: x.date,
          })),
        },
      },
    });
  }

  // ── Expenses ───────────────────────────────────────────────────────────────
  // [project, category, amount, days ago, vendor, description, method]
  const ex: [string | null, string, number, number, string, string, string][] = [];
  // PRJ-100 across its run (one batch a month).
  [-170, -140, -110, -80, -50].forEach((d, i) => {
    ex.push([P0, 'Equipment', 38000 + i * 2000, d + 3, 'Kovai Crane Services', 'Crane & scaffolding hire', 'Bank transfer']);
    ex.push([P0, 'Subcontract', 62000, d + 9, 'Sri Balaji Electricals', 'Electrical subcontract – stage payment', 'Cheque']);
    ex.push([P0, 'Overheads', 14500, d + 14, 'Site office', 'Site office rent & utilities', 'UPI']);
  });
  ex.push([P0, 'Materials', 48000, -95, 'Local hardware', `${sub} consumables (local purchase)`, 'Cash']);
  // Live jobs, recent weeks.
  ex.push(
    [P1, 'Equipment', 42000, -52, 'Kovai Crane Services', 'Scaffolding hire – Block A', 'Bank transfer'],
    [P1, 'Subcontract', 125000, -30, `${sub} Works & Co`, `${sub} specialist subcontract – advance`, 'Bank transfer'],
    [P1, 'Overheads', 16500, -21, 'Site office', 'Site office rent & utilities', 'UPI'],
    [P1, 'Materials', 36000, -12, 'Local hardware', 'Consumables & small tools', 'Cash'],
    [P1, 'Equipment', 18500, -4, 'Sri Ram Transports', 'Material transport (3 trips)', 'UPI'],
    [P1, 'Overheads', 8200, -1, 'Corporation office', 'Permit renewal fee', 'Bank transfer'],
    [P2, 'Equipment', 24000, -38, 'Kovai Crane Services', 'Shuttering material hire', 'Bank transfer'],
    [P2, 'Subcontract', 68000, -15, 'Sri Balaji Electricals', 'Electrical conduiting', 'Cheque'],
    [P2, 'Overheads', 9800, -7, 'Site office', 'Watchman & site security', 'Cash'],
    [P2, 'Other', 5400, -3, 'Safety Mart', 'Safety helmets & nets', 'UPI'],
    [P3, 'Overheads', 22000, -6, 'Geo Labs', 'Soil test & site survey', 'Bank transfer'],
    [null, 'Overheads', 18000, -25, 'Head office', 'Office rent', 'Bank transfer'],
    [null, 'Overheads', 18000, -55, 'Head office', 'Office rent', 'Bank transfer'],
    [null, 'Other', 7500, -9, 'Digital agency', 'Website & ads management', 'UPI'],
  );
  await tx.expense.createMany({
    data: ex.map(([projectId, category, amount, d, vendor, description, paymentMethod]) => ({
      businessId,
      projectId,
      category,
      amount,
      date: at(d),
      vendor,
      description: description.slice(0, 300),
      paymentMethod,
      createdByUserId: p.ownerUserId,
      createdAt: at(d),
    })),
  });

  // ── HR: a full month of attendance for the crew (wage sheet) ───────────────
  const crew = await tx.employee.findMany({
    where: { businessId, status: 'ACTIVE' },
    select: { id: true, projectId: true },
    orderBy: { code: 'asc' },
  });
  const rows: Prisma.AttendanceCreateManyInput[] = [];
  for (const [i, e] of crew.entries()) {
    for (let d = 30; d >= 7; d--) {
      const date = new Date(today.getTime() - d * DAY);
      if (date.getUTCDay() === 0) continue; // Sundays off
      const status = (i * 3 + d) % 11 === 0 ? 'ABSENT' : (i + d) % 17 === 0 ? 'LEAVE' : (i + d) % 13 === 0 ? 'HALF_DAY' : 'PRESENT';
      rows.push({
        businessId,
        employeeId: e.id,
        date,
        status,
        projectId: e.projectId,
        overtimeHours: status === 'PRESENT' && (i + d) % 5 === 0 ? 2 : 0,
        markedByUserId: p.ownerUserId,
      });
    }
  }
  if (rows.length) await tx.attendance.createMany({ data: rows, skipDuplicates: true });
}
