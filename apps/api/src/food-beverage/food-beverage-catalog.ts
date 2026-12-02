/** Seven simple CRUD operations shared by every Food & Beverage subcategory. */
import { CatalogModule, area, date, email, money, num, phone, pick, schema, st, text } from '../consulting/os-catalog';
import { RecordSchema } from '../consulting/os-schema';
import { FOOD_BEVERAGE_CATEGORY } from './food-beverage-products';

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: FOOD_BEVERAGE_CATEGORY, isCommon: false, schema: s,
});

const operating = [st('New', 'slate'), st('Active', 'emerald'), st('In progress', 'blue'), st('On hold', 'amber'), st('Completed', 'sky', true), st('Cancelled', 'red', true), st('Inactive', 'slate', true)];

export const FOOD_BEVERAGE_CATALOG: CatalogModule[] = [
  records('fb-customers-orders', 'Customer & Order Management', 'Store', 'Customer contacts, orders, order details, status and order history.', schema('OR', 'Customer or order', 'Order date', [
    ...operating, st('Confirmed', 'violet'), st('Preparing', 'amber'), st('Ready', 'sky'),
  ], [
    pick('record_type', 'Record type', ['Customer', 'Order'], { req: true, col: true }), text('reference_code', 'Customer / order ID', { col: true }), text('customer_code', 'Linked customer ID'), text('customer_name', 'Customer name', { col: true }), email('email', 'Email'), phone('phone', 'Phone'), pick('channel', 'Order channel', ['Walk-in', 'Phone', 'Website', 'Delivery', 'Catering']), date('order_date', 'Order date'), text('product_codes', 'Product codes'), area('order_details', 'Order details'), num('quantity', 'Quantity'), money('order_total', 'Order total'), text('order_history', 'Order history'),
  ], 'none')),
  records('fb-products', 'Products, Menu & Recipe Management', 'Package', 'Products, menu items, recipe notes, categories and pricing.', schema('PR', 'Product or menu item', null, [st('Active', 'emerald'), st('Inactive', 'slate', true)], [
    text('product_code', 'Product code', { col: true }), text('category', 'Product category', { col: true }), text('unit', 'Unit'), area('description', 'Description'), area('recipe_details', 'Basic recipe details'), text('ingredients', 'Ingredients'), text('allergens', 'Allergen notes'), money('price', 'Price'),
  ], 'none')),
  records('fb-production', 'Production & Preparation Management', 'Factory', 'Production batches, quantities, preparation dates, status and assigned staff.', schema('PD', 'Production record', 'Production date', [st('Planned', 'slate'), st('In progress', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
    text('production_code', 'Production ID', { col: true }), text('product_code', 'Product code', { col: true }), num('quantity', 'Quantity'), text('unit', 'Unit'), date('production_date', 'Production date'), pick('preparation_status', 'Preparation status', ['Planned', 'In progress', 'Ready', 'On hold']), text('assigned_staff', 'Assigned staff'), area('notes', 'Preparation notes'),
  ], 'none')),
  records('fb-inventory', 'Inventory & Stock Management', 'Boxes', 'Stock quantities, simple updates, reorder levels and expiry information.', schema('ST', 'Inventory item', null, [st('Available', 'emerald'), st('Low stock', 'amber'), st('On hold', 'violet'), st('Expired', 'red', true), st('Inactive', 'slate', true)], [
    text('item_code', 'Item code', { col: true }), text('item_name', 'Item name', { col: true }), text('category', 'Category'), num('quantity', 'Available quantity'), text('unit', 'Unit'), num('reorder_level', 'Low-stock threshold'), text('supplier_code', 'Supplier code'), date('expiry_date', 'Expiry date'),
  ], 'none')),
  records('fb-procurement', 'Procurement & Supplier Management', 'Truck', 'Supplier directory, purchase requests, receipts and procurement status.', schema('PO', 'Supplier or purchase record', 'Request date', [
    st('New', 'slate'), st('Active', 'emerald'), st('Requested', 'sky'), st('Ordered', 'blue'), st('Received', 'emerald', true), st('On hold', 'amber'), st('Cancelled', 'red', true), st('Inactive', 'slate', true),
  ], [
    pick('record_type', 'Record type', ['Supplier', 'Purchase request', 'Purchase record'], { req: true, col: true }), text('reference_code', 'Supplier / purchase ID', { col: true }), text('supplier_code', 'Linked supplier ID'), text('supplier_name', 'Supplier name', { col: true }), text('contact_name', 'Contact name'), email('email', 'Email'), phone('phone', 'Phone'), text('material', 'Material or item'), num('quantity', 'Quantity'), text('unit', 'Unit'), date('request_date', 'Request date'), date('expected_date', 'Expected date'), num('received_quantity', 'Received quantity'), area('notes', 'Procurement notes'),
  ], 'none')),
  records('fb-staff', 'Staff & Operations Management', 'UsersRound', 'Staff roles, responsibilities, assignments, availability and activity notes.', schema('SF', 'Staff member', null, [st('Active', 'emerald'), st('Unavailable', 'amber'), st('Inactive', 'slate', true)], [
    text('staff_id', 'Staff ID', { col: true }), text('full_name', 'Full name', { col: true }), text('role', 'Role'), area('responsibilities', 'Responsibilities'), text('assigned_operation', 'Assigned operation'), pick('availability', 'Availability', ['Available', 'On shift', 'Off shift', 'On leave']), text('activity_note', 'Recent activity note'),
  ], 'none')),
  records('fb-quality', 'Quality & Food Safety', 'ClipboardCheck', 'Basic quality inspections, hygiene checklists, observations and corrective actions.', schema('QC', 'Quality inspection', 'Inspection date', [
    st('Scheduled', 'slate'), st('In progress', 'blue'), st('Passed', 'emerald', true), st('Corrective action', 'amber'), st('Closed', 'sky', true),
  ], [
    text('check_id', 'Inspection ID', { col: true }), text('production_code', 'Related production batch'), text('checklist_type', 'Checklist type', { col: true }), date('inspection_date', 'Inspection date'), text('checked_by', 'Checked by'), area('hygiene_checklist', 'Hygiene checklist'), area('observation', 'Food safety observations'), area('corrective_action', 'Corrective action notes'), pick('result', 'Inspection result', ['Pass', 'Action required', 'Follow-up']),
  ], 'none')),
];

export const FOOD_BEVERAGE_DEFAULT_OPERATIONS = ['dashboard', ...FOOD_BEVERAGE_CATALOG.map((m) => m.key)];
