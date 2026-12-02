/**
 * Fictional, interlinked Telecommunications sample records. Idempotent: an
 * operation is only filled while it has no records, so re-running never
 * duplicates rows and records the customer deleted are not brought back.
 */
import { Prisma } from '@prisma/client';
import { TELECOM_CATALOG } from '../telecom/telecom-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
type Product = { code: string; type: string; name: string; price: number; cycle: string; allowance?: string; validity?: number };
const pad = (n: number) => String(n).padStart(3, '0');
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const keys = TELECOM_CATALOG.map((m) => m.key);

const MOBILE: Product[] = [
  { code: 'PLN-001', type: 'Mobile plan', name: 'Prepaid Smart 199', price: 199, cycle: '28 days', allowance: '1.5 GB/day, unlimited calls', validity: 28 },
  { code: 'PLN-002', type: 'Mobile plan', name: 'Prepaid Plus 299', price: 299, cycle: '28 days', allowance: '2 GB/day, unlimited calls', validity: 28 },
  { code: 'PLN-003', type: 'Mobile plan', name: 'Prepaid Max 719', price: 719, cycle: '84 days', allowance: '2 GB/day, unlimited calls', validity: 84 },
  { code: 'PLN-004', type: 'Mobile plan', name: 'Postpaid Essential 399', price: 399, cycle: 'Monthly', allowance: '75 GB, unlimited calls' },
  { code: 'PLN-005', type: 'Mobile plan', name: 'Postpaid Family 799', price: 799, cycle: 'Monthly', allowance: '150 GB shared, 3 add-on SIMs' },
  { code: 'ADD-001', type: 'Data add-on', name: '10 GB Data Booster', price: 98, cycle: 'One-time', allowance: '10 GB', validity: 28 },
  { code: 'ADD-002', type: 'Data add-on', name: 'International Roaming Pack', price: 1499, cycle: 'One-time', allowance: '5 GB + 100 min abroad', validity: 10 },
  { code: 'DEV-001', type: 'Device', name: 'Nova X5 5G Smartphone', price: 18999, cycle: 'One-time' },
  { code: 'DEV-002', type: 'Device', name: 'Nova Lite 4G Smartphone', price: 8499, cycle: 'One-time' },
  { code: 'DEV-003', type: 'Device', name: 'PocketFi 4G Hotspot', price: 2299, cycle: 'One-time' },
  { code: 'ACC-001', type: 'Accessory', name: '25W Fast Charger', price: 899, cycle: 'One-time' },
  { code: 'SVC-001', type: 'Service', name: 'SIM Replacement', price: 50, cycle: 'One-time' },
  { code: 'SVC-002', type: 'Service', name: 'Number Port-In', price: 0, cycle: 'One-time' },
  { code: 'SVC-003', type: 'Service', name: 'eSIM Activation', price: 0, cycle: 'One-time' },
];
const FIXED: Product[] = [
  { code: 'PLN-101', type: 'Broadband plan', name: 'Home Fibre 100 Mbps', price: 699, cycle: 'Monthly', allowance: '100 Mbps, 3.3 TB FUP' },
  { code: 'PLN-102', type: 'Broadband plan', name: 'Home Fibre 300 Mbps', price: 999, cycle: 'Monthly', allowance: '300 Mbps, unlimited' },
  { code: 'PLN-103', type: 'Broadband plan', name: 'Business Fibre 1 Gbps', price: 3999, cycle: 'Monthly', allowance: '1 Gbps, static IP' },
  { code: 'ENT-101', type: 'Enterprise service', name: 'Dedicated Leased Line 50 Mbps', price: 14500, cycle: 'Monthly', allowance: '50 Mbps symmetric' },
  { code: 'ENT-102', type: 'Enterprise service', name: 'Cloud VoIP — 10 Lines', price: 2500, cycle: 'Monthly', allowance: '10 extensions' },
  { code: 'ENT-103', type: 'Enterprise service', name: 'IoT SIM Pack (25 SIMs)', price: 3750, cycle: 'Monthly', allowance: '500 MB per SIM' },
  { code: 'ADD-101', type: 'Data add-on', name: 'Static IP Add-on', price: 200, cycle: 'Monthly' },
  { code: 'DEV-101', type: 'Device', name: 'AirLink Wi-Fi 6 Router', price: 3499, cycle: 'One-time' },
  { code: 'DEV-102', type: 'Device', name: 'MeshHome Wi-Fi Kit (3 nodes)', price: 8999, cycle: 'One-time' },
  { code: 'DEV-103', type: 'Device', name: 'GPON ONT Terminal', price: 1800, cycle: 'One-time' },
  { code: 'SVC-101', type: 'Service', name: 'Standard Fibre Installation', price: 500, cycle: 'One-time' },
  { code: 'SVC-102', type: 'Service', name: 'Site Survey', price: 0, cycle: 'One-time' },
  { code: 'SVC-103', type: 'Service', name: 'Annual Maintenance Plan', price: 2400, cycle: 'Annual' },
];
const PRODUCTS: Record<string, Product[]> = {
  'mobile-telecommunications': MOBILE,
  'telecommunications-products-services': FIXED,
  other: [...MOBILE.slice(0, 2), MOBILE[3], MOBILE[5], MOBILE[7], MOBILE[11], ...FIXED.slice(0, 2), FIXED[4], FIXED[7], FIXED[9], FIXED[10]],
};

const PEOPLE = ['Arjun Raman', 'Priya Venkatesh', 'Karthik Subramanian', 'Divya Krishnan', 'Rahul Menon', 'Sneha Iyer', 'Vignesh Kumar', 'Lakshmi Narayanan', 'Mohammed Irfan', 'Anitha Joseph', 'Suresh Babu', 'Kavya Reddy', 'Pradeep Selvam', 'Meena Sundaram', 'Ashwin Prakash', 'Revathi Gopal', 'Naveen Chandran', 'Fathima Begum', 'Gokul Raj', 'Harini Balaji'];
const COMPANIES = [['Sunrise Textiles Pvt Ltd', 'Ramesh Natarajan'], ['Bluewave Logistics', 'Shalini Mohan'], ['Greenleaf Clinic', 'Dr. Aravind Rao'], ['Metro Café Chain', 'Joseph Antony']];
const CITIES = ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli', 'Salem'];
const STAFF = [
  ['EMP-001', 'Deepa Rajan', 'Operations Manager', 'Available'],
  ['EMP-002', 'Senthil Murugan', 'Field Technician', 'On field visit'],
  ['EMP-003', 'Rajesh Kannan', 'Field Technician', 'Available'],
  ['EMP-004', 'Nisha Thomas', 'Customer Support Executive', 'Available'],
  ['EMP-005', 'Balaji Shankar', 'Customer Support Executive', 'Off shift'],
  ['EMP-006', 'Ayesha Khan', 'Sales Executive', 'Available'],
  ['EMP-007', 'Manoj Pillai', 'Network Engineer', 'On field visit'],
  ['EMP-008', 'Yamini Srinivasan', 'Store Executive', 'Available'],
  ['EMP-009', 'Dinesh Kumar', 'Inventory Coordinator', 'Available'],
  ['EMP-010', 'Swathi Ganesan', 'Activation Specialist', 'On leave'],
] as const;
const technicians = STAFF.filter((s) => /Technician|Engineer|Activation/.test(s[2]));
const supportStaff = STAFF.filter((s) => /Support|Network/.test(s[2]));

/** Fill each empty Telecommunications operation of this business with sample records. */
export async function fillTelecomSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;

  const sub = p.industryKey.split('.').slice(1).join('.');
  const mobile = sub !== 'telecommunications-products-services';
  const fixed = sub !== 'mobile-telecommunications';
  const catalog = PRODUCTS[sub] ?? PRODUCTS.other;
  const plans = catalog.filter((x) => x.type === 'Mobile plan' || x.type === 'Broadband plan' || x.type === 'Enterprise service');
  const devices = catalog.filter((x) => x.type === 'Device' || x.type === 'Accessory');
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title, status, data, due });

  // Products & services
  catalog.forEach((x, i) => add('tc-products', `${x.code} · ${x.name}`, i === catalog.length - 1 && catalog.length > 8 ? 'DRAFT' : 'ACTIVE', { product_type: x.type, product_code: x.code, product_name: x.name, price: x.price, billing_cycle: x.cycle, allowance: x.allowance, validity_days: x.validity, description: `${x.name} offered to ${x.type === 'Enterprise service' ? 'business' : 'retail'} customers.` }));

  // SIM cards (one per mobile subscriber, plus spare stock)
  const sims = Array.from({ length: fixed ? (mobile ? 16 : 8) : 26 }, (_, i) => ({ code: `SIM-${pad(i + 1)}`, iccid: `8991 0000 2026 ${String(4100 + i).padStart(6, '0')}` }));

  // Customers & subscribers
  let simIdx = 0;
  const customers = [
    ...PEOPLE.map((name, i) => ({ code: `CUS-${pad(i + 1)}`, name, type: 'Individual', contact: name })),
    ...COMPANIES.map(([name, contact], i) => ({ code: `CUS-${pad(PEOPLE.length + i + 1)}`, name, type: 'Business', contact })),
  ].map((c, i) => {
    const individual = c.type === 'Individual';
    const plan = individual ? plans.filter((x) => x.type !== 'Enterprise service')[i % Math.max(1, plans.filter((x) => x.type !== 'Enterprise service').length)] : plans.find((x) => x.type === 'Enterprise service') ?? plans[0];
    const onMobile = plan?.type === 'Mobile plan';
    const sim = onMobile ? sims[simIdx++] : undefined;
    const connection = plan?.type === 'Enterprise service' ? 'Enterprise' : plan?.type === 'Broadband plan' ? 'Broadband' : plan?.name.startsWith('Postpaid') ? 'Postpaid' : 'Prepaid';
    return { ...c, plan, sim, connection, number: onMobile ? `+91 98400 ${String(11200 + i * 37).padStart(5, '0')}` : `FTTH-${String(52000 + i * 11)}`, city: CITIES[i % CITIES.length], status: ['ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE', 'ACTIVE', 'PENDING', 'ACTIVE', 'SUSPENDED', 'ACTIVE', 'INACTIVE'][i % 10] };
  });
  customers.forEach((c, i) => add('tc-customers', `${c.code} · ${c.name}`, c.status, { customer_type: c.type, customer_code: c.code, full_name: c.name, contact_person: c.contact, email: `${c.contact.toLowerCase().replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '')}@example.invalid`, phone: `+91 55530 ${String(i + 1).padStart(5, '0')}`, mobile_number: c.number, connection_type: c.connection, plan_code: c.plan?.code, plan_name: c.plan?.name, sim_number: c.sim?.iccid, city: c.city, address: `${12 + i}, ${['Anna Salai', 'Gandhi Road', 'Lake View Street', 'Market Road', 'Station Road'][i % 5]}, ${c.city}`, join_date: date(-400 + i * 15), notes: c.status === 'SUSPENDED' ? 'Service suspended at customer request while travelling.' : undefined }));

  // Orders & service requests
  const mobileReq = ['New connection', 'Plan change', 'SIM replacement', 'Device purchase', 'Number port-in'];
  const fixedReq = ['New connection', 'Upgrade', 'Device purchase', 'Plan change', 'Disconnection'];
  const orders = Array.from({ length: 20 }, (_, i) => {
    const c = customers[(i * 3) % customers.length];
    const type = (c.plan?.type === 'Mobile plan' ? mobileReq : fixedReq)[i % 5];
    const product = type === 'Device purchase' ? devices[i % Math.max(1, devices.length)] ?? catalog[0] : type === 'SIM replacement' ? catalog.find((x) => x.name === 'SIM Replacement') ?? c.plan! : type === 'Number port-in' ? catalog.find((x) => x.name === 'Number Port-In') ?? c.plan! : c.plan ?? catalog[0];
    const status = ['COMPLETED', 'PENDING', 'IN_PROGRESS', 'COMPLETED', 'PENDING', 'COMPLETED', 'IN_PROGRESS', 'CANCELLED', 'COMPLETED', 'PENDING'][i % 10];
    return { code: `ORD-${pad(i + 1)}`, c, type, product, status, offset: -30 + i * 2 };
  });
  orders.forEach((o, i) => { const due = ['PENDING', 'IN_PROGRESS'].includes(o.status) ? 1 + (i % 5) : o.offset + 3; add('tc-orders', `${o.code} · ${o.type} · ${o.c.name}`, o.status, { request_type: o.type, order_code: o.code, customer_code: o.c.code, customer_name: o.c.name, product_code: o.product.code, product_name: o.product.name, quantity: o.type === 'Device purchase' ? 1 + (i % 2) : 1, channel: ['Retail store', 'Online', 'Call centre', 'Field sales', 'Partner'][i % 5], order_date: date(o.offset), required_by: date(due), notes: `Raised by ${STAFF[5][1]} for ${o.c.code}.` }, due); });

  // Activation & installation jobs (one per order that needs on-boarding work)
  const jobs = orders.filter((o) => ['New connection', 'SIM replacement', 'Number port-in', 'Upgrade', 'Device purchase'].includes(o.type) && o.status !== 'CANCELLED').slice(0, 14);
  jobs.forEach((o, i) => {
    const tech = technicians[i % technicians.length];
    const onMobile = o.c.plan?.type === 'Mobile plan';
    const jobType = o.type === 'Number port-in' ? 'Number port' : o.type === 'Device purchase' ? (onMobile ? 'Device setup' : 'Router setup') : onMobile ? (i % 4 === 3 ? 'eSIM activation' : 'SIM activation') : o.c.connection === 'Enterprise' ? 'Enterprise link' : 'Broadband installation';
    const status = o.status === 'COMPLETED' ? 'COMPLETED' : ['PENDING', 'SCHEDULED', 'IN_PROGRESS'][i % 3];
    const offset = status === 'COMPLETED' ? o.offset + 1 : [0, 1, 2, 0, 3][i % 5];
    add('tc-activations', `JOB-${pad(i + 1)} · ${jobType} · ${o.c.name}`, status, { job_type: jobType, job_code: `JOB-${pad(i + 1)}`, order_code: o.code, customer_code: o.c.code, customer_name: o.c.name, mobile_number: o.c.number, sim_number: onMobile ? o.c.sim?.iccid : undefined, device_serial: onMobile ? undefined : `ONT-${String(770100 + i)}`, site_address: onMobile ? undefined : `${12 + customers.indexOf(o.c)}, ${o.c.city}`, scheduled_date: date(offset), technician_id: tech[0], technician: tech[1], completion_notes: status === 'COMPLETED' ? 'Service live; customer confirmed connectivity.' : undefined }, offset);
  });

  // Support tickets
  const issues = mobile && !fixed ? ['Network issue', 'SIM issue', 'Billing query', 'Device fault', 'Complaint', 'Service request'] : fixed && !mobile ? ['Slow internet', 'Network issue', 'Device fault', 'Billing query', 'Service request', 'Complaint'] : ['Network issue', 'Slow internet', 'SIM issue', 'Billing query', 'Device fault', 'Complaint'];
  const issueText: Record<string, string> = { 'Network issue': 'No signal indoors since yesterday evening.', 'Slow internet': 'Speeds dropping below 20 Mbps during evenings.', 'SIM issue': 'SIM shows "No service" after phone restart.', 'Billing query': 'Customer asked for a breakdown of last month’s charges.', 'Device fault': 'Device restarts repeatedly; requested inspection.', Complaint: 'Installation visit was rescheduled twice without notice.', 'Service request': 'Requested a change of registered address.' };
  for (let i = 0; i < 16; i++) {
    const c = customers[(i * 5 + 2) % customers.length], agent = supportStaff[i % supportStaff.length], type = issues[i % issues.length];
    const status = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'OPEN', 'ESCALATED', 'RESOLVED', 'IN_PROGRESS', 'RESOLVED'][i % 8];
    const offset = -12 + i;
    const due = status === 'RESOLVED' ? offset + 2 : i % 3;
    add('tc-support', `TKT-${pad(i + 1)} · ${type} · ${c.name}`, status, { ticket_type: type, ticket_code: `TKT-${pad(i + 1)}`, priority: ['High', 'Medium', 'Low', 'Medium'][i % 4], customer_code: c.code, customer_name: c.name, mobile_number: c.number, channel: ['Call centre', 'App', 'Retail store', 'Email', 'Field visit'][i % 5], reported_on: date(offset), assigned_to_id: agent[0], assigned_to: agent[1], description: issueText[type], resolution: status === 'RESOLVED' ? 'Issue resolved and confirmed with the customer.' : undefined }, due);
  }

  // Inventory & assets: individual SIM cards plus stocked equipment
  sims.forEach((s, i) => {
    const owner = customers.find((c) => c.sim === s);
    add('tc-inventory', `${s.code} · SIM card ${s.iccid.slice(-6)}`, owner ? 'ASSIGNED' : 'AVAILABLE', { item_type: 'SIM card', item_code: s.code, item_name: i % 5 === 4 ? 'eSIM-capable 5G SIM' : '5G Triple-cut SIM', serial_number: s.iccid, quantity: 1, unit: 'each', location: owner ? 'With customer' : 'Main store — SIM safe', customer_code: owner?.code, assigned_to: owner?.name, received_date: date(-120 + i) });
  });
  const equipment = [
    ...devices.map((d, i) => ({ type: d.type === 'Accessory' ? 'Accessory' : /Router|Mesh|ONT|Hotspot/.test(d.name) ? (/ONT/.test(d.name) ? 'Modem / ONT' : 'Router') : 'Handset', name: d.name, qty: [18, 6, 3, 25, 9, 4][i % 6], reorder: [8, 8, 5, 10, 6, 5][i % 6] })),
    ...(fixed ? [{ type: 'Cable & fittings', name: 'Drop fibre cable (100 m reel)', qty: 14, reorder: 5 }, { type: 'Field equipment', name: 'Optical power meter', qty: 4, reorder: 2 }] : []),
    { type: 'Field equipment', name: 'Splicing & toolkit set', qty: 3, reorder: 2 },
    { type: 'Field equipment', name: mobile ? 'Signal strength tester' : 'Fusion splicer', qty: 1, reorder: 1 },
  ];
  equipment.forEach((e, i) => {
    const code = `ITM-${pad(i + 1)}`, field = e.type === 'Field equipment', status = field && i % 2 ? 'ASSIGNED' : e.qty <= e.reorder ? 'LOW_STOCK' : 'AVAILABLE';
    add('tc-inventory', `${code} · ${e.name}`, status, { item_type: e.type, item_code: code, item_name: e.name, serial_number: field ? `FE-${String(3300 + i)}` : undefined, quantity: e.qty, reorder_level: e.reorder, unit: e.type === 'Cable & fittings' ? 'reel' : 'each', location: field && i % 2 ? 'Field van 2' : ['Main store', 'Anna Nagar branch', 'Warehouse — Bay 3'][i % 3], assigned_to: field && i % 2 ? technicians[0][1] : undefined, received_date: date(-60 + i * 4) });
  });

  // Team members and their tasks
  STAFF.forEach((s, i) => add('tc-team', `${s[0]} · ${s[1]}`, s[3] === 'On leave' ? 'INACTIVE' : 'ACTIVE', { record_type: 'Employee', reference_code: s[0], name: s[1], role: s[2], email: `${s[1].toLowerCase().replace(/[^a-z]+/g, '.')}@example.invalid`, phone: `+91 55531 ${String(i + 1).padStart(5, '0')}`, availability: s[3] }));
  const taskSpecs: [string, string, string, number][] = [
    ...jobs.filter((_, i) => i % 3 !== 0).slice(0, 5).map((o, i): [string, string, string, number] => [`Complete activation for ${o.c.name}`, 'Activations', o.code, i]),
    ...['TKT-001', 'TKT-005', 'TKT-004'].map((t, i): [string, string, string, number] => [`Follow up on ticket ${t}`, 'Support', t, i + 1]),
    ['Weekly SIM stock count', 'Inventory', 'SIM-001', 2],
    ['Reorder low-stock items', 'Inventory', 'ITM-003', 1],
    ['Call pending-order customers', 'Orders', 'ORD-002', 0],
    ['Verify KYC for new subscribers', 'Customers', 'CUS-006', 3],
    ['Prepare monthly service summary', 'General', '', 6],
    ['Store opening checklist audit', 'General', '', -2],
  ];
  taskSpecs.forEach(([title, area, ref, offset], i) => {
    const who = area === 'Activations' ? technicians[i % technicians.length] : area === 'Support' ? supportStaff[i % supportStaff.length] : area === 'Inventory' ? STAFF[8] : area === 'Orders' || area === 'Customers' ? STAFF[5] : STAFF[0];
    const status = offset < 0 ? 'COMPLETED' : ['TO_DO', 'IN_PROGRESS', 'TO_DO', 'IN_PROGRESS'][i % 4];
    add('tc-team', `TSK-${pad(i + 1)} · ${title}`, status, { record_type: 'Task', reference_code: `TSK-${pad(i + 1)}`, name: title, assigned_to_id: who[0], assigned_to: who[1], related_operation: area, related_reference: ref || undefined, priority: ['High', 'Medium', 'Low'][i % 3], due_date: date(offset) }, offset);
  });

  const opByKey = new Map(ops.map((op) => [op.key, op]));
  for (const [key, items] of Object.entries(rows)) {
    const op = opByKey.get(key);
    if (!op?.schema || await tx.csRecord.count({ where: { businessId: p.businessId, moduleKey: key } })) continue;
    const schema = op.schema as RecordSchema;
    for (const [i, item] of items.entries()) {
      const data: Record<string, unknown> = Object.fromEntries(Object.entries(item.data).filter(([field, value]) => value !== undefined && schema.fields.some((f) => f.key === field)));
      const clean = validateData(schema, data), title = item.title.slice(0, 160);
      const status = schema.statuses.some((s) => s.key === item.status) ? item.status : schema.statuses[0].key;
      const record = await tx.csRecord.create({ data: { businessId: p.businessId, moduleKey: key, number: i + 1, title, status, ownerUserId: p.ownerUserId, createdById: p.ownerUserId, updatedById: p.ownerUserId, dueDate: schema.dueLabel && item.due !== undefined ? new Date(Date.now() + item.due * DAY) : null, data: clean as Prisma.InputJsonValue, searchText: searchTextFor(schema, title, clean) } });
      await tx.csRecordEvent.create({ data: { businessId: p.businessId, recordId: record.id, kind: 'CREATED', content: `${op.label} sample record created`, actorUserId: p.ownerUserId } });
    }
  }
}
