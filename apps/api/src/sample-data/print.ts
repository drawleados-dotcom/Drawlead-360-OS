/**
 * Print & Production OS sample data: the starter price list for the business
 * type (digital / offset printer, large format, sign maker, embroidery,
 * promotional products), local customers and three months of orders. That's
 * delivered and billed jobs, then live jobs in every stage (proofs waiting,
 * changes requested, on the machine, ready for pickup) and open estimates.
 * Callers check the business has no orders yet.
 */
import { Prisma, PrintOrderStatus } from '@prisma/client';
import { SampleCtx, mergeBusinessSettings } from './context';
import { TEMPLATES, TemplateProduct, asOptions, asSlabs, defaultPrintSettings, orderTotals, priceLine, printGroupFor } from '../print/print-common';

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const IST = 330 * 60_000;
const at = (n: number, hh = 11) => {
  const ist = new Date(Date.now() + IST);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), hh) - IST + n * DAY);
};
const dayOnly = (d: Date) => {
  const ist = new Date(d.getTime() + IST);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
};

const CUSTOMERS: [string, string | null, string][] = [
  ['Sri Balaji Textiles', 'Sri Balaji Textiles Pvt Ltd', '+91 98410 22301'],
  ['Green Valley School', 'Green Valley Matriculation School', '+91 98410 22302'],
  ['Dr. Priya Raman', null, '+91 98410 22303'],
  ['Annapoorna Restaurant', 'Annapoorna Foods', '+91 98410 22304'],
  ['Zenith Software', 'Zenith Software Pvt Ltd', '+91 98410 22305'],
  ['Karthik Events', 'Karthik Event Management', '+91 98410 22306'],
  ['Lakshmi Jewellers', 'Lakshmi Jewellers & Sons', '+91 98410 22307'],
  ['City Fitness Gym', null, '+91 98410 22308'],
  ['Meena Boutique', null, '+91 98410 22309'],
  ['Apollo Diagnostics (Velachery)', 'Apollo Diagnostics', '+91 98410 22310'],
  ['Rotary Club of Chennai South', null, '+91 98410 22311'],
  ['Vijay Builders', 'Vijay Builders & Developers', '+91 98410 22312'],
];

/** A sensible line for a product: quantity, size and add-ons that suit how it is priced. */
function lineFor(p: TemplateProduct & { id: string }, k: number) {
  const qty =
    p.pricing === 'AREA' ? 1 + (k % 4) : Math.max(p.minQty, p.minQty >= 1000 ? 1000 * (1 + (k % 3)) : p.minQty >= 100 ? [250, 500, 1000][k % 3] : p.minQty >= 10 ? [25, 50, 100][k % 3] : 1 + (k % 3));
  const width = p.pricing === 'AREA' ? [6, 8, 10, 4][k % 4] : null;
  const height = p.pricing === 'AREA' ? [3, 4, 5, 2][k % 4] : null;
  const stitches = p.pricing === 'STITCH' ? [6000, 8500, 12000][k % 3] : null;
  const options = p.options.slice(0, k % 2 ? 1 : 0);
  const r = priceLine({ pricing: p.pricing, rate: p.rate, slabs: p.slabs, options, setupCharge: p.setupCharge, quantity: qty, width, height, stitches });
  const size = p.pricing === 'AREA' ? ` · ${width} × ${height} ft` : p.pricing === 'STITCH' ? ` · ${stitches!.toLocaleString('en-IN')} stitches` : '';
  return {
    productId: p.id, description: `${p.name}${size}`, pricing: p.pricing, unitLabel: p.unitLabel, quantity: qty, width, height, stitches,
    rate: r.rate, options: options as unknown as Prisma.InputJsonValue, setupCharge: p.setupCharge, amount: r.amount,
  };
}

export async function fillPrintSample(prisma: Tx, ctx: SampleCtx & { industryKey?: string | null }) {
  const { businessId, ownerUserId } = ctx;
  const group = printGroupFor(ctx.industryKey);
  const settings = defaultPrintSettings(group);
  await mergeBusinessSettings(prisma, ctx, { print: settings });

  // Price list (unless the owner already made one).
  if (!(await prisma.printProduct.count({ where: { businessId } }))) {
    await prisma.printProduct.createMany({
      data: TEMPLATES[group].products.map((t) => ({ businessId, ...t, slabs: t.slabs as unknown as Prisma.InputJsonValue, options: t.options as unknown as Prisma.InputJsonValue })),
      skipDuplicates: true,
    });
  }
  const rows = await prisma.printProduct.findMany({ where: { businessId, isActive: true }, orderBy: { createdAt: 'asc' } });
  const products: (TemplateProduct & { id: string })[] = rows.map((r) => ({
    id: r.id, name: r.name, category: r.category ?? '', pricing: r.pricing, unitLabel: r.unitLabel, rate: r.rate,
    slabs: asSlabs(r.slabs), options: asOptions(r.options), setupCharge: r.setupCharge, minQty: r.minQty, turnaroundDays: r.turnaroundDays,
  }));
  // Billable products (leave out design / survey / installation-only services as the main line).
  const main = products.filter((p) => !/design|digitising|survey|installation/i.test(p.name));
  const extra = products.filter((p) => /design|digitising|installation/i.test(p.name));

  const customers: { id: string; name: string }[] = [];
  for (const [name, company, phone] of CUSTOMERS) {
    const c = await prisma.customer.create({ data: { businessId, name, company, phone, email: `${name.split(/[\s.]+/)[0].toLowerCase().replace(/[^a-z]/g, '') || 'orders'}@example.com`, address: 'Chennai, Tamil Nadu' } });
    customers.push({ id: c.id, name });
  }

  let seq = await prisma.printOrder.count({ where: { businessId } });
  let invSeq = await prisma.invoice.count({ where: { businessId } });
  const labels = settings.stageLabels;
  const TITLES = ['Diwali promotion', 'New branch launch', 'Annual day', 'Staff uniforms', 'Shop front', 'Trade fair', 'Clinic branding', 'Wedding', 'Product launch', 'Office stationery'];

  async function order(ci: number, k: number, status: PrintOrderStatus, created: Date, o: { paid?: 'full' | 'part' | 'none' | 'noinvoice'; proof?: 'approved' | 'pending' | 'changes' | 'none'; rush?: boolean; dueIn?: number } = {}) {
    seq++;
    const c = customers[ci % customers.length];
    const p1 = main[k % main.length];
    const lines = [lineFor(p1, k)];
    if (k % 3 === 0 && main.length > 1) lines.push(lineFor(main[(k + 2) % main.length], k + 1));
    if (k % 5 === 0 && extra.length) lines.push(lineFor(extra[k % extra.length], 0));
    const discount = k % 7 === 0 ? Math.round(lines.reduce((n, l) => n + l.amount, 0) * 0.05) : 0;
    const t = orderTotals(lines.map((l) => l.amount), discount, settings.taxRate);
    const reached = (s: PrintOrderStatus) => {
      const flow: PrintOrderStatus[] = ['DRAFT', 'QUOTED', 'CONFIRMED', 'PROOFING', 'PRE_PRESS', 'PRODUCTION', 'FINISHING', 'READY', 'DELIVERED'];
      return flow.indexOf(status) >= flow.indexOf(s) && flow.indexOf(status) >= 0;
    };
    const quotedAt = new Date(created.getTime() + 2 * 3_600_000);
    const approvedAt = new Date(created.getTime() + DAY);
    const due = dayOnly(new Date(o.dueIn !== undefined ? at(o.dueIn).getTime() : approvedAt.getTime() + (3 + (k % 4)) * DAY));
    const deliveredAt = status === 'DELIVERED' ? new Date(due.getTime() - (k % 3) * DAY + 15 * 3_600_000) : null;
    const delivery = group === 'signage' ? 'INSTALLATION' : k % 3 === 0 ? 'DELIVERY' : 'PICKUP';
    const contact = c.name.split(' ')[0];

    let invoiceId: string | null = null;
    if (reached('CONFIRMED') && o.paid && o.paid !== 'noinvoice') {
      invSeq++;
      const issue = deliveredAt ?? approvedAt;
      const paidAmt = o.paid === 'full' ? t.total : o.paid === 'part' ? Math.round(t.total * 0.5) : 0;
      const items = lines.map((l) => ({ description: `${l.description} (${l.quantity} ${l.unitLabel})`, quantity: 1, rate: l.amount }));
      if (t.discount) items.push({ description: 'Discount', quantity: 1, rate: -t.discount });
      const inv = await prisma.invoice.create({
        data: {
          businessId, number: `INV-${String(invSeq).padStart(4, '0')}`, customerId: c.id, issueDate: issue, dueDate: new Date(issue.getTime() + 7 * DAY),
          status: paidAmt >= t.total ? 'PAID' : paidAmt > 0 ? 'PARTIAL' : 'SENT', category: 'PRINT', items: items as unknown as Prisma.InputJsonValue,
          subtotal: t.subtotal - t.discount, taxRate: settings.taxRate, taxAmount: t.taxAmount, total: t.total, amountPaid: paidAmt,
          notes: `Order ${settings.numberPrefix}${String(seq).padStart(4, '0')}`,
        },
      });
      if (paidAmt > 0) await prisma.payment.create({ data: { businessId, invoiceId: inv.id, customerId: c.id, amount: paidAmt, date: new Date(issue.getTime() + 3 * 3_600_000), method: ['UPI', 'Cash', 'Bank transfer', 'Card'][k % 4], createdByUserId: ownerUserId } });
      invoiceId = inv.id;
    }

    const ord = await prisma.printOrder.create({
      data: {
        businessId, number: `${settings.numberPrefix}${String(seq).padStart(4, '0')}`, customerId: c.id,
        title: `${TITLES[k % TITLES.length]}: ${p1.name.toLowerCase()}`, status, rush: o.rush ?? false, dueDate: reached('CONFIRMED') ? due : null,
        proofRequired: o.proof !== 'none', delivery, deliveryAddress: delivery === 'PICKUP' ? null : `${c.name}, Chennai`,
        designerUserId: reached('CONFIRMED') ? ownerUserId : null, operatorUserId: reached('PRE_PRESS') ? ownerUserId : null,
        machine: reached('PRE_PRESS') ? settings.machines[k % settings.machines.length] : null,
        ...t, taxRate: settings.taxRate,
        quotedAt: reached('QUOTED') || status === 'DECLINED' ? quotedAt : null, validUntil: reached('QUOTED') || status === 'DECLINED' ? new Date(quotedAt.getTime() + 15 * DAY) : null,
        approvedAt: reached('CONFIRMED') ? approvedAt : null, approvedBy: reached('CONFIRMED') ? `${contact} (${k % 2 ? 'phone' : 'WhatsApp'})` : null,
        deliveredAt, receivedBy: deliveredAt ? contact : null, invoiceId, createdByUserId: ownerUserId, createdAt: created,
      },
    });
    await prisma.printOrderItem.createMany({ data: lines.map((l, i) => ({ ...l, businessId, orderId: ord.id, createdAt: new Date(created.getTime() + i * 1000) })) });

    // Proofs: approved for jobs past pre-press; pending / changes requested for jobs in proofing.
    const proofAt = new Date(approvedAt.getTime() + 4 * 3_600_000);
    if (o.proof !== 'none' && reached('PROOFING')) {
      const changes = o.proof === 'changes';
      if (changes || k % 4 === 1) {
        await prisma.printProof.create({ data: { businessId, orderId: ord.id, version: 1, note: 'First layout', status: 'CHANGES', feedback: 'Make the logo bigger and change the phone number', decidedAt: new Date(proofAt.getTime() + 3 * 3_600_000), decidedBy: `${contact} (WhatsApp)`, recordedByUserId: ownerUserId, createdAt: proofAt } });
      }
      const v = changes || k % 4 === 1 ? 2 : 1;
      if (!changes) {
        const pending = o.proof === 'pending';
        await prisma.printProof.create({
          data: { businessId, orderId: ord.id, version: v, note: v === 2 ? 'Revised as asked' : 'Layout for approval', status: pending ? 'PENDING' : 'APPROVED', decidedAt: pending ? null : new Date(proofAt.getTime() + 8 * 3_600_000), decidedBy: pending ? null : `${contact} (phone)`, recordedByUserId: ownerUserId, createdAt: new Date(proofAt.getTime() + (v - 1) * 5 * 3_600_000) },
        });
      }
    }

    const ev: [Date, string, string | null, string][] = [[created, 'created', 'DRAFT', 'Estimate started']];
    if (reached('QUOTED') || status === 'DECLINED') ev.push([quotedAt, 'quoted', 'QUOTED', `Estimate sent (${t.total})`]);
    if (status === 'DECLINED') ev.push([approvedAt, 'declined', 'DECLINED', 'Customer declined: found a cheaper quote']);
    if (reached('CONFIRMED')) ev.push([approvedAt, 'approved', 'CONFIRMED', `Approved by ${contact}; job ticket open`]);
    if (reached('PROOFING') && o.proof !== 'none') ev.push([proofAt, 'proof', 'PROOFING', 'Proof v1 sent to the customer']);
    const steps: PrintOrderStatus[] = ['PRE_PRESS', 'PRODUCTION', 'FINISHING', 'READY'];
    steps.forEach((s, i) => { if (reached(s)) ev.push([new Date(approvedAt.getTime() + (1 + i) * 0.6 * DAY), 'stage', s, `→ ${labels[s]}`]); });
    if (deliveredAt) ev.push([deliveredAt, 'delivered', 'DELIVERED', `${labels.DELIVERED}: received by ${contact}`]);
    if (status === 'CANCELLED') ev.push([new Date(created.getTime() + 2 * DAY), 'cancelled', 'CANCELLED', 'Cancelled: event postponed']);
    await prisma.printOrderEvent.createMany({ data: ev.map(([d, action, s, note]) => ({ businessId, orderId: ord.id, action, status: s, note, actorUserId: ownerUserId, actorName: 'Owner', createdAt: d })) });
  }

  // History: a delivered job every 3-4 days for three months.
  let k = 0;
  for (let back = 90; back >= 8; back -= 3 + (k % 2)) {
    await order(k * 5, k, 'DELIVERED', at(-back, 10 + (k % 5)), { paid: k % 8 === 3 ? 'part' : k % 11 === 6 ? 'none' : 'full', proof: k % 3 === 2 ? 'none' : 'approved' });
    k++;
  }
  // Live jobs in every stage.
  await order(1, k++, 'READY', at(-5), { paid: 'part', proof: 'approved', dueIn: 0 });
  await order(2, k++, 'READY', at(-4), { paid: 'noinvoice', proof: 'approved', dueIn: 1 });
  await order(3, k++, 'FINISHING', at(-4), { paid: 'part', proof: 'approved', dueIn: 1 });
  await order(4, k++, 'PRODUCTION', at(-3), { paid: 'none', proof: 'approved', rush: true, dueIn: 0 });
  await order(5, k++, 'PRODUCTION', at(-6), { paid: 'part', proof: 'approved', dueIn: -1 });
  await order(6, k++, 'PRE_PRESS', at(-2), { paid: 'noinvoice', proof: 'approved', dueIn: 3 });
  await order(7, k++, 'PROOFING', at(-2), { paid: 'noinvoice', proof: 'pending', dueIn: 4 });
  await order(8, k++, 'PROOFING', at(-3), { paid: 'part', proof: 'changes', dueIn: 3 });
  await order(9, k++, 'CONFIRMED', at(-1), { paid: 'noinvoice', proof: 'approved', dueIn: 5 });
  // Estimates and closed ones.
  await order(10, k++, 'QUOTED', at(-2));
  await order(11, k++, 'QUOTED', at(-1));
  await order(0, k++, 'DRAFT', at(0, 10));
  await order(2, k++, 'DECLINED', at(-12));
  await order(6, k++, 'CANCELLED', at(-20));

  return { group, products: rows.length, customers: customers.length, orders: seq };
}
