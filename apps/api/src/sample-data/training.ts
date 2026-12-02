/**
 * Training & Coaching OS sample data for one subcategory (= one business):
 * 25 enquiries (15 admitted), 20 learners & clients (incl. corporate), 5
 * courses, 4 batches (2 completed, 2 running), 5 trainers + 3 team members,
 * 25 sessions with 100 attendance records, 15 learning materials,
 * assignments & progress, assessments, results and certificates (where the
 * subcategory uses them), 20 fee invoices with 15 payments and a refund,
 * 5 expenses and 10 learner feedback entries. Every record links to the
 * others: enquiry → admission → learner → course → batch → sessions →
 * attendance → progress → assessment → certificate, and admission → invoice
 * → payment, so dashboards and reports are computed from them.
 *
 * Used by prisma/seed-training.ts (BrightPath demo, with logins) and by the
 * app to fill a customer's new Training & Coaching business (no logins).
 * Callers check that the business has no Training records yet.
 */
import { Prisma } from '@prisma/client';
import { linkId, mergeBusinessSettings, personFactory, SampleCtx } from './context';
import { SUBCATEGORIES, attendancePct, defaultSettings, gradeFor, invoiceTotals, readSettings, subcategoryOf, verifyCode } from '../training/training-common';
import { AREAS, CATALOG, COMPANIES, CourseSpec, FIRST_NAMES, LAST_NAMES, SOURCES, TEAM } from './training-catalog';

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;
const IST = 330 * 60_000;
const TAX = 18;
const METHODS = ['UPI', 'Cash', 'Card', 'Bank Transfer'] as const;
const FEMALE = new Set(['Aditi', 'Sneha', 'Divya', 'Meera', 'Pooja', 'Nithya', 'Kavya', 'Swathi', 'Harini', 'Janani', 'Ananya', 'Lavanya', 'Bhavya', 'Keerthana', 'Ramya', 'Yamini', 'Shreya', 'Archana', 'Monisha', 'Sangeetha']);

/** IST wall-clock day n days from today; Sundays move to Monday (classes run Mon–Sat). */
const istDay = (n: number) => new Date(Date.now() + IST + n * DAY);
const workday = (n: number) => (istDay(n).getUTCDay() === 0 ? n + 1 : n);
/** Instant of hh:mm IST on day n. */
const at = (n: number, hh = 10, mm = 0) => {
  const d = istDay(n);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hh, mm) - IST);
};
/** Day n as a @db.Date value. */
const dateOnly = (n: number) => {
  const d = istDay(n);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
const pad = (n: number, w: number) => String(n).padStart(w, '0');
const r100 = (n: number) => Math.round(n / 100) * 100;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function modulesOf(c: CourseSpec) {
  return c.modules.map((m) => {
    const [title, rest = ''] = m.split(':');
    return { title: title.trim(), hours: Math.max(1, Math.round(c.hours / c.modules.length)), lessons: rest.split(';').map((l) => l.trim()).filter(Boolean) };
  });
}

/** Attendance patterns per batch (one string per learner, one letter per completed session). */
const PATTERNS: Record<'A' | 'B' | 'C' | 'D', string[]> = {
  A: ['PPLPP', 'PAPPP', 'PPPPP', 'LPPAP', 'PPPPE'],
  B: ['PPPPP', 'PPAPP', 'PLPPP', 'PPPPA', 'EPPPP'],
  C: ['PPPLPP', 'PPAPPP', 'PAPPAP', 'PPPEEE', 'LPPPPA'],
  D: ['PPPP', 'PLPP', 'PPAP', 'EPPP', 'PPAA'],
};
const LETTER = { P: 'PRESENT', A: 'ABSENT', L: 'LATE', E: 'EXCUSED' } as const;

export interface TrainingSampleCtx extends SampleCtx {
  industryKey: string;
}

export async function fillTrainingSample(prisma: Tx, ctx: TrainingSampleCtx) {
  const { businessId } = ctx;
  const sub = subcategoryOf(ctx.industryKey);
  const spec = CATALOG[sub];
  const subIdx = Object.keys(CATALOG).indexOf(sub);
  const def = SUBCATEGORIES[sub];
  const showcase = ctx.logins;
  const domain = showcase ? 'brightpath.example' : 'example.com';
  const base = defaultSettings(ctx.industryKey);
  await mergeBusinessSettings(
    prisma,
    ctx,
    {
      training: {
        ...base,
        certificatePrefix: showcase ? 'BPA' : 'CERT',
        rooms: showcase ? ['Adyar – Room 101', 'Adyar – Room 102', 'Adyar – Seminar Hall', 'Computer Lab', 'Online (Zoom)'] : base.rooms,
        // Bank details only for the showcase demo: never on a customer's invoices.
        paymentInstructions: showcase ? 'HDFC Bank, Adyar · A/c 50200012345678 · IFSC HDFC0001234 · UPI brightpath@hdfcbank' : '',
      },
    },
    { legalName: 'BrightPath Learning & Coaching Academy' },
  );
  const biz = await prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { settings: true } });
  const settings = readSettings(biz.settings, ctx.industryKey);
  const rooms = settings.rooms.length ? settings.rooms : ['Room 1'];
  const onlineRoom = rooms.find((r) => /online|zoom|virtual/i.test(r)) ?? null;
  const physical = rooms.filter((r) => r !== onlineRoom);
  const room = (i: number) => physical[i % Math.max(1, physical.length)] ?? rooms[0];
  const aOn = settings.assessmentsEnabled;
  const cOn = settings.certificatesEnabled;
  const branch = await prisma.branch.findFirst({ where: { businessId }, orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], select: { id: true } });

  // ── People: logins for the showcase demo, plain records otherwise ─────────
  const person = personFactory(prisma, ctx);
  const manager = await person('manager.training@drawlead.os', 'Kavitha', 'Raman', 'academy-manager');
  const counsellor = await person('counsellor.training@drawlead.os', 'Arun', 'Prakash', 'counsellor');
  const accounts = await person('accounts.training@drawlead.os', 'Deepa', 'Suresh', 'accountant');
  // One trainer login, linked to the lead trainer of the language school.
  const trainerLogin = showcase && sub === 'language-teaching' ? await person('trainer.training@drawlead.os', 'Priya', 'Raman', 'trainer') : null;

  const availability = [
    { days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '21:00' },
    { days: [1, 2, 3, 4, 5, 6], from: '08:00', to: '21:00' },
    { days: [1, 2, 3, 4, 5, 6], from: '15:00', to: '21:00' },
    { days: [5, 6], from: '09:00', to: '18:00' },
    { days: [1, 2, 3, 4, 5, 6], from: '07:00', to: '21:00' },
  ];
  const trainers = [];
  for (let i = 0; i < 5; i++) {
    const [name, role, employment, qualifications, specializations, years, sessionRate, monthlySalary] = spec.trainers[i];
    trainers.push(
      await prisma.trainingStaff.create({
        data: {
          businessId, code: `TRN-${pad(i + 1, 3)}`, kind: 'TRAINER', name, role, employment, qualifications, specializations, experienceYears: years,
          sessionRate, monthlySalary, availability: availability[i], status: 'ACTIVE', userId: i === 0 ? linkId(trainerLogin) : null,
          phone: `+91 97${pad(10 + subIdx, 2)}${pad(i, 1)} ${pad(40100 + i * 37 + subIdx * 3, 5)}`, email: `${slug(name.replace(/^(Dr|Prof|Col)\.?\s*(\(Retd\.\)\s*)?/, ''))}@${domain}`,
          joinedAt: dateOnly(-Math.min(years, 6) * 300 - 120 - i * 45),
          bio: `${role} with ${years} years of experience in ${specializations.join(' and ').toLowerCase()}.`,
        },
      }),
    );
  }
  const team = [];
  const logins = [manager, counsellor, accounts];
  for (let i = 0; i < TEAM.length; i++) {
    const [name, role, phone, email] = TEAM[i];
    team.push(
      await prisma.trainingStaff.create({
        data: { businessId, code: `STF-${pad(i + 1, 3)}`, kind: 'STAFF', name, role, employment: 'FULL_TIME', phone, email: showcase ? email : email.replace('brightpath.example', domain), experienceYears: [9, 6, 5][i], monthlySalary: [48000, 32000, 30000][i], status: 'ACTIVE', userId: linkId(logins[i]), joinedAt: dateOnly(-900 + i * 120), availability: availability[0] },
      }),
    );
  }

  // ── Courses & programs ────────────────────────────────────────────────────
  const COURSE_STATUS = ['ACTIVE', 'COMPLETED', 'ACTIVE', 'PUBLISHED', 'DRAFT'] as const;
  const LEAD_TRAINER = [0, 1, 2, 1, 0];
  const courses = [];
  for (let i = 0; i < 5; i++) {
    const c = spec.courses[i];
    courses.push(
      await prisma.trainingCourse.create({
        data: {
          businessId, code: `CRS-${pad(i + 1, 3)}`, name: c.name, category: c.category, deliveryMode: c.mode, format: c.format ?? 'GROUP', level: c.level,
          description: `${c.name}: ${c.objectives[0].charAt(0).toLowerCase()}${c.objectives[0].slice(1)}, ${c.objectives[1].charAt(0).toLowerCase()}${c.objectives[1].slice(1)} and more. ${c.weeks} weeks · ${c.hours} hours · ${c.mode.toLowerCase()} delivery.`,
          durationWeeks: c.weeks, totalHours: c.hours, sessionsPlanned: c.sessions, fee: c.fee, admissionFee: c.admission, taxRate: TAX,
          capacity: c.format === 'INDIVIDUAL' ? 1 : [15, 20, 12, 18, 15][i], prerequisites: c.prereq, objectives: c.objectives,
          curriculum: modulesOf(c) as unknown as Prisma.InputJsonValue,
          packages: c.packages ? (c.packages.map(([name, sessions, price]) => ({ name, sessions, price })) as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          trainerRequirements: c.trainer, leadTrainerId: trainers[LEAD_TRAINER[i]].id, certification: def.certificates && c.format !== 'INDIVIDUAL',
          passPercent: 40, minAttendance: 75, status: COURSE_STATUS[i],
          publishedAt: COURSE_STATUS[i] === 'DRAFT' ? null : at(-175 + i * 12, 11),
        },
      }),
    );
  }
  const lessons = (i: number) => modulesOf(spec.courses[i]).flatMap((m) => m.lessons.map((l) => `${m.title}: ${l}`));

  // ── Batches ───────────────────────────────────────────────────────────────
  const batchDefs = [
    { key: 'A' as const, course: 0, trainer: 0, start: -150, end: -115, status: 'COMPLETED', schedule: 'Tue & Thu · 6:00 – 8:00 PM', capacity: 15 },
    { key: 'B' as const, course: 1, trainer: 1, start: -105, end: -70, status: 'COMPLETED', schedule: 'Saturdays · 10:00 AM – 12:00 PM', capacity: 20 },
    { key: 'C' as const, course: 0, trainer: 0, start: -42, end: 28, status: 'ONGOING', schedule: 'Mon & Wed · 6:30 – 8:00 PM', capacity: 15 },
    { key: 'D' as const, course: 2, trainer: 2, start: -21, end: 49, status: 'ONGOING', schedule: 'Tue, Thu & Sat · 4:00 – 5:30 PM', capacity: 12 },
  ];
  const batches = [];
  for (let i = 0; i < batchDefs.length; i++) {
    const b = batchDefs[i];
    const c = courses[b.course];
    const start = istDay(b.start);
    batches.push(
      await prisma.trainingBatch.create({
        data: {
          businessId, code: `BAT-${pad(i + 1, 3)}`, name: `${c.name} · ${MONTH[start.getUTCMonth()]} ${start.getUTCFullYear()}`, courseId: c.id, trainerId: trainers[b.trainer].id,
          startDate: dateOnly(b.start), endDate: dateOnly(b.end), schedule: b.schedule, deliveryMode: c.deliveryMode,
          venue: c.deliveryMode === 'ONLINE' ? onlineRoom : room(i), meetingLink: c.deliveryMode === 'OFFLINE' ? null : `https://meet.example.com/${sub}-bat-${i + 1}`,
          capacity: b.capacity, status: b.status,
        },
      }),
    );
  }

  // ── Enquiry sources ───────────────────────────────────────────────────────
  const sources = [];
  for (const name of SOURCES) sources.push(await prisma.leadSource.upsert({ where: { businessId_name: { businessId, name } }, create: { businessId, name }, update: {} }));

  // ── People: 30 fictional names (25 enquiries + 5 direct clients) ──────────
  const people = Array.from({ length: 30 }, (_, k) => {
    const first = FIRST_NAMES[(k + subIdx * 11) % FIRST_NAMES.length];
    const last = LAST_NAMES[(k * 7 + subIdx * 5) % LAST_NAMES.length];
    return {
      first, last, name: `${first} ${last}`,
      phone: `+91 9${pad(81 + (subIdx % 9), 2)}${pad(k % 10, 1)}${pad(subIdx, 1).slice(-1)} ${pad(20000 + k * 313 + subIdx * 17, 5).slice(-5)}`,
      email: `${first}.${last}${k}@mail.example`.toLowerCase(),
      area: AREAS[(k + subIdx) % AREAS.length],
    };
  });

  // Learner plan: index → [batch index, person index, admission day offset]
  const ROSTER: Record<'A' | 'B' | 'C' | 'D', number[]> = { A: [0, 1, 2, 3, 4], B: [5, 6, 7, 8, 9], C: [10, 11, 12, 13, 15], D: [14, 16, 17, 18, 19] };
  const batchOf = (li: number) => (['A', 'B', 'C', 'D'] as const).findIndex((k) => ROSTER[k].includes(li));
  const admissionDay = (li: number) => {
    const bi = batchOf(li);
    const j = ROSTER[(['A', 'B', 'C', 'D'] as const)[bi]].indexOf(li);
    return [-160, -114, -50, -29][bi] + j * 2;
  };
  const personOf = (li: number) => (li < 15 ? li : li + 10); // learners 15–19 are direct (corporate & walk-in) clients

  // ── Enquiries (Sales leads) ───────────────────────────────────────────────
  const leadIds: string[] = [];
  const activities: Prisma.ActivityCreateManyInput[] = [];
  const OPEN: { stage: 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL' | 'LOST'; created: number; followUp: number | null; course: number; lost?: string }[] = [
    { stage: 'NEW', created: -1, followUp: 0, course: 0 },
    { stage: 'NEW', created: -2, followUp: null, course: 2 },
    { stage: 'NEW', created: -4, followUp: 1, course: 3 },
    { stage: 'CONTACTED', created: -8, followUp: -1, course: 0 },
    { stage: 'CONTACTED', created: -12, followUp: 2, course: 2 },
    { stage: 'QUALIFIED', created: -6, followUp: 2, course: 0 },
    { stage: 'PROPOSAL', created: -15, followUp: 3, course: 3 },
    { stage: 'PROPOSAL', created: -20, followUp: -2, course: 0 },
    { stage: 'LOST', created: -35, followUp: null, course: 2, lost: 'Fee is above budget this year' },
    { stage: 'LOST', created: -42, followUp: null, course: 3, lost: 'Joined an online course elsewhere' },
  ];
  const STAGE_LABEL = { NEW: 'New Enquiry', CONTACTED: 'Follow Up', QUALIFIED: 'Demo Scheduled', PROPOSAL: 'Interested', WON: 'Admission Confirmed', LOST: 'Not Interested' };
  for (let k = 0; k < 25; k++) {
    const p = people[k];
    const won = k < 15;
    const o = won ? null : OPEN[k - 15];
    const courseIdx = won ? batchDefs[batchOf(k)].course : o!.course;
    const created = won ? at(admissionDay(k) - (4 + (k % 6)), 11, 15) : at(o!.created, 10 + (k % 6), 20);
    const src = sources[(k * 3 + subIdx) % sources.length];
    const lead = await prisma.lead.create({
      data: {
        businessId, branchId: branch?.id ?? null, name: p.name, phone: p.phone, email: p.email, sourceId: src.id,
        stage: won ? 'WON' : o!.stage, value: courses[courseIdx].fee, ownerUserId: counsellor.id,
        notes: won ? null : `Interested in ${courses[courseIdx].name}. ${['Prefers evening batches.', 'Asked about weekend options.', 'Wants to know about instalments.', 'Prefers online classes.'][k % 4]}`,
        customFields: { courseId: courses[courseIdx].id, learnerType: 'INDIVIDUAL', preferredMode: courses[courseIdx].deliveryMode, background: spec.education[k % spec.education.length] },
        followUpAt: o?.followUp != null ? at(o.followUp, 11, 0) : null, lostReason: o?.lost ?? null,
        createdAt: created,
      },
    });
    leadIds.push(lead.id);
    activities.push({ businessId, leadId: lead.id, type: 'CREATED', content: `Enquiry received via ${src.name}`, actorUserId: counsellor.id, createdAt: created });
    activities.push({ businessId, leadId: lead.id, type: 'CALL', content: `Called ${p.first}: explained ${courses[courseIdx].name} schedule, fees and batch timings.`, actorUserId: counsellor.id, createdAt: new Date(created.getTime() + 3 * 3_600_000) });
    const stage = won ? 'WON' : o!.stage;
    if (stage === 'PROPOSAL') activities.push({ businessId, leadId: lead.id, type: 'EMAIL', content: 'Sent the fee structure, brochure and batch calendar.', actorUserId: counsellor.id, createdAt: new Date(created.getTime() + 2 * DAY) });
    if (stage === 'LOST') activities.push({ businessId, leadId: lead.id, type: 'STAGE_CHANGE', content: `Follow Up → Not Interested (${o!.lost})`, actorUserId: counsellor.id, createdAt: new Date(created.getTime() + 6 * DAY) });
    if (stage !== 'NEW' && stage !== 'LOST' && !won)
      activities.push({ businessId, leadId: lead.id, type: 'STAGE_CHANGE', content: `New Enquiry → ${STAGE_LABEL[stage]}`, actorUserId: counsellor.id, createdAt: new Date(created.getTime() + 4 * 3_600_000) });
  }

  // ── Learners, admissions ──────────────────────────────────────────────────
  const learners: { id: string; customerId: string; name: string; corporate: boolean }[] = [];
  const enrollments: { id: string; number: string; learnerId: string; courseIdx: number; batchIdx: number; fee: number; discount: number; admission: number; day: number; status: string }[] = [];
  for (let li = 0; li < 20; li++) {
    const p = people[personOf(li)];
    const bi = batchOf(li);
    const bd = batchDefs[bi];
    const c = courses[bd.course];
    const corporate = li >= 15 && li <= 17;
    const org = corporate ? COMPANIES[(subIdx + li) % COMPANIES.length] : null;
    const adm = admissionDay(li);
    const status = bi < 2 ? 'COMPLETED' : li === 13 ? 'ON_HOLD' : li === 19 ? 'DISCONTINUED' : 'ACTIVE';
    const customer = await prisma.customer.create({ data: { businessId, name: p.name, phone: p.phone, email: p.email, address: `${p.area}, Chennai`, company: org } });
    const age = spec.minors ? 14 + (li % 4) : 21 + ((li * 7) % 22);
    const learner = await prisma.trainingLearner.create({
      data: {
        businessId, customerId: customer.id, code: `LRN-${pad(li + 1, 4)}`, type: corporate ? 'CORPORATE' : 'INDIVIDUAL', organization: org,
        designation: corporate ? ['Assistant Manager', 'Team Lead', 'Senior Executive'][li - 15] : null,
        education: spec.education[li % spec.education.length], occupation: corporate ? `Employee, ${org}` : spec.occupations[li % spec.occupations.length],
        experienceYears: spec.minors ? null : Math.max(0, age - 22), dateOfBirth: dateOnly(-age * 365 - li * 23), gender: FEMALE.has(p.first) ? 'Female' : 'Male',
        guardianName: spec.minors ? `${['Ravi', 'Lakshmi', 'Suresh', 'Geetha', 'Mohan'][li % 5]} ${p.last}` : null,
        guardianPhone: spec.minors ? `+91 94${pad(40 + subIdx, 2)}${pad(li, 1).slice(-1)} ${pad(61000 + li * 41, 5)}` : null,
        objectives: spec.objectives[li % spec.objectives.length],
        status: status === 'ON_HOLD' ? 'ON_HOLD' : status === 'DISCONTINUED' ? 'DISCONTINUED' : status === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
        documents: (li % 3 === 0
          ? [{ name: 'Admission form (signed)', url: `https://docs.example.com/${sub}/LRN-${pad(li + 1, 4)}/admission-form.pdf`, addedAt: at(adm, 12).toISOString() }, { name: 'ID proof', url: `https://docs.example.com/${sub}/LRN-${pad(li + 1, 4)}/id-proof.pdf`, addedAt: at(adm, 12).toISOString() }]
          : [{ name: 'Admission form (signed)', url: `https://docs.example.com/${sub}/LRN-${pad(li + 1, 4)}/admission-form.pdf`, addedAt: at(adm, 12).toISOString() }]) as unknown as Prisma.InputJsonValue,
        trainerNotes: li === 12 ? 'Missed two sessions; follow up on attendance and catch-up plan.' : li === 13 ? 'On hold for a month (family function); resumes with the next module.' : li === 19 ? 'Discontinued after relocating; partial refund processed.' : li % 4 === 0 ? 'Engaged and consistent; good participation in practice activities.' : null,
        leadId: li < 15 ? leadIds[li] : null, joinedAt: at(adm, 11),
      },
    });
    if (li < 15) {
      await prisma.lead.update({ where: { id: leadIds[li] }, data: { customerId: customer.id, convertedAt: at(adm, 12) } });
    }
    learners.push({ id: learner.id, customerId: customer.id, name: p.name, corporate });
    const discount = li % 3 === 1 ? r100(c.fee * 0.1) : 0;
    const e = await prisma.trainingEnrollment.create({
      data: {
        businessId, number: `ADM-${pad(li + 1, 4)}`, learnerId: learner.id, courseId: c.id, batchId: batches[bi].id, leadId: li < 15 ? leadIds[li] : null,
        admissionDate: dateOnly(adm), status, fee: c.fee, discount, admissionFee: c.admissionFee,
        paymentPlan: li === 11 ? 'INSTALLMENTS' : 'FULL', installments: li === 11 ? 2 : 1,
        completedAt: status === 'COMPLETED' ? at(bd.end, 20) : null,
        notes: corporate ? `Sponsored by ${org}; invoice to the company (net 30).` : discount ? 'Early-bird discount 10%.' : null,
      },
    });
    enrollments.push({ id: e.id, number: e.number, learnerId: learner.id, courseIdx: bd.course, batchIdx: bi, fee: c.fee, discount, admission: c.admissionFee, day: adm, status });
    if (li < 15) {
      activities.push({ businessId, leadId: leadIds[li], type: 'STAGE_CHANGE', content: 'Interested → Admission Confirmed', actorUserId: counsellor.id, createdAt: at(adm, 12) });
      activities.push({ businessId, leadId: leadIds[li], type: 'CONVERTED', content: `Admission ${e.number} confirmed for ${c.name} (${batches[bi].code})`, actorUserId: counsellor.id, createdAt: at(adm, 12, 5) });
    }
  }
  await prisma.activity.createMany({ data: activities });

  // ── Sessions & attendance ─────────────────────────────────────────────────
  const SESSION_DAYS: Record<'A' | 'B' | 'C' | 'D', number[]> = { A: [-150, -143, -136, -129, -122], B: [-105, -98, -91, -84, -77], C: [-42, -37, -32, -27, -22, -17], D: [-21, -17, -13, -9] };
  const TIMES: Record<'A' | 'B' | 'C' | 'D', [number, number, number]> = { A: [18, 0, 120], B: [10, 0, 120], C: [18, 30, 90], D: [16, 0, 90] };
  const attendanceRows: Prisma.TrainingAttendanceCreateManyInput[] = [];
  const sessionIds: Record<string, string[]> = { A: [], B: [], C: [], D: [] };
  let sessionCount = 0;
  for (let bi = 0; bi < 4; bi++) {
    const bd = batchDefs[bi];
    const b = batches[bi];
    const [hh, mm, mins] = TIMES[bd.key];
    const list = lessons(bd.course);
    for (let s = 0; s < SESSION_DAYS[bd.key].length; s++) {
      const n = workday(SESSION_DAYS[bd.key][s]);
      const startAt = at(n, hh, mm);
      const session = await prisma.trainingSession.create({
        data: {
          businessId, kind: 'CLASS', title: `${courses[bd.course].name}: session ${s + 1}`, topic: list[s % list.length], batchId: b.id, courseId: b.courseId, trainerId: b.trainerId,
          startAt, endAt: new Date(startAt.getTime() + mins * 60_000), mode: b.deliveryMode, room: b.venue, meetingLink: b.meetingLink, status: 'COMPLETED',
          trainerAttendance: bd.key === 'C' && s === 3 ? 'LATE' : 'PRESENT', createdByUserId: manager.id,
          notes: s === 0 ? 'Orientation, course overview and introductions.' : null,
        },
      });
      sessionCount++;
      sessionIds[bd.key].push(session.id);
      ROSTER[bd.key].forEach((li, j) => {
        const st = LETTER[PATTERNS[bd.key][j][s] as keyof typeof LETTER];
        attendanceRows.push({ businessId, sessionId: session.id, learnerId: learners[li].id, status: st, note: st === 'EXCUSED' ? 'Informed in advance' : st === 'LATE' ? 'Joined 15 minutes late' : null, markedByUserId: manager.id, markedAt: new Date(startAt.getTime() + mins * 60_000) });
      });
    }
  }
  await prisma.trainingAttendance.createMany({ data: attendanceRows });

  // Upcoming: one rescheduled class, one class, one cancelled class, a one-to-one coaching appointment and a demo class.
  const C = batches[2];
  const D = batches[3];
  const up = workday;
  const resched = up(2);
  await prisma.trainingSession.create({
    data: { businessId, kind: 'CLASS', title: `${courses[0].name}: session 7`, topic: lessons(0)[6 % lessons(0).length], batchId: C.id, courseId: C.courseId, trainerId: C.trainerId, startAt: at(resched, 18, 30), endAt: at(resched, 20, 0), mode: C.deliveryMode, room: C.venue, meetingLink: C.meetingLink, status: 'RESCHEDULED', originalStartAt: at(resched - 1, 18, 30), rescheduleReason: 'Trainer at a corporate workshop; moved by one day', createdByUserId: manager.id },
  });
  const cancelDay = up(3);
  await prisma.trainingSession.create({
    data: { businessId, kind: 'CLASS', title: `${courses[2].name}: session 5`, topic: lessons(2)[4 % lessons(2).length], batchId: D.id, courseId: D.courseId, trainerId: D.trainerId, startAt: at(cancelDay, 16, 0), endAt: at(cancelDay, 17, 30), mode: D.deliveryMode, room: D.venue, meetingLink: D.meetingLink, status: 'CANCELLED', cancelReason: 'Venue unavailable: building maintenance', createdByUserId: manager.id },
  });
  const nextD = up(5);
  await prisma.trainingSession.create({
    data: { businessId, kind: 'CLASS', title: `${courses[2].name}: session 6`, topic: lessons(2)[5 % lessons(2).length], batchId: D.id, courseId: D.courseId, trainerId: D.trainerId, startAt: at(nextD, 16, 0), endAt: at(nextD, 17, 30), mode: D.deliveryMode, room: D.venue, meetingLink: D.meetingLink, status: 'SCHEDULED', createdByUserId: manager.id },
  });
  const coachDay = up(1);
  await prisma.trainingSession.create({
    data: { businessId, kind: 'COACHING', title: `One-to-one coaching: ${learners[14].name}`, topic: 'Progress review and personal action plan', courseId: D.courseId, trainerId: trainers[4].id, learnerId: learners[14].id, startAt: at(coachDay, 10, 0), endAt: at(coachDay, 11, 0), mode: 'ONLINE', room: onlineRoom, meetingLink: `https://meet.example.com/${sub}-coaching-lrn-0015`, status: 'SCHEDULED', createdByUserId: manager.id },
  });
  const demoDay = up(2);
  const demoLead = people[20];
  await prisma.trainingSession.create({
    data: { businessId, kind: 'DEMO', title: `Demo class: ${demoLead.name}`, topic: `Trial session of ${courses[0].name}`, courseId: courses[0].id, trainerId: trainers[1].id, leadId: leadIds[20], startAt: at(demoDay, 17, 0), endAt: at(demoDay, 17, 45), mode: 'OFFLINE', room: room(1), status: 'SCHEDULED', createdByUserId: counsellor.id },
  });
  await prisma.lead.update({ where: { id: leadIds[20] }, data: { followUpAt: at(demoDay, 17, 0) } });
  await prisma.activity.create({ data: { businessId, leadId: leadIds[20], type: 'MEETING', content: `Demo class booked with ${trainers[1].name}`, actorUserId: counsellor.id, createdAt: at(-5, 12) } });
  sessionCount += 5;

  // ── Learning materials ────────────────────────────────────────────────────
  const materials: Prisma.TrainingMaterialCreateManyInput[] = [];
  courses.forEach((c, i) => {
    const mods = modulesOf(spec.courses[i]);
    const last = mods[mods.length - 1];
    const third = [
      ['WORKSHEET', 'practice worksheet'],
      ['PRESENTATION', 'session slides'],
      ['LINK', 'recommended reading'],
      ['WORKSHEET', 'practice worksheet'],
      ['PRESENTATION', 'session slides'],
    ][i];
    const base = `https://learn.example.com/brightpath/${sub}/${c.code.toLowerCase()}`;
    materials.push(
      { businessId, courseId: c.id, module: mods[0].title, lesson: mods[0].lessons[0] ?? null, title: `${mods[0].title}: course notes`, kind: 'DOCUMENT', url: `${base}/notes-module-1.pdf`, description: 'Read before the first session.', sortOrder: 1, published: c.status !== 'DRAFT' },
      { businessId, courseId: c.id, module: mods[Math.min(1, mods.length - 1)].title, lesson: mods[Math.min(1, mods.length - 1)].lessons[0] ?? null, title: `${mods[Math.min(1, mods.length - 1)].title}: session recording`, kind: 'VIDEO', url: `${base}/recording-2.mp4`, description: 'Recording of the live session for revision.', sortOrder: 2, published: c.status !== 'DRAFT' },
      { businessId, courseId: c.id, module: last.title, lesson: last.lessons[0] ?? null, title: `${last.title}: ${third[1]}`, kind: third[0], url: `${base}/${third[0].toLowerCase()}-3${third[0] === 'LINK' ? '' : '.pdf'}`, sortOrder: 3, published: c.status !== 'DRAFT' },
    );
  });
  await prisma.trainingMaterial.createMany({ data: materials });

  // ── Assignments & progress ────────────────────────────────────────────────
  const progress: Prisma.TrainingProgressCreateManyInput[] = [];
  let assignmentCount = 0;
  const homework = sub === 'education-services-tutor' || sub === 'educational-facility' ? 'HOMEWORK' : 'ASSIGNMENT';
  const enrollmentOf = (li: number) => enrollments[li];
  if (sub !== 'life-coach') {
    // [batch, due day, max score, kind, statuses per learner (C/D) or 'done' for completed batches]
    const plan: ['A' | 'B' | 'C' | 'D', number, number, string, string[] | 'done'][] = [
      ['A', -140, 20, homework, 'done'],
      ['A', -131, 20, 'ASSIGNMENT', 'done'],
      ['A', -124, 50, 'PROJECT', 'done'],
      ['B', -95, 20, homework, 'done'],
      ['B', -80, 50, 'PROJECT', 'done'],
      ['C', -30, 20, homework, ['COMPLETED', 'COMPLETED', 'UNDER_REVIEW', 'IN_PROGRESS', 'COMPLETED']],
      ['C', -15, 20, 'ASSIGNMENT', ['COMPLETED', 'UNDER_REVIEW', 'NOT_STARTED', 'NOT_STARTED', 'IN_PROGRESS']],
      ['C', 5, 50, 'PROJECT', ['IN_PROGRESS', 'IN_PROGRESS', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED']],
      ['D', -10, 20, homework, ['COMPLETED', 'COMPLETED', 'UNDER_REVIEW', 'IN_PROGRESS', 'NOT_STARTED']],
      ['D', 8, 50, 'PROJECT', ['IN_PROGRESS', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED']],
    ];
    const counters: Record<string, number> = {};
    for (const [key, due, max, kind, statuses] of plan) {
      const bi = ['A', 'B', 'C', 'D'].indexOf(key);
      const b = batches[bi];
      const list = lessons(batchDefs[bi].course);
      counters[key] = (counters[key] ?? 0) + 1;
      const idx = counters[key] - 1;
      const title = kind === 'PROJECT' ? `Capstone project: ${list[list.length - 1].split(': ')[1] ?? list[list.length - 1]}` : `${kind === 'HOMEWORK' ? 'Homework' : 'Assignment'} ${idx + 1}: ${list[(idx * 2 + 1) % list.length].split(': ')[1] ?? list[idx]}`;
      const a = await prisma.trainingAssignment.create({
        data: { businessId, courseId: b.courseId, batchId: b.id, title, description: `Apply what was covered in class. Submit your work as a shared link before the due date.`, kind, dueDate: dateOnly(due), maxScore: max, createdAt: at(due - 7, 9) },
      });
      assignmentCount++;
      ROSTER[key].forEach((li, j) => {
        const st = statuses === 'done' ? 'COMPLETED' : (statuses[j] as 'COMPLETED' | 'UNDER_REVIEW' | 'IN_PROGRESS' | 'NOT_STARTED');
        const pct = st === 'COMPLETED' ? 100 : st === 'UNDER_REVIEW' ? 90 : st === 'IN_PROGRESS' ? [40, 30, 50, 60, 35][j] : 0;
        const score = st === 'COMPLETED' ? Math.round(max * [0.9, 0.75, 0.85, 0.7, 0.8][(j + idx) % 5]) : null;
        progress.push({
          businessId, learnerId: learners[li].id, enrollmentId: enrollmentOf(li).id, assignmentId: a.id, kind: 'ASSIGNMENT', title, status: st, progressPct: pct,
          dueDate: dateOnly(due), completedAt: st === 'COMPLETED' ? at(Math.min(due, -1) - 1, 20) : null, score,
          submissionUrl: st === 'COMPLETED' || st === 'UNDER_REVIEW' ? `https://drive.example.com/${sub}/${a.id.slice(0, 8)}/${pad(li + 1, 4)}` : null,
          observation: st === 'COMPLETED' ? ['Clear structure and good examples.', 'Solid work; check the details next time.', 'Well researched and neatly presented.', 'Good effort; practise the core concept again.', 'Confident application of the concepts.'][(j + idx) % 5] : st === 'UNDER_REVIEW' ? 'Submitted; review pending.' : null,
          improvementAreas: st === 'COMPLETED' && score != null && score < max * 0.8 ? 'Accuracy and time management' : null,
          updatedByUserId: manager.id,
        });
      });
    }
  }
  // Coaching action plans (life coaching), learning goals and completion milestones.
  for (let li = 0; li < 20; li++) {
    const e = enrollmentOf(li);
    const done = e.status === 'COMPLETED';
    const j = ROSTER[(['A', 'B', 'C', 'D'] as const)[e.batchIdx]].indexOf(li);
    if (sub === 'life-coach') {
      const st = done ? 'COMPLETED' : (['IN_PROGRESS', 'UNDER_REVIEW', 'IN_PROGRESS', 'NOT_STARTED', 'IN_PROGRESS'][j] as 'IN_PROGRESS' | 'UNDER_REVIEW' | 'NOT_STARTED');
      progress.push({
        businessId, learnerId: learners[li].id, enrollmentId: e.id, kind: 'ACTION_PLAN', title: `30-day action plan: ${spec.objectives[li % spec.objectives.length].toLowerCase()}`,
        status: st, progressPct: st === 'COMPLETED' ? 100 : st === 'UNDER_REVIEW' ? 90 : st === 'IN_PROGRESS' ? [55, 70, 40, 0, 35][j] : 0,
        dueDate: dateOnly(e.day + 30), completedAt: st === 'COMPLETED' ? at(e.day + 28, 19) : null,
        observation: st === 'COMPLETED' ? 'Kept every weekly commitment; strong follow-through.' : 'Weekly check-ins going well; keep the morning routine.',
        feedback: 'Celebrate small wins and review the plan every Sunday.', improvementAreas: j % 2 ? 'Consistency on busy weeks' : null, updatedByUserId: manager.id,
      });
    }
    if (done) {
      progress.push({ businessId, learnerId: learners[li].id, enrollmentId: e.id, kind: 'MILESTONE', title: `Completed ${courses[e.courseIdx].name}`, status: 'COMPLETED', progressPct: 100, dueDate: dateOnly(batchDefs[e.batchIdx].end), completedAt: at(batchDefs[e.batchIdx].end, 20), observation: 'All modules covered and final review done.', updatedByUserId: manager.id });
    } else {
      const pct = li === 19 ? 20 : li === 13 ? 50 : [70, 55, 30, 50, 45][j];
      progress.push({
        businessId, learnerId: learners[li].id, enrollmentId: e.id, kind: 'GOAL', title: `Learning goal: ${spec.objectives[li % spec.objectives.length]}`, status: 'IN_PROGRESS', progressPct: pct,
        dueDate: dateOnly(batchDefs[e.batchIdx].end), observation: pct >= 50 ? 'On track; steady improvement every week.' : 'Needs more practice between sessions.', feedback: pct < 50 ? 'Schedule a short catch-up session with the trainer.' : null,
        improvementAreas: pct < 50 ? 'Regular practice and attendance' : null, updatedByUserId: manager.id,
      });
      progress.push({ businessId, learnerId: learners[li].id, enrollmentId: e.id, kind: 'MODULE', title: `${modulesOf(spec.courses[e.courseIdx])[0].title} (module 1)`, status: li === 19 ? 'IN_PROGRESS' : 'COMPLETED', progressPct: li === 19 ? 60 : 100, completedAt: li === 19 ? null : at(e.day + 14, 19), updatedByUserId: manager.id });
    }
  }
  await prisma.trainingProgress.createMany({ data: progress });
  for (const e of enrollments) {
    const items = progress.filter((p) => p.enrollmentId === e.id);
    const pct = items.length ? Math.round(items.reduce((n, p) => n + (p.progressPct ?? 0), 0) / items.length) : 0;
    await prisma.trainingEnrollment.update({ where: { id: e.id }, data: { progressPct: e.status === 'COMPLETED' ? 100 : pct } });
  }

  // ── Assessments, results, certificates ────────────────────────────────────
  let assessmentCount = 0;
  let resultCount = 0;
  let certificateCount = 0;
  const finals: Record<'A' | 'B', string | null> = { A: null, B: null };
  const finalScores: Record<string, number> = {};
  if (aOn) {
    const testWord = homework === 'HOMEWORK' ? 'Unit test' : 'Module test';
    const defs: { key: 'A' | 'B' | 'C' | 'D'; title: string; kind: string; day: number; hh: number; max: number; pass: number; final: boolean }[] = [
      { key: 'A', title: `${courses[0].name}: final assessment`, kind: 'FINAL', day: -118, hh: 10, max: 100, pass: 40, final: true },
      { key: 'B', title: `${courses[1].name}: final assessment`, kind: 'FINAL', day: -73, hh: 10, max: 100, pass: 40, final: true },
      { key: 'C', title: `${courses[0].name}: ${testWord.toLowerCase()} 1`, kind: 'TEST', day: -20, hh: 18, max: 50, pass: 20, final: false },
      { key: 'C', title: `${courses[0].name}: final assessment`, kind: 'FINAL', day: 26, hh: 10, max: 100, pass: 40, final: true },
      { key: 'D', title: `${courses[2].name}: ${sub === 'communication-coach' || sub === 'sales-training-coach' ? 'skill assessment (role play)' : 'practical evaluation'}`, kind: sub === 'communication-coach' || sub === 'sales-training-coach' ? 'SKILL' : 'PRACTICAL', day: 12, hh: 16, max: 50, pass: 25, final: false },
    ];
    for (const d of defs) {
      const bi = ['A', 'B', 'C', 'D'].indexOf(d.key);
      const b = batches[bi];
      const a = await prisma.trainingAssessment.create({
        data: { businessId, courseId: b.courseId, batchId: b.id, title: d.title, kind: d.kind, scheduledAt: at(workday(d.day), d.hh), durationMins: d.final ? 120 : 60, maxScore: d.max, passScore: d.pass, isFinal: d.final, instructions: d.final ? 'Written + practical components. Bring your ID card.' : 'Covers the modules taught so far.' },
      });
      assessmentCount++;
      const day0 = workday(d.day);
      if (d.key === 'A' || d.key === 'B') {
        finals[d.key] = a.id;
        const scores = d.key === 'A' ? [86, 74, 92, 68, 79] : [81, 63, 88, 71, 77];
        for (let j = 0; j < 5; j++) {
          const li = ROSTER[d.key][j];
          finalScores[enrollments[li].id] = scores[j];
          await prisma.trainingResult.create({
            data: { businessId, assessmentId: a.id, learnerId: learners[li].id, enrollmentId: enrollments[li].id, status: 'PASSED', score: scores[j], grade: gradeFor(scores[j]), evaluatorId: b.trainerId, submittedAt: at(day0, 12), evaluatedAt: at(day0 + 2, 15), remarks: scores[j] >= 85 ? 'Excellent: distinction' : scores[j] >= 70 ? 'Good, consistent performance' : 'Passed; revise the weaker topics' },
          });
          resultCount++;
        }
      } else if (d.key === 'C' && !d.final) {
        const rows: [string, number | null, string | null][] = [
          ['PASSED', 42, 'Strong understanding'],
          ['FAILED', 16, 'Re-test after a catch-up session'],
          ['EVALUATED', 33, null],
          ['PENDING', null, 'On hold: will take the test on return'],
          ['SUBMITTED', null, null],
        ];
        for (let j = 0; j < 5; j++) {
          const li = ROSTER.C[j];
          const [status, score, remarks] = rows[j];
          await prisma.trainingResult.create({
            data: {
              businessId, assessmentId: a.id, learnerId: learners[li].id, enrollmentId: enrollments[li].id, status: status as 'PASSED', score, grade: score != null ? gradeFor((score / d.max) * 100) : null,
              evaluatorId: score != null ? b.trainerId : null, submittedAt: status === 'PENDING' ? null : at(day0, 19), evaluatedAt: score != null ? at(day0 + 2, 15) : null, remarks,
            },
          });
          resultCount++;
        }
      }
    }
  }
  if (cOn) {
    const year = new Date().getUTCFullYear();
    let seq = 0;
    for (const key of ['A', 'B'] as const) {
      const issued = at(workday(batchDefs[key === 'A' ? 0 : 1].end + 3), 11);
      for (const li of ROSTER[key]) {
        const e = enrollments[li];
        const att = attendancePct(attendanceRows.filter((r) => r.learnerId === learners[li].id));
        const score = finalScores[e.id] ?? null;
        seq++;
        await prisma.trainingCertificate.create({
          data: {
            businessId, number: `${settings.certificatePrefix}-${def.code}-${year}-${pad(seq, 4)}`, verifyCode: verifyCode(), learnerId: learners[li].id, enrollmentId: e.id, courseId: courses[e.courseIdx].id,
            issuedAt: issued, grade: score != null ? gradeFor(score) : null, scorePct: score, attendancePct: att, status: 'ISSUED', issuedByUserId: manager.id,
          },
        });
        certificateCount++;
      }
      if (finals[key]) await prisma.trainingResult.updateMany({ where: { assessmentId: finals[key]! }, data: { status: 'CERTIFIED' } });
    }
  }

  // ── Fees: invoices, payments, refund ──────────────────────────────────────
  const taken = new Set((await prisma.invoice.findMany({ where: { businessId }, select: { number: true } })).map((i) => i.number));
  let invNo = 0;
  const nextInv = () => {
    for (;;) {
      invNo++;
      const n = `INV-${pad(invNo, 4)}`;
      if (!taken.has(n)) {
        taken.add(n);
        return n;
      }
    }
  };
  // Payment plan per learner: PAID, PARTIAL (share paid), UNPAID or REFUNDED.
  const PLAN: Record<number, ['PAID' | 'PARTIAL' | 'UNPAID' | 'REFUNDED', number]> = {
    9: ['PARTIAL', 0.6], 11: ['PARTIAL', 0.5], 12: ['PARTIAL', 0.4], 13: ['UNPAID', 0], 15: ['UNPAID', 0],
    14: ['UNPAID', 0], 16: ['PARTIAL', 0.5], 17: ['UNPAID', 0], 18: ['UNPAID', 0], 19: ['REFUNDED', 0.7],
  };
  let paymentCount = 0;
  for (let li = 0; li < 20; li++) {
    const e = enrollments[li];
    const l = learners[li];
    const c = courses[e.courseIdx];
    const [plan, share] = PLAN[li] ?? ['PAID', 1];
    const instalment = li === 11;
    const lines = instalment
      ? [{ description: `${c.name}: instalment 1 of 2`, quantity: 1, rate: Math.round((e.fee - e.discount) / 2) }, ...(e.admission ? [{ description: 'Admission / registration fee', quantity: 1, rate: e.admission }] : [])]
      : [{ description: `${c.name}: course fee`, quantity: 1, rate: e.fee }, ...(e.admission ? [{ description: 'Admission / registration fee', quantity: 1, rate: e.admission }] : [])];
    const discount = instalment ? 0 : e.discount;
    const t = invoiceTotals(lines, discount, TAX);
    const issue = at(e.day, 11, 30);
    const paid = plan === 'PAID' || plan === 'REFUNDED' ? t.total : plan === 'PARTIAL' ? r100(t.total * share) : 0;
    const refund = plan === 'REFUNDED' ? r100(t.total * share) : 0;
    const items = [...lines, ...(discount ? [{ description: 'Discount (early bird)', quantity: 1, rate: -discount }] : [])];
    const inv = await prisma.invoice.create({
      data: {
        businessId, number: nextInv(), customerId: l.customerId, issueDate: issue, dueDate: new Date(issue.getTime() + (l.corporate ? 30 : 7) * DAY),
        status: plan === 'REFUNDED' ? 'VOID' : paid >= t.total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT', category: 'TRAINING',
        items: items as unknown as Prisma.InputJsonValue, subtotal: t.subtotal, taxRate: TAX, taxAmount: t.taxAmount, total: t.total, amountPaid: paid - refund,
        notes: [`Admission ${e.number}`, settings.paymentInstructions].filter(Boolean).join('\n'),
      },
    });
    await prisma.trainingFee.create({
      data: {
        businessId, invoiceId: inv.id, learnerId: l.id, enrollmentId: e.id, courseId: c.id, kind: instalment ? 'INSTALLMENT' : l.corporate ? 'CORPORATE' : 'COURSE_FEE', installmentNo: instalment ? 1 : null, discount,
        refundedAmount: refund, refundReason: refund ? 'Discontinued after relocating to Bengaluru; refund as per policy (attended sessions retained)' : null, refundedAt: refund ? at(-8, 15) : null,
      },
    });
    if (paid > 0) {
      const method = l.corporate ? 'Bank Transfer' : METHODS[li % METHODS.length];
      await prisma.payment.create({
        data: {
          businessId, invoiceId: inv.id, customerId: l.customerId, amount: paid, date: new Date(issue.getTime() + (li % 3) * DAY), method,
          reference: method === 'UPI' ? `UPI${pad(410000 + li * 731 + subIdx, 9)}` : method === 'Card' ? `CARD-XX${pad(1000 + li * 17, 4)}` : method === 'Bank Transfer' ? `NEFT${pad(880000 + li * 97 + subIdx, 8)}` : `RCPT-${pad(li + 1, 4)}`,
          note: plan === 'PARTIAL' ? 'Part payment' : 'Paid at admission', createdByUserId: accounts.id,
        },
      });
      paymentCount++;
    }
    if (refund > 0) {
      await prisma.payment.create({
        data: { businessId, invoiceId: inv.id, customerId: l.customerId, amount: -refund, date: at(-8, 15), method: METHODS[li % METHODS.length], note: 'Refund: discontinued after relocating', createdByUserId: accounts.id },
      });
    }
  }

  // ── Operational expenses (Finance) ────────────────────────────────────────
  const visiting = trainers[3];
  await prisma.expense.createMany({
    data: [
      { businessId, category: 'Venue & rent', amount: 32000, date: dateOnly(-140), vendor: 'Adyar Towers Pvt Ltd', description: 'Classroom rent for the quarter', paymentMethod: 'Bank Transfer', createdByUserId: accounts.id },
      { businessId, category: 'Trainer fees', amount: visiting.sessionRate * 3, date: dateOnly(-100), vendor: visiting.name, description: 'Visiting faculty: 3 guest sessions', paymentMethod: 'Bank Transfer', createdByUserId: accounts.id },
      { businessId, category: 'Study materials', amount: 8400, date: dateOnly(-60), vendor: 'Sri Ganesh Printers', description: 'Course workbooks (60 copies)', paymentMethod: 'UPI', createdByUserId: accounts.id },
      { businessId, category: 'Software & platforms', amount: 11800, date: dateOnly(-30), vendor: 'Video meeting platform', description: 'Online classroom licence (annual)', paymentMethod: 'Card', createdByUserId: accounts.id },
      { businessId, category: 'Marketing', amount: 15000, date: dateOnly(-8), vendor: 'Search ads', description: `Enquiry campaign: ${courses[3].name}`, paymentMethod: 'Card', createdByUserId: accounts.id },
    ],
  });

  // ── Learner feedback ──────────────────────────────────────────────────────
  const FEEDBACK: [li: number, rating: number, day: number][] = [
    [0, 5, -116], [1, 4, -116], [2, 5, -115], [3, 4, -114],
    [5, 5, -70], [6, 3, -69], [7, 4, -68],
    [10, 4, -12], [11, 5, -11], [12, 3, -10],
  ];
  for (const [li, rating, d] of FEEDBACK) {
    const e = enrollments[li];
    const c = courses[e.courseIdx];
    const tr = trainers[batchDefs[e.batchIdx].trainer];
    const first = tr.name.replace(/^(Dr|Prof|Col)\.?\s*(\(Retd\.\)\s*)?/, '').split(' ')[0];
    const comment =
      rating === 5
        ? [`Excellent ${c.name} program. ${first} explains with real examples and the practice sessions helped a lot.`, `Loved the interactive sessions and the personal attention from ${first}. Highly recommended.`, `Very practical and well structured; I could use what I learnt from the very first week.`][li % 3]
        : rating === 4
          ? [`Good course overall. A few more real-life case studies would make it even better.`, `Useful and well paced. ${first} is very approachable; more practice material would help.`][li % 2]
          : [`Good content, but some sessions ran over time. Sharing recordings sooner after class would help.`, `The pace was a little fast for me in the middle modules; an extra revision session would be useful.`][li % 2];
    const sid = (e.batchIdx === 0 ? sessionIds.A : e.batchIdx === 1 ? sessionIds.B : sessionIds.C).slice(-1)[0] ?? null;
    await prisma.trainingFeedback.create({ data: { businessId, learnerId: learners[li].id, courseId: c.id, trainerId: tr.id, sessionId: sid, rating, comment, createdAt: at(d, 19) } });
  }

  return {
    enquiries: 25,
    admissions: enrollments.length,
    learners: learners.length,
    courses: courses.length,
    batches: batches.length,
    trainers: trainers.length,
    team: team.length,
    sessions: sessionCount,
    attendance: attendanceRows.length,
    materials: materials.length,
    assignments: assignmentCount,
    assessments: assessmentCount,
    results: resultCount,
    certificates: certificateCount,
    invoices: enrollments.length,
    payments: paymentCount,
    expenses: 5,
    feedback: FEEDBACK.length,
  };
}
