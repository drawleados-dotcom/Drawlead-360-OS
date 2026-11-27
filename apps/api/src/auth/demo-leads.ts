import { LeadStage, Prisma } from '@prisma/client';

/**
 * Sample leads for the generic per-industry demo businesses (/demoac), so the
 * Sales overview and pipeline have something to show on first visit.
 */
interface SampleLead {
  name: string;
  phone: string;
  company?: string;
  stage: LeadStage;
  value: number;
  source: string;
  daysAgo: number;
  /** construction only: what the enquiry is about (prefixed with the sub-industry) */
  need?: string;
  fields: Record<string, unknown>;
}

const CONSTRUCTION: SampleLead[] = [
  { name: 'Mohan Rao', need: 'enquiry for a new G+2 home, wants a site visit this week', phone: '+91 90000 77777', company: 'Rao Residency', stage: 'NEW', value: 1500000, source: 'Website', daysAgo: 1, fields: { projectType: 'Residential', builtUpArea: 2400, budgetRange: '1Cr–5Cr', siteLocation: 'Saravanampatti', timeline: '1–3 months' } },
  { name: 'Kavya Iyer', need: 'price check for an apartment fit-out', phone: '+91 90000 12121', company: 'Iyer Villa', stage: 'NEW', value: 850000, source: 'WhatsApp', daysAgo: 2, fields: { projectType: 'Interior', builtUpArea: 1800, budgetRange: '50L–1Cr', siteLocation: 'Peelamedu', timeline: 'Immediate' } },
  { name: 'Lakshmi Textiles', need: 'factory expansion, called back after the brochure', phone: '+91 90000 88888', company: 'Lakshmi Textiles', stage: 'CONTACTED', value: 4200000, source: 'Referral', daysAgo: 4, fields: { projectType: 'Industrial', builtUpArea: 18000, budgetRange: '1Cr–5Cr', siteLocation: 'Tirupur', timeline: 'Immediate' } },
  { name: 'Arjun Nair', need: 'villa project, site inspected and scope agreed', phone: '+91 90000 99999', company: 'Arjun Family Villa', stage: 'QUALIFIED', value: 2500000, source: 'Meta Ads', daysAgo: 7, fields: { projectType: 'Residential', builtUpArea: 3800, budgetRange: '1Cr–5Cr', siteLocation: 'RS Puram', timeline: '3–6 months' } },
  { name: 'Sterling Logistics', need: 'warehouse package, quotation shared', phone: '+91 90001 00000', company: 'Sterling Warehouse', stage: 'PROPOSAL', value: 8000000, source: 'Google Ads', daysAgo: 10, fields: { projectType: 'Commercial', builtUpArea: 42000, budgetRange: '> 5Cr', siteLocation: 'Coimbatore Bypass', timeline: '6+ months' } },
  { name: 'Green Meadows', need: 'apartment block, order booked with advance', phone: '+91 90001 11111', company: 'Green Meadows Apartments', stage: 'WON', value: 12000000, source: 'Referral', daysAgo: 21, fields: { projectType: 'Residential', builtUpArea: 65000, budgetRange: '> 5Cr', siteLocation: 'Vadavalli', timeline: 'Immediate' } },
  { name: 'Heritage Estates', need: 'redevelopment, chose a lower bid', phone: '+91 90001 22222', company: 'Old Mill Redevelopment', stage: 'LOST', value: 3000000, source: 'Phone', daysAgo: 30, fields: { projectType: 'Renovation', builtUpArea: 9000, budgetRange: '1Cr–5Cr', siteLocation: 'Pollachi', timeline: '6+ months' } },
];

function generic(sub: string): SampleLead[] {
  const need = (what: string) => ({ requirement: `${sub} – ${what}` });
  return [
    { name: 'Anitha Raman', phone: '+91 90000 11111', stage: 'NEW', value: 25000, source: 'Website', daysAgo: 1, fields: { ...need('new enquiry'), budget: 25000 } },
    { name: 'Rahul Verma', phone: '+91 90000 13131', company: 'Verma & Co', stage: 'NEW', value: 60000, source: 'WhatsApp', daysAgo: 2, fields: { ...need('price quote'), budget: 60000 } },
    { name: 'Karthik Mohan', phone: '+91 90000 22222', company: 'Mohan Traders', stage: 'CONTACTED', value: 40000, source: 'Referral', daysAgo: 4, fields: { ...need('follow-up call'), budget: 40000 } },
    { name: 'Priya Sundar', phone: '+91 90000 33333', company: 'Sundar Enterprises', stage: 'QUALIFIED', value: 120000, source: 'Meta Ads', daysAgo: 7, fields: { ...need('requirement finalised'), budget: 120000 } },
    { name: 'Ramesh Kumar', phone: '+91 90000 44444', company: 'RK Industries', stage: 'PROPOSAL', value: 250000, source: 'Google Ads', daysAgo: 10, fields: { ...need('proposal sent'), budget: 250000 } },
    { name: 'Deepa Varma', phone: '+91 90000 55555', company: 'Varma Foods', stage: 'WON', value: 180000, source: 'Referral', daysAgo: 21, fields: { ...need('order confirmed'), budget: 180000 } },
    { name: 'Suresh Nair', phone: '+91 90000 66666', stage: 'LOST', value: 30000, source: 'Phone', daysAgo: 30, fields: { ...need('went with competitor'), budget: 30000 } },
  ];
}

/** Adds sample leads to a demo business that has none (idempotent per business). */
export async function ensureDemoLeads(
  tx: Prisma.TransactionClient,
  p: { businessId: string; ownerUserId: string; industryKey: string; subIndustry: string },
): Promise<void> {
  await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, p.businessId);
  if ((await tx.lead.count({ where: { businessId: p.businessId } })) > 0) return;

  const branch = await tx.branch.findFirst({
    where: { businessId: p.businessId },
    orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  const sources = await tx.leadSource.findMany({
    where: { businessId: p.businessId },
    select: { id: true, name: true },
  });
  const sourceId = (name: string) => sources.find((s) => s.name === name)?.id ?? null;
  const samples = p.industryKey.startsWith('construction.') ? CONSTRUCTION : generic(p.subIndustry);

  for (const l of samples) {
    const createdAt = new Date(Date.now() - l.daysAgo * 24 * 3600 * 1000);
    await tx.lead.create({
      data: {
        businessId: p.businessId,
        branchId: branch?.id ?? null,
        name: l.name,
        phone: l.phone,
        notes: l.need ? `${p.subIndustry}: ${l.need}` : null,
        company: l.company ?? null,
        stage: l.stage,
        value: l.value,
        ownerUserId: p.ownerUserId,
        sourceId: sourceId(l.source),
        customFields: l.fields as Prisma.InputJsonValue,
        createdAt,
        activities: {
          create: {
            businessId: p.businessId,
            type: 'CREATED',
            content: 'Lead created',
            actorUserId: p.ownerUserId,
            createdAt,
          },
        },
      },
    });
  }
}
