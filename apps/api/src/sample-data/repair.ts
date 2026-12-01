import { Prisma } from '@prisma/client';
import { REPAIR_CATALOG } from '../repair/repair-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

export const REPAIR_DEMO_NAME = 'FixRight Repair Services';
export const REPAIR_DEMO_BRANCH = 'FixRight Chennai Service Centre';

const DAY = 86_400_000;

/** Items, faults and parts that make the same six operations fit each repair trade. */
interface Flavor { category: string; items: [string, string, string][]; issues: string[]; parts: [string, string, number][]; amc: string }
const FLAVOR: Record<string, Flavor> = {
  'appliance-repair': {
    category: 'Home appliance',
    items: [['Washing machine', 'Sample-LG', 'FrontLoad 7kg'], ['Refrigerator', 'Demo-Samsung', 'DoubleDoor 340L'], ['Air conditioner', 'Example-Voltas', 'Split 1.5T'], ['Microwave oven', 'Fiction-IFB', 'Convection 25L'], ['Water purifier', 'Sample-Kent', 'RO Grand'], ['Dishwasher', 'Demo-Bosch', 'Series 4']],
    issues: ['Not spinning, loud noise during wash', 'Not cooling, compressor clicking', 'Water leaking from indoor unit', 'Not heating, display error E-05', 'Low water flow, bad taste', 'Not draining, error code'],
    parts: [['Drain pump motor', 'Washing machine', 1_450], ['Compressor relay', 'Refrigerator', 380], ['AC capacitor 35µF', 'Air conditioner', 420], ['Magnetron', 'Microwave oven', 2_900], ['RO membrane', 'Water purifier', 1_650], ['Door gasket', 'Refrigerator', 1_100], ['Inlet valve', 'Washing machine', 650], ['PCB control board', 'Air conditioner', 4_800]],
    amc: 'Air conditioner AMC (3 services/year)',
  },
  'computer-repair': {
    category: 'Computer / IT',
    items: [['Laptop', 'Sample-Dell', 'Inspiron 15'], ['Desktop PC', 'Demo-HP', 'ProDesk 400'], ['MacBook', 'Example-Apple', 'Air 13"'], ['Printer', 'Fiction-Canon', 'PIXMA G3000'], ['Gaming laptop', 'Sample-ASUS', 'TUF F15'], ['Monitor', 'Demo-LG', '24" IPS']],
    issues: ['No display, fan spins', 'Slow boot, disk at 100%', 'Liquid spill on keyboard', 'Paper jam and streaky prints', 'Overheating and shutdowns', 'Flickering screen'],
    parts: [['SSD 512GB NVMe', 'Laptops / desktops', 3_200], ['DDR4 RAM 8GB', 'Laptops / desktops', 1_900], ['Laptop keyboard', 'Dell Inspiron', 1_400], ['Laptop battery', 'HP / Dell', 2_600], ['Thermal paste', 'All CPUs', 250], ['65W charger', 'Universal laptop', 1_100], ['LCD panel 15.6"', 'Laptops', 4_500], ['Printhead', 'Canon PIXMA', 2_200]],
    amc: 'Office IT AMC (20 systems)',
  },
  'furniture-repair-upholstery': {
    category: 'Furniture',
    items: [['3-seater sofa', 'Sample-Urban Ladder', 'Fabric sofa'], ['Dining chair set', 'Demo-Nilkamal', 'Teak x6'], ['Office chair', 'Example-Featherlite', 'Ergo mesh'], ['Recliner', 'Fiction-Durian', 'Leather single'], ['Wardrobe', 'Sample-Godrej', '3-door'], ['Bed with storage', 'Demo-Wakefit', 'Queen']],
    issues: ['Torn fabric and sagging cushions', 'Loose joints, wobbly legs', 'Broken gas lift, seat sinks', 'Recliner mechanism stuck', 'Hinge broken, door misaligned', 'Hydraulic lift not working'],
    parts: [['Upholstery fabric (m)', 'Sofas / chairs', 450], ['HR foam 40-density sheet', 'Cushions', 1_800], ['Gas lift cylinder', 'Office chairs', 950], ['Recliner mechanism', 'Recliners', 3_600], ['Soft-close hinge', 'Wardrobes', 180], ['Bed hydraulic piston', 'Storage beds', 1_250], ['Wood polish (L)', 'All wood', 600], ['Webbing belt roll', 'Sofas', 700]],
    amc: 'Hotel furniture care contract',
  },
  'machinery-and-equipment-repair': {
    category: 'Machinery',
    items: [['CNC lathe', 'Sample-Ace', 'LT-20'], ['Diesel generator', 'Demo-Kirloskar', '62.5 kVA'], ['Air compressor', 'Example-Elgi', 'Screw 15HP'], ['Hydraulic press', 'Fiction-HMT', '100T'], ['Forklift', 'Sample-Godrej', 'Electric 2T'], ['Industrial pump', 'Demo-Kirloskar', 'Centrifugal 10HP']],
    issues: ['Spindle vibration and poor finish', 'Not starting, battery and starter issue', 'Pressure drop and overheating', 'Oil leak at cylinder seal', 'Mast hydraulics slow', 'Seal leakage and low discharge'],
    parts: [['Spindle bearing set', 'CNC lathe', 8_500], ['Starter motor', 'Diesel generator', 12_000], ['Air filter element', 'Air compressor', 1_900], ['Hydraulic seal kit', 'Hydraulic press', 3_400], ['Forklift battery cell', 'Forklift', 6_800], ['Mechanical seal', 'Industrial pump', 2_700], ['V-belt B-52', 'General', 450], ['Hydraulic oil 68 (20L)', 'General', 3_900]],
    amc: 'Factory preventive maintenance AMC',
  },
  other: {
    category: 'General repair',
    items: [['Bicycle', 'Sample-Hero', 'Sprint 26"'], ['Wristwatch', 'Demo-Titan', 'Analog'], ['Mobile phone', 'Example-Redmi', 'Note 12'], ['Sewing machine', 'Fiction-Usha', 'Janome'], ['Speaker system', 'Sample-JBL', 'PartyBox'], ['Electric fan', 'Demo-Crompton', 'Ceiling 1200mm']],
    issues: ['Gear slipping, brake worn', 'Stopped, battery and crown issue', 'Cracked screen, charging port loose', 'Skipping stitches', 'Distorted sound, no Bluetooth', 'Slow speed, humming noise'],
    parts: [['Brake pads', 'Bicycles', 220], ['Watch battery', 'Watches', 150], ['Charging port', 'Phones', 450], ['Bobbin case', 'Sewing machines', 380], ['Bluetooth module', 'Speakers', 900], ['Fan capacitor 2.5µF', 'Fans', 120], ['Display assembly', 'Phones', 3_500], ['Drive belt', 'Sewing machines', 260]],
    amc: 'Annual service plan',
  },
};
const CUSTOMERS = [
  ['Arun Demo', 'Anna Nagar'], ['Bhuvana Sample', 'T. Nagar'], ['Chitra Fiction', 'Velachery'], ['Dev Example', 'Adyar'], ['Esther Placeholder', 'Mylapore'],
  ['Feroz Demo', 'Porur'], ['Geetha Sample', 'Tambaram'], ['Hari Fiction', 'OMR, Thoraipakkam'], ['Ilango Example', 'Guindy'], ['Jaya Placeholder', 'Ambattur'],
  ['Karthik Demo', 'Nungambakkam'], ['Lavanya Sample', 'Kodambakkam'], ['Sample Tech Park Pvt Ltd', 'Perungudi'], ['Demo Residency Hotel', 'Egmore'],
] as const;
const TECHS = ['Ravi Demo', 'Suresh Sample', 'Manoj Fiction', 'Priya Example'];

type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`;
const keys = REPAIR_CATALOG.map((m) => m.key);

/** Delete only explicitly marked demo records in the Repair operation modules. */
export async function resetRepairDemoRecords(tx: Tx, businessId: string): Promise<number> {
  return (await tx.csRecord.deleteMany({ where: { businessId, moduleKey: { in: keys }, title: { startsWith: '[DEMO]' } } })).count;
}

/** Additive idempotent sample set for the dedicated Repair demo business. */
export async function fillRepairSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }, forceDemo = false): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;
  const fl = FLAVOR[p.industryKey.split('.').slice(1).join('.')] ?? FLAVOR.other;
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });
  const itemOf = (i: number) => fl.items[i % fl.items.length];
  const itemName = (i: number) => { const [kind, brand, model] = itemOf(i); return `${brand} ${model} ${kind.toLowerCase()}`; };

  // Customers and their registered equipment.
  CUSTOMERS.forEach(([name, area], i) => {
    add('rp-customers-equipment', `${code('CUS', i + 1)} · ${name}`, 'ACTIVE', { record_type: 'Customer', customer_code: code('CUS', i + 1), customer_name: name, phone: `+91 55550 ${String(i + 1).padStart(5, '0')}`, email: `repair.customer${String(i + 1).padStart(3, '0')}@example.invalid`, address: `${area}, Chennai`, item_category: fl.category, notes: '[DEMO] Fictional customer for the FixRight sample workspace.' });
    const [kind, brand, model] = itemOf(i);
    add('rp-customers-equipment', `${code('EQP', i + 1)} · ${brand} ${model}`, 'ACTIVE', { record_type: 'Equipment', customer_code: code('CUS', i + 1), customer_name: name, item_category: kind, brand, model, serial_number: `SN-SAMPLE-${String(1000 + i * 37)}`, purchase_date: date(-400 - i * 45), warranty_until: date(-35 + i * 40) });
  });

  // Job cards spread across the repair pipeline; a few are past their promised date.
  const stages = ['RECEIVED', 'DIAGNOSING', 'AWAITING_APPROVAL', 'AWAITING_PARTS', 'IN_REPAIR', 'IN_REPAIR', 'READY_FOR_DELIVERY', 'DELIVERED', 'DELIVERED', 'DELIVERED'];
  const jobs: { id: string; customer: string; item: string; status: string; estimate: number }[] = [];
  for (let i = 0; i < 22; i++) {
    const [name] = CUSTOMERS[i % CUSTOMERS.length];
    const status = i === 21 ? 'CANCELLED' : stages[i % stages.length];
    const received = i === 0 || i === 10 ? 0 : -(1 + ((i * 3) % 18));
    const promised = status === 'DELIVERED' ? received + 3 : [-2, 1, 2, 4, -1, 3, 0][i % 7];
    const estimate = Math.round(fl.parts[i % fl.parts.length][2] * 1.6 + 400 + (i % 5) * 250);
    const id = code('JOB', i + 1);
    jobs.push({ id, customer: name, item: itemName(i), status, estimate });
    add('rp-job-cards', `${id} · ${itemOf(i)[0]} · ${name}`, status, { job_code: id, customer_code: code('CUS', (i % CUSTOMERS.length) + 1), customer_name: name, item: itemName(i), serial_number: `SN-SAMPLE-${String(1000 + (i % CUSTOMERS.length) * 37)}`, issue_reported: fl.issues[i % fl.issues.length], service_type: ['Walk-in', 'Pickup & drop', 'On-site visit', 'Walk-in', 'Warranty repair', 'AMC visit'][i % 6], priority: ['Normal', 'High', 'Normal', 'Urgent', 'Low'][i % 5], technician: TECHS[i % TECHS.length], received_date: date(received), promised_date: date(promised), diagnosis: status === 'RECEIVED' ? undefined : `[DEMO] Inspected; ${fl.parts[i % fl.parts.length][0].toLowerCase()} needs replacement.`, estimate }, promised);
  }

  // Estimates for jobs awaiting approval, invoices for completed work across six months.
  let bill = 0;
  jobs.filter((j) => j.status === 'AWAITING_APPROVAL' || j.status === 'DIAGNOSING').forEach((j) => {
    bill++;
    add('rp-estimates-billing', `${code('EST', bill)} · ${j.customer}`, j.status === 'AWAITING_APPROVAL' ? 'SENT' : 'DRAFT', { doc_type: 'Estimate', doc_number: code('EST', bill), job_code: j.id, customer_name: j.customer, labour_charge: 500, parts_charge: j.estimate - 500, tax: Math.round(j.estimate * 0.18), total: Math.round(j.estimate * 1.18), issue_date: date(-1), due_date: date(6), notes: `[DEMO] Estimate for ${j.item}.` }, 6);
  });
  for (let i = 0; i < 26; i++) {
    const [name] = CUSTOMERS[(i * 5) % CUSTOMERS.length];
    const issued = -Math.floor(Math.max(i - 1, 0) * 6.5);
    const sub = Math.round(fl.parts[i % fl.parts.length][2] * 1.5 + 600 + (i % 7) * 300);
    const total = Math.round(sub * 1.18);
    const status = i < 3 ? ['PAID', 'SENT', 'PARTIALLY_PAID'][i] : i === 5 ? 'SENT' : 'PAID';
    const paid = status === 'PAID' ? total : status === 'PARTIALLY_PAID' ? Math.round(total / 2) : 0;
    add('rp-estimates-billing', `${code('INV', i + 1)} · ${name}`, status, { doc_type: 'Invoice', doc_number: code('INV', i + 1), job_code: code('JOB', (i % 22) + 1), customer_name: name, labour_charge: 600 + (i % 7) * 300, parts_charge: sub - 600 - (i % 7) * 300, tax: total - sub, total, amount_paid: paid, payment_mode: ['UPI', 'Cash', 'Card', 'UPI', 'Bank transfer'][i % 5], issue_date: date(issued), due_date: date(issued + 7), notes: '[DEMO] Fictional repair invoice.' }, issued + 7);
  }

  // Spare parts, some at or below reorder level.
  fl.parts.forEach(([part, fits, cost], i) => {
    const reorder = 4 + (i % 3) * 2;
    const qty = [12, 3, 0, 25, 5, 18, 2, 9][i];
    add('rp-spare-parts', `${code('PRT', i + 1)} · ${part}`, qty === 0 ? 'OUT_OF_STOCK' : qty <= reorder ? 'LOW_STOCK' : 'IN_STOCK', { part_code: code('PRT', i + 1), part_name: part, category: fl.category, compatible_with: fits, quantity: qty, reorder_level: reorder, unit_cost: cost, selling_price: Math.round(cost * 1.35), supplier: ['Sample Spares Co', 'Demo Parts Hub', 'Example Distributors'][i % 3], location: `Rack ${String.fromCharCode(65 + (i % 4))}-${1 + (i % 5)}` });
  });

  // Technician visits this week, plus a few completed.
  for (let i = 0; i < 12; i++) {
    const [name, area] = CUSTOMERS[(i * 3) % CUSTOMERS.length];
    const offset = [-3, -1, 0, 0, 1, 1, 2, 3, 4, 5, 6, 9][i];
    add('rp-schedule-visits', `${code('VIS', i + 1)} · ${['On-site repair', 'Pickup', 'Delivery', 'Installation', 'Preventive maintenance', 'Inspection'][i % 6]} · ${name}`, offset < 0 ? 'COMPLETED' : ['SCHEDULED', 'CONFIRMED', 'RESCHEDULED'][i % 3], { visit_type: ['On-site repair', 'Pickup', 'Delivery', 'Installation', 'Preventive maintenance', 'Inspection'][i % 6], visit_code: code('VIS', i + 1), job_code: code('JOB', (i % 22) + 1), customer_name: name, technician: TECHS[i % TECHS.length], visit_date: date(offset), visit_time: ['09:30 - 11:00', '11:30 - 13:00', '14:00 - 15:30', '16:00 - 17:30'][i % 4], address: `${area}, Chennai`, notes: '[DEMO] Call the customer 30 minutes before arrival.' }, offset);
  }

  // Warranties and AMC contracts, some expiring soon.
  for (let i = 0; i < 9; i++) {
    const [name] = CUSTOMERS[(i * 2) % CUSTOMERS.length];
    const end = [12, 25, 70, 150, 210, -10, 300, 18, 120][i];
    const type = i % 3 === 0 ? 'AMC' : ['Repair warranty', 'Extended warranty', 'Service contract'][i % 3];
    add('rp-warranty-amc', `${code('AMC', i + 1)} · ${type === 'AMC' ? fl.amc : type} · ${name}`, end < 0 ? 'EXPIRED' : end <= 30 ? 'EXPIRING_SOON' : 'ACTIVE', { contract_type: type, contract_code: code('AMC', i + 1), customer_name: name, item: itemName(i), start_date: date(end - 365), end_date: date(end), visits_included: type === 'AMC' ? 4 : 2, visits_used: i % 4, contract_value: type === 'AMC' ? 18_000 + i * 2_500 : 1_500 + i * 300, terms: '[DEMO] Labour covered; parts billed at actuals unless stated.' }, end);
  }

  const opByKey = new Map(ops.map((op) => [op.key, op]));
  for (const [key, items] of Object.entries(rows)) {
    const op = opByKey.get(key);
    if (!op?.schema || (!forceDemo && await tx.csRecord.count({ where: { businessId: p.businessId, moduleKey: key } }))) continue;
    const current = await tx.csRecord.aggregate({ where: { businessId: p.businessId, moduleKey: key }, _max: { number: true } });
    const schema = op.schema as RecordSchema;
    for (const [i, item] of items.entries()) {
      const data: Record<string, unknown> = Object.fromEntries(Object.entries(item.data).filter(([field, value]) => value !== undefined && schema.fields.some((f) => f.key === field)));
      const clean = validateData(schema, data), title = item.title.slice(0, 160);
      const status = schema.statuses.some((s) => s.key === item.status) ? item.status : schema.statuses[0].key;
      const record = await tx.csRecord.create({ data: { businessId: p.businessId, moduleKey: key, number: (current._max.number ?? 0) + i + 1, title, status, ownerUserId: p.ownerUserId, createdById: p.ownerUserId, updatedById: p.ownerUserId, dueDate: schema.dueLabel && item.due !== undefined ? new Date(Date.now() + item.due * DAY) : null, data: clean as Prisma.InputJsonValue, searchText: searchTextFor(schema, title, clean) } });
      await tx.csRecordEvent.create({ data: { businessId: p.businessId, recordId: record.id, kind: 'CREATED', content: `${op.label} demo record created`, actorUserId: p.ownerUserId } });
    }
  }
}
