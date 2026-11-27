/**
 * Health OS demo data for "Sunrise Clinic" (healthcare@drawlead.os): doctors
 * with schedules, patients, today's queue, consultations (encrypted notes),
 * prescriptions, lab catalog + orders, pharmacy batches, wards/beds with
 * admissions, OPD/lab/pharmacy bills — and one login per Health OS role.
 *
 * Idempotent: skipped when the business already has patients.
 */
import { Gender, Prisma, PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { encryptField } from '../src/common/crypto';
import { zonedDateTime } from '../src/common/timezone';

const DEMO_PASSWORD = 'Demo123!';
const DAY = 86_400_000;
const TZ = 'Asia/Kolkata';

const ymd = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
const dayOffset = (n: number) => ymd(new Date(Date.now() + n * DAY));
const at = (offsetDays: number, hhmm: string) => zonedDateTime(dayOffset(offsetDays), hhmm, TZ);

export async function seedHealthDemo(prisma: PrismaClient) {
  if (process.env.NODE_ENV === 'production' && !process.env.HEALTH_DATA_KEY) {
    console.log('• HEALTH_DATA_KEY not set in production — skipping Health OS demo data');
    return;
  }
  const business = await prisma.business.findFirst({ where: { slug: 'sunrise-clinic' } });
  if (!business) return;
  if (await prisma.patient.count({ where: { businessId: business.id } })) {
    console.log('• Health OS demo already present, skipping');
    return;
  }
  const businessId = business.id;
  const owner = await prisma.membership.findFirstOrThrow({
    where: { businessId, role: { slug: 'owner' } },
    select: { userId: true },
  });
  await prisma.business.update({
    where: { id: businessId },
    data: { settings: { health: { retentionYears: 3, reminderHours: [24, 2] } } },
  });

  // ── Logins, one per Health OS role ───────────────────────────────────────
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  async function demoUser(email: string, firstName: string, lastName: string, roleSlug: string) {
    const role = await prisma.role.findFirstOrThrow({ where: { businessId, slug: roleSlug } });
    const user =
      (await prisma.user.findUnique({ where: { email } })) ??
      (await prisma.user.create({ data: { email, passwordHash: hash, firstName, lastName } }));
    await prisma.membership.create({
      data: { userId: user.id, accountId: business!.accountId, businessId, roleId: role.id, scope: 'BUSINESS', status: 'ACTIVE', acceptedAt: new Date() },
    });
    return user;
  }
  const drIyerUser = await demoUser('doctor@drawlead.os', 'Ananya', 'Iyer', 'doctor');
  const drRaoUser = await demoUser('dentist@drawlead.os', 'Vikram', 'Rao', 'doctor');
  await demoUser('nurse@drawlead.os', 'Meena', 'Joseph', 'nurse');
  await demoUser('reception@drawlead.os', 'Priya', 'Nair', 'receptionist');
  await demoUser('lab@drawlead.os', 'Sathish', 'Kumar', 'lab-technician');
  await demoUser('pharmacy@drawlead.os', 'Fathima', 'Begum', 'pharmacist');
  await demoUser('accounts.clinic@drawlead.os', 'Ganesh', 'Babu', 'accountant');
  const patientUser = await demoUser('patient@drawlead.os', 'Karthik', 'Mohan', 'patient');

  // ── Doctors ───────────────────────────────────────────────────────────────
  const weekdays = (start: string, end: string, days = [1, 2, 3, 4, 5, 6]) => days.map((day) => ({ day, start, end }));
  const drIyer = await prisma.doctor.create({
    data: {
      businessId, userId: drIyerUser.id, name: 'Dr. Ananya Iyer', specialization: 'General Medicine',
      qualification: 'MBBS, MD (Internal Medicine)', registrationNo: 'TNMC-58213', consultationFee: 600, followUpFee: 300,
      slotMinutes: 15, color: '#4f46e5', email: 'doctor@drawlead.os',
      availability: [...weekdays('09:00', '13:00'), ...weekdays('17:00', '20:00', [1, 2, 3, 4, 5])],
    },
  });
  const drRao = await prisma.doctor.create({
    data: {
      businessId, userId: drRaoUser.id, name: 'Dr. Vikram Rao', specialization: 'Dentistry',
      qualification: 'BDS, MDS', registrationNo: 'TNDC-11872', consultationFee: 500, followUpFee: 250,
      slotMinutes: 30, color: '#0d9488', email: 'dentist@drawlead.os',
      availability: weekdays('10:00', '14:00', [1, 3, 5, 6]),
    },
  });
  const drMenon = await prisma.doctor.create({
    data: {
      businessId, name: 'Dr. Rahul Menon', specialization: 'Paediatrics', qualification: 'MBBS, DCH',
      registrationNo: 'TNMC-60457', consultationFee: 700, followUpFee: 350, slotMinutes: 20, color: '#db2777',
      availability: weekdays('16:00', '20:00', [1, 2, 4, 5]),
    },
  });

  // ── Patients ──────────────────────────────────────────────────────────────
  const people: Array<[string, string, Gender, string, string?, string?]> = [
    ['Karthik Mohan', '1988-04-12', 'MALE', 'B+', 'Penicillin', 'Type 2 diabetes'],
    ['Anitha Raman', '1992-09-03', 'FEMALE', 'O+'],
    ['Priya Sundar', '1979-01-22', 'FEMALE', 'A+', undefined, 'Hypertension'],
    ['Ramesh Kumar', '1961-06-30', 'MALE', 'AB+', 'Sulfa drugs', 'Hypertension, CAD'],
    ['Deepa Varma', '1996-12-15', 'FEMALE', 'B-'],
    ['Arjun Krishnan', '2017-03-08', 'MALE', 'O+'],
    ['Lakshmi Narayanan', '1955-11-02', 'FEMALE', 'A-', undefined, 'Osteoarthritis'],
    ['Mohammed Irfan', '1985-07-19', 'MALE', 'B+'],
    ['Sneha Pillai', '2001-02-27', 'FEMALE', 'O-', 'Dust mites'],
    ['Venkatesh Iyer', '1970-08-11', 'MALE', 'A+', undefined, 'Asthma'],
    ['Kavya Reddy', '2019-10-05', 'FEMALE', 'B+'],
    ['Suresh Nair', '1966-05-24', 'MALE', 'O+', undefined, 'COPD'],
  ];
  const patients = [];
  for (const [i, [name, dob, gender, bloodGroup, allergies, chronic]] of people.entries()) {
    const customer = await prisma.customer.create({ data: { businessId, name, phone: `+91 9${String(840000000 + i * 7311).slice(0, 9)}` } });
    patients.push(
      await prisma.patient.create({
        data: {
          businessId, uhid: `UHID-${String(i + 1).padStart(6, '0')}`, name, dob: new Date(`${dob}T00:00:00Z`), gender, bloodGroup,
          allergies: allergies ?? null, chronicConditions: chronic ?? null, phone: customer.phone, customerId: customer.id,
          address: ['Anna Nagar', 'T Nagar', 'Adyar', 'Velachery', 'Mylapore', 'Porur'][i % 6] + ', Chennai',
          emergencyName: i % 2 ? 'Spouse' : 'Parent', emergencyPhone: `+91 98${String(40000000 + i * 1777).slice(0, 8)}`,
          abhaNumber: i % 3 === 0 ? `91-${String(1000 + i).padStart(4, '0')}-${String(4400 + i * 3).padStart(4, '0')}-${String(7100 + i).padStart(4, '0')}` : null,
          insurer: i % 4 === 0 ? 'Star Health' : i % 4 === 1 ? 'HDFC ERGO' : null,
          policyNumber: i % 4 < 2 ? `POL${88000 + i}` : null,
          userId: i === 0 ? patientUser.id : null,
          lastVisitAt: new Date(Date.now() - (i % 5) * 7 * DAY),
          consents: {
            create: ['TREATMENT', 'DATA_PROCESSING', 'COMMUNICATION'].map((type) => ({
              businessId, type: type as 'TREATMENT', granted: !(type === 'COMMUNICATION' && i % 5 === 4), method: 'At registration', recordedByUserId: owner.userId,
            })),
          },
        },
      }),
    );
  }
  const [karthik, anitha, priya, ramesh, deepa, arjun, lakshmi, irfan, sneha, venkatesh, kavya, suresh] = patients;

  // ── Lab catalog ───────────────────────────────────────────────────────────
  const testSeeds: Array<[string, string, string, string, string, string, number]> = [
    ['CBC', 'Complete Blood Count', 'Haematology', 'Blood', '', 'Hb 12–16 g/dL', 350],
    ['FBS', 'Fasting Blood Sugar', 'Biochemistry', 'Blood', 'mg/dL', '70–100', 120],
    ['HBA1C', 'HbA1c', 'Biochemistry', 'Blood', '%', '< 5.7', 550],
    ['LIPID', 'Lipid Profile', 'Biochemistry', 'Blood', 'mg/dL', 'LDL < 100', 650],
    ['LFT', 'Liver Function Test', 'Biochemistry', 'Blood', '', 'ALT 7–56 U/L', 700],
    ['KFT', 'Kidney Function Test', 'Biochemistry', 'Blood', 'mg/dL', 'Creatinine 0.7–1.3', 650],
    ['TSH', 'Thyroid Stimulating Hormone', 'Hormones', 'Blood', 'mIU/L', '0.4–4.0', 400],
    ['URINE', 'Urine Routine', 'Pathology', 'Urine', '', 'Normal', 200],
    ['NS1', 'Dengue NS1 Antigen', 'Serology', 'Blood', '', 'Negative', 600],
    ['XRAYC', 'X-Ray Chest PA', 'Radiology', 'Imaging', '', 'Normal study', 450],
  ];
  const tests: Record<string, { id: string; name: string; unit: string; normalRange: string; price: number }> = {};
  for (const [code, name, category, sampleType, unit, normalRange, price] of testSeeds) {
    tests[code] = await prisma.labTest.create({ data: { businessId, code, name, category, sampleType, unit: unit || null, normalRange, price } }) as never;
  }

  // ── Medicines + batches (one low, one expiring soon) ─────────────────────
  const medSeeds: Array<[string, string, string, string, number, number, number, number]> = [
    // name, generic, form, strength, mrp, reorder, qty, expiryDays
    ['Dolo', 'Paracetamol', 'Tablet', '650 mg', 3, 200, 1800, 400],
    ['Mox', 'Amoxicillin', 'Capsule', '500 mg', 9, 100, 600, 300],
    ['Glycomet', 'Metformin', 'Tablet', '500 mg', 4, 150, 900, 500],
    ['Amlong', 'Amlodipine', 'Tablet', '5 mg', 5, 100, 70, 380],
    ['Pan', 'Pantoprazole', 'Tablet', '40 mg', 8, 100, 500, 25],
    ['Cetzine', 'Cetirizine', 'Tablet', '10 mg', 2, 100, 750, 600],
    ['Azithral', 'Azithromycin', 'Tablet', '500 mg', 22, 60, 240, 450],
    ['Electral', 'ORS', 'Sachet', '21 g', 20, 50, 300, 700],
    ['Atorva', 'Atorvastatin', 'Tablet', '10 mg', 7, 100, 400, 420],
    ['Asthalin', 'Salbutamol', 'Inhaler', '100 mcg', 150, 10, 25, 360],
  ];
  const meds: Record<string, { id: string; mrp: number; name: string; strength: string }> = {};
  for (const [name, genericName, form, strength, mrp, reorderLevel, qty, expDays] of medSeeds) {
    const m = await prisma.medicine.create({
      data: {
        businessId, name, genericName, form, strength, mrp, reorderLevel,
        unit: form === 'Inhaler' ? 'inhaler' : form === 'Sachet' ? 'sachet' : 'tablet',
        batches: {
          create: [{ businessId, batchNo: `B${name.slice(0, 3).toUpperCase()}${expDays}`, expiryDate: new Date(Date.now() + expDays * DAY), quantity: qty, costPrice: Math.round(mrp * 0.7), supplier: 'Apollo Pharma Distributors' }],
        },
      },
    });
    meds[genericName] = { id: m.id, mrp, name, strength };
  }

  // ── Wards & beds ──────────────────────────────────────────────────────────
  const general = await prisma.ward.create({
    data: { businessId, name: 'General Ward', type: 'General', floor: '1', dailyRate: 1500,
      beds: { create: Array.from({ length: 8 }, (_, i) => ({ businessId, label: `G${i + 1}` })) } },
    include: { beds: { orderBy: { label: 'asc' } } },
  });
  const priv = await prisma.ward.create({
    data: { businessId, name: 'Private Rooms', type: 'Private', floor: '2', dailyRate: 4000,
      beds: { create: Array.from({ length: 4 }, (_, i) => ({ businessId, label: `P20${i + 1}` })) } },
    include: { beds: { orderBy: { label: 'asc' } } },
  });
  const icu = await prisma.ward.create({
    data: { businessId, name: 'ICU', type: 'ICU', floor: '2', dailyRate: 9000,
      beds: { create: Array.from({ length: 3 }, (_, i) => ({ businessId, label: `ICU${i + 1}` })) } },
    include: { beds: { orderBy: { label: 'asc' } } },
  });

  // ── Past consultations (encrypted), prescriptions, labs, bills ───────────
  let invNo = 0;
  let rxNo = 0;
  let labNo = 0;
  async function bill(patient: { id: string; customerId: string | null }, category: string, lines: { description: string; quantity: number; rate: number }[], paid: boolean, daysAgo: number) {
    const total = lines.reduce((s, l) => s + l.quantity * l.rate, 0);
    invNo += 1;
    const inv = await prisma.invoice.create({
      data: {
        businessId, number: `INV-${String(invNo).padStart(4, '0')}`, customerId: patient.customerId!, issueDate: new Date(Date.now() - daysAgo * DAY),
        dueDate: new Date(Date.now() - daysAgo * DAY), status: paid ? 'PAID' : 'SENT', category,
        items: lines as unknown as Prisma.InputJsonValue, subtotal: total, total, amountPaid: paid ? total : 0,
      },
    });
    if (paid) {
      await prisma.payment.create({
        data: { businessId, invoiceId: inv.id, customerId: patient.customerId!, amount: total, date: new Date(Date.now() - daysAgo * DAY), method: ['UPI', 'Cash', 'Card'][invNo % 3], createdByUserId: owner.userId },
      });
    }
  }

  const visits: Array<[typeof karthik, typeof drIyer, number, string, string, string, string, Array<[string, string, string, number, number]>]> = [
    [karthik, drIyer, 21, '09:30', 'Increased thirst, fatigue for 2 weeks', 'Type 2 diabetes mellitus – suboptimal control', 'Start metformin 500 mg BD, diet counselling, HbA1c in 3 months', [['Metformin', '500 mg', '1-0-1 after food', 30, 60], ['Atorvastatin', '10 mg', '0-0-1', 30, 30]]],
    [priya, drIyer, 14, '10:00', 'Headache, BP 152/96 at home', 'Essential hypertension', 'Amlodipine 5 mg OD, low-salt diet, review in 2 weeks', [['Amlodipine', '5 mg', '1-0-0', 30, 30]]],
    [anitha, drIyer, 9, '11:15', 'Fever 3 days, body ache', 'Acute febrile illness – viral; rule out dengue', 'Paracetamol SOS, fluids, NS1 + CBC', [['Paracetamol', '650 mg', '1-1-1 SOS fever', 3, 9], ['ORS', '21 g', '1 sachet in 1 L water', 3, 3]]],
    [deepa, drRao, 7, '10:30', 'Tooth pain lower left molar', 'Dental caries 36 with pulpitis', 'RCT planned; antibiotics + analgesic', [['Amoxicillin', '500 mg', '1-1-1', 5, 15], ['Paracetamol', '650 mg', '1-0-1', 3, 6]]],
    [venkatesh, drIyer, 5, '18:00', 'Wheezing at night', 'Bronchial asthma – mild persistent', 'Salbutamol inhaler SOS, spacer technique taught', [['Salbutamol', '100 mcg', '2 puffs SOS', 30, 1]]],
    [arjun, drMenon, 3, '16:20', 'Cough and cold 4 days', 'Upper respiratory tract infection', 'Supportive care, steam, review if fever', [['Cetirizine', '10 mg', '0-0-1/2', 5, 3]]],
  ];
  for (const [p, doc, ago, time, complaint, dx, plan, rxItems] of visits) {
    const startAt = at(-ago, time);
    const appt = await prisma.appointment.create({
      data: {
        businessId, patientId: p.id, doctorId: doc.id, startAt, endAt: new Date(startAt.getTime() + doc.slotMinutes * 60_000),
        status: 'COMPLETED', type: 'CONSULTATION', reason: complaint, token: 1 + (ago % 6), checkedInAt: startAt, completedAt: startAt, createdByUserId: owner.userId,
      },
    });
    const enc = await prisma.encounter.create({
      data: {
        businessId, patientId: p.id, doctorId: doc.id, appointmentId: appt.id, visitAt: startAt,
        chiefComplaint: encryptField(complaint), history: encryptField('No significant past surgical history.'),
        examination: encryptField('Conscious, oriented. Chest clear. CVS S1S2 normal.'), diagnosis: encryptField(dx), plan: encryptField(plan),
        followUpDate: new Date(`${dayOffset(14 - ago)}T00:00:00Z`), status: 'SIGNED', signedAt: startAt, createdByUserId: doc.userId,
      },
    });
    await prisma.vitalSign.create({
      data: {
        businessId, patientId: p.id, recordedAt: startAt, systolic: p === priya ? 152 : 122, diastolic: p === priya ? 96 : 80, pulse: 78 + ago,
        temperature: p === anitha ? 101.4 : 98.4, spo2: p === venkatesh ? 94 : 98, weightKg: p === arjun ? 26 : 68, heightCm: p === arjun ? 128 : 168,
        bloodSugar: p === karthik ? 212 : null,
      },
    });
    rxNo += 1;
    await prisma.prescription.create({
      data: {
        businessId, number: `RX-${String(rxNo).padStart(5, '0')}`, patientId: p.id, doctorId: doc.id, encounterId: enc.id, issuedAt: startAt,
        status: ago > 5 ? 'DISPENSED' : 'ACTIVE',
        items: rxItems.map(([generic, dose, frequency, durationDays, quantity]) => ({
          medicineId: meds[generic].id, name: `${meds[generic].name} ${meds[generic].strength}`, dose, frequency, durationDays, quantity,
        })) as unknown as Prisma.InputJsonValue,
        advice: plan,
      },
    });
    await bill(p, 'OPD', [{ description: `Consultation – ${doc.name}`, quantity: 1, rate: doc.consultationFee }], ago > 4, ago);
  }

  // Lab: completed report (Karthik HbA1c), dengue work-up, urgent pending order.
  async function labOrder(p: typeof karthik, codes: string[], status: 'COMPLETED' | 'ORDERED' | 'SAMPLE_COLLECTED', ago: number, results: Record<string, [string, 'NORMAL' | 'HIGH' | 'LOW']> = {}, priority = 'ROUTINE') {
    labNo += 1;
    const created = new Date(Date.now() - ago * DAY);
    await prisma.labOrder.create({
      data: {
        businessId, number: `LAB-${String(labNo).padStart(5, '0')}`, patientId: p.id, doctorId: drIyer.id, status, priority,
        orderedByUserId: drIyerUser.id, createdAt: created, collectedAt: status !== 'ORDERED' ? created : null,
        reportedAt: status === 'COMPLETED' ? new Date(created.getTime() + 6 * 3_600_000) : null,
        items: {
          create: codes.map((c) => ({
            businessId, testId: tests[c].id, name: tests[c].name, unit: tests[c].unit, normalRange: tests[c].normalRange, price: tests[c].price,
            result: results[c]?.[0] ?? null, flag: results[c]?.[1] ?? null,
          })),
        },
      },
    });
    await bill(p, 'LAB', codes.map((c) => ({ description: `Lab: ${tests[c].name}`, quantity: 1, rate: tests[c].price })), status === 'COMPLETED', ago);
  }
  await labOrder(karthik, ['HBA1C', 'FBS', 'LIPID'], 'COMPLETED', 20, { HBA1C: ['8.4', 'HIGH'], FBS: ['168', 'HIGH'], LIPID: ['LDL 132', 'HIGH'] });
  await labOrder(anitha, ['NS1', 'CBC'], 'COMPLETED', 9, { NS1: ['Negative', 'NORMAL'], CBC: ['Platelets 1.9 lakh', 'NORMAL'] });
  await labOrder(ramesh, ['KFT', 'LIPID'], 'SAMPLE_COLLECTED', 0, {}, 'URGENT');
  await labOrder(sneha, ['TSH', 'CBC'], 'ORDERED', 0);

  // ── Today's OPD queue + upcoming ──────────────────────────────────────────
  const todaySlots: Array<[typeof karthik, typeof drIyer, string, 'CHECKED_IN' | 'IN_CONSULTATION' | 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED', 'CONSULTATION' | 'FOLLOW_UP', string]> = [
    [karthik, drIyer, '09:00', 'COMPLETED', 'FOLLOW_UP', 'Diabetes review'],
    [priya, drIyer, '09:15', 'IN_CONSULTATION', 'FOLLOW_UP', 'BP review'],
    [lakshmi, drIyer, '09:30', 'CHECKED_IN', 'CONSULTATION', 'Knee pain'],
    [irfan, drIyer, '09:45', 'CHECKED_IN', 'CONSULTATION', 'Acidity'],
    [suresh, drIyer, '10:00', 'CONFIRMED', 'CONSULTATION', 'Breathlessness'],
    [sneha, drIyer, '10:15', 'SCHEDULED', 'CONSULTATION', 'Fatigue'],
    [deepa, drRao, '10:30', 'CHECKED_IN', 'FOLLOW_UP', 'RCT sitting 1'],
    [kavya, drMenon, '16:20', 'SCHEDULED', 'CONSULTATION', 'Vaccination'],
  ];
  let token = 0;
  for (const [p, doc, time, status, type, reason] of todaySlots) {
    const startAt = at(0, time);
    const checked = ['CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED'].includes(status);
    await prisma.appointment.create({
      data: {
        businessId, patientId: p.id, doctorId: doc.id, startAt, endAt: new Date(startAt.getTime() + doc.slotMinutes * 60_000), status, type, reason,
        token: checked ? ++token : null, checkedInAt: checked ? startAt : null, completedAt: status === 'COMPLETED' ? startAt : null, createdByUserId: owner.userId,
      },
    });
  }
  for (const [p, doc, d, time] of [[karthik, drIyer, 7, '10:00'], [anitha, drIyer, 2, '11:00'], [venkatesh, drIyer, 3, '18:30'], [deepa, drRao, 5, '11:00']] as const) {
    const startAt = at(d, time);
    await prisma.appointment.create({
      data: { businessId, patientId: p.id, doctorId: doc.id, startAt, endAt: new Date(startAt.getTime() + doc.slotMinutes * 60_000), status: 'SCHEDULED', type: 'FOLLOW_UP', reason: 'Follow-up', createdByUserId: owner.userId },
    });
  }

  // ── Admissions ────────────────────────────────────────────────────────────
  async function admit(p: typeof karthik, bedId: string, daysAgo: number, reason: string, discharged?: number, summary?: string) {
    const n = (await prisma.admission.count({ where: { businessId } })) + 1;
    await prisma.admission.create({
      data: {
        businessId, number: `IPD-${String(n).padStart(5, '0')}`, patientId: p.id, bedId: discharged ? null : bedId, doctorId: drIyer.id,
        admittedAt: new Date(Date.now() - daysAgo * DAY), status: discharged ? 'DISCHARGED' : 'ADMITTED',
        dischargedAt: discharged ? new Date(Date.now() - discharged * DAY) : null, reason: encryptField(reason),
        dischargeSummary: summary ? encryptField(summary) : null, createdByUserId: owner.userId,
      },
    });
    if (!discharged) await prisma.bed.update({ where: { id: bedId }, data: { status: 'OCCUPIED' } });
  }
  await admit(ramesh, icu.beds[0].id, 2, 'Chest pain – rule out ACS; known CAD');
  await admit(suresh, general.beds[1].id, 1, 'COPD exacerbation, SpO2 89% on room air');
  await admit(lakshmi, priv.beds[0].id, 12, 'Elective right knee arthroscopy', 9, 'Uneventful post-op course. Mobilising with walker. Review in OPD after 1 week.');
  await prisma.bed.update({ where: { id: general.beds[4].id }, data: { status: 'CLEANING' } });
  await prisma.bed.update({ where: { id: priv.beds[3].id }, data: { status: 'MAINTENANCE' } });
  for (const [p, bp] of [[ramesh, [138, 86]], [suresh, [128, 78]]] as const) {
    await prisma.vitalSign.create({
      data: { businessId, patientId: p.id, systolic: bp[0], diastolic: bp[1], pulse: 92, temperature: 98.9, spo2: p === suresh ? 91 : 97, respRate: p === suresh ? 24 : 18 },
    });
  }

  // Welcome notification for the patient.
  await prisma.notification.create({
    data: { businessId, userId: patientUser.id, type: 'appointment.booked', title: 'Follow-up booked with Dr. Ananya Iyer', body: `${dayOffset(7)} 10:00`, link: '/portal', dedupeKey: 'seed-welcome' },
  });

  console.log(
    '✓ Health OS demo: 3 doctors, 12 patients, today\'s OPD queue, 3 wards/15 beds, lab & pharmacy — logins doctor@ / dentist@ / nurse@ / reception@ / lab@ / pharmacy@ / accounts.clinic@ / patient@drawlead.os (Demo123!)',
  );
}
