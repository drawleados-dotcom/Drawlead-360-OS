import { Prisma } from '@prisma/client';
import { ORGANIZATIONS_CATALOG } from '../organizations/organizations-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

export const ORGANIZATIONS_DEMO_NAME = 'CommonGround Community Network';
export const ORGANIZATIONS_DEMO_BRANCH = 'CommonGround Chennai Chapter';

const DAY = 86_400_000;

/** Vocabulary that makes the same six operations read naturally for each sub-category. */
interface Flavor { events: [string, string][]; programs: [string, string, number][]; contribution: string[]; tasks: string[]; plans: string[] }
const FLAVOR: Record<string, Flavor> = {
  'chambers-associations': {
    events: [['Monthly members meet', 'Chapter meeting'], ['Industry networking evening', 'Networking'], ['Annual general meeting', 'AGM / General body'], ['GST and compliance seminar', 'Seminar / Workshop'], ['Trade delegation briefing', 'Committee meeting'], ['Export promotion workshop', 'Seminar / Workshop']],
    programs: [['Trade Expo 2027 sponsorship drive', 'Campaign', 1_500_000], ['MSME digital adoption program', 'Program', 600_000], ['Policy advocacy committee', 'Committee', 0], ['Skill development scholarship fund', 'Campaign', 800_000]],
    contribution: ['Sponsorship', 'Sponsorship', 'Donation', 'Membership contribution', 'Grant'],
    tasks: ['Send renewal reminder', 'Share event sponsorship deck', 'Follow up on trade enquiry', 'Confirm AGM quorum', 'Thank sponsor'],
    plans: ['Corporate', 'Corporate', 'Individual', 'Patron', 'Life'],
  },
  'givers-gain': {
    events: [['Weekly chapter meeting', 'Chapter meeting'], ['Visitors day', 'Networking'], ['1-2-1 power session', 'Networking'], ['Member education slot', 'Seminar / Workshop'], ['Leadership team meeting', 'Committee meeting'], ['Regional business mixer', 'Networking']],
    programs: [['Visitor drive - grow to 40 members', 'Campaign', 800_000], ['Referral quality program', 'Program', 0], ['Charity cricket for a cause', 'Campaign', 600_000], ['Power team: home services', 'Committee', 0]],
    contribution: ['Referral business', 'Referral business', 'Referral business', 'Donation', 'Membership contribution'],
    tasks: ['Pass referral to member', 'Schedule 1-2-1', 'Follow up on visitor', 'Record thank-you for closed business', 'Send renewal reminder'],
    plans: ['Chapter seat', 'Chapter seat', 'Chapter seat', 'Individual', 'Corporate'],
  },
  'non-profits-fundraising-organizations': {
    events: [['Charity gala dinner', 'Fundraiser'], ['Volunteer orientation', 'Community outreach'], ['Board of trustees meeting', 'Committee meeting'], ['Community health camp', 'Community outreach'], ['Donor appreciation evening', 'Fundraiser'], ['Annual general body', 'AGM / General body']],
    programs: [['Education for every child appeal', 'Campaign', 2_500_000], ['Clean water wells project', 'Campaign', 1_800_000], ['Weekend meal program', 'Program', 900_000], ['Tree plantation volunteer drive', 'Volunteer drive', 0]],
    contribution: ['Donation', 'Donation', 'Pledge', 'Grant', 'Sponsorship'],
    tasks: ['Send donor thank-you', 'Issue 80G receipt', 'Follow up on pledge', 'Prepare grant report', 'Brief volunteers'],
    plans: ['Individual', 'Patron', 'Life', 'Student', 'Corporate'],
  },
  other: {
    events: [['Members meeting', 'Chapter meeting'], ['Community meetup', 'Networking'], ['Annual general meeting', 'AGM / General body'], ['Fundraising night', 'Fundraiser'], ['Committee review', 'Committee meeting'], ['Outreach day', 'Community outreach']],
    programs: [['Annual fundraising appeal', 'Campaign', 1_000_000], ['Member welfare program', 'Program', 400_000], ['Events committee', 'Committee', 0], ['Community support drive', 'Volunteer drive', 600_000]],
    contribution: ['Donation', 'Sponsorship', 'Membership contribution', 'Pledge', 'Grant'],
    tasks: ['Send renewal reminder', 'Follow up with member', 'Prepare event checklist', 'Thank contributor', 'Update member records'],
    plans: ['Individual', 'Corporate', 'Patron', 'Life', 'Student'],
  },
};
const PEOPLE = [
  ['Anand Demo', 'Anand Sample Textiles', 'Textiles'], ['Bhavya Sample', 'Bhavya Fiction Interiors', 'Interior design'], ['Chandru Fiction', 'Chandru Example Logistics', 'Logistics'],
  ['Deepa Example', 'Deepa Placeholder Clinic', 'Healthcare'], ['Ezhil Placeholder', 'Ezhil Demo Realty', 'Real estate'], ['Fathima Demo', 'Fathima Sample Bakes', 'Food & bakery'],
  ['Ganesh Sample', 'Ganesh Fiction Auditors', 'Chartered accountancy'], ['Hema Fiction', 'Hema Example Events', 'Event management'], ['Irfan Example', 'Irfan Placeholder IT', 'IT services'],
  ['Janani Placeholder', 'Janani Demo Studio', 'Photography'], ['Kumar Demo', 'Kumar Sample Motors', 'Automobile'], ['Latha Sample', 'Latha Fiction Legal', 'Legal services'],
  ['Mohan Fiction', 'Mohan Example Builders', 'Construction'], ['Nisha Example', 'Nisha Placeholder Travels', 'Travel'], ['Prakash Placeholder', 'Prakash Demo Insurance', 'Insurance'],
  ['Rekha Demo', 'Rekha Sample Boutique', 'Fashion retail'], ['Senthil Sample', 'Senthil Fiction Solar', 'Solar energy'], ['Tamil Fiction', 'Tamil Example Printers', 'Printing'],
  ['Usha Example', 'Usha Placeholder Academy', 'Education'], ['Vasanth Placeholder', 'Vasanth Demo Foods', 'Catering'],
] as const;
const TYPES = ['Member', 'Member', 'Member', 'Donor', 'Member', 'Sponsor', 'Member', 'Volunteer', 'Member', 'Partner'];
const TEAM = ['Meera Demo', 'Arun Sample', 'Kavitha Fiction', 'Raj Example'];
const VENUES = ['CommonGround Chennai Chapter hall', 'Hotel Sample Grand, Chennai', 'Video call (sample link)', 'Community Example Centre, Adyar'];

type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`;
const keys = ORGANIZATIONS_CATALOG.map((m) => m.key);

/** Delete only explicitly marked demo records in the Organizations operation modules. */
export async function resetOrganizationsDemoRecords(tx: Tx, businessId: string): Promise<number> {
  return (await tx.csRecord.deleteMany({ where: { businessId, moduleKey: { in: keys }, title: { startsWith: '[DEMO]' } } })).count;
}

/** Additive idempotent sample set for the dedicated Organizations & Others demo organization. */
export async function fillOrganizationsSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }, forceDemo = false): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;
  const fl = FLAVOR[p.industryKey.split('.').slice(1).join('.')] ?? FLAVOR.other;
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });

  // Members, donors, sponsors, volunteers and partners.
  PEOPLE.forEach(([name, org, category], i) => {
    const type = TYPES[i % TYPES.length];
    add('org-members-contacts', `${code('MEM', i + 1)} · ${name}`, i === 6 ? 'LAPSED' : i === 17 ? 'PROSPECT' : 'ACTIVE', { member_type: type, member_code: code('MEM', i + 1), full_name: name, organisation: org, business_category: category, email: `org.member${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55540 ${String(i + 1).padStart(5, '0')}`, city: ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli'][i % 4], joined_date: date(i < 4 ? -5 - i * 6 : -60 - i * 25), notes: '[DEMO] Fictional member record for the CommonGround sample workspace.' });
  });

  // Memberships and dues, with some renewals coming up and a few overdue.
  const members = PEOPLE.filter((_, i) => TYPES[i % TYPES.length] === 'Member');
  members.forEach(([name], i) => {
    const plan = fl.plans[i % fl.plans.length];
    const fee = { Individual: 12_000, Corporate: 45_000, Patron: 75_000, Life: 150_000, Student: 3_000, 'Chapter seat': 36_000 }[plan] ?? 12_000;
    const renewal = [8, 21, -6, 120, 200, 15, 260, -12, 300, 90, 160, 45][i % 12];
    const status = renewal < 0 ? 'OVERDUE' : renewal <= 30 ? 'RENEWAL_DUE' : 'ACTIVE';
    const idx = PEOPLE.findIndex(([n]) => n === name);
    add('org-memberships-dues', `${code('MSH', i + 1)} · ${name} · ${plan}`, status, { membership_code: code('MSH', i + 1), member_code: code('MEM', idx + 1), member_name: name, plan, fee, amount_paid: status === 'ACTIVE' ? fee : i % 3 === 0 ? Math.round(fee / 2) : 0, start_date: date(renewal - 365), renewal_date: date(renewal), payment_mode: ['UPI', 'Bank transfer', 'Cheque', 'Card'][i % 4], notes: '[DEMO] Fictional membership and dues record.' }, renewal);
  });

  // Events: a few held in the past (with attendance) and a calendar of upcoming ones.
  const eventOffsets = [-40, -26, -12, -5, 2, 6, 9, 13, 20, 27];
  eventOffsets.forEach((offset, i) => {
    const [name, type] = fl.events[i % fl.events.length];
    const done = offset < 0, expected = 25 + (i * 17) % 120;
    add('org-events-meetings', `${code('EVT', i + 1)} · ${name}`, done ? 'COMPLETED' : ['REGISTRATION_OPEN', 'CONFIRMED', 'PLANNED'][i % 3], { event_type: type, event_code: code('EVT', i + 1), event_date: date(offset), start_time: ['07:00', '18:30', '10:00', '16:00'][i % 4], venue: VENUES[i % VENUES.length], organiser: TEAM[i % TEAM.length], expected_attendees: expected, actual_attendees: done ? Math.round(expected * (0.75 + (i % 3) * 0.1)) : undefined, registration_fee: type === 'Fundraiser' ? 2_500 : type === 'Networking' ? 500 : 0, notes: '[DEMO] Fictional agenda: welcome, member updates, featured talk and networking.' }, offset);
  });

  // Programs and campaigns with fundraising goals.
  fl.programs.forEach(([name, type, goal], i) => {
    add('org-programs-campaigns', `${code('PRG', i + 1)} · ${name}`, ['ACTIVE', 'ACTIVE', 'ACTIVE', 'PLANNED'][i], { program_type: type, program_code: code('PRG', i + 1), lead: TEAM[i % TEAM.length], start_date: date(-120 + i * 20), end_date: date(60 + i * 30), goal_amount: goal || undefined, volunteers: 6 + i * 9, beneficiaries: [500, 1200, 80, 300][i], description: `[DEMO] ${name}: fictional objectives, milestones and outcomes.` }, 60 + i * 30);
  });

  // Contributions spread over the last six months, linked to campaigns.
  const campaignCodes = fl.programs.map((pr, i) => (pr[2] > 0 ? code('PRG', i + 1) : null)).filter((c): c is string => c != null);
  for (let i = 0; i < 30; i++) {
    const [name, org] = PEOPLE[(i * 7) % PEOPLE.length];
    const type = fl.contribution[i % fl.contribution.length];
    const amount = (type === 'Grant' ? 150_000 : type === 'Sponsorship' ? 75_000 : type === 'Referral business' ? 40_000 : 5_000) + ((i * 7919) % 20) * 2_500;
    const status = i >= 26 ? (i % 2 ? 'PLEDGED' : 'PENDING') : i === 25 ? 'CANCELLED' : 'RECEIVED';
    const received = -Math.floor(i * 5.8);
    add('org-fundraising-contributions', `${code('CTB', i + 1)} · ${type} · ${i % 3 ? name : org}`, status, { contribution_type: type, reference_code: code('CTB', i + 1), contributor_name: i % 3 ? name : org, campaign_code: i % 2 === 0 ? campaignCodes[(i / 2) % campaignCodes.length] : undefined, amount, contribution_date: status === 'RECEIVED' ? date(received) : undefined, expected_date: status === 'RECEIVED' ? undefined : date(5 + (i % 4) * 7), payment_mode: ['UPI', 'Bank transfer', 'Cheque', 'Card'][i % 4], receipt_number: status === 'RECEIVED' ? `SAMPLE/RCPT/${String(i + 1).padStart(4, '0')}` : undefined, notes: '[DEMO] Fictional contribution record.' }, status === 'RECEIVED' ? undefined : 5 + (i % 4) * 7);
  }

  // Tasks and follow-ups, a few overdue.
  for (let i = 0; i < 14; i++) {
    const offset = [-4, -1, 0, 2, 5, 9, 14][i % 7];
    const title = fl.tasks[i % fl.tasks.length];
    add('org-tasks-followups', `${code('TSK', i + 1)} · ${title}`, i % 6 === 5 ? 'COMPLETED' : ['OPEN', 'IN_PROGRESS', 'WAITING'][i % 3], { task_type: ['Follow-up', 'Referral', 'Renewal reminder', 'Donor thank-you', 'Event preparation'][i % 5], task_code: code('TSK', i + 1), related_to: i % 2 ? PEOPLE[i][0] : code('EVT', (i % 10) + 1), task_priority: ['Normal', 'High', 'Urgent', 'Low'][i % 4], assigned_to: TEAM[i % TEAM.length], task_due_date: date(offset), notes: '[DEMO] Fictional follow-up task.' }, offset);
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
