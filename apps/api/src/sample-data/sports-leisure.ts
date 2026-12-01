import { Prisma, PrismaClient } from '@prisma/client';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
const PROGRAMS = [
  ['GLF-001', 'Beginner Golf Training', 'Golf', '8 weeks', 'Beginner', 'Mon/Wed/Fri 7:00 AM', 'COA-001', 12],
  ['GLF-002', 'Advanced Golf Coaching', 'Golf', '12 weeks', 'Advanced', 'Tue/Thu 6:30 AM', 'COA-001', 8],
  ['MAR-001', 'Karate Fundamentals', 'Martial Arts', '3 months', 'Beginner', 'Tue/Thu 6:00 PM', 'COA-003', 16],
  ['MAR-002', 'Taekwondo Training', 'Martial Arts', '4 months', 'Intermediate', 'Mon/Wed 6:00 PM', 'COA-004', 14],
  ['SWM-001', 'Beginner Swimming', 'Swimming', '8 weeks', 'Beginner', 'Wed/Fri 8:00 AM', 'COA-005', 10],
  ['SWM-002', 'Advanced Swimming', 'Swimming', '12 weeks', 'Advanced', 'Mon/Wed/Fri 7:00 AM', 'COA-005', 8],
  ['YOG-001', 'Hatha Yoga', 'Yoga/Pilates/Qi-gong Trainer', '8 weeks', 'All levels', 'Thu/Sat 7:00 AM', 'COA-007', 18],
  ['YOG-002', 'Pilates Fitness', 'Yoga/Pilates/Qi-gong Trainer', '6 weeks', 'Intermediate', 'Fri 6:00 PM', 'COA-008', 12],
  ['YOG-003', 'Qi-gong Wellness', 'Yoga/Pilates/Qi-gong Trainer', '6 weeks', 'Beginner', 'Tue/Sat 7:30 AM', 'COA-009', 16],
  ['OTH-001', 'General Fitness Training', 'Other', '12 weeks', 'All levels', 'Mon/Wed/Fri 6:00 AM', 'COA-010', 20],
] as const;
const COACHES = [
  ['COA-001', 'Aarav Demo', 'Golf Coach', 'Golf', 'golf.coach1@example.invalid', '+91 55501 00001', 'PGA teaching certificate'],
  ['COA-002', 'Mira Sample', 'Assistant Golf Coach', 'Golf', 'golf.coach2@example.invalid', '+91 55501 00002', 'Golf coaching level 1'],
  ['COA-003', 'Dev Sample', 'Karate Instructor', 'Martial Arts', 'martial.coach1@example.invalid', '+91 55501 00003', 'Karate black belt, 2nd dan'],
  ['COA-004', 'Tara Demo', 'Taekwondo Instructor', 'Martial Arts', 'martial.coach2@example.invalid', '+91 55501 00004', 'Taekwondo level 2'],
  ['COA-005', 'Neel Sample', 'Swimming Coach', 'Swimming', 'swim.coach1@example.invalid', '+91 55501 00005', 'Lifesaving and swim coach certificate'],
  ['COA-006', 'Leela Demo', 'Assistant Swim Coach', 'Swimming', 'swim.coach2@example.invalid', '+91 55501 00006', 'Water safety instructor'],
  ['COA-007', 'Ira Sample', 'Yoga Instructor', 'Yoga/Pilates/Qi-gong Trainer', 'yoga.coach1@example.invalid', '+91 55501 00007', 'Hatha yoga instructor'],
  ['COA-008', 'Kabir Demo', 'Pilates Trainer', 'Yoga/Pilates/Qi-gong Trainer', 'yoga.coach2@example.invalid', '+91 55501 00008', 'Pilates mat and reformer'],
  ['COA-009', 'Nila Sample', 'Qi-gong Instructor', 'Yoga/Pilates/Qi-gong Trainer', 'yoga.coach3@example.invalid', '+91 55501 00009', 'Qi-gong wellness certificate'],
  ['COA-010', 'Ravi Demo', 'Fitness Trainer', 'Other', 'fitness.coach@example.invalid', '+91 55501 00010', 'Personal training level 2'],
] as const;
const NAMES = ['Aditi','Arjun','Bhavana','Charan','Diya','Eshan','Farah','Gautam','Hema','Ishaan','Jaya','Kiran','Lakshmi','Manav','Nandini','Om','Pallavi','Rohan','Sana','Tanish','Uma','Varun','Wafa','Yash','Zoya','Anil','Bina','Chetan','Dara','Esha','Firoz','Gita','Hari','Indu','Jay','Kavya','Lokesh','Meera','Nikhil','Oviya'];
const SUR = ['Demo','Sample','Fiction','Example','Training','Practice','Mock','Test','Placeholder','Synthetic'];
const FACILITIES = [
  ['RES-001','Golf Practice Area','Facility','Golf','Chennai Centre · outdoor bay',16,'Available','Current','Excellent','GOLF equipment allocation: EQP-007/008'],
  ['RES-002','Indoor Martial Arts Hall','Facility','Martial Arts','Chennai Centre · Hall A',24,'Available','Current','Excellent','Mats allocated: EQP-009'],
  ['RES-003','Swimming Pool','Facility','Swimming','Chennai Centre · Pool 1',20,'Available','Current','Excellent','Boards allocated: EQP-011'],
  ['RES-004','Yoga Studio','Facility','Yoga/Pilates/Qi-gong Trainer','Chennai Centre · Studio 1',20,'Available','Current','Excellent','Yoga mats allocated: EQP-013'],
  ['RES-005','Pilates Training Room','Facility','Yoga/Pilates/Qi-gong Trainer','Chennai Centre · Studio 2',14,'Available','Current','Excellent','Pilates equipment allocated: EQP-014'],
  ['RES-006','General Fitness Area','Facility','Other','Chennai Centre · Gym',22,'Available','Current','Good','Resistance bands allocated: EQP-012'],
  ['RES-007','Golf Clubs','Equipment','Golf','Chennai Centre · Equipment store',12,'Available','Due','Good','Allocation: Beginner Golf Training · sample set'],
  ['RES-008','Golf Balls','Equipment','Golf','Chennai Centre · Equipment store',60,'Available','Current','Good','Allocation: Beginner Golf Training · practice basket'],
  ['RES-009','Martial Arts Training Mats','Equipment','Martial Arts','Chennai Centre · Hall A',20,'Available','Current','Good','Allocation: Karate Fundamentals'],
  ['RES-010','Boxing Gloves','Equipment','Martial Arts','Chennai Centre · Hall A',12,'Maintenance','In progress','Fair','Sample maintenance: replace worn straps'],
  ['RES-011','Swimming Boards','Equipment','Swimming','Chennai Centre · Pool deck',15,'Available','Current','Good','Allocation: Beginner Swimming'],
  ['RES-012','Resistance Bands','Equipment','Other','Chennai Centre · Gym',20,'Available','Current','Good','Allocation: General Fitness Training'],
  ['RES-013','Yoga Mats','Equipment','Yoga/Pilates/Qi-gong Trainer','Chennai Centre · Studio 1',18,'Available','Current','Excellent','Allocation: Hatha Yoga'],
  ['RES-014','Pilates Equipment','Equipment','Yoga/Pilates/Qi-gong Trainer','Chennai Centre · Studio 2',10,'Booked','Due','Good','Allocation: Pilates Fitness'],
  ['RES-015','Qi-gong Practice Fans','Equipment','Yoga/Pilates/Qi-gong Trainer','Chennai Centre · Studio 1',12,'Available','Current','Good','Allocation: Qi-gong Wellness'],
] as const;

const day = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const dateField = (v: string) => v;

/** Seed linked, fictional records into the existing tenant-scoped records runtime. */
export async function fillSportsLeisureSample(prisma: Prisma.TransactionClient | PrismaClient, p: { businessId: string; ownerUserId: string; industryKey: string }): Promise<void> {
  const cfg = await prisma.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await prisma.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((o) => o.kind === 'RECORDS' && o.visible && o.schema && o.key.startsWith('sl-'));
  if (!ops.length) return;
  const already = await prisma.csRecord.count({ where: { businessId: p.businessId, moduleKey: { in: ops.map((o) => o.key) } } });
  if (already) return;
  const byKey = new Map(ops.map((o) => [o.key, o]));
  const rows: Record<string, { title: string; status: string; data: Record<string, unknown>; due?: number }[]> = {};
  const push = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });

  for (const [code,name,sub,duration,level,schedule,coach,capacity] of PROGRAMS) push('sl-programs', `${name} · ${code}`, code === 'GLF-002' ? 'INACTIVE' : 'ACTIVE', { program_code:code, subcategory:sub, description:`[DEMO SAMPLE] Structured ${name.toLowerCase()} sessions at ActiveLife Chennai.`, objectives:`Build ${level.toLowerCase()} skills, safe practice habits and measurable progress.`, duration, training_level:level, session_frequency:schedule.split(' ').slice(0,1).join(' '), capacity, coach_code:coach, schedule, price_inr:4500 + capacity * 125 });
  for (let i=0;i<10;i++) {
    const [code,name,role,sub,emailAddr,tel,qual] = COACHES[i];
    push('sl-coaches', `${name} · ${code}`, 'ACTIVE', { coach_code:code, full_name:name, role, subcategory:sub, email:emailAddr, phone:tel, qualifications:qual, availability:'Mon-Sat, scheduled classes only', assigned_programs:PROGRAMS.filter((x)=>x[6]===code).map((x)=>x[0]).join(', '), sample_data:'[DEMO SAMPLE]' });
  }
  const memberIds: string[] = [];
  const memberStatuses = ['ACTIVE','ACTIVE','ACTIVE','EXPIRED','PENDING','ON_HOLD','CANCELLED'] as const;
  for(let i=0;i<40;i++) {
    const program=PROGRAMS[i%PROGRAMS.length], id=`MEM-${String(i+1).padStart(3,'0')}`, name=`${NAMES[i]} ${SUR[i%SUR.length]}`, status=memberStatuses[i%memberStatuses.length];
    memberIds.push(id);
    push('sl-memberships', `${name} · ${id}`, status, { record_type:'Member', reference_id:id, full_name:name, email:`member${String(i+1).padStart(3,'0')}@sample.example.invalid`, phone:`+91 55502 ${String(i+1).padStart(5,'0')}`, subcategory:program[2], program_code:program[0], coach_code:program[6], membership_type:['Monthly','Quarterly','Half-yearly','Annual','Trial'][i%5], registration_date:dateField(day(-220+i*3)), membership_start:dateField(day(-180+i*2)), membership_expiry:dateField(day(status==='EXPIRED'?-5:180+i)), emergency_contact:'[DEMO PLACEHOLDER] Sample contact · not for real use', attendance_history:`${3+(i%8)} attended / ${4+(i%8)} sessions · sample history`, participation_status:['Regular','Occasional','Not started','Paused'][i%4], notes:'[DEMO SAMPLE] Fictional member record.' });
  }
  const sources=['Website','Referral','Social Media','Walk-in','Advertisement'];
  for(let i=0;i<20;i++) {
    const program=PROGRAMS[i%PROGRAMS.length], id=`ENQ-${String(i+1).padStart(3,'0')}`, converted=i<6;
    push('sl-memberships', `${NAMES[(i+9)%NAMES.length]} Sample · ${id}`, ['CONVERTED','FOLLOW_UP','NEW','INTERESTED','PENDING'][i%5], { record_type:'Enquiry', reference_id:id, full_name:`${NAMES[(i+9)%NAMES.length]} Sample`, email:`enquiry${String(i+1).padStart(3,'0')}@sample.example.invalid`, phone:`+91 55503 ${String(i+1).padStart(5,'0')}`, subcategory:program[2], program_code:program[0], coach_code:program[6], source:sources[i%5], assigned_staff:'Front Desk · Demo', notes:'[DEMO SAMPLE] Follow-up details are fictional.', converted_member_id:converted?memberIds[i]:undefined, conversion_history:converted?`${id} converted to ${memberIds[i]} once · duplicate member check passed`:undefined }, i+2);
  }
  for(let i=0;i<15;i++) {
    const [id,name,category,sub,location,capacity,availability,maintenance,condition,allocation]=FACILITIES[i];
    push('sl-facilities', `${name} · ${id}`, availability==='Maintenance'?'INACTIVE':'ACTIVE', { resource_id:id, resource_category:category, subcategory:sub, location, capacity, availability, maintenance_status:maintenance, assigned_facility:category==='Equipment'?location.split(' · ')[0]:'ActiveLife Sports & Fitness Centre', condition, last_maintenance:dateField(day(-30-i*4)), allocation, maintenance_notes:`[DEMO SAMPLE] ${maintenance==='In progress'?'Repair job open; estimated one day.':'Routine sample inspection recorded.'}` });
  }
  const bookingStatuses=['IN_PROGRESS','IN_PROGRESS','PLANNED','COMPLETED','CANCELLED'] as const;
  const facilityFor=['RES-001','RES-002','RES-003','RES-004','RES-005','RES-006'];
  for(let i=0;i<30;i++) {
    const program=PROGRAMS[i%PROGRAMS.length], status=bookingStatuses[i%bookingStatuses.length], offset=i-8;
    push('sl-bookings', `BOOK-${String(i+1).padStart(3,'0')} · ${memberIds[i%memberIds.length]}`, status, { booking_id:`BOOK-${String(i+1).padStart(3,'0')}`, member_id:memberIds[i%memberIds.length], program_code:program[0], coach_code:program[6], facility_id:facilityFor[i%facilityFor.length], resource:program[6], booking_date:dateField(day(offset)), end_date:dateField(day(offset)), start_time:'07:00', end_time:'08:00', attendance_status:status==='COMPLETED'?'Present':status==='CANCELLED'?'Excused':'Not marked', cancellation_reason:status==='CANCELLED'?'[DEMO] Schedule change':'' }, offset);
  }
  for(let i=0;i<40;i++) {
    const program=PROGRAMS[i%PROGRAMS.length], status=i%11===0?'CANCELLED':i%8===0?'COMPLETED':'IN_PROGRESS';
    push('sl-activities', `ACT-${String(i+1).padStart(3,'0')} · ${memberIds[i%memberIds.length]}`, status, { activity_id:`ACT-${String(i+1).padStart(3,'0')}`, member_id:memberIds[i%memberIds.length], program_code:program[0], coach_code:program[6], activity_type:['Training session','Skills practice','Fitness assessment','Coach evaluation'][i%4], activity_date:dateField(day(i-22)), attendance:['Present','Absent','Late','Excused'][i%4], duration_minutes:45+(i%4)*15, performance_score:`${65+(i*7)%35}%`, progress_notes:'[DEMO SAMPLE] Fictional progress note linked to the sample member and program.', evaluation:'Sample coach evaluation; no real person data.' }, i-22);
  }

  for (const [key, items] of Object.entries(rows)) {
    const op=byKey.get(key);
    if(!op?.schema) continue;
    const schema=op.schema as RecordSchema;
    for(const [index,item] of items.entries()) {
      // Drop fields absent from a published schema so configuration edits remain safe.
      const candidate: Record<string, unknown>=Object.fromEntries(Object.entries(item.data).filter(([field])=>schema.fields.some((f)=>f.key===field)));
      for (const field of schema.fields) {
        if (candidate[field.key] !== undefined || !field.required) continue;
        candidate[field.key] = field.type === 'select' ? field.options?.[0] : field.type === 'number' || field.type === 'money' || field.type === 'percent' ? 0 : field.type === 'boolean' ? false : field.type === 'date' ? day(0) : field.type === 'email' ? 'sample@example.invalid' : field.type === 'phone' ? '+91 55504 00001' : field.type === 'url' ? 'https://example.invalid' : '[DEMO SAMPLE] Fictional placeholder';
      }
      const data=validateData(schema,candidate);
      const title=item.title.slice(0,160);
      await prisma.csRecord.create({ data: {
        businessId:p.businessId, moduleKey:key, number:index+1, title, status:item.status,
        ownerUserId:p.ownerUserId, createdById:p.ownerUserId, updatedById:p.ownerUserId,
        dueDate:schema.dueLabel && item.due!==undefined ? new Date(Date.now()+item.due*DAY) : null,
        data:data as Prisma.InputJsonValue, searchText:searchTextFor(schema,title,data),
      }});
    }
  }
}
