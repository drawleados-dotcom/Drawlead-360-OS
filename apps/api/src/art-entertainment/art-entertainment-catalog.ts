import { CatalogModule, area, date, email, money, num, pct, phone, pick, schema, st, text, url } from '../consulting/os-catalog';
import { RecordSchema } from '../consulting/os-schema';
import { ART_ENTERTAINMENT_CATEGORY } from './art-entertainment-products';

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({
  key,
  name,
  icon,
  description,
  kind: 'RECORDS',
  categorySlug: ART_ENTERTAINMENT_CATEGORY,
  isCommon: false,
  schema: s,
});

export const ART_ENTERTAINMENT_CATALOG: CatalogModule[] = [
  records('ae-enquiries', 'Enquiries & Bookings', 'CalendarCheck', 'Manage enquiries, follow-ups, quotations, confirmations and cancellations.',
    schema('AE', 'Enquiry / booking', 'Preferred date', [
      st('New Enquiry', 'sky'), st('Follow Up', 'amber'), st('Quotation Sent', 'violet'),
      st('Confirmed', 'blue'), st('Completed', 'emerald', true), st('Cancelled', 'red', true),
      st('Not Interested', 'slate', true),
    ], [
      text('contact_name', 'Client contact name', { col: true, req: true }),
      phone('phone', 'Phone'), email('email', 'Email'),
      pick('subcategory', 'Subcategory', ['Artist', 'Disc Jockey (DJ)', 'Entertainer', 'Musicians', 'Other'], { col: true }),
      pick('service', 'Requested service or performance', ['Custom service', 'Portrait Painting', 'Wedding DJ', 'Corporate DJ', 'Magic Show', 'Event Hosting', 'Live Band Performance', 'Acoustic Performance', 'Studio Recording', 'Creative Workshop'], { col: true, req: true }),
      pick('event_type', 'Event type', ['Private', 'Corporate', 'Public', 'Wedding', 'Birthday', 'Online', 'Custom']),
      text('event_location', 'Event location'), num('audience_size', 'Expected audience size'),
      date('preferred_date', 'Preferred date'), text('preferred_time', 'Preferred time'),
      money('budget', 'Client budget'), area('requirements', 'Custom requirements'),
      text('follow_up', 'Follow-up notes'), text('quotation_ref', 'Quotation reference'),
    ], 'optional')),
  records('ae-services', 'Services & Portfolio', 'Images', 'Create services and packages, manage portfolio media, licensing and commissions.',
    schema('SVC', 'Service or portfolio item', null, [
      st('Published', 'emerald'), st('Unpublished', 'slate'), st('In Review', 'violet'), st('Archived', 'red', true),
    ], [
      pick('item_type', 'Item type', ['Service', 'Package', 'Portfolio item', 'Custom commission', 'Artwork sale'], { col: true, req: true }),
      text('title', 'Name', { col: true, req: true }),
      text('category', 'Category'), area('description', 'Description'),
      text('duration', 'Duration'), pick('pricing_type', 'Pricing type', ['Fixed Price', 'Hourly', 'Per Event', 'Per Project', 'Customized Pricing']),
      money('price', 'Price (INR)'), text('performance_type', 'Performance type'),
      text('artist_requirements', 'Artist requirements'), text('equipment_requirements', 'Equipment requirements'),
      url('media_url', 'Media URL'), text('media_type', 'Media type'), text('licensing_terms', 'Usage / licensing terms'),
    ], 'optional')),
  records('ae-artists', 'Artists & Team', 'UsersRound', 'Manage artist and performer profiles, skills, availability and assignments.',
    schema('ART', 'Artist or team member', null, [
      st('Available', 'emerald'), st('Assigned', 'blue'), st('On Leave', 'amber'), st('Unavailable', 'red'),
    ], [
      text('name', 'Name', { col: true, req: true }), text('role', 'Role / specialization', { col: true }),
      pick('profile_type', 'Profile type', ['Artist', 'Performer', 'Team Member', 'Freelancer', 'Group'], { col: true }),
      text('skills', 'Skills'), text('experience', 'Experience'), text('working_hours', 'Working hours'),
      pick('subcategory', 'Subcategory', ['Artist', 'Disc Jockey (DJ)', 'Entertainer', 'Musicians', 'Other']),
      money('artist_fee', 'Artist fee'), money('commission', 'Commission'),
      text('current_assignments', 'Current assignments'), area('performance_history', 'Performance history'),
      num('rating', 'Client rating'), area('feedback', 'Client feedback'),
    ], 'optional')),
  records('ae-production', 'Creative Production', 'Clapperboard', 'Track creative tasks, rehearsals, revisions, approvals and final delivery.',
    schema('CP', 'Creative task / production', 'Delivery due', [
      st('Pending', 'slate'), st('Assigned', 'sky'), st('In Progress', 'blue'),
      st('Under Review', 'violet'), st('Revision Required', 'amber'),
      st('Approved', 'sky'), st('Completed', 'emerald', true),
    ], [
      text('project_ref', 'Project reference', { col: true }), text('deliverable', 'Deliverable', { col: true, req: true }),
      text('assigned_artist', 'Assigned artist'), pick('task_type', 'Task type', ['Creative work', 'Rehearsal', 'Playlist', 'Artwork', 'Revision', 'Final delivery']),
      text('requirements', 'Requirements'), text('milestone', 'Milestone'), date('due_date', 'Due date'),
      area('supporting_media', 'Supporting documents / media'), area('review_notes', 'Client review notes'),
      num('revision_count', 'Revision count'), num('satisfaction', 'Client satisfaction (1-5)'),
    ], 'optional')),
  records('ae-equipment', 'Equipment & Resources', 'Package', 'Track equipment, supplier purchases, allocations, returns, stock and maintenance.',
    schema('EQ', 'Equipment or resource', 'Next maintenance', [
      st('Available', 'emerald'), st('Reserved', 'blue'), st('Allocated', 'violet'),
      st('Maintenance', 'amber'), st('Damaged', 'red'), st('Retired', 'slate', true),
    ], [
      text('resource_code', 'Resource code', { col: true, req: true }), text('name', 'Name', { col: true, req: true }),
      pick('category', 'Category', ['Musical Instrument', 'Audio', 'Lighting', 'Art Material', 'Consumable', 'Costume', 'Accessory', 'Other']),
      num('quantity', 'Quantity'), num('reorder_level', 'Low-stock threshold'), text('supplier', 'Supplier'),
      text('allocation', 'Allocation / event'), date('allocated_from', 'Allocated from'), date('allocated_to', 'Allocated to'),
      date('maintenance_due', 'Next maintenance'), date('return_due', 'Return due'), area('damage_repair', 'Damage / repair notes'),
      pick('rental', 'Rental', ['Owned', 'Rented']), money('rental_charge', 'Rental charge'),
    ], 'none')),
  records('ae-billing', 'Quotations, Billing & Reports', 'Receipt', 'Manage quotations, invoices, advance and partial payments, expenses and profitability.',
    schema('BILL', 'Quotation / invoice', 'Due date', [
      st('Draft', 'slate'), st('Sent', 'sky'), st('Approved', 'blue'), st('Unpaid', 'amber'),
      st('Partially Paid', 'violet'), st('Paid', 'emerald', true), st('Refunded', 'red', true),
      st('Cancelled', 'slate', true),
    ], [
      pick('document_type', 'Document type', ['Quotation', 'Custom estimate', 'Invoice', 'Payment receipt', 'Expense'], { col: true, req: true }),
      text('reference', 'Reference', { col: true }), text('client', 'Client'), text('project_ref', 'Project / event'),
      money('subtotal', 'Subtotal'), pct('discount_percent', 'Discount (%)'), pct('tax_percent', 'Tax (%)'),
      money('total', 'Total'), money('amount_paid', 'Amount paid'), money('balance', 'Outstanding balance'),
      pick('payment_method', 'Payment method', ['Cash', 'UPI', 'Card', 'Bank Transfer']),
      date('due_date', 'Due date'), text('expense_category', 'Expense category'),
      area('line_items', 'Quotation / invoice line items'), area('notes', 'Notes'),
    ], 'optional')),
];

export const ART_ENTERTAINMENT_DEFAULT_OPERATIONS = [
  'dashboard',
  'ae-enquiries',
  'clients',
  'ae-services',
  'projects',
  'ae-artists',
  'ae-production',
  'ae-equipment',
  'ae-billing',
];

export function artEntertainmentSuggestedFor(moduleKey: string): string[] {
  return moduleKey.startsWith('ae-') && ART_ENTERTAINMENT_DEFAULT_OPERATIONS.includes(moduleKey)
    ? ['artist', 'disc-jockey-dj', 'entertainer', 'musicians', 'other']
    : [];
}
