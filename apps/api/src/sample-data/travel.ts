import { Prisma } from '@prisma/client';
import { TRAVEL_CATALOG } from '../travel/travel-catalog';
import { parseSnapshot } from '../consulting/os-runtime';
import { RecordSchema, searchTextFor, validateData } from '../consulting/os-schema';

const DAY = 86_400_000;
type Tx = Prisma.TransactionClient;
type Row = { title: string; status: string; data: Record<string, unknown>; due?: number };
const date = (offset: number) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const code = (prefix: string, i: number) => `${prefix}-${String(i + 1).padStart(3, '0')}`;
const keys = TRAVEL_CATALOG.map((m) => m.key);

/** Booking mix per subcategory: ticketing desks are ticket-heavy, tour operators package-heavy. */
const MIX: Record<string, string[]> = {
  ticketing: ['Flight', 'Train', 'Flight', 'Bus', 'Flight', 'Train'],
  'tours-tour-guide': ['Tour package', 'Tour package', 'Hotel', 'Cab / Transfer', 'Tour package', 'Hotel'],
  'travel-agent': ['Flight', 'Hotel', 'Tour package', 'Visa', 'Train', 'Insurance'],
  other: ['Flight', 'Hotel', 'Tour package', 'Train', 'Bus', 'Cab / Transfer'],
};
const ROUTES = [['Chennai', 'Delhi'], ['Chennai', 'Mumbai'], ['Bengaluru', 'Goa'], ['Chennai', 'Madurai'], ['Coimbatore', 'Ooty'], ['Chennai', 'Dubai'], ['Chennai', 'Singapore'], ['Kochi', 'Munnar']] as const;
const CARRIER: Record<string, string> = { Flight: 'Sample Airways', Train: 'Indian Railways (sample)', Bus: 'Demo Travels Sleeper', Hotel: 'Seaview Demo Resort', 'Tour package': 'In-house tour', Visa: 'Visa Desk Sample', 'Cab / Transfer': 'CityCab Fiction', Insurance: 'SafeTrip Example Cover' };
const NAMES = ['Aarav Demo', 'Diya Sample', 'Kabir Fiction', 'Meera Example', 'Nila Placeholder', 'Rohan Demo', 'Tara Sample', 'Vihaan Fiction', 'Anya Example', 'Kiran Placeholder', 'Ira Demo', 'Arjun Sample', 'Leela Fiction', 'Dev Example', 'Maya Placeholder', 'Neil Demo', 'Sara Sample', 'Ishan Fiction', 'Pia Example', 'Om Placeholder'];
const PACKAGES = [
  ['Ooty & Kodaikanal Hills', 'Ooty, Kodaikanal', 5, 14500], ['Kerala Backwaters', 'Kochi, Munnar, Alleppey', 6, 21900], ['Golden Triangle', 'Delhi, Agra, Jaipur', 6, 24500],
  ['Goa Beach Break', 'North & South Goa', 4, 15900], ['Temple Trail Tamil Nadu', 'Madurai, Rameswaram, Thanjavur', 5, 12900], ['Dubai City Lights', 'Dubai', 5, 58900],
  ['Singapore Family Fun', 'Singapore', 5, 64900], ['Chennai Heritage Walk', 'Mylapore, Fort St. George', 1, 1200],
] as const;
const STAFF = [
  ['STF-001', 'Priya Demo', 'Travel agent', 'Tamil, English'], ['STF-002', 'Karthik Sample', 'Ticketing executive', 'Tamil, English, Hindi'], ['STF-003', 'Selvi Fiction', 'Tour guide', 'Tamil, English, French'],
  ['STF-004', 'Rahul Example', 'Tour manager', 'English, Hindi'], ['STF-005', 'Anitha Placeholder', 'Visa executive', 'Tamil, English'], ['STF-006', 'Ganesh Demo', 'Tour guide', 'Tamil, English, German'],
  ['STF-007', 'Lakshmi Sample', 'Accounts', 'Tamil, English'], ['STF-008', 'Vijay Fiction', 'Operations', 'Tamil, English'],
] as const;
const SUPPLIERS = [
  ['SUP-001', 'Sample Airways Consolidator', 'Airline / consolidator', 5], ['SUP-002', 'Seaview Demo Resort', 'Hotel / resort', 12], ['SUP-003', 'CityCab Fiction Transfers', 'Transport / cab', 8],
  ['SUP-004', 'Hill Trails Example DMC', 'DMC / tour operator', 10], ['SUP-005', 'Visa Desk Sample Services', 'Visa service', 7], ['SUP-006', 'SafeTrip Example Insurance', 'Insurance', 15],
] as const;


/** Additive idempotent sample set for a Travel demo business. */
export async function fillTravelSample(tx: Tx, p: { businessId: string; ownerUserId: string; industryKey: string }): Promise<void> {
  const cfg = await tx.osConfiguration.findUnique({ where: { industryKey: p.industryKey }, select: { id: true, publishedVersion: true } });
  if (!cfg?.publishedVersion) return;
  const version = await tx.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } });
  const ops = (version ? parseSnapshot(version.items) : []).filter((op) => keys.includes(op.key) && op.kind === 'RECORDS' && op.visible && op.schema);
  if (!ops.length) return;
  const mix = MIX[p.industryKey.split('.').slice(1).join('.')] ?? MIX.other;
  const rows: Record<string, Row[]> = {};
  const add = (key: string, title: string, status: string, data: Record<string, unknown>, due?: number) => (rows[key] ??= []).push({ title: `[DEMO] ${title}`, status, data, due });

  const travellers = NAMES.map((name, i) => ({ code: code('TRV', i), name }));
  travellers.forEach((t, i) => add('tv-travellers', `${t.code} · ${t.name}`, i % 7 === 0 ? 'VIP' : 'ACTIVE', {
    traveller_code: t.code, full_name: t.name, customer_type: ['Individual', 'Family', 'Group', 'Corporate'][i % 4], email: `traveller${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55530 ${String(i + 1).padStart(5, '0')}`,
    city: ['Chennai', 'Coimbatore', 'Madurai', 'Bengaluru'][i % 4], nationality: 'Indian', id_type: i % 3 === 0 ? 'Passport' : 'Aadhaar', id_reference: `XX${String(1000 + i * 37).slice(-4)}`, id_expiry: i % 3 === 0 ? date(200 + i * 30) : undefined,
    preferences: ['Window seat, veg meal', 'Aisle seat', 'Sea-view room', 'Lower berth'][i % 4], travel_history: '[DEMO] Fictional traveller profile.',
  }));

  const PKGS = PACKAGES.map((pk, i) => ({ code: code('PKG', i), name: pk[0], dest: pk[1], days: pk[2], price: pk[3], guide: STAFF[i % 2 ? 5 : 2] }));
  PKGS.forEach((pk, i) => add('tv-packages', `${pk.code} · ${pk.name}`, i === 7 ? 'DRAFT' : 'OPEN', { record_type: 'Package', package_code: pk.code, package_name: pk.name, destination: pk.dest, duration_days: pk.days, price_per_person: pk.price, guide_id: pk.guide[0], guide_name: pk.guide[1], languages: pk.guide[3], itinerary: Array.from({ length: Math.min(pk.days, 4) }, (_, d) => `Day ${d + 1}: Sightseeing in ${pk.dest.split(',')[d % pk.dest.split(',').length].trim()}`).join('\n'), inclusions: 'Stay, breakfast, transfers, sightseeing', exclusions: 'Airfare, personal expenses', meeting_point: 'Chennai Central office' }));
  for (let i = 0; i < 6; i++) {
    const pk = PKGS[i], booked = [18, 28, 30, 9, 22, 4][i], seats = 30;
    add('tv-packages', `DEP-${String(i + 1).padStart(3, '0')} · ${pk.name} · ${date(7 + i * 6)}`, booked >= seats ? 'FULL' : booked >= 25 ? 'FILLING_FAST' : 'OPEN', { record_type: 'Departure', package_code: `DEP-${String(i + 1).padStart(3, '0')}`, package_name: pk.name, destination: pk.dest, duration_days: pk.days, departure_date: date(7 + i * 6), return_date: date(7 + i * 6 + pk.days), total_seats: seats, booked_seats: booked, price_per_person: pk.price, guide_id: pk.guide[0], guide_name: pk.guide[1], languages: pk.guide[3], meeting_point: 'Chennai Central office' }, 7 + i * 6);
  }

  for (let i = 0; i < 12; i++) {
    const t = travellers[i], type = mix[i % mix.length], route = ROUTES[i % ROUTES.length];
    add('tv-enquiries', `${code('ENQ', i)} · ${t.name} · ${route[1]}`, ['NEW', 'QUOTED', 'FOLLOW_UP', 'WON', 'QUOTED', 'LOST'][i % 6], { enquiry_code: code('ENQ', i), traveller_code: t.code, customer_name: t.name, phone: `+91 55530 ${String(i + 1).padStart(5, '0')}`, source: ['Walk-in', 'Phone', 'WhatsApp', 'Website', 'Referral', 'Social media'][i % 6], requirement: type, destination: route[1], travel_date: date(10 + i * 3), travellers: 1 + (i % 4), budget: 15000 + i * 4000, quoted_amount: i % 6 === 0 ? undefined : 14000 + i * 3800, follow_up_date: date(1 + (i % 5)), assigned_agent: STAFF[i % 2][1], notes: '[DEMO] Sample enquiry.' }, 1 + (i % 5));
  }

  for (let i = 0; i < 24; i++) {
    const t = travellers[i % travellers.length], type = mix[i % mix.length], route = ROUTES[i % ROUTES.length], offset = [0, 2, 5, -3, 9, 14, -10, 1][i % 8];
    const status = offset < -1 ? 'COMPLETED' : i % 11 === 5 ? 'CANCELLED' : ['Flight', 'Train', 'Bus'].includes(type) ? 'TICKETED' : i % 3 ? 'CONFIRMED' : 'PENDING';
    const fare = type === 'Tour package' ? PKGS[i % 6].price : type === 'Hotel' ? 6500 + i * 300 : type === 'Visa' ? 7800 : type === 'Train' ? 1450 + i * 40 : type === 'Bus' ? 900 + i * 20 : 5200 + i * 650;
    const pax = 1 + (i % 3);
    add('tv-bookings', `${code('BKG', i)} · ${type} · ${t.name}`, status, {
      booking_code: code('BKG', i), booking_type: type, traveller_code: t.code, traveller_name: t.name, passengers: pax, from_location: route[0], to_location: route[1], travel_date: date(offset), return_date: type === 'Hotel' || type === 'Tour package' ? date(offset + 3) : undefined,
      carrier: CARRIER[type] ?? 'Sample supplier', pnr: ['Flight', 'Train', 'Bus', 'Hotel'].includes(type) ? `DM${(100000 + i * 7919).toString(36).toUpperCase()}` : undefined, ticket_number: status === 'TICKETED' ? `TKT-${String(880000 + i)}` : undefined,
      class_type: type === 'Flight' ? 'Economy' : type === 'Train' ? '3A' : type === 'Hotel' ? 'Deluxe room' : undefined, supplier_code: SUPPLIERS[i % SUPPLIERS.length][0], package_code: type === 'Tour package' ? PKGS[i % 6].code : undefined,
      fare: fare * pax, selling_price: Math.round(fare * pax * 1.08), booked_by: STAFF[i % 2][1], notes: '[DEMO] Sample booking; PNR and ticket numbers are fictional.',
    }, offset);
  }

  for (let i = 0; i < 16; i++) {
    const t = travellers[i % travellers.length], amount = 12000 + i * 2750;
    const type = i % 8 === 7 ? 'Refund' : i % 2 ? 'Payment' : 'Invoice';
    const status = type === 'Refund' ? (i === 7 ? 'REFUND_PENDING' : 'REFUNDED') : ['UNPAID', 'PAID', 'PARTIALLY_PAID', 'PAID'][i % 4];
    const paid = status === 'PAID' ? amount : status === 'PARTIALLY_PAID' ? Math.round(amount * 0.4) : 0;
    add('tv-payments', `${type === 'Refund' ? 'RFD' : type === 'Payment' ? 'RCP' : 'INV'}-${String(i + 1).padStart(3, '0')} · ${t.name}`, status, { record_type: type, reference_code: `${type === 'Refund' ? 'RFD' : type === 'Payment' ? 'RCP' : 'INV'}-${String(i + 1).padStart(3, '0')}`, booking_code: code('BKG', i), traveller_code: t.code, customer_name: t.name, amount, paid_amount: type === 'Refund' ? undefined : paid, balance: type === 'Refund' ? undefined : amount - paid, payment_mode: ['UPI', 'Card', 'Bank transfer', 'Cash'][i % 4], invoice_date: date(-12 + i), transaction_ref: paid ? `TXN-DEMO-${5000 + i}` : undefined, notes: '[DEMO] Sample transaction.' }, 3 + i);
  }

  SUPPLIERS.forEach((s, i) => add('tv-suppliers', `${s[0]} · ${s[1]}`, 'ACTIVE', { supplier_code: s[0], supplier_name: s[1], supplier_type: s[2], contact_name: NAMES[NAMES.length - 1 - i], email: `travel.supplier${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55531 ${String(i + 1).padStart(5, '0')}`, city: ['Chennai', 'Goa', 'Chennai', 'Ooty', 'Chennai', 'Mumbai'][i], commission_pct: s[3], payment_terms: i % 2 ? '15 days credit' : 'Advance', contract_expiry: date(120 + i * 45), notes: '[DEMO] Fictional supplier.' }));
  STAFF.forEach((m, i) => add('tv-staff', `${m[0]} · ${m[1]}`, m[2] === 'Tour guide' && i === 2 ? 'ON_TOUR' : 'ACTIVE', { staff_id: m[0], full_name: m[1], role: m[2], email: `travel.staff${String(i + 1).padStart(3, '0')}@example.invalid`, phone: `+91 55532 ${String(i + 1).padStart(5, '0')}`, languages: m[3], guide_licence: m[2] === 'Tour guide' ? `GL-DEMO-${100 + i}` : undefined, assigned_package: m[2] === 'Tour guide' ? PKGS[i % 6].name : m[2], availability: m[2] === 'Tour guide' && i === 2 ? 'On tour' : 'Available', responsibilities: `[DEMO] ${m[2]} duties.` }));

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
