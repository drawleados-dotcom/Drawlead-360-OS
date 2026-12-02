import { Prisma, PrismaClient } from '@prisma/client';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
const day = (offset: number) => new Date(Date.now() + offset * DAY);
const ymd = (offset: number) => day(offset).toISOString().slice(0, 10);

const SUBCATEGORIES = ['Artist', 'Disc Jockey (DJ)', 'Entertainer', 'Musicians', 'Other'] as const;

const SERVICES: Record<string, [string, number, string, string]> = {
  artist: ['Custom Portrait Painting', 3500, 'Per Project', 'Canvas, brushes and reference image'],
  'disc-jockey-dj': ['Wedding DJ', 25000, 'Per Event', 'DJ controller, speakers and lighting'],
  entertainer: ['Magic Show', 12000, 'Per Event', 'Stage, microphone and prop case'],
  musicians: ['Live Band Performance', 35000, 'Per Event', 'Instruments, PA system and monitor speakers'],
  other: ['Creative Workshop', 5000, 'Per Project', 'Art tables, materials and projection kit'],
};

type Tx = Prisma.TransactionClient | PrismaClient;

export async function fillArtEntertainmentSample(prisma: Tx, p: {
  businessId: string;
  ownerUserId: string;
  industryKey: string;
  subIndustry: string;
}): Promise<void> {
  if (!p.industryKey.startsWith('art-and-entertainment.')) return;
  const subSlug = p.industryKey.split('.')[1] ?? 'other';
  const subcategory = SUBCATEGORIES.find((v) => v.toLowerCase().replace(/[^a-z]+/g, '-') === subSlug) ?? p.subIndustry;
  const cfg = await prisma.osConfiguration.findUnique({
    where: { industryKey: p.industryKey },
    select: { id: true, publishedVersion: true },
  });
  if (!cfg?.publishedVersion) return;
  const published = await prisma.osConfigurationVersion.findUnique({
    where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } },
    select: { items: true },
  });
  const ops = parseSnapshot(published?.items ?? ([] as Prisma.JsonValue)).filter((o) => o.kind === 'RECORDS' && o.visible && o.schema);

  const existingDemoClients = await prisma.customer.count({
    where: { businessId: p.businessId, email: { endsWith: '@rhythmcanvas.example' } },
  });
  const clients = existingDemoClients
    ? await prisma.customer.findMany({
        where: { businessId: p.businessId, email: { endsWith: '@rhythmcanvas.example' } },
        orderBy: { createdAt: 'asc' },
        take: 20,
      })
    : await Promise.all(Array.from({ length: 20 }, async (_, i) => {
        const corporate = i % 3 === 0;
        return prisma.customer.create({
          data: {
            businessId: p.businessId,
            name: corporate ? `Chennai Creative Partner ${i + 1}` : `Demo Client ${i + 1}`,
            company: corporate ? `Rhythm Canvas Client LLP ${i + 1}` : null,
            phone: `+91 90010 ${String(i + 1).padStart(5, '0')}`,
            email: `demo.client.${i + 1}@rhythmcanvas.example`,
            address: ['Adyar', 'T Nagar', 'Velachery', 'Anna Nagar', 'OMR'][i % 5] + ', Chennai',
            preferences: { artEntertainment: { subcategory, sample: true, corporate } },
          },
        });
      }));

  let projects = await prisma.project.findMany({
    where: { businessId: p.businessId, code: { startsWith: 'AE-DEMO-' } },
    select: { id: true, code: true, customerId: true },
  });
  if (!projects.length) {
    projects = await Promise.all(Array.from({ length: 15 }, async (_, i) => {
      const active = i < 8;
      const project = await prisma.project.create({
        data: {
          businessId: p.businessId,
          code: `AE-DEMO-${String(i + 1).padStart(4, '0')}`,
          name: `[DEMO] ${subcategory} Project ${i + 1}`,
          description: `[DEMO SAMPLE] Fictional ${subcategory.toLowerCase()} project for Rhythm & Canvas Creative Studio.`,
          customerId: clients[i % clients.length]?.id ?? null,
          managerUserId: p.ownerUserId,
          status: i < 5 ? 'ACTIVE' : i < 10 ? 'COMPLETED' : 'PLANNING',
          priority: i % 4 === 0 ? 'HIGH' : 'MEDIUM',
          startDate: day(-45 + i * 3),
          endDate: day(active ? 30 + i : -5 - i),
          contractValue: 3500 + i * 2500,
          location: 'Chennai, Tamil Nadu',
          progress: i < 5 ? 35 + i * 8 : i < 10 ? 100 : 0,
          customFields: { subcategory, sample: true },
        },
        select: { id: true, code: true, customerId: true },
      });
      await prisma.task.createMany({
        data: Array.from({ length: 25 / 15 + 1 }, (_, t) => {
          const n = i * 2 + t;
          return {
            businessId: p.businessId,
            projectId: project.id,
            title: `[DEMO] ${['Requirements review', 'Artist assignment', 'Rehearsal', 'Client approval', 'Final delivery'][n % 5]}`,
            status: i < 5 && t < 2 ? 'IN_PROGRESS' : i < 10 ? 'DONE' : 'TODO',
            priority: t === 0 ? 'HIGH' : 'MEDIUM',
            assigneeUserId: p.ownerUserId,
            dueDate: day(15 + n),
          } as Prisma.TaskCreateManyInput;
        }),
      });
      return project;
    }));
  }

  const existingRecordCount = await prisma.csRecord.count({
    where: { businessId: p.businessId, moduleKey: { startsWith: 'ae-' }, title: { startsWith: '[DEMO]' } },
  });
  if (existingRecordCount > 0) return;

  const byKey = new Map(ops.map((o) => [o.key, o]));
  const pushRows: Record<string, { title: string; status: string; data: Record<string, unknown>; due: number | null; customerIndex: number }[]> = {};
  const push = (key: string, title: string, status: string, data: Record<string, unknown>, due: number | null = null, customerIndex = 0) =>
    (pushRows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due, customerIndex });

  for (let i = 0; i < 25; i++) {
    const status = ['NEW_ENQUIRY', 'FOLLOW_UP', 'QUOTATION_SENT', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NOT_INTERESTED'][i % 7];
    push('ae-enquiries', `Enquiry ${i + 1} · ${subcategory}`, status,
      { contact_name: `Demo Client ${i % 20 + 1}`, phone: `+91 90010 ${String(i % 20 + 1).padStart(5, '0')}`, email: `demo.client.${i % 20 + 1}@rhythmcanvas.example`, subcategory, service: SERVICES[subSlug]?.[0] ?? 'Custom Service', event_type: i % 2 ? 'Corporate' : 'Private', event_location: 'Chennai, Tamil Nadu', audience_size: 50 + i * 10, preferred_date: ymd(10 + i), preferred_time: '18:00', budget: SERVICES[subSlug]?.[1] ?? 10000, requirements: '[DEMO] Fictional event requirements.', follow_up: 'Follow-up scheduled.', quotation_ref: `AE-Q-${String(i + 1).padStart(4, '0')}` },
      10 + i, i % 20);
  }

  for (let i = 0; i < 5; i++) {
    const [name, price, pricing, equipment] = i === 0 ? SERVICES[subSlug] ?? ['Custom Service', 10000, 'Fixed Price', 'Standard equipment'] : [`${subcategory} Service ${i + 1}`, 5000 + i * 2500, 'Fixed Price', 'Equipment as agreed'];
    push('ae-services', name, i === 4 ? 'UNPUBLISHED' : 'PUBLISHED',
      { item_type: 'Service', title: name, category: subcategory, description: `[DEMO] Fictional ${name} for Chennai clients.`, duration: i % 2 ? '3 hours' : '1 day', pricing_type: pricing, price, performance_type: subcategory === 'Artist' ? 'Live / studio' : 'Live performance', artist_requirements: 'One lead artist and approved supporting team', equipment_requirements: equipment, licensing_terms: 'Demo-only usage terms; editable.' });
  }
  for (let i = 0; i < 10; i++) {
    push('ae-services', `${subcategory} Portfolio ${i + 1}`, i % 3 ? 'PUBLISHED' : 'UNPUBLISHED',
      { item_type: 'Portfolio item', title: `${subcategory} Portfolio ${i + 1}`, category: i % 2 ? 'Performance' : 'Artwork', description: '[DEMO] Locally labelled placeholder media.', duration: 'Not applicable', pricing_type: 'Customized Pricing', price: 3000 + i * 1000, media_url: 'https://example.invalid/demo-media', media_type: i % 2 ? 'Video placeholder' : 'Image placeholder', licensing_terms: 'No real or copyrighted media; demo placeholder.' });
  }

  for (let i = 0; i < 5; i++) {
    push('ae-artists', `Demo Artist / Performer ${i + 1}`, i < 3 ? 'AVAILABLE' : 'ASSIGNED',
      { name: `Demo Artist ${i + 1}`, role: subcategory === 'Musicians' ? 'Musician' : subcategory === 'Disc Jockey (DJ)' ? 'DJ' : 'Creative Performer', profile_type: i === 4 ? 'Group' : 'Artist', skills: `${subcategory} performance, client coordination`, experience: `${3 + i} years fictional experience`, working_hours: '10:00 AM - 10:00 PM', subcategory, artist_fee: 5000 + i * 2500, commission: 10 + i, current_assignments: i < 3 ? 'Available' : `AE-DEMO-${String(i + 1).padStart(4, '0')}`, performance_history: '[DEMO] 12 fictional performances.', rating: 4 + (i % 2), feedback: '[DEMO] Fictional client feedback.' });
  }
  for (let i = 0; i < 3; i++) {
    push('ae-artists', `Demo Team Member ${i + 1}`, i === 0 ? 'ASSIGNED' : 'AVAILABLE',
      { name: `Demo Team Member ${i + 1}`, role: ['Production Coordinator', 'Sound Technician', 'Stage Assistant'][i], profile_type: 'Team Member', skills: 'Scheduling, coordination and event support', experience: `${2 + i} years fictional experience`, working_hours: '9:00 AM - 7:00 PM', subcategory, artist_fee: 3000 + i * 1000, commission: 5, current_assignments: i === 0 ? 'Upcoming events' : 'Available', performance_history: '[DEMO] Fictional assignments.', rating: 4, feedback: '[DEMO] Fictional feedback.' });
  }

  for (let i = 0; i < 25; i++) {
    const statuses = ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'UNDER_REVIEW', 'REVISION_REQUIRED', 'APPROVED', 'COMPLETED'];
    push('ae-production', `Creative Task ${i + 1}`, statuses[i % statuses.length],
      { project_ref: `AE-DEMO-${String(i % 15 + 1).padStart(4, '0')}`, deliverable: `${subcategory} Deliverable ${i + 1}`, assigned_artist: `Demo Artist ${(i % 5) + 1}`, task_type: i % 5 === 1 ? 'Rehearsal' : i % 5 === 3 ? 'Revision' : 'Creative work', requirements: '[DEMO] Client requirements and supporting notes.', milestone: `Milestone ${(i % 4) + 1}`, due_date: ymd(5 + i), supporting_media: '[DEMO] Placeholder media reference.', review_notes: i >= 12 ? '[DEMO] Approved for final delivery.' : '[DEMO] Review pending.', revision_count: i % 5 === 4 ? 2 : 0, satisfaction: i >= 18 ? 5 : 4 },
      5 + i, i % 20);
  }

  for (let i = 0; i < 10; i++) {
    const status = i < 3 ? 'AVAILABLE' : i < 6 ? 'RESERVED' : i === 7 ? 'MAINTENANCE' : 'ALLOCATED';
    push('ae-equipment', `Demo Equipment ${i + 1}`, status,
      { resource_code: `AE-EQP-${String(i + 1).padStart(4, '0')}`, name: ['PA Speaker', 'Lighting Kit', 'DJ Controller', 'Microphone', 'Canvas Set', 'Projector', 'Costume Kit', 'Art Materials', 'Instrument Kit', 'Transport Case'][i], category: i < 6 ? 'Audio' : i === 4 ? 'Art Material' : 'Accessory', quantity: i === 7 ? 0 : 1 + i % 4, reorder_level: 2, supplier: `Demo Supplier ${(i % 3) + 1}`, allocation: i >= 6 ? `AE-DEMO-${String(i + 1).padStart(4, '0')}` : 'Not allocated', allocated_from: ymd(i - 2), allocated_to: ymd(i + 8), maintenance_due: ymd(30 + i), return_due: ymd(i + 8), damage_repair: i === 7 ? '[DEMO] Inspection and repair scheduled.' : '[DEMO] No damage.', rental: i % 2 ? 'Rented' : 'Owned', rental_charge: i % 2 ? 1500 : 0 });
  }

  for (let i = 0; i < 20; i++) {
    const status = i < 5 ? 'APPROVED' : i < 9 ? 'SENT' : i < 13 ? 'PARTIALLY_PAID' : i < 17 ? 'PAID' : 'UNPAID';
    const total = 10000 + i * 2500;
    push('ae-billing', `Quotation / Invoice ${i + 1}`, status,
      { document_type: i < 12 ? 'Quotation' : 'Invoice', reference: `AE-BILL-${String(i + 1).padStart(4, '0')}`, client: `Demo Client ${i % 20 + 1}`, project_ref: `AE-DEMO-${String(i % 15 + 1).padStart(4, '0')}`, subtotal: total, discount_percent: i % 4, tax_percent: 18, total: Math.round(total * 1.18 * (1 - (i % 4) / 100)), amount_paid: i < 13 ? Math.round(total * 0.3) : i < 17 ? total : 0, balance: i < 13 ? Math.round(total * 0.7) : i < 17 ? 0 : total, payment_method: ['Cash', 'UPI', 'Card', 'Bank Transfer'][i % 4], due_date: ymd(15 + i), line_items: '[DEMO] Service, equipment and operational charges.', notes: '[DEMO] Fictional financial record.' },
      15 + i, i % 20);
  }

  for (const [key, items] of Object.entries(pushRows)) {
    const op = byKey.get(key);
    if (!op?.schema) continue;
    const schema = op.schema as RecordSchema;
    for (const [index, item] of items.entries()) {
      const candidate = Object.fromEntries(Object.entries(item.data).filter(([field]) => schema.fields.some((f) => f.key === field)));
      const data = validateData(schema, candidate);
      await prisma.csRecord.create({
        data: {
          businessId: p.businessId,
          moduleKey: key,
          number: index + 1,
          title: item.title,
          status: item.status,
          customerId: schema.client === 'none' ? null : clients[item.customerIndex]?.id ?? null,
          ownerUserId: p.ownerUserId,
          dueDate: item.due ? day(item.due) : null,
          createdById: p.ownerUserId,
          updatedById: p.ownerUserId,
          data: data as Prisma.InputJsonValue,
          searchText: searchTextFor(schema, item.title, data),
        },
      });
    }
  }
}
