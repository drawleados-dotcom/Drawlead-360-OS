/**
 * Car & Motorcycle OS sample data: a multi-brand car & two-wheeler service
 * centre in Coimbatore. Customers with their cars and bikes, a spare-parts
 * store, five months of delivered services (invoices, payments, parts taken
 * out of stock), live job cards in every stage of the workflow, and today's
 * and upcoming bookings.
 *
 * Used by prisma/seed-automotive.ts (with logins) and by the app to fill a
 * customer's workshop (staff without logins). Callers check that the business
 * has no vehicles or job cards yet.
 */
import { AutoJobStatus, Prisma } from '@prisma/client';
import { linkId, mergeBusinessSettings, personFactory, Person, SampleCtx } from './context';
import { DEFAULT_SETTINGS } from '../automotive/auto-common';

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const IST = 330 * 60_000;
const TAX = 18;

/** Today at hh:mm IST, shifted by n days. */
const at = (n: number, hh = 10, mm = 0) => {
  const ist = new Date(Date.now() + IST);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hh, mm) - IST + n * DAY);
};
const dateOnly = (n: number) => {
  const ist = new Date(Date.now() + IST + n * DAY);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
};

// [sku, name, category, unit, unitCost, sell, stockNow, reorder]
const PARTS: [string, string, string, string, number, number, number, number][] = [
  ['ENG-OIL-5W30', 'Engine oil 5W-30 synthetic (1 L)', 'Lubricants', 'L', 520, 780, 46, 20],
  ['ENG-OIL-10W30B', 'Bike engine oil 10W-30 (1 L)', 'Lubricants', 'L', 310, 450, 38, 15],
  ['FLT-OIL-MS', 'Oil filter: Maruti / Hyundai', 'Filters', 'pcs', 180, 320, 24, 10],
  ['FLT-AIR-MS', 'Air filter: Swift / Baleno', 'Filters', 'pcs', 260, 450, 9, 8],
  ['FLT-CAB', 'Cabin AC filter', 'Filters', 'pcs', 240, 420, 14, 6],
  ['FLT-FUEL-D', 'Diesel fuel filter', 'Filters', 'pcs', 650, 980, 6, 4],
  ['BRK-PAD-F', 'Front brake pads (car)', 'Brakes', 'set', 1350, 2100, 3, 6],
  ['BRK-SHOE-R', 'Rear brake shoes (car)', 'Brakes', 'set', 980, 1550, 7, 4],
  ['BRK-FLUID', 'Brake fluid DOT 4 (500 ml)', 'Brakes', 'pcs', 210, 340, 18, 8],
  ['BRK-PAD-BIKE', 'Disc brake pads (bike)', 'Brakes', 'set', 320, 520, 12, 6],
  ['CLT-PLATE-B', 'Clutch plate set (bike)', 'Transmission', 'set', 1100, 1650, 4, 3],
  ['CHN-KIT-B', 'Chain & sprocket kit (bike)', 'Transmission', 'kit', 1450, 2200, 5, 3],
  ['SPK-PLUG', 'Spark plug (iridium)', 'Ignition', 'pcs', 290, 480, 32, 12],
  ['BAT-35AH', 'Car battery 35 Ah', 'Electrical', 'pcs', 3900, 5200, 4, 3],
  ['BAT-5AH-B', 'Bike battery 5 Ah', 'Electrical', 'pcs', 1050, 1500, 2, 4],
  ['BULB-H4', 'Headlamp bulb H4', 'Electrical', 'pcs', 160, 290, 20, 8],
  ['WPR-BLADE', 'Wiper blade pair', 'Body', 'pair', 420, 690, 11, 6],
  ['COOLANT', 'Coolant concentrate (1 L)', 'Lubricants', 'L', 280, 420, 22, 10],
  ['AC-GAS', 'AC refrigerant R134a (per car)', 'AC', 'can', 900, 1600, 8, 4],
  ['TYRE-185-65', 'Tyre 185/65 R15', 'Tyres', 'pcs', 4200, 5600, 6, 4],
  ['TYRE-B-90-90', 'Bike tyre 90/90-17 rear', 'Tyres', 'pcs', 1700, 2350, 0, 3],
  ['SUS-SHOCK-F', 'Front shock absorber (car)', 'Suspension', 'pcs', 2600, 3700, 2, 2],
];

// [name, phone, address, vehicles: [type, reg, make, model, variant, year, fuel, transmission, colour, odometer]]
type V = [type: string, reg: string, make: string, model: string, variant: string, year: number, fuel: string, trans: string | null, color: string, odo: number];
const CUSTOMERS: [string, string, string, V[]][] = [
  ['Arjun Ramesh', '+91 98430 11201', 'RS Puram, Coimbatore', [['CAR', 'TN37CK4521', 'Maruti Suzuki', 'Swift', 'ZXi', 2020, 'Petrol', 'Manual', 'Pearl White', 41250], ['MOTORCYCLE', 'TN37DE8890', 'Royal Enfield', 'Classic 350', 'Signals', 2022, 'Petrol', null, 'Stealth Black', 15600]]],
  ['Priya Venkatesh', '+91 98430 11202', 'Saibaba Colony, Coimbatore', [['CAR', 'TN38BZ1123', 'Hyundai', 'Creta', 'SX (O) Diesel', 2021, 'Diesel', 'Automatic', 'Titan Grey', 58200]]],
  ['Karthik Subramaniam', '+91 98430 11203', 'Peelamedu, Coimbatore', [['SCOOTER', 'TN37EF2210', 'Honda', 'Activa 6G', 'DLX', 2023, 'Petrol', null, 'Pearl Blue', 9800]]],
  ['Deepa Natarajan', '+91 98430 11204', 'Race Course, Coimbatore', [['CAR', 'TN37CM7788', 'Tata', 'Nexon EV', 'Empowered', 2023, 'Electric', 'Automatic', 'Pristine White', 22400], ['SCOOTER', 'TN37EG5501', 'TVS', 'Jupiter', 'ZX', 2021, 'Petrol', null, 'Matte Grey', 18400]]],
  ['Mohammed Irfan', '+91 98430 11205', 'Ukkadam, Coimbatore', [['COMMERCIAL', 'TN38AX9034', 'Mahindra', 'Bolero Pik-Up', 'XL', 2019, 'Diesel', 'Manual', 'White', 132500]]],
  ['Sneha Balaji', '+91 98430 11206', 'Gandhipuram, Coimbatore', [['CAR', 'TN37CP3345', 'Honda', 'City', 'VX CVT', 2022, 'Petrol', 'Automatic', 'Radiant Red', 26700]]],
  ['Vignesh Kumar', '+91 98430 11207', 'Singanallur, Coimbatore', [['MOTORCYCLE', 'TN37DH4412', 'Bajaj', 'Pulsar NS200', 'ABS', 2021, 'Petrol', null, 'Burnt Red', 27300]]],
  ['Lakshmi Narayanan', '+91 98430 11208', 'Vadavalli, Coimbatore', [['CAR', 'TN37BT6620', 'Toyota', 'Innova Crysta', '2.4 GX', 2018, 'Diesel', 'Manual', 'Silver', 148900]]],
  ['Rahul Menon', '+91 98430 11209', 'Kuniyamuthur, Coimbatore', [['MOTORCYCLE', 'TN37DK7765', 'Yamaha', 'R15 V4', 'M', 2023, 'Petrol', null, 'Racing Blue', 8700], ['CAR', 'KL10AQ5521', 'Kia', 'Seltos', 'HTX', 2022, 'Petrol', 'Manual', 'Gravity Grey', 33900]]],
  ['Anitha Joseph', '+91 98430 11210', 'Ramanathapuram, Coimbatore', [['SCOOTER', 'TN37EJ1988', 'Suzuki', 'Access 125', 'Special Edition', 2022, 'Petrol', null, 'Metallic Bronze', 14200]]],
  ['Suresh Babu', '+91 98430 11211', 'Kovaipudur, Coimbatore', [['CAR', 'TN37BX2207', 'Maruti Suzuki', 'Ertiga', 'VXi CNG', 2020, 'CNG', 'Manual', 'Magma Grey', 71200]]],
  ['Kavya Srinivasan', '+91 98430 11212', 'Thudiyalur, Coimbatore', [['MOTORCYCLE', 'TN37DM3321', 'TVS', 'Apache RTR 160 4V', 'Dual disc', 2022, 'Petrol', null, 'Racing Red', 19900]]],
  ['Ganesh Pandian', '+91 98430 11213', 'Podanur, Coimbatore', [['CAR', 'TN37CR9087', 'Mahindra', 'XUV700', 'AX7', 2023, 'Diesel', 'Automatic', 'Midnight Black', 30400]]],
  ['Fathima Begum', '+91 98430 11214', 'Town Hall, Coimbatore', [['SCOOTER', 'TN37EK6610', 'Ather', '450X', 'Pro Pack', 2023, 'Electric', null, 'Space Grey', 7600]]],
];

/** Typical jobs: [service names, part lines [sku, qty], complaint] */
type Recipe = { services: string[]; parts: [string, number][]; complaint: string; inspection?: string };
const CAR_RECIPES: Recipe[] = [
  { services: ['General service'], parts: [['ENG-OIL-5W30', 4], ['FLT-OIL-MS', 1], ['FLT-AIR-MS', 1], ['FLT-CAB', 1]], complaint: 'Periodic service due. Check AC cooling.' },
  { services: ['Brake service'], parts: [['BRK-PAD-F', 1], ['BRK-FLUID', 1]], complaint: 'Squeaking noise while braking.', inspection: 'Front pads worn to 2 mm; discs fine.' },
  { services: ['AC service'], parts: [['AC-GAS', 1], ['FLT-CAB', 1]], complaint: 'AC not cooling enough in the afternoon.', inspection: 'Low refrigerant, cabin filter clogged.' },
  { services: ['Battery replacement', 'Electrical repair'], parts: [['BAT-35AH', 1], ['BULB-H4', 2]], complaint: 'Car not starting in the morning; headlamp weak.' },
  { services: ['Tyre replacement / alignment'], parts: [['TYRE-185-65', 2]], complaint: 'Front tyres worn, car pulls to the left.' },
  { services: ['Oil & filter change', 'Wash & detailing'], parts: [['ENG-OIL-5W30', 4], ['FLT-OIL-MS', 1]], complaint: 'Oil change and full wash.' },
  { services: ['Suspension repair'], parts: [['SUS-SHOCK-F', 2]], complaint: 'Knocking sound over speed breakers.', inspection: 'Front shock absorbers leaking.' },
];
const BIKE_RECIPES: Recipe[] = [
  { services: ['Bike general service'], parts: [['ENG-OIL-10W30B', 1], ['SPK-PLUG', 1]], complaint: 'Regular service. Pickup feels low.' },
  { services: ['Bike general service'], parts: [['ENG-OIL-10W30B', 1], ['CHN-KIT-B', 1]], complaint: 'Chain noise and service due.', inspection: 'Chain stretched, sprocket teeth worn.' },
  { services: ['Brake service'], parts: [['BRK-PAD-BIKE', 1], ['BRK-FLUID', 1]], complaint: 'Front brake spongy.' },
  { services: ['Bike general service', 'Battery replacement'], parts: [['ENG-OIL-10W30B', 1], ['BAT-5AH-B', 1]], complaint: 'Self start not working.' },
];

export async function fillAutomotiveSample(prisma: Tx, ctx: SampleCtx) {
  const { businessId, ownerUserId } = ctx;
  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { id: true } });
  await mergeBusinessSettings(
    prisma,
    ctx,
    {
      automotive: {
        ...DEFAULT_SETTINGS,
        // Bank details only for the showcase demo: never put them on a customer's invoices.
        ...(ctx.logins ? { paymentInstructions: 'Canara Bank, RS Puram · A/c 1234501234567 · IFSC CNRB0001234 · UPI speedwayauto@canarabank' } : {}),
      },
    },
    { legalName: 'Speedway Auto Care' },
  );
  const services = new Map(DEFAULT_SETTINGS.services.map((s) => [s.name, s.labour]));

  // ── People ────────────────────────────────────────────────────────────────
  const person = personFactory(prisma, ctx);
  const manager = await person('workshop@drawlead.os', 'Ravi', 'Shankar', 'workshop-manager');
  const advisor = await person('advisor@drawlead.os', 'Meena', 'Krishnan', 'service-advisor');
  const mech1 = await person('mechanic@drawlead.os', 'Selvam', 'Arumugam', 'mechanic');
  const mech2 = await person('mechanic2@drawlead.os', 'Dinesh', 'Kumar', 'mechanic');
  const qcUser = await person('qc@drawlead.os', 'Prakash', 'Raj', 'quality-inspector');
  const partsUser = await person('parts@drawlead.os', 'Gopi', 'Nath', 'parts-manager');
  await person('accounts.auto@drawlead.os', 'Kalpana', 'Devi', 'accountant');
  const portalUser = await person('customer.auto@drawlead.os', 'Arjun', 'Ramesh', 'client');
  const mechanics = [mech1, mech2];
  const name = (p: Person, n: string) => (p.login ? n : 'Workshop staff');

  if (!(await prisma.employee.count({ where: { businessId } }))) {
    const staff: [string, string, string, number, Person | null][] = [
      ['Ravi Shankar', 'Workshop Manager', 'Management', 45000, manager],
      ['Meena Krishnan', 'Service Advisor', 'Front office', 26000, advisor],
      ['Selvam Arumugam', 'Senior Mechanic (cars)', 'Workshop', 28000, mech1],
      ['Dinesh Kumar', 'Mechanic (two-wheelers)', 'Workshop', 22000, mech2],
      ['Prakash Raj', 'Quality Inspector', 'Workshop', 25000, qcUser],
      ['Gopi Nath', 'Spare Parts Manager', 'Stores', 21000, partsUser],
      ['Murali Dharan', 'Electrician', 'Workshop', 20000, null],
      ['Saravanan P', 'Washing & detailing', 'Workshop', 14000, null],
    ];
    await prisma.employee.createMany({
      data: staff.map(([n, designation, department, wageRate, p], i) => ({
        businessId, branchId: branch?.id ?? null, userId: linkId(p), code: `EMP-${String(i + 1).padStart(3, '0')}`, name: n, designation, department,
        wageType: 'MONTHLY', wageRate, phone: `+91 98940 ${String(22001 + i * 41).padStart(5, '0')}`, joinDate: dateOnly(-1100 + i * 90),
      })),
    });
  }

  // ── Spare parts ───────────────────────────────────────────────────────────
  const items = new Map<string, { id: string; name: string; cost: number; sell: number; used: number; target: number }>();
  for (const [sku, n, category, unit, cost, sell, stock, reorder] of PARTS) {
    const existing = await prisma.inventoryItem.findFirst({ where: { businessId, sku } });
    const it = existing ?? (await prisma.inventoryItem.create({ data: { businessId, sku, name: n, category, unit, unitCost: cost, reorderLevel: reorder, quantity: 0 } }));
    items.set(sku, { id: it.id, name: it.name, cost: it.unitCost, sell, used: 0, target: stock });
  }

  // ── Customers & vehicles ──────────────────────────────────────────────────
  const vehicles: { id: string; customerId: string; cname: string; type: string; reg: string; label: string; odo: number }[] = [];
  for (const [i, [cname, phone, address, vs]] of CUSTOMERS.entries()) {
    const c = await prisma.customer.create({
      data: { businessId, name: cname, phone, address, email: `${cname.split(' ')[0].toLowerCase()}@example.com`, userId: i === 0 && portalUser.login ? portalUser.id : null, notes: i === 4 ? 'Fleet customer: pickup van used daily, prefers Saturday servicing.' : null },
    });
    for (const [type, reg, make, model, variant, year, fuel, transmission, color, odo] of vs) {
      const v = await prisma.autoVehicle.create({
        data: {
          businessId, customerId: c.id, type, regNumber: reg, make, model, variant, year, fuel, transmission, color, odometer: odo,
          vin: type === 'CAR' || type === 'COMMERCIAL' ? `MA3${reg.slice(-4)}${year}K${String(100000 + i * 7919).slice(-6)}` : null,
          engineNumber: `E${reg.slice(-4)}${String(i * 31 + 11).padStart(3, '0')}`,
          insuranceExpiry: dateOnly(((vehicles.length * 53) % 330) - 25),
        },
      });
      vehicles.push({ id: v.id, customerId: c.id, cname, type, reg, label: `${make} ${model}`, odo });
    }
  }

  // ── Job cards ─────────────────────────────────────────────────────────────
  let seq = 0;
  let invSeq = await prisma.invoice.count({ where: { businessId } });
  const movements: Prisma.StockMovementCreateManyInput[] = [];

  async function job(
    v: (typeof vehicles)[number],
    recipe: Recipe,
    opened: Date,
    status: AutoJobStatus,
    opts: { mechanic?: Person; paid?: 'full' | 'part' | 'none'; method?: string; appointmentId?: string; reviseExtra?: boolean } = {},
  ) {
    seq++;
    const number = `JC-${String(seq).padStart(4, '0')}`;
    const mech = opts.mechanic ?? (v.type === 'CAR' || v.type === 'COMMERCIAL' ? mech1 : mech2);
    const mechName = name(mech, mech === mech1 ? 'Selvam Arumugam' : 'Dinesh Kumar');
    const advName = name(advisor, 'Meena Krishnan');
    const lines = [
      ...recipe.services.map((s) => ({ kind: 'LABOUR', description: s, itemId: null as string | null, quantity: 1, rate: services.get(s) ?? 600 })),
      ...recipe.parts.map(([sku, qty]) => {
        const it = items.get(sku)!;
        return { kind: 'PART', description: it.name, itemId: it.id, quantity: qty, rate: it.sell };
      }),
    ].map((l) => ({ ...l, amount: Math.round(l.quantity * l.rate) }));
    const subtotal = lines.reduce((n, l) => n + l.amount, 0);
    const discount = seq % 5 === 0 ? Math.round(subtotal * 0.05) : 0;
    const taxAmount = Math.round(((subtotal - discount) * TAX) / 100);
    const total = subtotal - discount + taxAmount;
    const rank: AutoJobStatus[] = ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'IN_PROGRESS', 'WAITING_PARTS', 'QUALITY_CHECK', 'READY', 'DELIVERED'];
    const reached = (s: AutoJobStatus) => rank.indexOf(status) >= rank.indexOf(s) && status !== 'REJECTED' && status !== 'CANCELLED';
    const t = (h: number) => new Date(opened.getTime() + h * 3_600_000);
    const workStarted = reached('IN_PROGRESS');
    const qcDone = reached('READY');
    const delivered = status === 'DELIVERED';
    const odometerIn = v.odo - (delivered ? Math.round((Date.now() - opened.getTime()) / DAY) * 35 : 0);

    // Parts come out of stock when work starts.
    if (workStarted)
      for (const l of lines)
        if (l.itemId) {
          const sku = [...items.entries()].find(([, x]) => x.id === l.itemId)![0];
          items.get(sku)!.used += l.quantity;
          movements.push({ businessId, itemId: l.itemId, type: 'OUT', quantity: l.quantity, unitCost: items.get(sku)!.cost, totalCost: Math.round(l.quantity * items.get(sku)!.cost), note: `Used on job card ${number}`, date: t(3), actorUserId: mech.id });
        }

    let invoiceId: string | null = null;
    if (qcDone) {
      invSeq++;
      const paidAmt = opts.paid === 'part' ? Math.round(total * 0.5) : opts.paid === 'none' ? 0 : total;
      const issue = t(26);
      const inv = await prisma.invoice.create({
        data: {
          businessId, number: `INV-${String(invSeq).padStart(4, '0')}`, customerId: v.customerId, issueDate: issue, dueDate: new Date(issue.getTime() + 7 * DAY),
          status: paidAmt >= total ? 'PAID' : paidAmt > 0 ? 'PARTIAL' : 'SENT', category: 'AUTO_SERVICE',
          items: [...lines.map((l) => ({ description: `${l.kind === 'PART' ? 'Part' : 'Labour'}: ${l.description}`, quantity: l.quantity, rate: l.rate })), ...(discount ? [{ description: 'Discount', quantity: 1, rate: -discount }] : [])] as unknown as Prisma.InputJsonValue,
          subtotal: subtotal - discount, taxRate: TAX, taxAmount, total, amountPaid: paidAmt,
          notes: `Job card ${number} · ${v.reg} ${v.label}`,
        },
      });
      if (paidAmt > 0) await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId: v.customerId, amount: paidAmt, date: delivered ? t(28) : issue, method: opts.method ?? ['UPI', 'Card', 'Cash'][seq % 3], createdByUserId: advisor.id } });
      invoiceId = inv.id;
    }

    const jc = await prisma.autoJobCard.create({
      data: {
        businessId, number, customerId: v.customerId, vehicleId: v.id, appointmentId: opts.appointmentId ?? null, status,
        odometerIn, fuelLevel: ['1/4', '1/2', '3/4', 'F'][seq % 4], complaints: recipe.complaint, inspectionNotes: reached('ESTIMATE_SENT') ? recipe.inspection ?? 'Inspected; findings as per estimate.' : null,
        advisorUserId: advisor.id, mechanicUserId: reached('APPROVED') || status === 'INSPECTION' ? mech.id : null, promisedAt: t(status === 'DELIVERED' ? 30 : 8 + (seq % 3) * 24),
        discount, taxRate: TAX, subtotal, taxAmount, total, estimateRevision: reached('ESTIMATE_SENT') ? (opts.reviseExtra ? 2 : 1) : 0,
        approvedAt: reached('APPROVED') ? t(2) : null, approvedBy: reached('APPROVED') ? (seq % 2 ? `${v.cname} (customer portal)` : `${advName} (for the customer)`) : null,
        qc: qcDone ? ({ items: DEFAULT_SETTINGS.qcChecklist.map((label) => ({ label, ok: true })), remarks: 'All checks passed, test drive OK.', passed: true } as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        qcByUserId: qcDone ? qcUser.id : null, qcAt: qcDone ? t(24) : null, completedAt: qcDone ? t(24) : null,
        deliveredAt: delivered ? t(28) : null, deliveredByUserId: delivered ? advisor.id : null, invoiceId, createdByUserId: advisor.id,
        createdAt: opened,
      },
    });
    await prisma.autoJobLine.createMany({ data: lines.map((l, i) => ({ ...l, businessId, jobCardId: jc.id, issuedQty: workStarted && l.itemId ? l.quantity : 0, done: qcDone || (status === 'IN_PROGRESS' && i === 0), createdAt: new Date(opened.getTime() + i * 1000) })) });

    const ev: [number, string, string | null, string | null, string][] = [[0, 'created', 'RECEIVED', 'Vehicle checked in', advName]];
    if (reached('INSPECTION') || status === 'INSPECTION') ev.push([0.5, 'status', 'INSPECTION', 'Inspection started', advName]);
    if (reached('ESTIMATE_SENT') || status === 'REJECTED') ev.push([1, 'estimate_sent', 'ESTIMATE_SENT', 'Estimate sent to the customer for approval', advName]);
    if (status === 'REJECTED') ev.push([5, 'rejected', 'REJECTED', 'Customer will get it done later', `${v.cname} (customer)`]);
    if (reached('APPROVED')) ev.push([2, 'approved', 'APPROVED', 'Estimate approved', advName]);
    if (reached('APPROVED')) ev.push([2.2, 'assigned', null, `Assigned to ${mechName}`, advName]);
    if (workStarted) ev.push([3, 'status', 'IN_PROGRESS', 'Work started', mechName]);
    if (status === 'WAITING_PARTS') ev.push([5, 'status', 'WAITING_PARTS', 'Waiting for parts from the supplier', mechName]);
    if (reached('QUALITY_CHECK') && status !== 'WAITING_PARTS') ev.push([20, 'status', 'QUALITY_CHECK', 'Work finished, sent for quality check', mechName]);
    if (qcDone) ev.push([24, 'qc_passed', 'READY', 'Quality check passed: All checks passed, test drive OK.', name(qcUser, 'Prakash Raj')]);
    if (invoiceId) ev.push([26, 'invoiced', null, 'Invoice raised', advName]);
    if (delivered) ev.push([28, 'delivered', 'DELIVERED', 'Vehicle handed over to the customer', advName]);
    await prisma.autoJobEvent.createMany({ data: ev.map(([h, action, s, note, actorName]) => ({ businessId, jobCardId: jc.id, action, status: s, note, actorName, createdAt: t(h) })) });

    if (delivered) await prisma.autoVehicle.update({ where: { id: v.id }, data: { lastServiceAt: t(28), nextServiceDate: new Date(t(28).getTime() + 180 * DAY) } });
    return jc;
  }

  const recipeFor = (v: (typeof vehicles)[number], k: number) => (v.type === 'CAR' || v.type === 'COMMERCIAL' ? CAR_RECIPES[k % CAR_RECIPES.length] : BIKE_RECIPES[k % BIKE_RECIPES.length]);

  // History: ~5 months of delivered work.
  let k = 0;
  for (let back = 150; back >= 4; back -= 6) {
    const v = vehicles[(k * 7) % vehicles.length];
    await job(v, recipeFor(v, k), at(-back, 9 + (k % 4), 30), 'DELIVERED');
    k++;
  }
  // One rejected and one cancelled for realism.
  await job(vehicles[7], CAR_RECIPES[6], at(-20, 11), 'REJECTED');

  // Live jobs across the board.
  const live: [number, AutoJobStatus, number, Partial<{ paid: 'full' | 'part' | 'none'; reviseExtra: boolean }>][] = [
    [0, 'ESTIMATE_SENT', 1, {}], // Arjun's Swift: waiting for approval on the portal
    [2, 'IN_PROGRESS', 0, {}],
    [3, 'RECEIVED', 3, {}],
    [5, 'INSPECTION', 2, {}],
    [6, 'APPROVED', 2, {}],
    [15, 'ESTIMATE_SENT', 2, {}],
    [8, 'WAITING_PARTS', 1, {}],
    [10, 'IN_PROGRESS', 1, {}],
    [12, 'QUALITY_CHECK', 0, {}],
    [14, 'READY', 2, { paid: 'part' }],
    [16, 'READY', 0, { paid: 'none' }],
  ];
  const liveIds: string[] = [];
  for (const [i, [vi, status, rk, o]] of live.entries()) {
    const v = vehicles[vi % vehicles.length];
    const jc = await job(v, recipeFor(v, rk), at(i < 3 ? 0 : -1, 9 + (i % 5), 15), status, o);
    liveIds.push(jc.id);
  }

  // Stock: opening receipt, then what the jobs used, ending at today's levels.
  const firstDay = at(-160, 10);
  for (const it of items.values()) {
    const opening = Math.max(0, it.target + it.used);
    if (opening > 0) movements.unshift({ businessId, itemId: it.id, type: 'IN', quantity: opening, unitCost: it.cost, totalCost: Math.round(opening * it.cost), supplier: 'Sri Murugan Auto Spares', note: 'Opening stock', date: firstDay, actorUserId: partsUser.id });
    await prisma.inventoryItem.update({ where: { id: it.id }, data: { quantity: { increment: Math.max(0, it.target) } } });
  }
  await prisma.stockMovement.createMany({ data: movements });

  // ── Bookings: today, coming days, a few past ones ─────────────────────────
  const bookings: [number, number, number, number, string, string][] = [
    // [dayOffset, hour, minute, vehicleIdx, service, status]
    [0, 9, 0, 3, 'Bike general service', 'CHECKED_IN'],
    [0, 10, 0, 4, 'Oil & filter change', 'CONFIRMED'],
    [0, 11, 0, 7, 'General service', 'CONFIRMED'],
    [0, 12, 0, 9, 'Brake service', 'BOOKED'],
    [0, 15, 0, 11, 'AC service', 'BOOKED'],
    [0, 17, 0, 13, 'Battery replacement', 'BOOKED'],
    [1, 9, 0, 15, 'General service', 'CONFIRMED'],
    [1, 10, 0, 16, 'Bike general service', 'BOOKED'],
    [1, 14, 0, 3, 'Wash & detailing', 'BOOKED'],
    [2, 11, 0, 5, 'Tyre replacement / alignment', 'BOOKED'],
    [3, 10, 0, 18 % vehicles.length, 'Diagnostics / inspection', 'BOOKED'],
    [4, 16, 0, 12, 'Suspension repair', 'BOOKED'],
    [-1, 10, 0, 10, 'General service', 'NO_SHOW'],
    [-2, 12, 0, 6, 'Brake service', 'CANCELLED'],
  ];
  for (const [n, h, m, vi, service, status] of bookings) {
    const v = vehicles[vi % vehicles.length];
    // Book only future times as open (past open ones become no-shows).
    const when = at(n, h, m);
    const st = (status === 'BOOKED' || status === 'CONFIRMED') && when.getTime() < Date.now() - 2 * 3_600_000 ? 'NO_SHOW' : status;
    const appt = await prisma.autoAppointment.create({ data: { businessId, customerId: v.customerId, vehicleId: v.id, scheduledAt: when, service, status: st, source: n % 2 ? 'PORTAL' : 'STAFF', advisorUserId: advisor.id, notes: vi === 4 ? 'Customer will wait at the lounge.' : null } });
    if (st === 'CHECKED_IN') {
      const open = await prisma.autoJobCard.findFirst({ where: { businessId, vehicleId: v.id, status: { notIn: ['DELIVERED', 'CANCELLED', 'REJECTED'] } }, select: { id: true } });
      if (open) await prisma.autoJobCard.update({ where: { id: open.id }, data: { appointmentId: appt.id } });
    }
  }
  void ownerUserId;
  void liveIds;
  void mechanics;
  void manager;
  return { customers: CUSTOMERS.length, vehicles: vehicles.length, jobCards: seq, parts: PARTS.length };
}
