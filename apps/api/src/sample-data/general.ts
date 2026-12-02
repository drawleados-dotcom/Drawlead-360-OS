import { AttendanceStatus, Prisma } from '@prisma/client';
import { toDay, todayIn } from '../common/refs';
import { SampleCtx } from './context';

/**
 * Sample data for the generic departments every business has: customers,
 * Operations (projects, milestones, tasks, inventory), Finance (invoices,
 * payments, expenses, project budgets) and HR (staff, a month of attendance,
 * which also drives payroll and the Management reports).
 *
 * Each section is filled only while it is still empty, so a business keeps
 * whatever the customer already entered. Named after the sub-industry so the
 * samples read as that trade.
 */
const DAY = 86_400_000;
const GST = 18;

export interface GeneralCtx extends SampleCtx {
  subIndustry: string;
}

/** Codes like PRJ-0001 that aren't taken yet in this business. */
function freeCodes(prefix: string, taken: Set<string>, count: number, width = 4): string[] {
  const out: string[] = [];
  for (let n = 1; out.length < count; n++) {
    const code = `${prefix}-${String(n).padStart(width, '0')}`;
    if (!taken.has(code)) out.push(code);
  }
  return out;
}

async function dates(prisma: Prisma.TransactionClient, businessId: string) {
  const biz = await prisma.business.findUnique({ where: { id: businessId }, select: { timezone: true } });
  const today = toDay(todayIn(biz?.timezone));
  return { today, day: (d: number) => new Date(today.getTime() + d * DAY) };
}

// ── Customers ────────────────────────────────────────────────────────────────
const CUSTOMERS: [name: string, company: string, phone: string, email: string, address: string][] = [
  ['Meena Krishnan', 'Krishnan Enterprises', '+91 98400 21001', 'meena@krishnan.example', 'Anna Nagar, Chennai'],
  ['Arvind Shah', 'Shah Retail Pvt Ltd', '+91 98200 21002', 'accounts@shahretail.example', 'Andheri East, Mumbai'],
  ['Farah Khan', 'Bluebell Hospitality', '+91 99000 21003', 'farah@bluebell.example', 'Indiranagar, Bengaluru'],
  ['Rohit Bansal', 'Bansal Industries', '+91 98110 21004', 'purchase@bansal.example', 'Okhla, New Delhi'],
  ['Lakshmi Devi', 'Sri Lakshmi Traders', '+91 94430 21005', 'srilakshmi@traders.example', 'Gandhipuram, Coimbatore'],
  ['Joseph Mathew', 'Mathew & Sons', '+91 94470 21006', 'joseph@mathewsons.example', 'Kakkanad, Kochi'],
];

export async function fillCustomers(prisma: Prisma.TransactionClient, ctx: GeneralCtx) {
  const { businessId } = ctx;
  if (await prisma.customer.count({ where: { businessId } })) return;
  await prisma.customer.createMany({
    data: CUSTOMERS.map(([name, company, phone, email, address]) => ({ businessId, name, company, phone, email, address })),
  });
}

/** Customers to bill: the sample ones if present, otherwise the business's own. */
async function billingCustomers(prisma: Prisma.TransactionClient, businessId: string) {
  const sample = await prisma.customer.findMany({
    where: { businessId, company: { in: CUSTOMERS.map((c) => c[1]) } },
    orderBy: { name: 'asc' },
    select: { id: true, name: true },
  });
  if (sample.length) return sample;
  return prisma.customer.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' }, take: 6, select: { id: true, name: true } });
}

// ── Operations: projects, milestones, tasks ─────────────────────────────────
export async function fillProjects(prisma: Prisma.TransactionClient, ctx: GeneralCtx) {
  const { businessId, subIndustry: sub } = ctx;
  if (await prisma.project.count({ where: { businessId } })) return;
  const { day } = await dates(prisma, businessId);
  const customers = await billingCustomers(prisma, businessId);
  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: { isPrimary: 'desc' }, select: { id: true } });
  const taken = new Set((await prisma.project.findMany({ where: { businessId }, select: { code: true } })).map((p) => p.code));
  const codes = freeCodes('PRJ', taken, 4);
  const cust = (i: number) => customers[i % Math.max(1, customers.length)]?.id ?? null;

  type Spec = {
    name: string; status: 'PLANNING' | 'ACTIVE' | 'COMPLETED'; priority: 'LOW' | 'MEDIUM' | 'HIGH'; start: number; end: number;
    value: number; progress: number; desc: string; milestones: [string, number, 'PENDING' | 'IN_PROGRESS' | 'DONE', number][];
    tasks: [string, 'TODO' | 'IN_PROGRESS' | 'DONE', 'LOW' | 'MEDIUM' | 'HIGH', number][];
  };
  const specs: Spec[] = [
    {
      name: `${sub} – Annual service contract`, status: 'COMPLETED', priority: 'MEDIUM', start: -170, end: -20, value: 480000, progress: 100,
      desc: `Twelve-month ${sub.toLowerCase()} service contract, delivered and closed.`,
      milestones: [['Kick-off & scope sign-off', -165, 'DONE', 96000], ['Quarter 1 delivery', -120, 'DONE', 144000], ['Quarter 2 delivery', -70, 'DONE', 144000], ['Final handover', -22, 'DONE', 96000]],
      tasks: [['Collect sign-off on final report', 'DONE', 'MEDIUM', -22], ['Close out open support tickets', 'DONE', 'LOW', -25]],
    },
    {
      name: `${sub} – New branch roll-out`, status: 'ACTIVE', priority: 'HIGH', start: -45, end: 30, value: 850000, progress: 55,
      desc: `Setting up ${sub.toLowerCase()} for a new branch: planning, purchase, set-up and launch.`,
      milestones: [['Requirement study', -40, 'DONE', 170000], ['Purchase & set-up', -5, 'DONE', 255000], ['Staff training', 10, 'IN_PROGRESS', 170000], ['Go-live', 30, 'PENDING', 255000]],
      tasks: [
        ['Finalise vendor quotes', 'DONE', 'HIGH', -12], ['Install equipment at the new site', 'DONE', 'HIGH', -4], ['Prepare training material', 'IN_PROGRESS', 'MEDIUM', 3],
        ['Run staff training sessions', 'TODO', 'MEDIUM', 9], ['Launch-day checklist', 'TODO', 'HIGH', 28], ['Customer feedback call', 'TODO', 'LOW', 32],
      ],
    },
    {
      name: `${sub} – Process upgrade`, status: 'ACTIVE', priority: 'MEDIUM', start: -20, end: 40, value: 320000, progress: 30,
      desc: 'Standard operating procedures, checklists and a quality review for the team.',
      milestones: [['Current-process audit', -12, 'DONE', 80000], ['New SOPs drafted', 8, 'IN_PROGRESS', 120000], ['Roll-out & review', 40, 'PENDING', 120000]],
      tasks: [['Audit current workflow', 'DONE', 'MEDIUM', -12], ['Draft SOP for daily operations', 'IN_PROGRESS', 'MEDIUM', 2], ['Quality checklist review', 'TODO', 'MEDIUM', -1], ['Share SOPs with the team', 'TODO', 'LOW', 15]],
    },
    {
      name: `${sub} – Festive season plan`, status: 'PLANNING', priority: 'LOW', start: 15, end: 75, value: 260000, progress: 0,
      desc: 'Stock, staffing and offers for the coming festive season.',
      milestones: [['Demand forecast', 20, 'PENDING', 0], ['Offer calendar', 35, 'PENDING', 0]],
      tasks: [['Forecast festive demand', 'TODO', 'LOW', 18], ['Plan extra staffing', 'TODO', 'LOW', 25]],
    },
  ];

  for (const [i, s] of specs.entries()) {
    const project = await prisma.project.create({
      data: {
        businessId, branchId: branch?.id ?? null, code: codes[i], name: s.name.slice(0, 160), description: s.desc, customerId: cust(i),
        managerUserId: ctx.ownerUserId, status: s.status, priority: s.priority, startDate: day(s.start), endDate: day(s.end), contractValue: s.value, progress: s.progress,
        milestones: {
          create: s.milestones.map(([name, due, status, billing], sortOrder) => ({
            businessId, name, dueDate: day(due), status, billingAmount: billing || null, sortOrder, completedAt: status === 'DONE' ? day(due) : null,
          })),
        },
      },
    });
    await prisma.task.createMany({
      data: s.tasks.map(([title, status, priority, due]) => ({
        businessId, projectId: project.id, title, status, priority, assigneeUserId: ctx.ownerUserId, dueDate: day(due), completedAt: status === 'DONE' ? day(due) : null,
      })),
    });
  }
  // A few tasks outside any project, as a team would have.
  await prisma.task.createMany({
    data: [
      ['Call back pending enquiries', 'TODO', 'HIGH', 0],
      ['Renew trade licence', 'TODO', 'MEDIUM', 12],
      ['Monthly stock count', 'IN_PROGRESS', 'MEDIUM', 2],
      ['Update price list', 'DONE', 'LOW', -6],
    ].map(([title, status, priority, due]) => ({
      businessId, title: title as string, status: status as 'TODO', priority: priority as 'LOW', assigneeUserId: ctx.ownerUserId,
      dueDate: day(due as number), completedAt: status === 'DONE' ? day(due as number) : null,
    })),
  });
}

// ── Operations: inventory ───────────────────────────────────────────────────
export async function fillInventory(prisma: Prisma.TransactionClient, ctx: GeneralCtx) {
  const { businessId, subIndustry: sub } = ctx;
  if (await prisma.inventoryItem.count({ where: { businessId } })) return;
  const { day } = await dates(prisma, businessId);
  const project = await prisma.project.findFirst({ where: { businessId, status: 'ACTIVE' }, orderBy: { createdAt: 'asc' }, select: { id: true } });
  // name, sku, category, unit, unit cost, reorder level, received, used
  const items: [string, string, string, string, number, number, number, number][] = [
    [`${sub} supplies – standard pack`, 'SUP-001', 'Supplies', 'pack', 450, 20, 120, 88],
    [`${sub} supplies – premium pack`, 'SUP-002', 'Supplies', 'pack', 900, 10, 40, 33],
    ['Packaging boxes (medium)', 'PKG-001', 'Packaging', 'piece', 18, 200, 1500, 1120],
    ['Carry bags (printed)', 'PKG-002', 'Packaging', 'piece', 6, 500, 3000, 2750],
    ['Printer paper A4 (500 sheets)', 'OFF-001', 'Office', 'ream', 280, 10, 40, 22],
    ['Cleaning supplies kit', 'OFF-002', 'Office', 'kit', 650, 5, 12, 9],
    ['Spare parts kit', 'SPR-001', 'Maintenance', 'kit', 2400, 3, 8, 6],
    ['Safety gloves', 'SAF-001', 'Safety', 'pair', 45, 50, 200, 170],
  ];
  for (const [i, [name, sku, category, unit, unitCost, reorderLevel, received, used]] of items.entries()) {
    const item = await prisma.inventoryItem.create({
      data: { businessId, name: name.slice(0, 160), sku, category, unit, unitCost, reorderLevel, quantity: received - used },
    });
    const half = Math.round(received / 2);
    await prisma.stockMovement.createMany({
      data: [
        { businessId, itemId: item.id, type: 'IN', quantity: half, unitCost, totalCost: half * unitCost, supplier: 'Metro Wholesale', note: 'Opening purchase', date: day(-60 - i), actorUserId: ctx.ownerUserId },
        { businessId, itemId: item.id, type: 'IN', quantity: received - half, unitCost, totalCost: (received - half) * unitCost, supplier: 'Metro Wholesale', note: 'Restock', date: day(-25 - i), actorUserId: ctx.ownerUserId },
        { businessId, itemId: item.id, projectId: project?.id ?? null, type: 'OUT', quantity: used, unitCost, totalCost: used * unitCost, note: 'Issued for daily use', date: day(-3 - (i % 5)), actorUserId: ctx.ownerUserId },
      ],
    });
  }
}

// ── Finance: invoices, payments, expenses, budgets ──────────────────────────
export async function fillFinance(prisma: Prisma.TransactionClient, ctx: GeneralCtx) {
  const { businessId, subIndustry: sub } = ctx;
  const { today, day } = await dates(prisma, businessId);
  const projects = await prisma.project.findMany({ where: { businessId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, contractValue: true, customerId: true, status: true } });

  if (!(await prisma.invoice.count({ where: { businessId } }))) {
    const customers = await billingCustomers(prisma, businessId);
    if (customers.length) {
      let n = 0;
      // Six months of monthly bills, older ones paid, the latest ones open / overdue.
      for (let m = 5; m >= 0; m--) {
        for (let c = 0; c < Math.min(4, customers.length); c++) {
          if ((m + c) % 3 === 2 && m > 0) continue; // not every customer every month
          n += 1;
          const rate = [42000, 28500, 65000, 18000][c];
          const issue = day(-m * 30 - 3 - c * 2);
          const due = new Date(issue.getTime() + 15 * DAY);
          const subtotal = rate;
          const tax = Math.round((subtotal * GST) / 100);
          const total = subtotal + tax;
          const project = projects.find((p) => p.customerId === customers[c].id);
          const paid = m >= 2 ? total : m === 1 ? (c % 2 ? Math.round(total / 2) : total) : c === 0 ? Math.round(total / 3) : 0;
          const inv = await prisma.invoice.create({
            data: {
              businessId, number: `INV-${String(n).padStart(4, '0')}`, customerId: customers[c].id, projectId: project?.id ?? null, issueDate: issue, dueDate: due,
              status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT', category: 'SERVICES',
              items: [{ description: `${sub} services – ${issue.toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`, quantity: 1, rate }] as unknown as Prisma.InputJsonValue,
              subtotal, taxRate: GST, taxAmount: tax, total, amountPaid: paid, notes: 'Thank you for your business.',
            },
          });
          if (paid > 0) {
            await prisma.payment.create({
              data: {
                businessId, invoiceId: inv.id, customerId: customers[c].id, amount: paid, date: new Date(Math.min(issue.getTime() + (8 + c * 3) * DAY, today.getTime())),
                method: ['Bank transfer', 'UPI', 'Cheque', 'Card'][c % 4], reference: `TXN${700100 + n}`, createdByUserId: ctx.ownerUserId,
              },
            });
          }
        }
      }
      // One draft waiting to be sent.
      n += 1;
      await prisma.invoice.create({
        data: {
          businessId, number: `INV-${String(n).padStart(4, '0')}`, customerId: customers[0].id, issueDate: today, dueDate: day(15), status: 'DRAFT', category: 'SERVICES',
          items: [{ description: `${sub} – additional work`, quantity: 2, rate: 7500 }] as unknown as Prisma.InputJsonValue,
          subtotal: 15000, taxRate: GST, taxAmount: 2700, total: 17700,
        },
      });
    }
  }

  if (!(await prisma.expense.count({ where: { businessId } }))) {
    const active = projects.find((p) => p.status === 'ACTIVE');
    const rows: Prisma.ExpenseCreateManyInput[] = [];
    for (let m = 0; m < 6; m++) {
      const d = -m * 30 - 4;
      rows.push(
        { businessId, category: 'Salaries', amount: 210000, date: day(d), description: 'Monthly payroll', paymentMethod: 'Bank transfer', createdByUserId: ctx.ownerUserId },
        { businessId, category: 'Rent', amount: 45000, date: day(d + 1), vendor: 'Landlord', description: 'Office / shop rent', paymentMethod: 'Bank transfer', createdByUserId: ctx.ownerUserId },
        { businessId, category: 'Utilities', amount: 6500 + m * 400, date: day(d - 6), vendor: 'Electricity board', description: 'Electricity & water', paymentMethod: 'UPI', createdByUserId: ctx.ownerUserId },
        { businessId, category: 'Supplies', amount: 18000 + (m % 3) * 3500, date: day(d - 10), vendor: 'Metro Wholesale', description: `${sub} supplies`, paymentMethod: 'Card', projectId: m < 2 ? active?.id ?? null : null, createdByUserId: ctx.ownerUserId },
      );
      if (m % 2 === 0) rows.push({ businessId, category: 'Marketing', amount: 15000, date: day(d - 12), vendor: 'Meta Ads', description: 'Local ads', paymentMethod: 'Card', createdByUserId: ctx.ownerUserId });
      if (m === 1) rows.push({ businessId, category: 'Equipment', amount: 62000, date: day(d - 15), vendor: 'Prime Equipments', description: 'New equipment', paymentMethod: 'Bank transfer', projectId: active?.id ?? null, createdByUserId: ctx.ownerUserId });
      if (m === 2) rows.push({ businessId, category: 'Travel', amount: 8400, date: day(d - 8), vendor: 'Cabs & fuel', description: 'Client visits', paymentMethod: 'UPI', createdByUserId: ctx.ownerUserId });
    }
    await prisma.expense.createMany({ data: rows });
  }

  // Budgets for projects that don't have one yet.
  for (const p of projects.filter((x) => x.contractValue > 0)) {
    if (await prisma.budgetLine.count({ where: { projectId: p.id } })) continue;
    const v = p.contractValue;
    await prisma.budgetLine.createMany({
      data: [
        ['Materials', 0.3], ['Labour', 0.25], ['Equipment', 0.1], ['Overheads', 0.1], ['Other', 0.05],
      ].map(([category, share]) => ({ businessId, projectId: p.id, category: category as string, amount: Math.round(v * (share as number)) })),
    });
  }
}

// ── HR: staff + a month of attendance ───────────────────────────────────────
type Staff = [name: string, designation: string, department: string, wage: number];
export type StaffSet = 'health' | 'general' | 'bni' | 'food-beverage' | 'organizations' | 'sports-leisure' | 'telecom' | 'travel';
const STAFF: Record<StaffSet, Staff[]> = {
  health: [
    ['Meena Joseph', 'Staff Nurse', 'Nursing', 28000], ['Priya Nair', 'Front Desk Executive', 'Front office', 22000],
    ['Sathish Kumar', 'Lab Technician', 'Laboratory', 26000], ['Fathima Begum', 'Pharmacist', 'Pharmacy', 30000], ['Ganesh Babu', 'Accountant', 'Accounts', 32000],
  ],
  general: [
    ['Ramya Srinivasan', 'Operations Manager', 'Operations', 55000], ['Vinoth Kumar', 'Sales Executive', 'Sales', 28000],
    ['Asha Menon', 'Accountant', 'Accounts', 32000], ['Imran Sheikh', 'Customer Support', 'Support', 22000],
    ['Karthik Raja', 'Technician', 'Operations', 24000], ['Divya Prakash', 'Office Assistant', 'Admin', 18000],
  ],
  bni: [
    ['Ramya Srinivasan', 'Executive Director', 'Chapter Operations', 60000], ['Vinoth Kumar', 'Membership Coordinator', 'Membership', 30000],
    ['Asha Menon', 'Accountant', 'Accounts', 32000], ['Imran Sheikh', 'Events Coordinator', 'Events', 26000],
    ['Divya Prakash', 'Office Assistant', 'Admin', 18000],
  ],
  'food-beverage': [
    ['Ramya Srinivasan', 'Restaurant Manager', 'Operations', 52000], ['Karthik Raja', 'Head Chef', 'Kitchen', 45000],
    ['Imran Sheikh', 'Line Cook', 'Kitchen', 22000], ['Priya Nair', 'Cashier', 'Front of house', 20000],
    ['Vinoth Kumar', 'Server', 'Front of house', 18000], ['Asha Menon', 'Accountant', 'Accounts', 32000],
  ],
  organizations: [
    ['Ramya Srinivasan', 'Executive Secretary', 'Administration', 55000], ['Vinoth Kumar', 'Membership Officer', 'Membership', 30000],
    ['Asha Menon', 'Finance Officer', 'Accounts', 34000], ['Imran Sheikh', 'Programme Coordinator', 'Programmes', 28000],
    ['Divya Prakash', 'Office Assistant', 'Admin', 18000],
  ],
  'sports-leisure': [
    ['Ramya Srinivasan', 'Facility Manager', 'Operations', 52000], ['Karthik Raja', 'Head Coach', 'Coaching', 40000],
    ['Vinoth Kumar', 'Fitness Trainer', 'Coaching', 26000], ['Priya Nair', 'Front Desk Executive', 'Front office', 20000],
    ['Imran Sheikh', 'Groundskeeper', 'Maintenance', 18000], ['Asha Menon', 'Accountant', 'Accounts', 32000],
  ],
  telecom: [
    ['Ramya Srinivasan', 'Network Operations Manager', 'Network', 62000], ['Karthik Raja', 'Field Engineer', 'Field service', 32000],
    ['Vinoth Kumar', 'Installation Technician', 'Field service', 24000], ['Imran Sheikh', 'Customer Support', 'Support', 22000],
    ['Priya Nair', 'Billing Executive', 'Billing', 26000], ['Asha Menon', 'Accountant', 'Accounts', 32000],
  ],
  travel: [
    ['Ramya Srinivasan', 'Travel Operations Manager', 'Operations', 52000], ['Vinoth Kumar', 'Travel Consultant', 'Sales', 28000],
    ['Priya Nair', 'Ticketing Executive', 'Ticketing', 24000], ['Imran Sheikh', 'Visa Executive', 'Documentation', 22000],
    ['Karthik Raja', 'Tour Coordinator', 'Tours', 26000], ['Asha Menon', 'Accountant', 'Accounts', 32000],
  ],
};

export async function fillHr(prisma: Prisma.TransactionClient, ctx: GeneralCtx & { staff?: StaffSet }) {
  const { businessId } = ctx;
  const { today, day } = await dates(prisma, businessId);
  if (!(await prisma.employee.count({ where: { businessId } }))) {
    const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: { isPrimary: 'desc' }, select: { id: true } });
    const staff = STAFF[ctx.staff ?? 'general'];
    await prisma.employee.createMany({
      data: staff.map(([name, designation, department, wageRate], i) => ({
        businessId, branchId: branch?.id ?? null, code: `EMP-${String(i + 1).padStart(3, '0')}`, name, designation, department,
        phone: `+91 9${String(800011000 + i * 1371).slice(0, 9)}`, wageType: 'MONTHLY' as const, wageRate, joinDate: day(-700 + i * 90),
      })),
    });
  }
  if (await prisma.attendance.count({ where: { businessId } })) return;
  const employees = await prisma.employee.findMany({ where: { businessId, status: 'ACTIVE' }, select: { id: true, projectId: true } });
  const rows: Prisma.AttendanceCreateManyInput[] = [];
  for (const [i, e] of employees.entries()) {
    for (let d = 30; d >= 1; d--) {
      const date = new Date(today.getTime() - d * DAY);
      if (date.getUTCDay() === 0) continue; // Sundays off
      const roll = (i * 7 + d * 3) % 23;
      const status: AttendanceStatus = roll === 0 ? 'ABSENT' : roll === 5 ? 'HALF_DAY' : roll === 11 && d > 20 ? 'LEAVE' : 'PRESENT';
      rows.push({ businessId, employeeId: e.id, date, status, projectId: e.projectId, overtimeHours: status === 'PRESENT' && (i + d) % 6 === 0 ? 2 : 0, markedByUserId: ctx.ownerUserId });
    }
  }
  if (rows.length) await prisma.attendance.createMany({ data: rows, skipDuplicates: true });
}
