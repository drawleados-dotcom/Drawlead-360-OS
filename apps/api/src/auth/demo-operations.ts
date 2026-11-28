import { Prisma } from '@prisma/client';
import { toDay, todayIn } from '../common/refs';

/**
 * Construction operations sample data for the per-industry demo businesses:
 * three projects with milestones and tasks, site materials and movements,
 * a crew with a week of attendance, purchase orders at every stage of the
 * procurement flow and QC inspections (one failed, with its rework task).
 * Named after the sub-industry so e.g. "Balcony/Veranda" reads as its own trade.
 */
const DAY = 86_400_000;

export async function ensureDemoOperations(
  tx: Prisma.TransactionClient,
  p: { businessId: string; ownerUserId: string; industryKey: string; subIndustry: string },
): Promise<void> {
  if (!p.industryKey.startsWith('construction.')) return;
  await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, p.businessId);
  if ((await tx.project.count({ where: { businessId: p.businessId } })) > 0) return;

  const businessId = p.businessId;
  const sub = p.subIndustry;
  const s = sub.toLowerCase();
  const now = Date.now();
  const at = (d: number) => new Date(now + d * DAY);
  const biz = await tx.business.findUnique({ where: { id: businessId }, select: { timezone: true } });
  const today = toDay(todayIn(biz?.timezone));
  const day = (d: number) => new Date(today.getTime() + d * DAY);
  const branch = await tx.branch.findFirst({ where: { businessId }, orderBy: { isPrimary: 'desc' }, select: { id: true } });

  // ── Projects + milestones (planning) ───────────────────────────────────────
  type Ms = [name: string, due: number, status: 'PENDING' | 'IN_PROGRESS' | 'DONE', billing: number];
  const projectSpecs: {
    code: string;
    name: string;
    status: 'ACTIVE' | 'PLANNING';
    start: number;
    end: number;
    progress: number;
    value: number;
    location: string;
    milestones: Ms[];
  }[] = [
    {
      code: 'PRJ-101',
      name: `Green Meadows Apartments – ${sub}`,
      status: 'ACTIVE',
      start: -60,
      end: 60,
      progress: 52,
      value: 4800000,
      location: 'Vadavalli, Coimbatore',
      milestones: [
        ['Design & approvals', -42, 'DONE', 480000],
        ['Material procurement', -20, 'DONE', 960000],
        [`${sub} execution`, 20, 'IN_PROGRESS', 2400000],
        ['QC & handover', 55, 'PENDING', 960000],
      ],
    },
    {
      code: 'PRJ-102',
      name: `Arjun Family Villa – ${sub}`,
      status: 'ACTIVE',
      start: -45,
      end: 30,
      progress: 38,
      value: 2500000,
      location: 'RS Puram, Coimbatore',
      milestones: [
        ['Design & approvals', -30, 'DONE', 250000],
        ['Material procurement', -5, 'IN_PROGRESS', 500000],
        [`${sub} execution`, 15, 'PENDING', 1250000],
        ['QC & handover', 28, 'PENDING', 500000],
      ],
    },
    {
      code: 'PRJ-103',
      name: `Sterling Warehouse – ${sub}`,
      status: 'PLANNING',
      start: 10,
      end: 120,
      progress: 0,
      value: 8000000,
      location: 'Coimbatore Bypass',
      milestones: [
        ['Design & approvals', 20, 'PENDING', 800000],
        ['Material procurement', 50, 'PENDING', 1600000],
        [`${sub} execution`, 100, 'PENDING', 4000000],
        ['QC & handover', 118, 'PENDING', 1600000],
      ],
    },
  ];
  const projects: Record<string, { id: string; milestones: string[] }> = {};
  for (const spec of projectSpecs) {
    const project = await tx.project.create({
      data: {
        businessId,
        branchId: branch?.id ?? null,
        code: spec.code,
        name: spec.name.slice(0, 160),
        description: `${sub} works for ${spec.name.split(' – ')[0]}.`,
        managerUserId: p.ownerUserId,
        status: spec.status,
        startDate: day(spec.start),
        endDate: day(spec.end),
        contractValue: spec.value,
        location: spec.location,
        progress: spec.progress,
      },
    });
    const ids: string[] = [];
    for (const [i, [name, due, status, billing]] of spec.milestones.entries()) {
      const m = await tx.milestone.create({
        data: {
          businessId,
          projectId: project.id,
          name,
          dueDate: day(due),
          status,
          billingAmount: billing,
          sortOrder: i,
          completedAt: status === 'DONE' ? at(due - 1) : null,
        },
      });
      ids.push(m.id);
    }
    projects[spec.code] = { id: project.id, milestones: ids };
  }
  const P1 = projects['PRJ-101'];
  const P2 = projects['PRJ-102'];
  const P3 = projects['PRJ-103'];

  // ── Tasks ──────────────────────────────────────────────────────────────────
  const tasks: [string, string, 'TODO' | 'IN_PROGRESS' | 'DONE', 'LOW' | 'MEDIUM' | 'HIGH', number][] = [
    [P1.id, `Site measurement for ${s}`, 'DONE', 'MEDIUM', -30],
    [P1.id, `Install ${s} – Block A`, 'IN_PROGRESS', 'HIGH', 3],
    [P1.id, 'Confirm finishing material shades with client', 'TODO', 'MEDIUM', -2],
    [P2.id, `Revise ${s} drawings per client feedback`, 'IN_PROGRESS', 'HIGH', -1],
    [P2.id, 'Arrange scaffolding & safety nets', 'TODO', 'MEDIUM', 4],
    [P3.id, 'Prepare BOQ & estimate', 'TODO', 'HIGH', 7],
    [P3.id, 'Soil test & site survey', 'TODO', 'LOW', 12],
  ];
  for (const [projectId, title, status, priority, due] of tasks) {
    await tx.task.create({
      data: {
        businessId,
        projectId,
        title,
        status,
        priority,
        dueDate: at(due),
        assigneeUserId: p.ownerUserId,
        completedAt: status === 'DONE' ? at(due) : null,
      },
    });
  }

  // ── Materials ──────────────────────────────────────────────────────────────
  // [sku, name, category, unit, final qty, reorder level, unit cost]
  const itemSpecs: [string, string, string, string, number, number, number][] = [
    ['CEM-OPC53', 'OPC 53 grade cement', 'Cement', 'bag', 42, 50, 420],
    ['STL-TMT12', 'TMT steel bar 12 mm', 'Steel', 'kg', 1850, 500, 68],
    ['SND-MSAND', 'M-Sand', 'Aggregates', 'ton', 18, 10, 1450],
    ['BRK-RED', 'Red clay bricks', 'Masonry', 'piece', 6500, 2000, 9],
    ['WPC-01', 'Waterproofing compound', 'Chemicals', 'litre', 12, 20, 380],
    ['KIT-01', `${sub} materials kit`, sub.slice(0, 60), 'set', 6, 4, 18500],
    ['FIX-01', 'Anchors & fixings', 'Hardware', 'box', 25, 10, 650],
  ];
  // Issues to site over the last days: [sku, project, qty, days ago]
  const issues: [string, string, number, number][] = [
    ['CEM-OPC53', P1.id, 30, 6],
    ['STL-TMT12', P1.id, 400, 5],
    ['KIT-01', P1.id, 2, 3],
    ['CEM-OPC53', P2.id, 25, 2],
    ['WPC-01', P1.id, 15, 1],
    ['FIX-01', P2.id, 6, 0],
  ];
  // Received against PO-0001 (12 days ago): steel 500 kg, cement 100 bags.
  const received: Record<string, number> = { 'STL-TMT12': 500, 'CEM-OPC53': 100 };
  const items: Record<string, { id: string; unitCost: number }> = {};
  for (const [sku, name, category, unit, qty, reorder, cost] of itemSpecs) {
    const issued = issues.filter((i) => i[0] === sku).reduce((n, i) => n + i[2], 0);
    const opening = qty + issued - (received[sku] ?? 0);
    const item = await tx.inventoryItem.create({
      data: { businessId, name: name.slice(0, 160), sku, category, unit, quantity: qty, reorderLevel: reorder, unitCost: cost },
    });
    items[sku] = { id: item.id, unitCost: cost };
    await tx.stockMovement.create({
      data: {
        businessId,
        itemId: item.id,
        type: 'ADJUST',
        quantity: opening,
        unitCost: cost,
        totalCost: Math.round(opening * cost),
        note: 'Opening stock',
        date: at(-40),
        createdAt: at(-40),
        actorUserId: p.ownerUserId,
      },
    });
  }
  for (const [sku, projectId, qty, ago] of issues) {
    const it = items[sku];
    await tx.stockMovement.create({
      data: {
        businessId,
        itemId: it.id,
        projectId,
        type: 'OUT',
        quantity: qty,
        unitCost: it.unitCost,
        totalCost: Math.round(qty * it.unitCost),
        note: 'Issued to site',
        date: at(-ago),
        createdAt: at(-ago),
        actorUserId: p.ownerUserId,
      },
    });
  }

  // ── Procurement: one order at each stage ───────────────────────────────────
  const poSpecs: {
    number: string;
    projectId: string;
    vendor: string | null;
    status: 'REQUESTED' | 'APPROVED' | 'ORDERED' | 'RECEIVED';
    ago: number;
    neededIn?: number;
    note?: string;
    lines: [sku: string, qty: number, cost: number][];
  }[] = [
    { number: 'PO-0001', projectId: P1.id, vendor: 'Sri Murugan Traders', status: 'RECEIVED', ago: 12, lines: [['STL-TMT12', 500, 68], ['CEM-OPC53', 100, 410]] },
    { number: 'PO-0002', projectId: P2.id, vendor: 'Kovai Building Supplies', status: 'ORDERED', ago: 3, neededIn: 2, lines: [['KIT-01', 4, 18500]] },
    { number: 'PO-0003', projectId: P1.id, vendor: 'Lakshmi Hardware', status: 'APPROVED', ago: 1, neededIn: 4, lines: [['FIX-01', 20, 650]] },
    {
      number: 'PO-0004',
      projectId: P2.id,
      vendor: null,
      status: 'REQUESTED',
      ago: 0,
      neededIn: 5,
      note: `Running low at site — needed before ${s} work starts`,
      lines: [['CEM-OPC53', 80, 420], ['WPC-01', 40, 380]],
    },
  ];
  for (const po of poSpecs) {
    const lines = po.lines.map(([sku, qty, cost]) => ({ businessId, itemId: items[sku].id, quantity: qty, unitCost: cost, total: qty * cost }));
    const when = at(-po.ago);
    await tx.purchaseOrder.create({
      data: {
        businessId,
        projectId: po.projectId,
        number: po.number,
        vendor: po.vendor,
        status: po.status,
        neededBy: po.neededIn != null ? day(po.neededIn) : null,
        note: po.note ?? null,
        total: lines.reduce((n, l) => n + l.total, 0),
        requestedByUserId: p.ownerUserId,
        approvedByUserId: po.status === 'REQUESTED' ? null : p.ownerUserId,
        approvedAt: po.status === 'REQUESTED' ? null : when,
        orderedAt: po.status === 'ORDERED' || po.status === 'RECEIVED' ? when : null,
        receivedAt: po.status === 'RECEIVED' ? when : null,
        createdAt: at(-po.ago - 2),
        updatedAt: when,
        lines: { create: lines },
      },
    });
    if (po.status === 'RECEIVED') {
      for (const l of lines) {
        await tx.stockMovement.create({
          data: {
            businessId,
            itemId: l.itemId,
            projectId: po.projectId,
            type: 'IN',
            quantity: l.quantity,
            unitCost: l.unitCost,
            totalCost: l.total,
            supplier: po.vendor,
            note: `Received against ${po.number}`,
            date: when,
            createdAt: when,
            actorUserId: p.ownerUserId,
          },
        });
      }
    }
  }

  // ── Labour: crew + a week of attendance ────────────────────────────────────
  const crew: [string, string, string, 'MONTHLY' | 'DAILY', number][] = [
    ['Karthik Selvam', 'Site Engineer', P1.id, 'MONTHLY', 45000],
    ['Ravi Kumar', `${sub} specialist`.slice(0, 80), P1.id, 'DAILY', 1400],
    ['Murugan P', 'Mason', P1.id, 'DAILY', 950],
    ['Selvi R', 'Helper', P1.id, 'DAILY', 650],
    ['Ganesh M', 'Site Supervisor', P2.id, 'MONTHLY', 30000],
    ['Anand S', 'Mason', P2.id, 'DAILY', 950],
    ['Prakash V', 'Electrician', P2.id, 'DAILY', 1000],
    ['Lakshmi K', 'Helper', P2.id, 'DAILY', 650],
  ];
  const attendance: Prisma.AttendanceCreateManyInput[] = [];
  for (const [i, [name, designation, projectId, wageType, wageRate]] of crew.entries()) {
    const e = await tx.employee.create({
      data: {
        businessId,
        branchId: branch?.id ?? null,
        code: `EMP-${String(i + 1).padStart(2, '0')}`,
        name,
        designation,
        department: 'Site',
        projectId,
        wageType,
        wageRate,
        joinDate: day(-90),
      },
    });
    for (let d = 6; d >= 0; d--) {
      // Today: the first five are in, the rest not marked yet (clock-ins fill it in).
      if (d === 0 && i >= 5) continue;
      const status = (i + d) % 9 === 0 ? 'ABSENT' : (i + d) % 13 === 0 ? 'HALF_DAY' : 'PRESENT';
      attendance.push({
        businessId,
        employeeId: e.id,
        date: day(-d),
        status,
        projectId,
        overtimeHours: status === 'PRESENT' && (i + d) % 4 === 0 ? 2 : 0,
        markedByUserId: p.ownerUserId,
      });
    }
  }
  await tx.attendance.createMany({ data: attendance });

  // ── Quality control ────────────────────────────────────────────────────────
  const rework = await tx.task.create({
    data: {
      businessId,
      projectId: P1.id,
      title: `Rework: ${sub} alignment & level check – Block A`.slice(0, 200),
      description: 'Area: Block A, east side\nQC remarks: level variation of 6 mm at the east end — re-fix and re-check.',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      dueDate: at(1),
      assigneeUserId: p.ownerUserId,
    },
  });
  const qc: {
    projectId: string;
    milestoneId: string | null;
    title: string;
    area: string;
    status: 'SCHEDULED' | 'PASSED' | 'FAILED';
    when: number;
    remarks?: string;
    reworkTaskId?: string;
  }[] = [
    { projectId: P1.id, milestoneId: P1.milestones[0], title: 'Foundation & footing check', area: 'Block A & B', status: 'PASSED', when: -38, remarks: 'Dimensions and cover as per drawing.' },
    { projectId: P2.id, milestoneId: P2.milestones[1], title: 'Shuttering & reinforcement check', area: 'Ground floor', status: 'PASSED', when: -10, remarks: 'Bar spacing OK, cover blocks in place.' },
    { projectId: P1.id, milestoneId: P1.milestones[2], title: `${sub} alignment & level check – Block A`.slice(0, 160), area: 'Block A, east side', status: 'FAILED', when: -2, remarks: 'Level variation of 6 mm at the east end — re-fix and re-check.', reworkTaskId: rework.id },
    { projectId: P1.id, milestoneId: P1.milestones[2], title: 'Waterproofing flood test', area: 'Terrace & wet areas', status: 'SCHEDULED', when: 2 },
    { projectId: P2.id, milestoneId: P2.milestones[1], title: `Incoming material check – ${s} kit`.slice(0, 160), area: 'Site store', status: 'SCHEDULED', when: 4 },
    { projectId: P3.id, milestoneId: P3.milestones[0], title: 'Site survey verification', area: 'Full plot', status: 'SCHEDULED', when: 14 },
  ];
  for (const q of qc) {
    await tx.qcInspection.create({
      data: {
        businessId,
        projectId: q.projectId,
        milestoneId: q.milestoneId,
        title: q.title,
        area: q.area,
        status: q.status,
        scheduledFor: day(q.when),
        inspectedAt: q.status === 'SCHEDULED' ? null : at(q.when),
        inspectorUserId: q.status === 'SCHEDULED' ? null : p.ownerUserId,
        remarks: q.remarks ?? null,
        reworkTaskId: q.reworkTaskId ?? null,
      },
    });
  }
}
