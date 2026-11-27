/**
 * Construction OS demo data for "Apex Builders" (construction@drawlead.os):
 * clients, sites with milestones + budgets, materials and stock movements,
 * site crew with attendance, expenses, invoices/payments, tasks, campaigns,
 * and one login per Construction OS role.
 *
 * Idempotent: skipped when the business already has projects.
 */
import { AttendanceStatus, Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const DEMO_PASSWORD = 'Demo123!';
const DAY = 86_400_000;

const daysAgo = (n: number) => new Date(Date.now() - n * DAY);
const daysAhead = (n: number) => new Date(Date.now() + n * DAY);
const dayOnly = (d: Date) => new Date(`${d.toISOString().slice(0, 10)}T00:00:00.000Z`);

export async function seedConstructionDemo(prisma: PrismaClient) {
  const business = await prisma.business.findFirst({ where: { slug: 'apex-builders' } });
  if (!business) return;
  if (await prisma.project.count({ where: { businessId: business.id } })) {
    console.log('• Construction OS demo already present, skipping');
    return;
  }
  const businessId = business.id;
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId, role: { slug: 'owner' } },
    select: { userId: true },
  });
  const branch = await prisma.branch.findFirst({ where: { businessId, isPrimary: true } });

  // ── Logins, one per Construction OS role ─────────────────────────────────
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  async function demoUser(email: string, firstName: string, lastName: string, roleSlug: string) {
    const role = await prisma.role.findFirstOrThrow({ where: { businessId, slug: roleSlug } });
    const user =
      (await prisma.user.findUnique({ where: { email } })) ??
      (await prisma.user.create({ data: { email, passwordHash: hash, firstName, lastName } }));
    await prisma.membership.create({
      data: {
        userId: user.id,
        accountId: business!.accountId,
        businessId,
        roleId: role.id,
        scope: 'BUSINESS',
        status: 'ACTIVE',
        acceptedAt: new Date(),
      },
    });
    return user;
  }
  const pm = await demoUser('pm@drawlead.os', 'Karthik', 'Selvam', 'project-manager');
  await demoUser('accounts@drawlead.os', 'Divya', 'Raman', 'accountant');
  const siteUser = await demoUser('site@drawlead.os', 'Ravi', 'Kumar', 'employee');
  const clientUser = await demoUser('client@drawlead.os', 'Vijay', 'Anand', 'client');

  // ── Clients ───────────────────────────────────────────────────────────────
  const wonLead = await prisma.lead.findFirst({ where: { businessId, stage: 'WON' } });
  const greenMeadows = await prisma.customer.create({
    data: {
      businessId,
      name: 'Green Meadows Developers',
      company: 'Green Meadows Apartments',
      email: 'client@drawlead.os',
      phone: '+91 90001 11111',
      address: 'Vadavalli, Coimbatore',
      userId: clientUser.id, // client portal login
    },
  });
  if (wonLead) {
    await prisma.lead.update({
      where: { id: wonLead.id },
      data: { customerId: greenMeadows.id, convertedAt: daysAgo(130) },
    });
  }
  const ramesh = await prisma.customer.create({
    data: { businessId, name: 'Dr. Ramesh Iyer', phone: '+91 90002 22222', address: 'RS Puram, Coimbatore' },
  });
  const kovai = await prisma.customer.create({
    data: { businessId, name: 'Kovai Textiles', company: 'Kovai Textiles Pvt Ltd', phone: '+91 90003 33333', address: 'Tiruppur' },
  });
  const lakshmi = await prisma.customer.create({
    data: { businessId, name: 'Lakshmi Clinic', phone: '+91 90004 44444', address: 'Gandhipuram, Coimbatore' },
  });

  // ── Projects / sites ──────────────────────────────────────────────────────
  type MilestoneSeed = [string, 'DONE' | 'IN_PROGRESS' | 'PENDING', number, number | null];
  async function project(
    code: string,
    name: string,
    customerId: string,
    status: 'PLANNING' | 'ACTIVE' | 'COMPLETED',
    contractValue: number,
    location: string,
    start: Date,
    end: Date,
    fields: Record<string, unknown>,
    milestones: MilestoneSeed[],
    budget: Record<string, number>,
  ) {
    const done = milestones.filter((m) => m[1] === 'DONE').length;
    return prisma.project.create({
      data: {
        businessId,
        branchId: branch?.id ?? null,
        code,
        name,
        customerId,
        managerUserId: pm.id,
        status,
        contractValue,
        location,
        startDate: start,
        endDate: end,
        progress: milestones.length ? Math.round((done / milestones.length) * 100) : 0,
        customFields: fields as Prisma.InputJsonValue,
        milestones: {
          create: milestones.map(([mName, mStatus, offset, billing], i) => ({
            businessId,
            name: mName,
            status: mStatus,
            sortOrder: i,
            dueDate: offset >= 0 ? daysAhead(offset) : daysAgo(-offset),
            completedAt: mStatus === 'DONE' ? (offset >= 0 ? daysAhead(offset) : daysAgo(-offset)) : null,
            billingAmount: billing,
          })),
        },
        budgetLines: {
          create: Object.entries(budget).map(([category, amount]) => ({ businessId, category, amount })),
        },
      },
    });
  }

  const p1 = await project(
    'PRJ-0001', 'Green Meadows Apartments – Block A', greenMeadows.id, 'ACTIVE', 12_000_000,
    'Vadavalli, Coimbatore', daysAgo(125), daysAhead(240),
    { projectType: 'Residential', builtUpArea: 65000, floors: 'G+4' },
    [
      ['Site clearing & marking', 'DONE', -118, null],
      ['Foundation & footings', 'DONE', -80, 1_800_000],
      ['Ground floor slab', 'DONE', -35, 2_400_000],
      ['First floor slab', 'IN_PROGRESS', 12, 2_400_000],
      ['Second floor slab', 'PENDING', 50, 2_000_000],
      ['Brickwork & plastering', 'PENDING', 120, 1_400_000],
      ['Finishing & handover', 'PENDING', 240, 2_000_000],
    ],
    { Materials: 5_500_000, Labour: 2_800_000, Equipment: 900_000, Subcontract: 1_200_000, Overheads: 500_000 },
  );
  const p2 = await project(
    'PRJ-0002', 'Iyer Residence – G+1 Villa', ramesh.id, 'ACTIVE', 4_500_000,
    'RS Puram, Coimbatore', daysAgo(70), daysAhead(150),
    { projectType: 'Residential', builtUpArea: 3800, floors: 'G+1' },
    [
      ['Foundation', 'DONE', -45, 900_000],
      ['Ground floor structure', 'IN_PROGRESS', 8, 1_100_000],
      ['First floor structure', 'PENDING', 60, 1_100_000],
      ['Finishing & handover', 'PENDING', 150, 1_400_000],
    ],
    { Materials: 2_100_000, Labour: 1_000_000, Equipment: 250_000, Subcontract: 400_000, Overheads: 150_000 },
  );
  await project(
    'PRJ-0003', 'Kovai Textiles Warehouse', kovai.id, 'PLANNING', 8_000_000,
    'Tiruppur', daysAhead(20), daysAhead(300),
    { projectType: 'Industrial', builtUpArea: 42000 },
    [
      ['Soil test & approvals', 'IN_PROGRESS', 15, null],
      ['Foundation', 'PENDING', 70, 1_600_000],
      ['PEB structure', 'PENDING', 160, 3_200_000],
    ],
    { Materials: 3_800_000, Labour: 1_500_000, Equipment: 600_000, Subcontract: 900_000 },
  );
  const p4 = await project(
    'PRJ-0004', 'Lakshmi Clinic Renovation', lakshmi.id, 'COMPLETED', 1_800_000,
    'Gandhipuram, Coimbatore', daysAgo(160), daysAgo(40),
    { projectType: 'Renovation', builtUpArea: 9000 },
    [
      ['Demolition', 'DONE', -150, 300_000],
      ['Civil & plumbing', 'DONE', -95, 700_000],
      ['Interiors & handover', 'DONE', -40, 800_000],
    ],
    { Materials: 700_000, Labour: 450_000, Subcontract: 200_000, Overheads: 80_000 },
  );

  // ── Materials & stock ─────────────────────────────────────────────────────
  const itemSeeds: Array<[string, string, string, string, number, number]> = [
    // name, sku, category, unit, unitCost, reorderLevel
    ['Cement OPC 53 grade', 'CEM-OPC53', 'Cement', 'bag', 420, 200],
    ['TMT Steel Fe550 12mm', 'STL-12', 'Steel', 'ton', 62_000, 3],
    ['TMT Steel Fe550 8mm', 'STL-08', 'Steel', 'ton', 63_500, 2],
    ['M-Sand', 'SND-M', 'Aggregates', 'ton', 1_400, 40],
    ['20mm Blue metal', 'AGG-20', 'Aggregates', 'ton', 1_150, 40],
    ['Red bricks', 'BRK-RED', 'Masonry', 'piece', 9, 5000],
    ['Fly ash blocks 6"', 'BLK-FA6', 'Masonry', 'piece', 48, 800],
    ['Binding wire', 'WIR-BND', 'Steel', 'kg', 85, 50],
    ['PVC pipe 4"', 'PVC-4', 'Plumbing', 'piece', 640, 20],
    ['Exterior emulsion', 'PNT-EXT', 'Finishing', 'litre', 320, 40],
  ];
  const items: Record<string, { id: string; unitCost: number }> = {};
  for (const [name, sku, category, unit, unitCost, reorderLevel] of itemSeeds) {
    const item = await prisma.inventoryItem.create({
      data: { businessId, name, sku, category, unit, unitCost, reorderLevel },
    });
    items[sku] = { id: item.id, unitCost };
  }

  // [sku, IN qty, supplier, [projectId, OUT qty, days ago][]]
  const flows: Array<[string, number, string, Array<[string, number, number]>]> = [
    ['CEM-OPC53', 2400, 'Ramco Cements Dealer', [[p1.id, 1350, 40], [p1.id, 420, 9], [p2.id, 480, 20]]],
    ['STL-12', 26, 'JSW Steel Stockyard', [[p1.id, 14, 38], [p2.id, 5, 18], [p1.id, 4.5, 6]]],
    ['STL-08', 9, 'JSW Steel Stockyard', [[p1.id, 4, 30], [p2.id, 2.5, 15]]],
    ['SND-M', 520, 'Kovai M-Sand Suppliers', [[p1.id, 300, 35], [p2.id, 150, 17]]],
    ['AGG-20', 380, 'Sri Murugan Blue Metals', [[p1.id, 240, 33], [p2.id, 105, 16]]],
    ['BRK-RED', 40_000, 'Chettipalayam Brick Kiln', [[p2.id, 18_000, 8]]],
    ['BLK-FA6', 6000, 'EcoBlocks Coimbatore', [[p1.id, 5400, 5]]],
    ['WIR-BND', 600, 'JSW Steel Stockyard', [[p1.id, 380, 30], [p2.id, 160, 14]]],
    ['PVC-4', 80, 'Supreme Pipes Distributor', [[p4.id, 46, 110]]],
    ['PNT-EXT', 260, 'Asian Paints Dealer', [[p4.id, 230, 50]]],
  ];
  for (const [sku, inQty, supplier, outs] of flows) {
    const item = items[sku];
    let qty = inQty;
    await prisma.stockMovement.create({
      data: {
        businessId, itemId: item.id, type: 'IN', quantity: inQty, unitCost: item.unitCost,
        totalCost: Math.round(inQty * item.unitCost), supplier, date: daysAgo(45), actorUserId: owner.userId,
      },
    });
    for (const [projectId, outQty, ago] of outs) {
      qty -= outQty;
      await prisma.stockMovement.create({
        data: {
          businessId, itemId: item.id, projectId, type: 'OUT', quantity: outQty, unitCost: item.unitCost,
          totalCost: Math.round(outQty * item.unitCost), note: 'Issued to site', date: daysAgo(ago), actorUserId: pm.id,
        },
      });
    }
    await prisma.inventoryItem.update({ where: { id: item.id }, data: { quantity: Math.round(qty * 1000) / 1000 } });
  }

  // ── Site crew + attendance ────────────────────────────────────────────────
  const crew: Array<[string, string, 'MONTHLY' | 'DAILY', number, string, string?]> = [
    ['Suresh Babu', 'Site Engineer', 'MONTHLY', 45_000, p1.id],
    ['Ravi Kumar', 'Site Supervisor', 'MONTHLY', 30_000, p1.id, siteUser.id],
    ['Muthu Pandi', 'Mason', 'DAILY', 1_100, p1.id],
    ['Selvam R', 'Mason', 'DAILY', 1_100, p1.id],
    ['Arumugam K', 'Mason', 'DAILY', 1_100, p2.id],
    ['Bala Murugan', 'Bar Bender', 'DAILY', 1_050, p1.id],
    ['Joseph A', 'Carpenter', 'DAILY', 1_000, p1.id],
    ['Kannan S', 'Electrician', 'DAILY', 1_000, p2.id],
    ['Mani V', 'Helper', 'DAILY', 750, p1.id],
    ['Ganesan P', 'Helper', 'DAILY', 750, p1.id],
    ['Lakshmi M', 'Helper', 'DAILY', 700, p2.id],
    ['Saravanan T', 'Helper', 'DAILY', 750, p2.id],
  ];
  const employees = [];
  for (const [i, [name, designation, wageType, wageRate, projectId, userId]] of crew.entries()) {
    employees.push(
      await prisma.employee.create({
        data: {
          businessId, branchId: branch?.id ?? null, code: `EMP-${String(i + 1).padStart(3, '0')}`,
          name, designation, department: 'Site', wageType, wageRate, projectId, userId: userId ?? null,
          phone: `+91 9${String(800000000 + i * 1234567).slice(0, 9)}`, joinDate: daysAgo(200 - i * 5),
        },
      }),
    );
  }
  const attendance: Prisma.AttendanceCreateManyInput[] = [];
  for (let ago = 21; ago >= 1; ago--) {
    const date = dayOnly(daysAgo(ago));
    if (date.getUTCDay() === 0) continue; // Sunday off
    employees.forEach((e, i) => {
      const roll = (ago * 7 + i * 13) % 20;
      const status: AttendanceStatus = roll === 0 ? 'ABSENT' : roll === 1 ? 'HALF_DAY' : roll === 2 ? 'LEAVE' : 'PRESENT';
      attendance.push({
        businessId, employeeId: e.id, date, status, projectId: e.projectId,
        overtimeHours: status === 'PRESENT' && e.designation === 'Mason' && ago % 4 === 0 ? 2 : 0,
        markedByUserId: pm.id,
      });
    });
  }
  await prisma.attendance.createMany({ data: attendance });

  // ── Expenses ──────────────────────────────────────────────────────────────
  const expenses: Array<[string | null, string, number, number, string, string]> = [
    [p1.id, 'Equipment', 185_000, 60, 'Kovai Earthmovers', 'JCB + excavator hire – foundation'],
    [p1.id, 'Equipment', 96_000, 28, 'Sri Sakthi Cranes', 'Tower crane rental – March'],
    [p1.id, 'Subcontract', 340_000, 25, 'AquaFlow Plumbing', 'Plumbing rough-in – ground floor'],
    [p1.id, 'Overheads', 42_000, 20, 'Site office', 'Site office, water & power'],
    [p1.id, 'Equipment', 38_000, 7, 'Kovai Earthmovers', 'Concrete mixer & vibrator hire'],
    [p2.id, 'Equipment', 54_000, 40, 'Kovai Earthmovers', 'Excavation'],
    [p2.id, 'Subcontract', 120_000, 12, 'Bright Electricals', 'Conduiting – ground floor'],
    [p2.id, 'Overheads', 18_000, 10, 'Coimbatore Corporation', 'Building permit fees'],
    [p4.id, 'Subcontract', 165_000, 70, 'Modern Interiors', 'False ceiling & partitions'],
    [null, 'Overheads', 65_000, 15, 'Office rent', 'Head office rent'],
    [null, 'Other', 12_500, 4, 'Fuel', 'Staff vehicle fuel'],
  ];
  for (const [projectId, category, amount, ago, vendor, description] of expenses) {
    await prisma.expense.create({
      data: { businessId, projectId, category, amount, date: daysAgo(ago), vendor, description, paymentMethod: 'Bank transfer', createdByUserId: owner.userId },
    });
  }

  // ── Invoices + payments ───────────────────────────────────────────────────
  async function invoice(
    number: string, customerId: string, projectId: string, desc: string, amount: number,
    issuedAgo: number, dueInDays: number, payments: Array<[number, number, string]>,
  ) {
    const taxAmount = Math.round(amount * 0.18);
    const total = amount + taxAmount;
    const paid = payments.reduce((s, p) => s + p[0], 0);
    const inv = await prisma.invoice.create({
      data: {
        businessId, number, customerId, projectId, issueDate: daysAgo(issuedAgo), dueDate: daysAgo(issuedAgo - dueInDays),
        status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT',
        items: [{ description: desc, quantity: 1, rate: amount }] as Prisma.InputJsonValue,
        subtotal: amount, taxRate: 18, taxAmount, total, amountPaid: paid,
      },
    });
    for (const [amt, ago, method] of payments) {
      await prisma.payment.create({
        data: { businessId, invoiceId: inv.id, customerId, projectId, amount: amt, date: daysAgo(ago), method, reference: `TXN${number.slice(-4)}${ago}`, createdByUserId: owner.userId },
      });
    }
  }
  await invoice('INV-0001', greenMeadows.id, p1.id, 'Stage 2 – Foundation & footings', 1_800_000, 78, 15, [[2_124_000, 70, 'Bank transfer']]);
  await invoice('INV-0002', greenMeadows.id, p1.id, 'Stage 3 – Ground floor slab', 2_400_000, 33, 15, [[1_500_000, 20, 'Bank transfer']]);
  await invoice('INV-0003', ramesh.id, p2.id, 'Stage 1 – Foundation', 900_000, 40, 15, []);
  await invoice('INV-0004', lakshmi.id, p4.id, 'Renovation – final bill', 1_800_000, 45, 10, [[1_000_000, 38, 'Cheque'], [1_124_000, 30, 'UPI']]);

  // ── Tasks ─────────────────────────────────────────────────────────────────
  const tasks: Array<[string, string | null, string | null, 'TODO' | 'IN_PROGRESS' | 'DONE', 'LOW' | 'MEDIUM' | 'HIGH', number]> = [
    ['Shuttering check – first floor slab', p1.id, pm.id, 'IN_PROGRESS', 'HIGH', 2],
    ['Order 8 tons TMT 12mm for 2nd floor', p1.id, pm.id, 'TODO', 'HIGH', 5],
    ['Cube test results – slab pour 3', p1.id, siteUser.id, 'TODO', 'MEDIUM', -1],
    ['Curing schedule – ground floor columns', p2.id, siteUser.id, 'IN_PROGRESS', 'MEDIUM', 3],
    ['Client walkthrough – Iyer residence', p2.id, pm.id, 'TODO', 'LOW', 9],
    ['Submit soil test report to client', null, owner.userId, 'TODO', 'MEDIUM', 12],
    ['Handover documents – Lakshmi Clinic', p4.id, owner.userId, 'DONE', 'MEDIUM', -35],
  ];
  for (const [title, projectId, assigneeUserId, status, priority, due] of tasks) {
    await prisma.task.create({
      data: {
        businessId, title, projectId, assigneeUserId, status, priority,
        dueDate: due >= 0 ? daysAhead(due) : daysAgo(-due), completedAt: status === 'DONE' ? daysAgo(36) : null,
      },
    });
  }

  // ── Marketing campaigns (attributed via lead source) ──────────────────────
  const metaSource = await prisma.leadSource.findFirst({ where: { businessId, name: 'Meta Ads' } });
  const googleSource = await prisma.leadSource.findFirst({ where: { businessId, name: 'Google Ads' } });
  await prisma.campaign.createMany({
    data: [
      { businessId, name: 'Villa launch – Saravanampatti', channel: 'Meta Ads', sourceId: metaSource?.id ?? null, status: 'ACTIVE', startDate: daysAgo(60), endDate: daysAhead(30), budget: 80_000, spent: 46_500 },
      { businessId, name: 'Search – builders in Coimbatore', channel: 'Google Ads', sourceId: googleSource?.id ?? null, status: 'ACTIVE', startDate: daysAgo(90), budget: 120_000, spent: 71_200 },
      { businessId, name: 'Home expo stall', channel: 'Event', status: 'COMPLETED', startDate: daysAgo(150), endDate: daysAgo(148), budget: 35_000, spent: 35_000 },
    ],
  });

  console.log(
    `✓ Construction OS demo: 4 sites, ${itemSeeds.length} materials, ${crew.length} crew, ` +
      `logins pm@ / accounts@ / site@ / client@drawlead.os (${DEMO_PASSWORD})`,
  );
}
