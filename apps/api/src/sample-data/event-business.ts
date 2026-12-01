/**
 * Event & Business Service OS sample data, used by sample-data/consulting.ts
 * for the 12 `event-and-business-service.*` sub-categories. Records are given
 * in full (title, status, date offset and field values) so the demo reads as
 * one business: an inquiry becomes a booking, an event, an invoice. Two
 * bookings of the Grand Ballroom overlap on purpose so the clash warning shows.
 *
 * Date values are day offsets from today; field keys match eb-catalog.ts.
 * Values for fields the Super Admin has since removed are dropped by
 * validateData; fields added later are filled by the generic generator.
 */

type Row = [name: string, company: string | null, phone: string, email: string, address: string, industry: string, status: 'ACTIVE' | 'PROSPECT' | 'FORMER'];

export const EB_CLIENTS: Row[] = [
  ['Ramesh Iyer', 'Iyer Precision Components Pvt Ltd', '+91 98400 52001', 'ramesh@iyerprecision.example', 'Ambattur Industrial Estate, Chennai', 'Corporate', 'ACTIVE'],
  ['Neha Kapoor', 'Kapoor Foods & Beverages', '+91 98100 52002', 'neha@kapoorfoods.example', 'Sector 63, Noida', 'Corporate', 'ACTIVE'],
  ['Arjun & Divya Menon', null, '+91 99000 52003', 'arjun@menonfamily.example', 'Indiranagar, Bengaluru', 'Wedding', 'ACTIVE'],
  ['Sunita Rao', 'BrightPath EdTech', '+91 99000 52004', 'sunita@brightpath.example', 'Koramangala, Bengaluru', 'Conference', 'ACTIVE'],
  ['Karan Shah', 'Shah Pharma Distributors', '+91 98200 52005', 'karan@shahpharma.example', 'Andheri East, Mumbai', 'Corporate', 'PROSPECT'],
  ['Fatima Khan', 'Global Trade Expo Ltd', '+91 98110 52006', 'fatima@globaltradeexpo.example', 'Pragati Maidan, New Delhi', 'Exhibition', 'ACTIVE'],
];

export const EB_PROJECTS: [string, string, string] = ['Annual sales conference 2026', 'Menon wedding reception', 'Global Trade Expo · stall and AV'];

/** Meeting kinds as an event business calls them. */
export const EB_MEETING_KINDS: Record<string, string> = {
  'Discovery call': 'Enquiry call', Workshop: 'Venue walkthrough', Consultation: 'Client meeting',
  'Advisory session': 'Planning meeting', Presentation: 'Proposal presentation', Review: 'Post-event review',
};

export type EbDocRow = [title: string, category: string, fileName: string, access: 'ALL_STAFF' | 'RESTRICTED', versions: number, client: number, linkRecord: boolean, expiresIn?: number];
export const EB_DOCS: EbDocRow[] = [
  ['Booking contract · Grand Ballroom', 'Contract', 'booking-contract.txt', 'ALL_STAFF', 1, 0, true],
  ['Event proposal · Annual sales conference', 'Proposal', 'event-proposal.txt', 'ALL_STAFF', 2, 0, false],
  ['Run-sheet · Menon wedding reception', 'Run-sheet', 'run-sheet.txt', 'ALL_STAFF', 2, 2, false],
  ['Venue floor plan and seating', 'Floor plan', 'floor-plan.txt', 'ALL_STAFF', 1, 3, false],
  ['Supplier insurance certificate · SoundWave AV', 'Compliance', 'insurance-certificate.txt', 'RESTRICTED', 1, 5, false, 21],
];

export interface EbSample { title: string; status: string; client?: number; due?: number; data: Record<string, string | number | boolean>; dates?: Record<string, number> }

export const EB_SAMPLE: Record<string, EbSample[]> = {
  'eb-inquiries': [
    { title: 'Annual sales conference · 250 guests', status: 'Quote sent', client: 0, due: 2, data: { service_type: 'Conference / seminar', contact_name: 'Ramesh Iyer', guests: 250, budget: 1800000, location: 'Chennai', source: 'Repeat client', requirements: 'Full-day conference, ballroom theatre set-up, two breakout rooms, lunch and evening dinner, LED wall and live streaming.' }, dates: { event_date: 8 } },
    { title: 'Wedding reception · 400 guests', status: 'Won', client: 2, data: { service_type: 'Wedding / private party', contact_name: 'Arjun Menon', guests: 400, budget: 2500000, location: 'Bengaluru', source: 'Referral', requirements: 'Evening reception, stage decor, DJ and sound, 20 hotel rooms for family.' }, dates: { event_date: 18 } },
    { title: 'Product launch evening', status: 'Contacted', client: 4, due: 1, data: { service_type: 'Product launch', contact_name: 'Karan Shah', guests: 120, budget: 650000, location: 'Mumbai', source: 'Website' }, dates: { event_date: 35 } },
    { title: 'Trade show interpreters · 3 languages', status: 'New', client: 5, due: 0, data: { service_type: 'Translation / interpreting', contact_name: 'Fatima Khan', guests: 3, budget: 180000, location: 'New Delhi', source: 'Phone call', requirements: 'Interpreters for Japanese, German and Arabic for three exhibition days.' }, dates: { event_date: 26 } },
    { title: 'After-hours call answering', status: 'Lost', client: 1, data: { service_type: 'Call answering / call centre', contact_name: 'Neha Kapoor', guests: 1500, budget: 45000, location: 'Noida', source: 'Social media', follow_up_notes: 'Chose an in-house team. Revisit in six months.' } },
  ],
  'eb-bookings': [
    { title: 'Grand Ballroom · Annual sales conference', status: 'Confirmed', client: 0, due: 8, data: { booking_type: 'Venue / hall', resource: 'Grand Ballroom', start_time: '08:00', end_time: '22:00', guests: 250, setup_style: 'Theatre + banquet dinner', rate: 350000, total_amount: 700000, deposit: 200000, booking_reference: 'JOB-0001', special_requests: 'Load-in for AV from 06:00. Vegetarian lunch for 60%.' }, dates: { end_date: 9 } },
    { title: 'Grand Ballroom · Product launch (tentative)', status: 'Tentative', client: 4, due: 9, data: { booking_type: 'Venue / hall', resource: 'Grand Ballroom', start_time: '18:00', end_time: '23:00', guests: 120, setup_style: 'Cocktail', rate: 350000, total_amount: 350000, deposit: 0, special_requests: 'Overlaps the sales conference: offer the Terrace Garden instead.' }, dates: { end_date: 9 } },
    { title: 'Deluxe Room 204 · Menon family (3 nights)', status: 'Completed', client: 2, due: -12, data: { booking_type: 'Hotel room', resource: 'Deluxe Room 204', start_time: '14:00', end_time: '11:00', guests: 2, setup_style: 'King, garden view', rate: 6500, total_amount: 19500, deposit: 19500 }, dates: { end_date: -9 } },
    { title: 'Conference Room B · Board meeting', status: 'Confirmed', client: 1, due: 3, data: { booking_type: 'Meeting room', resource: 'Conference Room B', start_time: '09:30', end_time: '13:30', guests: 14, setup_style: 'Boardroom', rate: 12000, total_amount: 12000, deposit: 12000 }, dates: { end_date: 3 } },
    { title: 'LED wall 3x2 m · Global Trade Expo', status: 'On hold', client: 5, due: 25, data: { booking_type: 'Equipment rental', resource: 'LED wall 3x2 m', guests: 0, rate: 45000, total_amount: 135000, deposit: 40000, booking_reference: 'JOB-0004' }, dates: { end_date: 27 } },
  ],
  'eb-delivery': [
    { title: 'Annual sales conference 2026', status: 'In preparation', client: 0, due: 8, data: { job_type: 'Conference / seminar', venue: 'Grand Ballroom', booking_reference: 'BKG-0001', lead_person: 'Ananya Rao', team: 'Ananya Rao, Karthik Subramanian, 6 floor staff', vendors: 'SoundWave AV, Spice Route Caterers', guests: 250, budget: 1800000, actual_cost: 640000, run_sheet: '06:00 AV load-in\n08:30 Registration opens\n09:30 Keynote\n13:00 Lunch\n14:00 Breakouts\n19:30 Awards dinner', checklist: 'Name badges printed\nStage branding approved\nLive stream test on day -1' } },
    { title: 'Menon wedding reception', status: 'Confirmed', client: 2, due: 18, data: { job_type: 'Wedding / private party', venue: 'Lakeside Lawn', lead_person: 'Meera Pillai', team: 'Meera Pillai, decor crew of 8', vendors: 'Bloom Florists, DJ Raj', guests: 400, budget: 2500000, actual_cost: 0 } },
    { title: 'Global Trade Expo · interpreters and AV', status: 'Planning', client: 5, due: 25, data: { job_type: 'Exhibition / trade show', venue: 'Hall 5, Pragati Maidan', booking_reference: 'BKG-0005', lead_person: 'Rahul Verma', team: '3 interpreters, 2 AV technicians', language_pair: 'English ↔ Japanese, German, Arabic', guests: 3000, budget: 480000 } },
    { title: 'BrightPath annual seminar', status: 'Delivered', client: 3, due: -15, data: { job_type: 'Conference / seminar', venue: 'Conference Room A', lead_person: 'Karthik Subramanian', team: 'Karthik Subramanian, 2 floor staff', guests: 90, budget: 420000, actual_cost: 395000, outcome: 'Delivered on time. Client rated 5/5 and asked for a quote for next year.' } },
    { title: 'Kapoor Foods · seasonal call campaign', status: 'Live / in progress', client: 1, due: 12, data: { job_type: 'Call answering / call centre', venue: 'Remote team', lead_person: 'Rahul Verma', team: '6 call agents (two shifts)', guests: 1500, budget: 150000, actual_cost: 62000 } },
  ],
  'eb-resources': [
    { title: 'Grand Ballroom', status: 'Booked / assigned', due: 30, data: { resource_type: 'Room / venue', code: 'GB-01', capacity: 400, rate: 350000, rate_unit: 'Day', condition: 'Good', skills: 'Stage, 3 projectors, divisible into 2 halls', in_house: true } },
    { title: 'Deluxe Room 204', status: 'Available', data: { resource_type: 'Hotel room', code: '204', capacity: 2, rate: 6500, rate_unit: 'Night', condition: 'Good', skills: 'King bed, garden view', in_house: true } },
    { title: 'LED wall 3x2 m', status: 'Available', due: 40, data: { resource_type: 'AV equipment', code: 'AV-LED-03', capacity: 1, rate: 45000, rate_unit: 'Day', condition: 'Good', in_house: true } },
    { title: 'Wireless microphone kit (8)', status: 'In maintenance', due: 4, data: { resource_type: 'AV equipment', code: 'AV-MIC-08', capacity: 8, rate: 6000, rate_unit: 'Day', condition: 'Needs repair', notes: 'Two receivers sent for repair.', in_house: true } },
    { title: 'Yuki Tanaka · Japanese interpreter', status: 'Available', data: { resource_type: 'Interpreter / translator', code: 'INT-JP-01', capacity: 1, rate: 18000, rate_unit: 'Day', skills: 'Japanese ↔ English, conference interpreting', contact_phone: '+91 98450 52010', in_house: false } },
  ],
  'eb-billing': [
    { title: 'Quote · Annual sales conference', status: 'Accepted', client: 0, due: 5, data: { document_type: 'Quote', reference: 'QT-2026-041', booking_reference: 'JOB-0001', subtotal: 1525424, tax_amount: 274576, total_amount: 1800000, amount_paid: 0, balance_due: 1800000, line_items: 'Grand Ballroom × 2 days · ₹7,00,000\nCatering 250 pax · ₹6,25,000\nAV and live stream · ₹2,00,424\nGST 18% · ₹2,74,576' } },
    { title: 'Deposit invoice · Annual sales conference', status: 'Part paid', client: 0, due: 1, data: { document_type: 'Deposit request', reference: 'INV-2026-118', booking_reference: 'BKG-0001', subtotal: 423729, tax_amount: 76271, total_amount: 500000, amount_paid: 200000, balance_due: 300000, payment_method: 'Bank transfer' } },
    { title: 'Invoice · Menon family stay', status: 'Paid', client: 2, due: -9, data: { document_type: 'Invoice', reference: 'INV-2026-112', booking_reference: 'BKG-0003', subtotal: 16525, tax_amount: 2975, total_amount: 19500, amount_paid: 19500, balance_due: 0, payment_method: 'UPI' }, dates: { paid_on: -9 } },
    { title: 'Invoice · BrightPath annual seminar', status: 'Sent', client: 3, due: -2, data: { document_type: 'Invoice', reference: 'INV-2026-109', booking_reference: 'JOB-0004', subtotal: 355932, tax_amount: 64068, total_amount: 420000, amount_paid: 0, balance_due: 420000 } },
    { title: 'Quote · Wedding reception', status: 'Draft', client: 2, due: 10, data: { document_type: 'Quote', reference: 'QT-2026-044', booking_reference: 'JOB-0002', subtotal: 2118644, tax_amount: 381356, total_amount: 2500000, amount_paid: 0, balance_due: 2500000 } },
  ],
};
