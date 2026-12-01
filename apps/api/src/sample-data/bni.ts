import { Prisma } from '@prisma/client';
import { BNI_CATALOG } from '../bni/bni-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const keys = BNI_CATALOG.map((m) => m.key);
const CHAPTER = 'Chennai Achievers Chapter (sample)';

const MEMBERS = [
  ['Aarav Demo', 'Demo Realty', 'Residential real estate', 'President', 'Power team'], ['Diya Sample', 'Sample Interiors', 'Interior design', 'Member', 'Power team'],
  ['Kabir Fiction', 'Fiction Home Loans', 'Home loans', 'Vice President', 'Power team'], ['Meera Example', 'Example Legal', 'Property lawyer', 'Secretary / Treasurer', 'Contact sphere'],
  ['Nila Placeholder', 'Placeholder CA Services', 'Chartered accountant', 'Member', 'Contact sphere'], ['Rohan Demo', 'Demo Insurance', 'General insurance', 'Member', 'Chapter member'],
  ['Tara Sample', 'Sample Digital', 'Digital marketing', 'Education coordinator', 'Contact sphere'], ['Vihaan Fiction', 'Fiction Print Works', 'Printing', 'Member', 'Chapter member'],
  ['Anya Example', 'Example Events', 'Event management', 'Visitor host', 'Chapter member'], ['Kiran Placeholder', 'Placeholder IT', 'IT services', 'Member', 'Chapter member'],
  ['Ira Demo', 'Demo Wellness', 'Physiotherapy', 'Member', 'Chapter member'], ['Arjun Sample', 'Sample Solar', 'Solar installation', 'Mentor', 'Contact sphere'],
  ['Leela Fiction', 'Fiction Travels', 'Travel agency', 'Member', 'Chapter member'], ['Dev Example', 'Example Electricals', 'Electrical contractor', 'Member', 'Power team'],
  ['Maya Placeholder', 'Placeholder Photography', 'Photography', 'Member', 'Chapter member'],
] as const;
const CONTACTS = ['Suresh Prospect', 'Priya Lead', 'Manoj Contact', 'Revathi Client', 'Ajay Enquiry', 'Kavya Prospect', 'Hari Lead', 'Shalini Contact', 'Naveen Client', 'Deepa Enquiry', 'Gokul Prospect', 'Janani Lead'];
const VISITORS = [['Rahul Guest', 'Guest Architects', 'Architecture'], ['Swathi Visitor', 'Visitor Pharma', 'Pharmacy'], ['Bala Guest', 'Guest Caterers', 'Catering'], ['Nisha Visitor', 'Visitor HR', 'HR consulting'], ['Vikram Guest', 'Guest Motors', 'Car dealer'], ['Pooja Visitor', 'Visitor Boutique', 'Fashion boutique']] as const;
const TRAININGS = [['Member Success Program', 'Member success program', 2], ['Chapter education slot: GAINS', 'Chapter education slot', 1], ['Referral temperature podcast', 'Podcast / video', 1], ['Presentation skills workshop', 'Workshop', 2], ['Leadership team training', 'Leadership training', 3], ['Asking for specific referrals', 'Chapter education slot', 1]] as const;

/** Additive idempotent sample set for a BNI demo business. */
export async function fillBniSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });
  const members = MEMBERS.map((m, i) => ({ id: `MBR-${String(i + 1).padStart(3, '0')}`, name: m[0], company: m[1], category: m[2], role: m[3], rel: m[4] }));

  members.forEach((m, i) => add('bn-members', `${m.id} · ${m.name} · ${m.category}`, i === 9 ? 'RENEWAL_DUE' : m.rel === 'Power team' ? 'POWER_TEAM' : 'ACTIVE', {
    member_id: m.id, full_name: m.name, company: m.company, business_category: m.category, chapter: CHAPTER, chapter_role: m.role, email: `bni.member${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55540 ${String(i + 1).padStart(5, '0')}`,
    relationship: m.rel, joined_date: date(-700 + i * 40), renewal_date: date(i === 9 ? 20 : 60 + i * 15), ideal_referral: `[DEMO] Looking for introductions to people who need ${m.category.toLowerCase()}.`,
  }));

  for (let i = 0; i < 24; i++) {
    const m = members[i % members.length], given = i % 2 === 0, offset = -(i * 2);
    const status = i < 4 ? 'PASSED' : ['CONTACTED', 'IN_DISCUSSION', 'CLOSED_WON', 'CLOSED_WON', 'NOT_CONVERTED'][i % 5];
    add('bn-referrals', `REF-${String(i + 1).padStart(3, '0')} · ${given ? 'To' : 'From'} ${m.name} · ${CONTACTS[i % CONTACTS.length]}`, status, {
      direction: given ? 'Given' : 'Received', referral_code: `REF-${String(i + 1).padStart(3, '0')}`, member_id: m.id, member_name: m.name, referral_type: i % 4 === 3 ? 'Inside (within chapter)' : 'Outside (external contact)',
      contact_name: CONTACTS[i % CONTACTS.length], contact_phone: `+91 55541 ${String(i + 1).padStart(5, '0')}`, temperature: ['3 - Expecting a call', '4 - Introduced', '5 - Meeting set up', '2 - Contact details'][i % 4], referral_date: date(offset),
      estimated_value: 25000 + i * 7500, requirement: `[DEMO] Needs ${given ? m.category.toLowerCase() : 'our services'}; fictional referral.`,
    }, offset + 7);
  }

  for (let i = 0; i < 14; i++) {
    const m = members[(i + 1) % members.length], offset = i < 4 ? 2 + i * 2 : -(i * 3);
    add('bn-one-to-ones', `1-2-1 · ${m.name} · ${date(offset)}`, offset > 0 ? (i === 2 ? 'RESCHEDULED' : 'SCHEDULED') : i % 7 === 6 ? 'CANCELLED' : 'COMPLETED', {
      member_id: m.id, member_name: m.name, member_company: m.company, meeting_date: date(offset), meeting_time: `${String(10 + (i % 7)).padStart(2, '0')}:00`, mode: ['In person', 'Video call', 'In person', 'Phone'][i % 4], location: i % 2 ? 'Coffee shop, T. Nagar (sample)' : 'Member office (sample)',
      discussion: offset > 0 ? undefined : `[DEMO] Exchanged GAINS; learned ${m.name}'s ideal customer in ${m.category.toLowerCase()}.`, referral_opportunities: offset > 0 ? undefined : 'Two possible introductions identified.', next_follow_up: date(offset + 21),
    }, offset);
  }

  const meetingDays = [-28, -21, -14, -7, 0, 7];
  meetingDays.forEach((offset, i) => add('bn-meetings', `Chapter meeting · ${date(offset)}`, offset > 0 ? 'SCHEDULED' : 'PRESENT', { record_type: 'Chapter meeting', meeting_date: date(offset), chapter: CHAPTER, venue: 'Sample Hotel Banquet Hall, Chennai', feature_presenter: members[i % members.length].name, notes: offset > 0 ? undefined : '[DEMO] Weekly meeting held; referrals and visitors recorded.' }, offset));
  meetingDays.filter((offset) => offset <= 0).forEach((offset, i) => add('bn-meetings', `Attendance · ${date(offset)}`, ['PRESENT', 'PRESENT', 'LATE', 'SUBSTITUTE_SENT', 'PRESENT'][i], {
    record_type: 'Attendance', meeting_date: date(offset), chapter: CHAPTER, member_id: 'SELF', member_name: 'Me (demo member)', substitute_name: i === 3 ? 'Ravi Substitute' : undefined, weekly_presentation: '[DEMO] This week I am looking for introductions to facility managers of apartment complexes.',
  }, offset));

  VISITORS.forEach((v, i) => add('bn-visitors', `${v[0]} · ${v[2]}`, ['ATTENDED', 'APPLIED', 'JOINED', 'INVITED', 'ATTENDED', 'NOT_INTERESTED'][i], { visitor_name: v[0], company: v[1], business_category: v[2], phone: `+91 55542 ${String(i + 1).padStart(5, '0')}`, email: `bni.visitor${String(i + 1).padStart(3, '0')}@example.invalid`, invited_by: members[i * 2].name, visit_date: date(i === 3 ? 7 : -(i * 5)), category_open: i === 5 ? 'No' : 'Yes', feedback: '[DEMO] Fictional visitor.' }, i === 3 ? 7 : 3));

  for (let i = 0; i < 10; i++) {
    const m = members[(i * 2) % members.length];
    add('bn-closed-business', `TYFCB · ${m.name} · ₹${(40000 + i * 15000).toLocaleString('en-IN')}`, i === 7 ? 'DISPUTED' : i % 3 ? 'VERIFIED' : 'REPORTED', { direction: i % 3 === 2 ? 'Given (I referred)' : 'Received (I earned)', referral_code: `REF-${String(i * 2 + 1).padStart(3, '0')}`, member_id: m.id, member_name: m.name, amount: 40000 + i * 15000, business_type: i % 4 === 0 ? 'Repeat' : 'New', closed_date: date(-(i * 6 + 2)), notes: '[DEMO] Sample closed business.' });
  }

  TRAININGS.forEach((t, i) => add('bn-education', `${t[0]}`, i === 5 ? 'PLANNED' : 'COMPLETED', { course_name: t[0], course_type: t[1], session_date: date(i === 5 ? 10 : -(i * 12 + 3)), ceu_credits: t[2], trainer: i % 2 ? members[6].name : 'Regional trainer (sample)', key_learnings: i === 5 ? undefined : '[DEMO] Be specific when asking for referrals.' }, i === 5 ? 10 : undefined));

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
      await tx.csRecordEvent.create({ data: { businessId: p.businessId, recordId: record.id, kind: 'CREATED', content: `${op.label} demo record created`, actorUserId: p.ownerUserId } });
    }
  }
}
