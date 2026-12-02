import { Prisma } from '@prisma/client';
import { ANIMALS_CATALOG } from '../animals/animals-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
const SPECIES: Record<string, { animal: string; breeds: string[]; foods: string[] }> = {
  'aquarium-fish': { animal: 'Fish', breeds: ['Betta', 'Guppy', 'Molly', 'Tetra', 'Goldfish'], foods: ['Tropical flakes', 'Betta pellets', 'Shrimp feed', 'Water conditioner', 'Aquarium filter'] },
  boarding: { animal: 'Dog', breeds: ['Indie', 'Labrador', 'Beagle', 'Poodle', 'Golden Retriever'], foods: ['Adult dog food', 'Puppy food', 'Leash', 'Pet shampoo', 'Treats'] },
  'dog-trainer': { animal: 'Dog', breeds: ['Indie', 'Labrador', 'Beagle', 'Poodle', 'Cocker Spaniel'], foods: ['Training treats', 'Clicker', 'Lead', 'Harness', 'Puzzle toy'] },
  grooming: { animal: 'Dog', breeds: ['Shih Tzu', 'Indie', 'Pomeranian', 'Labrador', 'Cocker Spaniel'], foods: ['Pet shampoo', 'Brush', 'Nail trimmer', 'Ear wipes', 'Coat conditioner'] },
  'pet-foods': { animal: 'Cat', breeds: ['Indie', 'Persian', 'Siamese', 'Maine Coon', 'Bengal'], foods: ['Adult cat food', 'Kitten food', 'Senior dog food', 'Fish flakes', 'Dental chews'] },
  'pet-shop': { animal: 'Dog', breeds: ['Indie', 'Labrador', 'Beagle', 'Persian cat', 'Budgerigar'], foods: ['Pet food', 'Collar', 'Carrier', 'Bedding', 'Water bowl'] },
  veterinarian: { animal: 'Dog', breeds: ['Indie', 'Labrador', 'Beagle', 'Persian cat', 'Mixed breed'], foods: ['Pet bandage', 'Saline solution', 'Recovery cone', 'Vaccine cooler pack', 'Digital thermometer'] },
  other: { animal: 'Pet', breeds: ['Indie', 'Mixed breed', 'Domestic shorthair', 'Budgerigar', 'Rabbit'], foods: ['Pet food', 'Care brush', 'Water bowl', 'Travel carrier', 'Enrichment toy'] },
};
const OWNER_NAMES = ['Aarav Demo', 'Diya Sample', 'Kabir Fiction', 'Meera Example', 'Nila Placeholder', 'Rohan Demo', 'Tara Sample', 'Vihaan Fiction', 'Anya Example', 'Kiran Placeholder', 'Ira Demo', 'Arjun Sample', 'Leela Fiction', 'Dev Example', 'Maya Placeholder', 'Neil Demo', 'Sara Sample', 'Ishan Fiction', 'Pia Example', 'Om Placeholder', 'Zoya Demo', 'Rehan Sample', 'Anvi Fiction', 'Naveen Example', 'Esha Placeholder'];
const STAFF = [
  ['STF-001', 'Dr. Mira Demo', 'Veterinarian', 'Routine veterinary visits and care records', 'Veterinary visits'],
  ['STF-002', 'Kavin Sample', 'Dog Trainer', 'Training appointments and progress notes', 'Training'],
  ['STF-003', 'Leela Fiction', 'Groomer', 'Grooming services and service history', 'Grooming'],
  ['STF-004', 'Arun Example', 'Caretaker', 'Boarding check-ins and daily care', 'Boarding'],
  ['STF-005', 'Nila Placeholder', 'Aquarium Specialist', 'Tank care and aquarium maintenance', 'Aquarium care'],
  ['STF-006', 'Ravi Demo', 'Animal Care Assistant', 'Daily animal care and owner support', 'Pet care'],
  ['STF-007', 'Tara Sample', 'Veterinary Assistant', 'Appointment preparation and vaccinations', 'Veterinary visits'],
  ['STF-008', 'Mohan Fiction', 'Boarding Caretaker', 'Kennel checks and boarding reservations', 'Boarding'],
  ['STF-009', 'Asha Example', 'Shop Assistant', 'Product inventory and customer assistance', 'Products'],
  ['STF-010', 'Dev Placeholder', 'Operations Coordinator', 'Supplier orders and staff scheduling', 'Operations'],
] as const;
const SUPPLIERS = [
  ['SUP-001', 'Chennai Paws Sample Supply', 'Amala Demo'], ['SUP-002', 'Blue Tank Fiction Trading', 'Bala Sample'], ['SUP-003', 'Green Tail Example Goods', 'Charu Demo'], ['SUP-004', 'Kind Care Placeholder Co', 'Dinesh Sample'], ['SUP-005', 'Happy Bowl Demo Wholesale', 'Esha Fiction'],
] as const;
type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const subcategory = (key: string) => key.split('.').slice(1).join('.');
const keys = ANIMALS_CATALOG.map((m) => m.key);

/** Delete only explicitly marked demo records in the Animals operation modules. */
export async function resetAnimalsDemoRecords(tx: Tx, businessId: string): Promise<number> {
  return (await tx.csRecord.deleteMany({ where: { businessId, moduleKey: { in: keys }, title: { startsWith: '[DEMO]' } } })).count;
}

/** Additive idempotent sample set for the dedicated Animals demo organization. */
export async function fillAnimalsSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }, forceDemo = false): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;
  const sub = subcategory(p.industryKey), species = SPECIES[sub] ?? SPECIES.other;
  const owners = OWNER_NAMES.map((name, i) => ({ code: `OWN-${String(i + 1).padStart(3, '0')}`, name }));
  const animals = Array.from({ length: 40 }, (_, i) => ({ code: `PET-${String(i + 1).padStart(3, '0')}`, name: `${species.breeds[i % species.breeds.length]} ${['Milo', 'Coco', 'Luna', 'Pepper', 'Misty', 'Oreo', 'Sunny', 'Piku'][i % 8]}`, owner: owners[i % owners.length], breed: species.breeds[i % species.breeds.length], age: 1 + i % 14 }));
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });

  owners.forEach((owner, i) => add('an-pets-owners', `${owner.code} · ${owner.name}`, 'ACTIVE', { record_type: 'Owner', reference_code: owner.code, owner_code: owner.code, owner_name: owner.name, email: `animal.owner${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55520 ${String(i + 1).padStart(5, '0')}`, registration_date: date(-90 + i), registration_history: '[DEMO] Owner profile created for the HappyPaws sample organization.' }));
  animals.forEach((animal, i) => add('an-pets-owners', `${animal.code} · ${animal.name}`, 'ACTIVE', { record_type: 'Animal', reference_code: animal.code, owner_code: animal.owner.code, owner_name: animal.owner.name, animal_name: animal.name, animal_category: species.animal, species: species.animal, breed: animal.breed, age_years: animal.age, gender: i % 2 ? 'Female' : 'Male', identification: `SAMPLE-${animal.code}`, tank_information: sub === 'aquarium-fish' ? `Tank TANK-${String(i % 10 + 1).padStart(3, '0')}; sample freshwater setup and routine water-quality log.` : undefined, registration_date: date(-80 + i), registration_history: `[DEMO] Registered to ${animal.owner.code}; fictional sample profile.` }));

  const serviceNames = ['Wellness check', 'Vaccination visit', 'Groom and brush', 'Basic obedience session', 'Aquarium water check', 'Boarding orientation', 'Nail trim', 'Coat care', 'Nutrition consultation', 'Puppy social session', 'Dental check', 'Tank cleaning', 'Senior pet check', 'Day care visit', 'New owner orientation'];
  serviceNames.forEach((name, i) => add('an-services-appointments', `SRV-${String(i + 1).padStart(3, '0')} · ${name}`, 'ACTIVE', { record_type: 'Service', reference_code: `SRV-${String(i + 1).padStart(3, '0')}`, service_category: ['Health', 'Grooming', 'Training', 'Boarding', 'Aquarium', 'Care'][i % 6], service_name: name, service_history: '[DEMO] Sample service offered at HappyPaws.' }));
  for (let i = 0; i < 20; i++) {
    const animal = animals[i % animals.length], staff = STAFF[i % STAFF.length];
    const status = ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'SCHEDULED', 'CANCELLED'][i % 5];
    const offset = [1, 0, -1, 3, 5][i % 5];
    add('an-services-appointments', `APT-${String(i + 1).padStart(3, '0')} · ${animal.name}`, status, { record_type: 'Appointment', reference_code: `APT-${String(i + 1).padStart(3, '0')}`, service_category: ['Health', 'Grooming', 'Training', 'Boarding', 'Aquarium'][i % 5], service_name: serviceNames[i % serviceNames.length], pet_code: animal.code, animal_name: animal.name, owner_code: animal.owner.code, appointment_date: date(offset), appointment_time: `${String(9 + i % 8).padStart(2, '0')}:00`, assigned_staff_id: staff[0], assigned_staff: staff[1], service_history: `[DEMO] Linked to ${animal.code}, ${animal.owner.code}, and ${staff[0]}.${sub === 'dog-trainer' ? ' Training progress: practicing a calm sit and leash walk; owner follow-up noted.' : ''}` }, offset);
  }
  for (let i = 0; i < 15; i++) {
    const animal = animals[i];
    const type = ['Routine care', 'Vaccination', 'Veterinary visit', 'Care instruction'][i % 4];
    add('an-care-health', `HLT-${String(i + 1).padStart(3, '0')} · ${animal.name} · ${type}`, i % 4 === 0 ? 'DUE' : 'RECORDED', { record_code: `HLT-${String(i + 1).padStart(3, '0')}`, pet_code: animal.code, animal_name: animal.name, record_type: type, record_date: date(-20 + i), next_appointment: date(30 + i), professional: sub === 'veterinarian' ? 'Dr. Mira Demo' : 'Care team sample entry', notes: `[DEMO] Informational ${type.toLowerCase()} record only. No diagnosis or treatment recommendation.`, care_instructions: 'Follow the owner-provided routine care instructions; contact an authorized professional with questions.' }, 30 + i);
  }
  for (let i = 0; i < 5; i++) add('an-boarding', `FAC-${String(i + 1).padStart(3, '0')} · ${['Calm Kennel A', 'Garden Suite B', 'Small Pet Room C', 'Aquarium Bay D', 'Quiet Kennel E'][i]}`, i === 2 ? 'MAINTENANCE' : 'AVAILABLE', { record_type: 'Facility', reference_code: `FAC-${String(i + 1).padStart(3, '0')}`, facility_name: ['Calm Kennel A', 'Garden Suite B', 'Small Pet Room C', 'Aquarium Bay D', 'Quiet Kennel E'][i], availability: i === 2 ? 'Maintenance' : 'Available' });
  for (let i = 0; i < 10; i++) {
    const animal = animals[i + 5], caretaker = STAFF[3 + i % 2];
    add('an-boarding', `RES-${String(i + 1).padStart(3, '0')} · ${animal.name}`, ['RESERVED', 'CHECKED_IN', 'COMPLETED', 'RESERVED', 'CANCELLED'][i % 5], { record_type: 'Reservation', reference_code: `RES-${String(i + 1).padStart(3, '0')}`, facility_name: `FAC-${String(i % 5 + 1).padStart(3, '0')}`, availability: 'Reserved for sample pet', pet_code: animal.code, animal_name: animal.name, owner_code: animal.owner.code, check_in: date(i % 5 === 2 ? -3 : 2 + i), check_out: date(5 + i), caretaker_id: caretaker[0], caretaker: caretaker[1], care_instructions: '[DEMO] Feed per owner-provided schedule; daily check-in by assigned caretaker.' }, 2 + i);
  }
  const products = Array.from({ length: 25 }, (_, i) => ({ code: `PRD-${String(i + 1).padStart(3, '0')}`, name: species.foods[i % species.foods.length], category: ['Food', 'Accessories', 'Care supplies', 'Aquarium supplies', 'Health supplies'][i % 5], supplier: SUPPLIERS[i % SUPPLIERS.length], quantity: [24, 8, 5, 42, 13][i % 5], reorder: [8, 10, 6, 12, 8][i % 5] }));
  products.forEach((product, i) => add('an-products-inventory', `${product.code} · ${product.name} ${i + 1}`, product.quantity <= product.reorder ? 'LOW_STOCK' : 'AVAILABLE', { product_code: product.code, product_name: `${product.name} ${i + 1}`, category: product.category, brand: ['HappyPaws Sample', 'KindTail Fiction', 'BlueTank Demo', 'GreenPaw Example', 'CareNest Placeholder'][i % 5], quantity: product.quantity, unit: i % 3 ? 'pack' : 'each', reorder_level: product.reorder, supplier_code: product.supplier[0], expiry_date: i % 7 === 0 ? date(40 + i) : undefined }));
  STAFF.forEach((member, i) => add('an-staff', `${member[0]} · ${member[1]}`, 'ACTIVE', { staff_id: member[0], full_name: member[1], role: member[2], email: `animal.staff${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55521 ${String(i + 1).padStart(5, '0')}`, responsibilities: member[3], assigned_operation: member[4], availability: i % 4 === 3 ? 'Off shift' : 'Available' }));
  SUPPLIERS.forEach((supplier, i) => add('an-procurement', `${supplier[0]} · ${supplier[1]}`, 'ACTIVE', { record_type: 'Supplier', reference_code: supplier[0], supplier_code: supplier[0], supplier_name: supplier[1], contact_name: supplier[2], email: `animal.supplier${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55522 ${String(i + 1).padStart(5, '0')}`, notes: '[DEMO] Fictional supplier; contact details use reserved sample values.' }));
  for (let i = 0; i < 10; i++) {
    const product = products[i], supplier = product.supplier;
    add('an-procurement', `${['REQ', 'PO', 'RCV'][i % 3]}-${String(i + 1).padStart(3, '0')} · ${product.name}`, ['REQUESTED', 'ORDERED', 'RECEIVED'][i % 3], { record_type: i % 3 === 0 ? 'Purchase request' : 'Purchase record', reference_code: `PUR-${String(i + 1).padStart(3, '0')}`, supplier_code: supplier[0], supplier_name: supplier[1], product_code: product.code, product_name: product.name, quantity: 12 + i, received_quantity: i % 3 === 2 ? 12 + i : 0, unit: 'pack', request_date: date(-4 + i), expected_date: date(4 + i), notes: `[DEMO] Linked to supplier ${supplier[0]} and product ${product.code}.` }, 4 + i);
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
