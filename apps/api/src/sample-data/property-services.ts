/**
 * Property Services OS sample data. The showcase demo (logins) is "Urban Nest
 * Property Services", Chennai: cleaning, inspection and home maintenance. A
 * customer's own business gets the service catalogue of its type (cleaning,
 * waste, inspection, valuation, staging, caretaker, advisory, utility…).
 *
 * Five months of completed jobs (team, checklist, invoice, payment, rating),
 * then live jobs in every stage and today's / upcoming schedule. Team members
 * are never booked on two jobs at once. Callers check the business has no jobs.
 */
import { Prisma, PsJobStatus } from '@prisma/client';
import { linkId, mergeBusinessSettings, personFactory, Person, SampleCtx } from './context';
import { ServiceDef, TEMPLATES, defaultSettings, groupFor } from '../property-services/ps-common';

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const IST = 330 * 60_000;
const TAX = 18;

const at = (n: number, hh: number, mm = 0) => {
  const ist = new Date(Date.now() + IST);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hh, mm) - IST + n * DAY);
};

const CUSTOMERS: [string, string, string, string, number][] = [
  // name, phone, site address, site type, area (sq ft)
  ['Nandhini Raghavan', '+91 98840 31201', 'Flat 4B, Ramaniyam Ocean Dew, Thiruvanmiyur, Chennai', 'Apartment', 1450],
  ['Sathish Kumar', '+91 98840 31202', '12, 3rd Main Road, Gandhi Nagar, Adyar, Chennai', 'Villa', 2600],
  ['Zenith Software Pvt Ltd', '+91 98840 31203', '5th floor, Tidel Park, Taramani, Chennai', 'Office', 6200],
  ['Meenakshi Sundaram', '+91 98840 31204', 'No. 8, Lake View Road, West Mambalam, Chennai', 'Home', 1100],
  ['Aravind Krishnan', '+91 98840 31205', 'C-702, Prestige Bella Vista, Porur, Chennai', 'Apartment', 1680],
  ['Hotel Sangeetha Residency', '+91 98840 31206', '44, GN Chetty Road, T. Nagar, Chennai', 'Shop', 3400],
  ['Divya Prakash', '+91 98840 31207', 'Plot 21, Sai Nagar, Velachery, Chennai', 'Villa', 2200],
  ['Ramesh Babu', '+91 98840 31208', '2/14, Kamarajar Street, Anna Nagar West, Chennai', 'Home', 1300],
  ['GreenLeaf Realty', '+91 98840 31209', 'Model flat, GreenLeaf Heights, OMR, Navalur, Chennai', 'Apartment', 1250],
  ['Kavitha Mohan', '+91 98840 31210', 'Flat 11, Kences Enclave, Ashok Nagar, Chennai', 'Apartment', 980],
  ['Priyanka & Vivek', '+91 98840 31211', '17, Besant Avenue, Besant Nagar, Chennai', 'Villa', 3100],
  ['Chennai Silks Warehouse', '+91 98840 31212', 'Survey 112, Ambattur Industrial Estate, Chennai', 'Warehouse', 9000],
  ['Joseph Antony', '+91 98840 31213', '9A, Santhome High Road, Mylapore, Chennai', 'Home', 1500],
  ['Lalitha Venkat', '+91 98840 31214', 'B-3, Doshi Gardens, Vadapalani, Chennai', 'Apartment', 1150],
];

/** The showcase demo offers cleaning, inspection and maintenance together. */
function showcaseServices(): ServiceDef[] {
  return [...TEMPLATES.cleaning.services.slice(0, 6), ...TEMPLATES.inspection.services.slice(0, 3), ...TEMPLATES.maintenance.services.slice(0, 5)];
}

export async function fillPropertyServicesSample(prisma: Tx, ctx: SampleCtx & { industryKey?: string | null }) {
  const { businessId } = ctx;
  const group = groupFor(ctx.industryKey);
  const base = defaultSettings(group);
  const services = ctx.logins ? showcaseServices() : base.services;
  await mergeBusinessSettings(
    prisma,
    ctx,
    {
      propertyServices: {
        ...base,
        services,
        // Bank details only for the showcase demo: never put them on a customer's invoices.
        ...(ctx.logins ? { paymentInstructions: 'HDFC Bank, Adyar · A/c 50200012345678 · IFSC HDFC0000123 · UPI urbannest@hdfcbank' } : {}),
      },
    },
    { legalName: 'Urban Nest Property Services LLP' },
  );
  const label = base.jobLabel;
  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { id: true } });

  // ── People ────────────────────────────────────────────────────────────────
  const person = personFactory(prisma, ctx);
  const manager = await person('servicemanager@drawlead.os', 'Vijay', 'Anand', 'service-manager');
  const coord = await person('coordinator@drawlead.os', 'Shalini', 'Ravi', 'service-coordinator');
  const t1 = await person('tech@drawlead.os', 'Murugan', 'Selvam', 'field-technician');
  const t2 = await person('tech2@drawlead.os', 'Anitha', 'Kumari', 'field-technician');
  const t3 = await person('tech3@drawlead.os', 'Rajesh', 'Pandian', 'field-technician');
  await person('accounts.services@drawlead.os', 'Geetha', 'Lakshmi', 'accountant');
  const portalUser = await person('client.services@drawlead.os', 'Nandhini', 'Raghavan', 'client');
  const techs = [t1, t2, t3];
  const techName = (p: Person, i: number) => (p.login ? ['Murugan Selvam', 'Anitha Kumari', 'Rajesh Pandian'][i] : 'Field staff');
  const coordName = coord.login ? 'Shalini Ravi' : 'Office';

  if (!(await prisma.employee.count({ where: { businessId } }))) {
    const staff: [string, string, string, number, Person | null][] = [
      ['Vijay Anand', 'Service Manager', 'Management', 42000, manager],
      ['Shalini Ravi', 'Service Coordinator', 'Office', 24000, coord],
      ['Murugan Selvam', 'Senior Technician', 'Field', 22000, t1],
      ['Anitha Kumari', 'Technician', 'Field', 19000, t2],
      ['Rajesh Pandian', 'Technician', 'Field', 19000, t3],
      ['Sekar M', 'Helper', 'Field', 14000, null],
    ];
    await prisma.employee.createMany({
      data: staff.map(([n, designation, department, wageRate, p], i) => ({
        businessId, branchId: branch?.id ?? null, userId: linkId(p), code: `EMP-${String(i + 1).padStart(3, '0')}`, name: n, designation, department,
        wageType: 'MONTHLY', wageRate, phone: `+91 98400 ${String(41001 + i * 37).padStart(5, '0')}`, joinDate: new Date(Date.now() - (900 - i * 80) * DAY),
      })),
    });
  }

  // ── Customers ─────────────────────────────────────────────────────────────
  const customers: { id: string; name: string; site: string; type: string; area: number }[] = [];
  for (const [i, [name, phone, site, type, area]] of CUSTOMERS.entries()) {
    const c = await prisma.customer.create({
      data: { businessId, name, phone, address: site, email: `${name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}@example.com`, userId: i === 0 && portalUser.login ? portalUser.id : null },
    });
    customers.push({ id: c.id, name, site, type, area });
  }

  // ── Jobs ──────────────────────────────────────────────────────────────────
  let seq = 0;
  let invSeq = await prisma.invoice.count({ where: { businessId } });
  const RATINGS = [5, 5, 4, 5, 4, 3, 5, 4];
  const FEEDBACK = ['Very neat work, on time.', 'Team was polite and thorough.', 'Good job, slightly late.', 'Excellent, will book again!', null, 'Okay, a few spots missed.', 'Superb attention to detail.', null];

  async function job(
    ci: number,
    si: number,
    status: PsJobStatus,
    opts: { created: Date; start?: Date; hours?: number; techIdx?: number[]; paid?: 'full' | 'part' | 'none' | 'noinvoice'; rate?: boolean; portal?: boolean; doneChecks?: number },
  ) {
    seq++;
    const c = customers[ci % customers.length];
    const def = services[si % services.length];
    const number = `SJ-${String(seq).padStart(4, '0')}`;
    const qty = def.unit === 'sq ft' ? c.area : def.unit === 'window' ? 12 + (seq % 10) : def.unit === 'seat' ? 5 + (seq % 3) : def.unit === 'visit' || def.unit === 'job' || def.unit === 'property' ? 1 : 1 + (seq % 2);
    const lines = [{ description: def.name, quantity: qty, unit: def.unit, rate: def.rate, amount: Math.round(qty * def.rate) }];
    if (seq % 4 === 0) lines.push({ description: 'Materials & consumables', quantity: 1, unit: 'lot', rate: 450 + (seq % 5) * 100, amount: 450 + (seq % 5) * 100 });
    const subtotal = lines.reduce((n, l) => n + l.amount, 0);
    const discount = seq % 6 === 0 ? Math.round(subtotal * 0.1) : 0;
    const taxAmount = Math.round(((subtotal - discount) * TAX) / 100);
    const total = subtotal - discount + taxAmount;
    const rank: PsJobStatus[] = ['REQUESTED', 'QUOTED', 'ACCEPTED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED'];
    const reached = (s: PsJobStatus) => rank.indexOf(status) >= rank.indexOf(s) && status !== 'CANCELLED' && status !== 'DECLINED';
    const created = opts.created;
    const quotedAt = new Date(created.getTime() + 3 * 3_600_000);
    const acceptedAt = new Date(created.getTime() + 20 * 3_600_000);
    const start = opts.start ?? null;
    const end = start ? new Date(start.getTime() + (opts.hours ?? Math.max(1, Math.round(def.minutes / 60))) * 3_600_000) : null;
    const team = (opts.techIdx ?? []).map((i) => techs[i]);
    const checks = def.checklist.map((label, i) => ({ label, done: status === 'COMPLETED' || (status === 'IN_PROGRESS' && i < (opts.doneChecks ?? 0)) }));
    const completedAt = status === 'COMPLETED' && end ? end : null;

    let invoiceId: string | null = null;
    if (status === 'COMPLETED' && opts.paid !== 'noinvoice' && completedAt) {
      invSeq++;
      const paidAmt = opts.paid === 'part' ? Math.round(total * 0.5) : opts.paid === 'none' ? 0 : total;
      const inv = await prisma.invoice.create({
        data: {
          businessId, number: `INV-${String(invSeq).padStart(4, '0')}`, customerId: c.id, issueDate: completedAt, dueDate: new Date(completedAt.getTime() + 7 * DAY),
          status: paidAmt >= total ? 'PAID' : paidAmt > 0 ? 'PARTIAL' : 'SENT', category: 'PROPERTY_SERVICE',
          items: [...lines.map((l) => ({ description: `${l.description} (${l.unit})`, quantity: l.quantity, rate: l.rate })), ...(discount ? [{ description: 'Discount', quantity: 1, rate: -discount }] : [])] as unknown as Prisma.InputJsonValue,
          subtotal: subtotal - discount, taxRate: TAX, taxAmount, total, amountPaid: paidAmt, notes: `${label} ${number} · ${def.name} · ${c.site}`,
        },
      });
      if (paidAmt > 0) await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId: c.id, amount: paidAmt, date: new Date(completedAt.getTime() + 2 * 3_600_000), method: ['UPI', 'Bank transfer', 'Cash', 'Card'][seq % 4], createdByUserId: coord.id } });
      invoiceId = inv.id;
    }
    const rated = status === 'COMPLETED' && opts.rate;
    const j = await prisma.psJob.create({
      data: {
        businessId, number, customerId: c.id, service: def.name,
        description: [`${def.name} for ${c.type.toLowerCase()}`, c.area && def.unit === 'sq ft' ? `(${c.area} sq ft)` : '', seq % 3 === 0 ? '. Pets at home, please keep the gate closed.' : ''].join(' ').trim(),
        siteAddress: c.site, siteType: c.type, siteArea: c.area, status, source: opts.portal ? 'PORTAL' : 'STAFF',
        preferredDate: start ? new Date(Date.UTC(new Date(start.getTime() + IST).getUTCFullYear(), new Date(start.getTime() + IST).getUTCMonth(), new Date(start.getTime() + IST).getUTCDate())) : null,
        scheduledStart: reached('SCHEDULED') ? start : null, scheduledEnd: reached('SCHEDULED') ? end : null,
        leadUserId: reached('SCHEDULED') && team[0] ? team[0].id : null, teamUserIds: reached('SCHEDULED') ? team.slice(1).map((p) => p.id).filter((id, i, a) => a.indexOf(id) === i && id !== team[0]?.id) : [],
        discount, taxRate: TAX, subtotal, taxAmount, total, quoteRevision: reached('QUOTED') || status === 'DECLINED' ? 1 : 0,
        quotedAt: reached('QUOTED') || status === 'DECLINED' ? quotedAt : null, quoteValidUntil: reached('QUOTED') || status === 'DECLINED' ? new Date(quotedAt.getTime() + 15 * DAY) : null,
        acceptedAt: reached('ACCEPTED') ? acceptedAt : null, acceptedBy: reached('ACCEPTED') ? (seq % 2 ? `${c.name} (customer portal)` : `${coordName} (for the customer)`) : null,
        checklist: reached('SCHEDULED') ? (checks as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
        startedAt: reached('IN_PROGRESS') ? start : null, completedAt, completedByUserId: completedAt && team[0] ? team[0].id : null,
        invoiceId, rating: rated ? RATINGS[seq % RATINGS.length] : null, feedback: rated ? FEEDBACK[seq % FEEDBACK.length] : null, createdByUserId: coord.id, createdAt: created,
      },
    });
    await prisma.psJobLine.createMany({ data: lines.map((l, i) => ({ ...l, businessId, jobId: j.id, createdAt: new Date(created.getTime() + i * 1000) })) });
    const crew = (opts.techIdx ?? []).map((i) => techName(techs[i], i)).join(', ');
    const ev: [Date, string, string | null, string, string][] = [[created, 'created', 'REQUESTED', opts.portal ? 'Requested by the customer online' : 'Request taken', opts.portal ? `${c.name} (customer)` : coordName]];
    if (reached('QUOTED') || status === 'DECLINED') ev.push([quotedAt, 'quote_sent', 'QUOTED', 'Quote sent to the customer', coordName]);
    if (status === 'DECLINED') ev.push([acceptedAt, 'declined', 'DECLINED', 'Customer found it above budget', `${c.name} (customer)`]);
    if (reached('ACCEPTED')) ev.push([acceptedAt, 'accepted', 'ACCEPTED', 'Quote accepted', seq % 2 ? `${c.name} (customer)` : coordName]);
    if (reached('SCHEDULED') && start) ev.push([new Date(acceptedAt.getTime() + 3_600_000), 'scheduled', 'SCHEDULED', `Scheduled for ${start.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · ${crew}`, coordName]);
    if (reached('IN_PROGRESS') && start) ev.push([start, 'status', 'IN_PROGRESS', 'Work started on site', crew.split(',')[0]]);
    if (completedAt) ev.push([completedAt, 'completed', 'COMPLETED', `Work completed (${checks.length}/${checks.length} checks)`, crew.split(',')[0]]);
    if (invoiceId && completedAt) ev.push([completedAt, 'invoiced', null, 'Invoice raised', coordName]);
    if (rated && completedAt) ev.push([new Date(completedAt.getTime() + DAY), 'rated', null, `Rated ${RATINGS[seq % RATINGS.length]}/5`, `${c.name} (customer)`]);
    if (status === 'CANCELLED') ev.push([new Date(created.getTime() + 5 * 3_600_000), 'status', 'CANCELLED', 'Customer postponed indefinitely', coordName]);
    await prisma.psJobEvent.createMany({ data: ev.map(([d, action, s, note, actorName]) => ({ businessId, jobId: j.id, action, status: s, note, actorName, createdAt: d })) });
    return j;
  }

  // History: one job every 4 days for 5 months, two technicians each (never overlapping).
  let k = 0;
  for (let back = 150; back >= 3; back -= 4) {
    const s = at(-back, 9 + (k % 2) * 5);
    await job(k * 5 + 1, k, 'COMPLETED', { created: new Date(s.getTime() - 3 * DAY), start: s, techIdx: [k % 3, (k + 1) % 3], paid: k % 9 === 4 ? 'part' : k % 13 === 7 ? 'none' : 'full', rate: k % 5 !== 2 && (k * 5 + 1) % CUSTOMERS.length !== 0 }); // the portal customer has one job left to rate
    k++;
  }
  // Finished yesterday, invoice still to raise.
  await job(6, 3, 'COMPLETED', { created: at(-4, 10), start: at(-1, 14), hours: 2, techIdx: [2], paid: 'noinvoice', rate: false });
  // Today: three crews (morning / afternoon), one already on site.
  await job(2, 5, 'IN_PROGRESS', { created: at(-5, 11), start: at(0, 9), hours: 6, techIdx: [0], doneChecks: 3 });
  // Without logins every crew is the owner: keep this one ready to schedule so nobody is double-booked.
  await job(4, 0, ctx.logins ? 'SCHEDULED' : 'ACCEPTED', { created: at(-3, 12), start: at(0, 10), hours: 5, techIdx: [1, 2] });
  await job(9, 6, 'SCHEDULED', { created: at(-2, 9), start: at(0, 16), hours: 2, techIdx: [1] });
  // Coming days.
  await job(1, 7, 'SCHEDULED', { created: at(-2, 15), start: at(1, 9, 30), hours: 4, techIdx: [0, 2] });
  await job(7, 1, 'SCHEDULED', { created: at(-1, 10), start: at(1, 14), hours: 4, techIdx: [1] });
  await job(12, 8, 'SCHEDULED', { created: at(-1, 16), start: at(2, 11), hours: 3, techIdx: [2] });
  await job(13, 10, 'SCHEDULED', { created: at(-1, 17), start: at(3, 10), hours: 2, techIdx: [0] });
  // Pipeline.
  await job(0, 6, 'QUOTED', { created: at(-1, 11) }); // portal customer: quote waiting
  await job(10, 2, 'QUOTED', { created: at(-2, 12) });
  await job(5, 4, 'ACCEPTED', { created: at(-2, 9) });
  await job(8, 12, 'REQUESTED', { created: at(0, 8, 30), portal: true });
  await job(11, 5, 'REQUESTED', { created: at(0, 9, 45) });
  await job(3, 9, 'DECLINED', { created: at(-8, 10) });
  await job(13, 11, 'CANCELLED', { created: at(-12, 15) });

  return { customers: customers.length, jobs: seq, services: services.length, group: ctx.logins ? 'showcase' : group };
}
