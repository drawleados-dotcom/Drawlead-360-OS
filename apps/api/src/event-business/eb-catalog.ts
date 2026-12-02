/**
 * Event & Business Service OS: the built-in operations and the starting
 * configuration of the 12 sub-categories (Call Center … Hotel … Other).
 *
 * Seed data only, like consulting/os-catalog.ts: os-bootstrap.ts inserts any
 * missing operation and publishes version 1 of every sub-category that has no
 * configuration yet. After that the Super Admin edits each sub-category
 * independently in the OS Configuration Manager.
 *
 * Every sub-category starts with the same eight operations and one shared
 * field set. Hotel is deliberately light: rooms are resources and stays are
 * bookings (no front desk board, housekeeping or channel manager).
 *
 * Bookings & Reservations carries a `resource` field and an `end_date` field:
 * the records runtime warns (never blocks) when two open bookings of the same
 * resource overlap (see consulting-records.service.ts, clashes()).
 *
 * Nothing here takes payment or sends anything: Quotes, Invoices & Payments is
 * a register with statuses.
 */
import type { CatalogModule } from '../consulting/os-catalog';
import { area, bool, date, email, money, num, phone, pick, schema, st, text } from '../consulting/os-catalog';
import type { RecordSchema } from '../consulting/os-schema';
import { EB_CATEGORY, EB_PRODUCT_NAMES } from './eb-products';

const EB = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: EB_CATEGORY, isCommon: false, schema: s,
});

const SERVICE_TYPES = [
  'Corporate event', 'Conference / seminar', 'Wedding / private party', 'Exhibition / trade show', 'Product launch',
  'Venue / room hire', 'Hotel stay', 'Equipment rental', 'Audio-visual service', 'Call answering / call centre',
  'Office / admin service', 'Translation / interpreting', 'Marketing / promotion', 'Other',
];

export const EB_CATALOG: CatalogModule[] = [
  EB('eb-inquiries', 'Clients & Inquiries', 'UserPlus',
    'New enquiries and client requests: what they need, the date and guest count, budget, source and follow-ups until they book or decline.',
    schema('INQ', 'Inquiry', 'Next follow-up', [
      st('New', 'slate'), st('Contacted', 'sky'), st('Site visit / call', 'violet'), st('Quote sent', 'amber'),
      st('Won', 'emerald', true), st('Lost', 'red', true),
    ], [
      pick('service_type', 'Service needed', SERVICE_TYPES, { col: true, req: true }),
      text('contact_name', 'Contact person', { col: true }),
      phone('contact_phone', 'Contact phone'),
      email('contact_email', 'Contact email'),
      date('event_date', 'Event / service date', { col: true }),
      num('guests', 'Guests / attendees / volume'),
      money('budget', 'Budget', { col: true }),
      text('location', 'Location / city'),
      pick('source', 'Source', ['Website', 'Phone call', 'Walk-in', 'Referral', 'Social media', 'Marketplace / listing', 'Repeat client', 'Other']),
      area('requirements', 'Requirements'),
      area('follow_up_notes', 'Follow-up notes'),
    ], 'optional')),

  EB('eb-bookings', 'Bookings & Reservations', 'CalendarCheck',
    'Venue, room, hotel stay, rental and date bookings: resource, start and end dates, times, guests, rate, deposit and booking status. Overlapping bookings of the same resource are flagged.',
    schema('BKG', 'Booking', 'Start date', [
      st('Tentative', 'slate'), st('On hold', 'amber'), st('Confirmed', 'blue'), st('Checked in / in use', 'violet'),
      st('Completed', 'emerald', true), st('Cancelled', 'red', true), st('No-show', 'red', true),
    ], [
      pick('booking_type', 'Booking type', ['Venue / hall', 'Meeting room', 'Hotel room', 'Equipment rental', 'Staff / technician', 'Service slot', 'Other'], { col: true, req: true }),
      text('resource', 'Resource (room, venue, item or person)', { col: true, req: true }),
      date('end_date', 'End date', { col: true }),
      text('start_time', 'Start time'),
      text('end_time', 'End time'),
      num('guests', 'Guests / attendees'),
      text('setup_style', 'Set-up / room type'),
      money('rate', 'Rate'),
      money('total_amount', 'Booking total', { col: true }),
      money('deposit', 'Deposit received'),
      text('booking_reference', 'Booking / event reference'),
      area('special_requests', 'Special requests'),
    ])),

  EB('eb-delivery', 'Events, Jobs & Service Delivery', 'Sparkles',
    'The work itself: events and their run-sheets, call-centre campaigns, translation and AV jobs, office service requests, with team, vendors, checklist and outcome.',
    schema('JOB', 'Event / job', 'Event / delivery date', [
      st('Planning', 'slate'), st('Confirmed', 'sky'), st('In preparation', 'blue'), st('Live / in progress', 'violet'),
      st('On hold', 'amber'), st('Delivered', 'emerald', true), st('Cancelled', 'red', true),
    ], [
      pick('job_type', 'Event / job type', SERVICE_TYPES, { col: true, req: true }),
      text('venue', 'Venue / location', { col: true }),
      text('booking_reference', 'Linked booking'),
      text('lead_person', 'Lead / coordinator', { col: true }),
      text('team', 'Team assigned'),
      text('vendors', 'Vendors / partners'),
      num('guests', 'Guests / attendees / volume'),
      text('language_pair', 'Languages / scope'),
      money('budget', 'Budget'),
      money('actual_cost', 'Actual cost'),
      area('run_sheet', 'Run-sheet / schedule'),
      area('checklist', 'Checklist'),
      area('outcome', 'Outcome and client feedback'),
    ])),

  EB('eb-resources', 'Resources, Equipment & Staff', 'Boxes',
    'Everything you book or send out: rooms, venues, rental stock, AV equipment, crew, interpreters, agents and vendors, with capacity, rate, condition and availability.',
    schema('RES', 'Resource', 'Next service / review', [
      st('Available', 'emerald'), st('Booked / assigned', 'blue'), st('In maintenance', 'amber'),
      st('Unavailable', 'slate'), st('Retired', 'red', true),
    ], [
      pick('resource_type', 'Resource type', ['Room / venue', 'Hotel room', 'Rental item', 'AV equipment', 'Vehicle', 'Staff / crew', 'Interpreter / translator', 'Call agent', 'Vendor / supplier', 'Other'], { col: true, req: true }),
      text('code', 'Code / room number', { col: true }),
      num('capacity', 'Capacity / quantity', { col: true }),
      money('rate', 'Standard rate'),
      pick('rate_unit', 'Rate per', ['Hour', 'Half day', 'Day', 'Night', 'Event', 'Item', 'Word / page', 'Call / minute']),
      pick('condition', 'Condition', ['New', 'Good', 'Fair', 'Needs repair']),
      text('skills', 'Skills / languages / features'),
      phone('contact_phone', 'Contact phone'),
      bool('in_house', 'In-house (not outsourced)'),
      area('notes', 'Notes'),
    ], 'none')),

  EB('eb-billing', 'Quotes, Invoices & Payments', 'Receipt',
    'Quotes, proforma and final invoices, deposits, balances and refunds for each client, with amounts, tax and payment status. A register: no payment is taken here.',
    schema('QIP', 'Quote / invoice', 'Valid until / due date', [
      st('Draft', 'slate'), st('Sent', 'sky'), st('Accepted', 'blue'), st('Part paid', 'amber'),
      st('Paid', 'emerald', true), st('Declined', 'red', true), st('Cancelled', 'slate', true),
    ], [
      pick('document_type', 'Type', ['Quote', 'Proforma invoice', 'Invoice', 'Deposit request', 'Credit note / refund'], { col: true, req: true }),
      text('reference', 'Quote / invoice number', { col: true }),
      text('booking_reference', 'Linked booking / event'),
      money('subtotal', 'Subtotal'),
      money('tax_amount', 'Tax'),
      money('total_amount', 'Total', { col: true }),
      money('amount_paid', 'Paid so far'),
      money('balance_due', 'Balance due', { col: true }),
      pick('payment_method', 'Payment method', ['Bank transfer', 'UPI', 'Card', 'Cash', 'Cheque', 'Other']),
      date('paid_on', 'Last payment on'),
      area('line_items', 'Line items'),
    ])),
];

/** The eight operations every Event & Business Service sub-category starts with, in sidebar order. */
export const EB_DEFAULT_OPERATIONS = ['dashboard', 'eb-inquiries', 'eb-bookings', 'eb-delivery', 'eb-resources', 'eb-billing', 'documents', 'reports'];

/** Sidebar names the starting configuration gives common operations. */
export const EB_DEFAULT_LABELS: Record<string, string> = { documents: 'Documents & Contracts' };

/** Sub-category slugs whose default configuration includes an Event & Business Service operation. */
export function ebSuggestedFor(moduleKey: string): string[] {
  return moduleKey.startsWith('eb-') && EB_DEFAULT_OPERATIONS.includes(moduleKey) ? Object.keys(EB_PRODUCT_NAMES) : [];
}
