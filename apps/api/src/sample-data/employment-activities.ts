import { Prisma } from '@prisma/client';
import { EMPLOYMENT_ACTIVITIES_CATALOG } from '../employment-activities/employment-activities-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

export const EMPLOYMENT_ACTIVITIES_DEMO_NAME = 'TalentBridge Employment Services';
export const EMPLOYMENT_ACTIVITIES_DEMO_BRANCH = 'TalentBridge Chennai Office';

const DAY = 86_400_000;
/** Services each sub-category typically delivers to its clients. */
const SERVICES: Record<string, string[]> = {
  'administrative-services': ['Office administration support', 'Data entry and records upkeep', 'Front desk staffing', 'Payroll administration', 'Document processing'],
  'employment-agency': ['Permanent placement', 'Temporary staffing', 'Contract staffing', 'Bulk hiring drive', 'Shift workforce supply'],
  'employment-law-consultant': ['Employment contract review', 'Policy handbook drafting', 'Disciplinary process advice', 'Labour compliance audit', 'Termination process advice'],
  'employment-of-foreign-workers': ['Work permit application', 'Visa documentation', 'Pre-departure orientation', 'Medical and police clearance', 'Arrival and onboarding'],
  'human-resources': ['HR policy setup', 'Performance review cycle', 'Onboarding programme', 'Payroll and attendance setup', 'Employee engagement survey'],
  recruiter: ['Executive search', 'Technical hiring', 'Campus recruitment', 'Sales team hiring', 'Leadership hiring'],
  'virtual-assistant': ['Inbox and calendar management', 'Travel arrangements', 'Research support', 'Customer support desk', 'Bookkeeping assistance'],
  other: ['Employment advisory', 'Workforce planning', 'Staffing support', 'Hiring support', 'Employee documentation'],
};
const CLIENTS = [
  ['CLI-001', 'Harbor Fiction Logistics', 'Anita Demo', 'HR Manager'], ['CLI-002', 'Bluepeak Sample Technologies', 'Rahul Sample', 'Talent Lead'],
  ['CLI-003', 'Greenleaf Example Foods', 'Priya Fiction', 'Operations Head'], ['CLI-004', 'Northstar Placeholder Hospitals', 'Vikram Example', 'Admin Director'],
  ['CLI-005', 'Coastline Demo Retail', 'Sneha Placeholder', 'Store Operations Manager'], ['CLI-006', 'Silverline Sample Finance', 'Karthik Demo', 'People Partner'],
  ['CLI-007', 'Urban Fiction Constructions', 'Lakshmi Sample', 'Project HR'], ['CLI-008', 'Brightpath Example Education', 'Manoj Fiction', 'Principal'],
  ['CLI-009', 'Sunrise Placeholder Hotels', 'Divya Example', 'HR Executive'], ['CLI-010', 'Vertex Demo Manufacturing', 'Suresh Placeholder', 'Plant HR Head'],
] as const;
const TEAM = ['Meena Demo', 'Arjun Sample', 'Kavya Fiction', 'Naveen Example', 'Revathi Placeholder'];
const JOBS = ['Warehouse Supervisor', 'Software Engineer', 'Accounts Executive', 'Staff Nurse', 'Store Manager', 'Sales Executive', 'Site Engineer', 'Teacher', 'Front Office Associate', 'Machine Operator', 'HR Executive', 'Customer Support Associate'];
const SKILLS = ['Inventory, team handling', 'TypeScript, SQL', 'Tally, GST filing', 'Patient care, ICU', 'Retail operations', 'B2B sales, CRM', 'AutoCAD, site safety', 'Lesson planning', 'Guest relations', 'CNC operation', 'Payroll, onboarding', 'Voice and chat support'];
const CANDIDATES = ['Aditi Demo', 'Bharath Sample', 'Charu Fiction', 'Dinesh Example', 'Elena Placeholder', 'Farhan Demo', 'Gayathri Sample', 'Harish Fiction', 'Indu Example', 'Jagan Placeholder', 'Keerthi Demo', 'Lokesh Sample', 'Madhu Fiction', 'Nandini Example', 'Omkar Placeholder', 'Pooja Demo', 'Rakesh Sample', 'Shalini Fiction', 'Tarun Example', 'Uma Placeholder', 'Varun Demo', 'Yamini Sample', 'Zaid Fiction', 'Abinaya Example', 'Bala Placeholder'];

type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const code = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`;
const keys = EMPLOYMENT_ACTIVITIES_CATALOG.map((m) => m.key);

/** Delete only explicitly marked demo records in the Employment Activities operation modules. */
export async function resetEmploymentActivitiesDemoRecords(tx: Tx, businessId: string): Promise<number> {
  return (await tx.csRecord.deleteMany({ where: { businessId, moduleKey: { in: keys }, title: { startsWith: '[DEMO]' } } })).count;
}

/** Additive idempotent sample set for the dedicated Employment Activities demo organization. */
export async function fillEmploymentActivitiesSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }, forceDemo = false): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;
  const sub = p.industryKey.split('.').slice(1).join('.');
  const services = SERVICES[sub] ?? SERVICES.other;
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });

  // Clients and their contact people.
  CLIENTS.forEach(([id, company, contact, role], i) => {
    add('ea-clients-contacts', `${id} · ${company}`, i === 8 ? 'ON_HOLD' : 'ACTIVE', { record_type: 'Client', client_code: id, company_name: company, contact_name: contact, role, email: `employment.client${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55530 ${String(i + 1).padStart(5, '0')}`, website: `https://client${i + 1}.example.invalid`, notes: '[DEMO] Fictional client organisation for the TalentBridge sample workspace.' });
    add('ea-clients-contacts', `${code('CON', i + 1)} · ${contact}`, 'ACTIVE', { record_type: 'Contact', client_code: id, company_name: company, contact_name: contact, role, email: `employment.contact${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55531 ${String(i + 1).padStart(5, '0')}` });
  });

  // Services and assignments.
  for (let i = 0; i < 15; i++) {
    const client = CLIENTS[i % CLIENTS.length], offset = [-10, 7, 14, 21, -3][i % 5];
    add('ea-services-assignments', `${code(i < 5 ? 'SRV' : 'ASG', i + 1)} · ${services[i % services.length]}`, ['ACTIVE', 'IN_PROGRESS', 'PROPOSED', 'IN_PROGRESS', 'COMPLETED'][i % 5], { record_type: i < 5 ? 'Service' : 'Assignment', reference_code: code(i < 5 ? 'SRV' : 'ASG', i + 1), client_code: client[0], client_name: client[1], service_name: services[i % services.length], assigned_to: TEAM[i % TEAM.length], start_date: date(-30 + i), service_due_date: date(offset), scope: `[DEMO] ${services[i % services.length]} for ${client[1]}; fictional scope.` }, offset);
  }

  // Projects and activities.
  for (let i = 0; i < 10; i++) {
    const client = CLIENTS[i], offset = 10 + i * 4;
    add('ea-projects-activities', `${code(i < 6 ? 'PRJ' : 'ACT', i + 1)} · ${client[1]} ${['hiring drive', 'onboarding', 'compliance review', 'workforce plan', 'policy update', 'staffing rollout', 'job fair', 'training day', 'audit visit', 'client review'][i]}`, ['IN_PROGRESS', 'PLANNED', 'IN_REVIEW', 'IN_PROGRESS', 'COMPLETED'][i % 5], { record_type: i < 6 ? 'Project' : 'Activity', reference_code: code(i < 6 ? 'PRJ' : 'ACT', i + 1), client_code: client[0], project_name: `${client[1]} engagement`, lead: TEAM[i % TEAM.length], start_date: date(-20 + i), target_date: date(offset), progress: [45, 0, 80, 60, 100][i % 5], description: '[DEMO] Fictional engagement milestones and outcomes.' }, offset);
  }

  // Vacancies first so candidates and interviews can link to them.
  const vacancies = JOBS.map((title, i) => ({ id: code('JOB', i + 1), title, client: CLIENTS[i % CLIENTS.length] }));
  vacancies.forEach((job, i) => add('ea-jobs-vacancies', `${job.id} · ${job.title}`, ['OPEN', 'OPEN', 'ON_HOLD', 'FILLED', 'OPEN', 'DRAFT'][i % 6], { job_code: job.id, client_code: job.client[0], client_name: job.client[1], job_title: job.title, department: ['Operations', 'Engineering', 'Finance', 'Clinical', 'Retail', 'Sales'][i % 6], location: ['Chennai', 'Bengaluru', 'Coimbatore', 'Hyderabad'][i % 4], employment_type: ['Full time', 'Contract', 'Full time', 'Temporary', 'Part time'][i % 5], openings: 1 + (i % 4), opened_date: date(-25 + i), close_date: date(15 + i * 2), requirements: `[DEMO] ${SKILLS[i]}; fictional role requirements.` }, 15 + i * 2));

  // Candidates and applications.
  CANDIDATES.forEach((name, i) => {
    const job = vacancies[i % vacancies.length], followUp = 1 + (i % 10);
    add('ea-candidates-applicants', `${code('CAN', i + 1)} · ${name}`, ['NEW', 'SCREENING', 'SHORTLISTED', 'INTERVIEW', 'OFFER', 'PLACED', 'SCREENING', 'REJECTED'][i % 8], { record_type: i % 3 === 2 ? 'Application' : 'Candidate', candidate_code: code('CAN', i + 1), candidate_name: name, email: `employment.candidate${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55532 ${String(i + 1).padStart(5, '0')}`, job_code: job.id, job_title: job.title, skills: SKILLS[i % SKILLS.length], experience_years: 1 + (i % 12), applied_date: date(-20 + (i % 15)), next_follow_up: date(followUp), profile_notes: '[DEMO] Fictional candidate profile; contact details use reserved sample values.' }, followUp);
  });

  // Interviews and assessments.
  for (let i = 0; i < 12; i++) {
    const cand = CANDIDATES[i], job = vacancies[i % vacancies.length], offset = [-4, -1, 1, 2, 4, 7][i % 6];
    const done = offset < 0;
    add('ea-interviews-assessments', `${code('INT', i + 1)} · ${cand} · ${job.title}`, done ? 'COMPLETED' : ['SCHEDULED', 'CONFIRMED', 'RESCHEDULED'][i % 3], { interview_code: code('INT', i + 1), candidate_code: code('CAN', i + 1), candidate_name: cand, job_code: job.id, job_title: job.title, interview_date: date(offset), interview_time: `${String(10 + (i % 6)).padStart(2, '0')}:30`, interviewer: TEAM[i % TEAM.length], assessment_result: done ? ['Strong fit', 'Possible fit', 'Not suitable'][i % 3] : 'Pending', score: done ? 55 + (i * 7) % 40 : undefined, feedback: done ? '[DEMO] Fictional assessment notes.' : '[DEMO] Interview panel and agenda shared with the candidate.' }, offset);
  }

  // Calendar.
  for (let i = 0; i < 10; i++) {
    const client = CLIENTS[i], offset = [0, 1, 2, 5, 9, -2][i % 6];
    add('ea-calendar-scheduling', `${code('EVT', i + 1)} · ${['Client review', 'Hiring sync', 'Onboarding session', 'Compliance check-in', 'Job fair'][i % 5]} · ${client[1]}`, offset < 0 ? 'COMPLETED' : ['SCHEDULED', 'CONFIRMED'][i % 2], { event_code: code('EVT', i + 1), event_type: ['Client meeting', 'Internal meeting', 'Onboarding', 'Compliance', 'Event'][i % 5], client_code: client[0], title: `${['Client review', 'Hiring sync', 'Onboarding session', 'Compliance check-in', 'Job fair'][i % 5]} with ${client[1]}`, start_date: date(offset), start_time: `${String(9 + (i % 7)).padStart(2, '0')}:00`, end_date: date(offset), end_time: `${String(10 + (i % 7)).padStart(2, '0')}:00`, assigned_to: TEAM[i % TEAM.length], location: i % 2 ? 'Video call (sample link)' : 'TalentBridge Chennai Office', notes: '[DEMO] Fictional calendar entry.' }, offset);
  }

  // Tasks and follow-ups, including a few overdue.
  for (let i = 0; i < 15; i++) {
    const client = CLIENTS[i % CLIENTS.length], offset = [-3, -1, 0, 2, 5][i % 5];
    add('ea-tasks-followups', `${code('TSK', i + 1)} · ${['Send shortlist', 'Collect documents', 'Confirm interview slot', 'Share offer letter', 'Follow up on feedback'][i % 5]}`, i % 6 === 5 ? 'COMPLETED' : ['OPEN', 'IN_PROGRESS', 'WAITING'][i % 3], { task_code: code('TSK', i + 1), client_code: client[0], related_record: i % 2 ? code('CAN', i + 1) : vacancies[i % vacancies.length].id, task_title: ['Send shortlist', 'Collect documents', 'Confirm interview slot', 'Share offer letter', 'Follow up on feedback'][i % 5], task_priority: ['Normal', 'High', 'Urgent', 'Low'][i % 4], assigned_to: TEAM[i % TEAM.length], task_due_date: date(offset), follow_up_date: date(offset + 2), notes: '[DEMO] Fictional follow-up task.' }, offset);
  }

  // Documents and records, some expiring soon.
  const docTypes = sub === 'employment-of-foreign-workers' ? ['Work permit', 'Passport copy', 'Visa', 'Medical certificate', 'Employment contract'] : sub === 'employment-law-consultant' ? ['Employment contract', 'Policy handbook', 'Legal opinion', 'Settlement agreement', 'Compliance report'] : ['Offer letter', 'Employment contract', 'ID proof', 'Background verification', 'Service agreement'];
  for (let i = 0; i < 12; i++) {
    const expiry = [12, 25, 60, 120, -5, 200][i % 6];
    add('ea-documents-records', `${code('DOC', i + 1)} · ${docTypes[i % docTypes.length]}`, expiry < 0 ? 'EXPIRED' : ['CURRENT', 'UNDER_REVIEW', 'CURRENT', 'DRAFT'][i % 4], { document_code: code('DOC', i + 1), client_code: CLIENTS[i % CLIENTS.length][0], related_record: code('CAN', i + 1), document_name: `${docTypes[i % docTypes.length]} - ${CANDIDATES[i]}`, document_type: docTypes[i % docTypes.length], issued_date: date(-200 + i * 10), expiry_date: date(expiry), review_date: date(Math.min(expiry, 30) - 2), file_reference: `SAMPLE/${code('DOC', i + 1)}.pdf`, notes: '[DEMO] Fictional document record; no real file attached.' }, Math.min(expiry, 30) - 2);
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
