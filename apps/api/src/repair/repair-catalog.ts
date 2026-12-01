/** Six common operations shared by appliance, computer, furniture/upholstery, machinery and other repair businesses. */
import { CatalogModule, area, date, email, money, num, phone, pick, schema, st, text } from '../consulting/os-catalog';
import { RecordSchema } from '../consulting/os-schema';
import { REPAIR_CATEGORY } from './repair-products';

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({ key, name, icon, description, kind: 'RECORDS', categorySlug: REPAIR_CATEGORY, isCommon: false, schema: s });

export const REPAIR_CATALOG: CatalogModule[] = [
  records('rp-customers-equipment', 'Customers & Equipment', 'UsersRound', 'Customers and the items they bring in: brand, model, serial number and warranty.', schema('CU', 'Customer or item', null, [st('Active', 'emerald'), st('Inactive', 'slate', true)], [
    pick('record_type', 'Record type', ['Customer', 'Equipment'], { req: true, col: true }), text('customer_code', 'Customer ID', { col: true }), text('customer_name', 'Customer name', { col: true }), phone('phone', 'Phone'), email('email', 'Email'), text('address', 'Address'), text('item_category', 'Item category', { col: true }), text('brand', 'Brand'), text('model', 'Model'), text('serial_number', 'Serial number'), date('purchase_date', 'Purchase date'), date('warranty_until', 'Warranty until'), area('notes', 'Notes'),
  ], 'none')),
  records('rp-job-cards', 'Service Requests & Job Cards', 'ClipboardList', 'Repair requests from intake through diagnosis, approval, repair and delivery.', schema('JC', 'Job card', 'Promised date', [st('Received', 'slate'), st('Diagnosing', 'blue'), st('Awaiting approval', 'amber'), st('Awaiting parts', 'amber'), st('In repair', 'violet'), st('Ready for delivery', 'sky'), st('Delivered', 'emerald', true), st('Cancelled', 'red', true)], [
    text('job_code', 'Job ID', { col: true }), text('customer_code', 'Customer ID'), text('customer_name', 'Customer', { col: true }), text('item', 'Item / equipment', { col: true }), text('serial_number', 'Serial number'), area('issue_reported', 'Issue reported'), pick('service_type', 'Service type', ['Walk-in', 'Pickup & drop', 'On-site visit', 'AMC visit', 'Warranty repair']), pick('priority', 'Priority', ['Low', 'Normal', 'High', 'Urgent']), text('technician', 'Technician', { col: true }), date('received_date', 'Received date'), date('promised_date', 'Promised date'), area('diagnosis', 'Diagnosis and work done'), money('estimate', 'Estimate'),
  ], 'none')),
  records('rp-estimates-billing', 'Estimates & Billing', 'Receipt', 'Repair estimates for approval, invoices, labour and parts charges, and payments.', schema('BL', 'Estimate or invoice', 'Due date', [st('Draft', 'slate'), st('Sent', 'blue'), st('Approved', 'violet'), st('Partially paid', 'amber'), st('Paid', 'emerald', true), st('Rejected', 'red', true)], [
    pick('doc_type', 'Document', ['Estimate', 'Invoice'], { req: true, col: true }), text('doc_number', 'Number', { col: true }), text('job_code', 'Job ID'), text('customer_name', 'Customer', { col: true }), money('labour_charge', 'Labour charge'), money('parts_charge', 'Parts charge'), money('tax', 'Tax'), money('total', 'Total', { col: true }), money('amount_paid', 'Amount paid'), pick('payment_mode', 'Payment mode', ['Cash', 'UPI', 'Card', 'Bank transfer', 'Cheque']), date('issue_date', 'Issue date'), date('due_date', 'Due date'), area('notes', 'Notes'),
  ], 'none')),
  records('rp-spare-parts', 'Spare Parts & Inventory', 'Boxes', 'Spare parts stock, reorder levels, costs, suppliers and storage locations.', schema('SP', 'Spare part', null, [st('In stock', 'emerald'), st('Low stock', 'amber'), st('Out of stock', 'red'), st('On order', 'blue'), st('Discontinued', 'slate', true)], [
    text('part_code', 'Part code', { col: true }), text('part_name', 'Part name', { col: true }), text('category', 'Category'), text('compatible_with', 'Compatible with'), num('quantity', 'Quantity in stock', { col: true }), num('reorder_level', 'Reorder level'), money('unit_cost', 'Unit cost'), money('selling_price', 'Selling price'), text('supplier', 'Supplier'), text('location', 'Bin / shelf'), area('notes', 'Notes'),
  ], 'none')),
  records('rp-schedule-visits', 'Technician Schedule & Visits', 'CalendarDays', 'On-site repairs, pickups, deliveries, installations and preventive maintenance visits.', schema('VS', 'Visit', 'Visit date', [st('Scheduled', 'blue'), st('Confirmed', 'violet'), st('Rescheduled', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    pick('visit_type', 'Visit type', ['On-site repair', 'Pickup', 'Delivery', 'Installation', 'Preventive maintenance', 'Inspection'], { req: true, col: true }), text('visit_code', 'Visit ID', { col: true }), text('job_code', 'Job ID'), text('customer_name', 'Customer', { col: true }), text('technician', 'Technician'), date('visit_date', 'Visit date'), text('visit_time', 'Time slot'), text('address', 'Address'), area('notes', 'Notes'),
  ], 'none')),
  records('rp-warranty-amc', 'Warranty & AMC', 'ShieldCheck', 'Repair warranties, annual maintenance contracts and service contracts with visit allowances.', schema('WA', 'Warranty or contract', 'End date', [st('Active', 'emerald'), st('Expiring soon', 'amber'), st('Expired', 'slate', true), st('Cancelled', 'red', true)], [
    pick('contract_type', 'Type', ['Repair warranty', 'AMC', 'Extended warranty', 'Service contract'], { req: true, col: true }), text('contract_code', 'Contract ID', { col: true }), text('customer_name', 'Customer', { col: true }), text('item', 'Covered item'), date('start_date', 'Start date'), date('end_date', 'End date'), num('visits_included', 'Visits included'), num('visits_used', 'Visits used'), money('contract_value', 'Contract value'), area('terms', 'Coverage and terms'),
  ], 'none')),
];

export const REPAIR_DEFAULT_OPERATIONS = ['dashboard', ...REPAIR_CATALOG.map((m) => m.key)];

/** Which roles see each operation in a new configuration (Super Admin can change it per sub-category). */
const LEAD = ['owner', 'admin', 'repair-manager'];
export const REPAIR_DEFAULT_ROLES: Record<string, string[]> = {
  'rp-customers-equipment': [...LEAD, 'repair-front-desk', 'repair-technician'],
  'rp-job-cards': [...LEAD, 'repair-front-desk', 'repair-technician'],
  'rp-estimates-billing': [...LEAD, 'repair-front-desk'],
  'rp-spare-parts': [...LEAD, 'repair-technician', 'repair-storekeeper'],
  'rp-schedule-visits': [...LEAD, 'repair-front-desk', 'repair-technician'],
  'rp-warranty-amc': [...LEAD, 'repair-front-desk'],
};
