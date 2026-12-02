/** Schema-driven manufacturing operation library and its eight-operation default. */
import type { CatalogModule } from '../consulting/os-catalog';
import { area, bool, date, money, num, pick, schema, st, text } from '../consulting/os-catalog';
import { MANUFACTURING_CATEGORY, MANUFACTURING_PRODUCT_NAMES } from './manufacturing-products';

const M = (key: string, name: string, icon: string, description: string, s: ReturnType<typeof schema>): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: MANUFACTURING_CATEGORY, isCommon: false, schema: s,
});
const planned = [st('Draft', 'slate'), st('Planned', 'sky'), st('In progress', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)];
const approval = (label: string, tone: Parameters<typeof st>[1], closed = false) => ({ ...st(label, tone, closed), approval: true });

export const MANUFACTURING_CATALOG: CatalogModule[] = [
  M('mfg-products-bom', 'Products & Bill of Materials', 'Boxes', 'Manufactured products, SKUs, variants, revisions and their component and material requirements.',
    schema('SKU', 'Product name', 'Next review date', [st('Draft', 'slate'), st('Active', 'emerald'), st('Discontinued', 'slate', true)], [
      text('sku', 'SKU / product code', { col: true, req: true }), pick('product_type', 'Product type', ['Finished good', 'Semi-finished', 'Component', 'Make to order', 'Other'], { col: true, req: true }),
      text('category', 'Product category', { col: true }), text('variant', 'Variant / specification'), text('unit', 'Unit of measure', { col: true }),
      num('revision', 'BOM revision'), money('unit_cost', 'Estimated unit cost'), num('lead_time_days', 'Production lead time (days)'),
      area('bill_of_materials', 'Bill of materials / component quantities'), area('specifications', 'Product specifications'),
    ])),
  M('mfg-sales-orders', 'Sales Orders & Order Fulfillment', 'ClipboardList', 'Customer orders, requested quantities and delivery dates through packing, dispatch and delivery confirmation.',
    schema('SO', 'Sales order', 'Delivery date', [st('New', 'slate'), st('Confirmed', 'sky'), st('Awaiting production', 'violet'), st('Ready to ship', 'amber'), st('Dispatched', 'blue'), st('Delivered', 'emerald', true), st('Cancelled', 'red', true)], [
      text('customer', 'Customer', { col: true, req: true }), text('customer_po', 'Customer PO number', { col: true }), text('product_sku', 'Product / SKU', { col: true, req: true }),
      num('quantity', 'Order quantity', { col: true, req: true }), text('unit', 'Unit of measure'), money('unit_price', 'Unit price'), money('order_value', 'Order value', { col: true }),
      date('order_date', 'Order date'), date('requested_delivery', 'Requested delivery'), text('ship_to', 'Ship-to location'),
      text('production_order', 'Linked production order'), text('shipment_reference', 'Shipment / tracking reference'), date('delivered_on', 'Delivered on'), area('fulfillment_notes', 'Fulfillment notes'),
    ])),
  M('mfg-production-planning', 'Production Planning & Scheduling', 'CalendarClock', 'Production plans, capacity, material readiness, shifts and planned versus actual output.',
    schema('PLAN', 'Production plan', 'Planned end date', planned, [
      text('product_sku', 'Product / SKU', { col: true, req: true }), num('target_quantity', 'Target quantity', { col: true, req: true }),
      text('unit', 'Unit of measure'), date('planned_start', 'Planned start', { col: true }), date('planned_end', 'Planned end', { col: true }),
      text('work_center', 'Work center / production line', { col: true }), text('shift', 'Shift'), num('capacity_hours', 'Capacity hours'),
      pick('materials_ready', 'Material readiness', ['Not checked', 'Shortage', 'Partially ready', 'Ready'], { col: true }),
      text('machine_assignments', 'Machines / resources'), text('sales_order', 'Linked sales order'), num('actual_quantity', 'Actual output'), area('planning_notes', 'Planning notes'),
    ])),
  M('mfg-work-orders', 'Work Orders & Shop Floor', 'Factory', 'Shop-floor instructions, operators, machine assignments, production stages, output, rejects and downtime.',
    schema('WO', 'Work order', 'Due date', [st('Released', 'sky'), st('In progress', 'blue'), st('Paused', 'amber'), st('Quality review', 'violet'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      text('product_sku', 'Product / SKU', { col: true, req: true }), text('production_plan', 'Production plan'), num('planned_quantity', 'Planned quantity', { col: true, req: true }),
      num('completed_quantity', 'Completed quantity', { col: true }), num('rejected_quantity', 'Rejected quantity'), num('scrap_quantity', 'Scrap quantity'),
      text('stage', 'Current production stage', { col: true }), text('work_center', 'Work center / line'), text('operator', 'Operator / team'), text('machine', 'Assigned machine'),
      date('started_on', 'Started on'), date('completed_on', 'Completed on'), num('production_hours', 'Production hours'), num('downtime_minutes', 'Downtime (minutes)'),
      area('material_consumption', 'Material consumption'), area('shift_notes', 'Shop-floor notes'),
    ])),
  M('mfg-inventory-procurement', 'Inventory, Warehouse & Procurement', 'Warehouse', 'Raw materials, work in progress and finished goods alongside suppliers, purchase orders, receipts and stock movements.',
    schema('INV', 'Item / movement', 'Expected / expiry date', [st('Requisition', 'slate'), st('PO pending', 'amber'), st('Awaiting PO approval', 'violet'), approval('PO approved', 'sky'), st('Ordered', 'sky'), st('Part received', 'violet'), st('In stock', 'blue'), st('Low stock', 'red'), approval('Receipt approved', 'emerald'), st('Received', 'emerald', true), st('Closed', 'slate', true)], [
      pick('record_type', 'Record type', ['Material', 'Finished good', 'Work in progress', 'Purchase requisition', 'Purchase order', 'Goods receipt', 'Stock movement', 'Stock adjustment'], { col: true, req: true }),
      text('item_code', 'Item / SKU', { col: true, req: true }), text('description', 'Description', { col: true }), text('supplier', 'Supplier'), text('warehouse', 'Warehouse / bin'),
      num('quantity', 'Quantity', { col: true }), text('unit', 'Unit of measure'), num('reorder_level', 'Reorder level'), money('unit_cost', 'Unit cost'), text('batch_lot', 'Batch / lot number'),
      date('expected_date', 'Expected / expiry date'), text('purchase_order', 'PO / receipt reference'), text('movement_reason', 'Movement reason'), area('notes', 'Notes'),
    ])),
  M('mfg-quality-compliance', 'Quality Control & Compliance', 'ShieldCheck', 'Incoming, in-process and finished-goods inspections, defects, non-conformance and corrective actions.',
    schema('QC', 'Inspection / batch', 'Inspection date', [st('Scheduled', 'slate'), st('In inspection', 'sky'), st('Review required', 'amber'), st('Pass pending approval', 'violet'), approval('Pass approved', 'emerald', true), st('Fail', 'red', true), st('Corrective action', 'violet')], [
      pick('inspection_type', 'Inspection stage', ['Incoming material', 'In process', 'Finished goods', 'Equipment', 'Supplier audit', 'Compliance review'], { col: true, req: true }),
      text('product_material', 'Product / material', { col: true, req: true }), text('batch_lot', 'Batch / lot', { col: true }), text('work_order', 'Work order'),
      text('standard', 'Quality standard / specification'), text('inspector', 'Inspector'), date('inspected_on', 'Inspected on'), num('sample_size', 'Sample size'),
      num('defect_quantity', 'Defects found', { col: true }), text('defect_type', 'Defect / non-conformance'), bool('corrective_action_required', 'Corrective action required'),
      text('corrective_action_owner', 'Corrective action owner'), date('target_close_date', 'Target close date'), area('checklist_results', 'Checklist / test results'), area('findings', 'Findings and corrective action'),
    ])),
  M('mfg-equipment-maintenance', 'Equipment & Maintenance Management', 'Wrench', 'Machine register, availability, preventive maintenance, breakdowns, spare parts, inspections and downtime.',
    schema('EQ', 'Equipment / maintenance job', 'Next maintenance date', [st('Operational', 'emerald'), st('Maintenance due', 'amber'), st('Under maintenance', 'violet'), st('Breakdown', 'red'), st('Unavailable', 'slate'), st('Retired', 'slate', true)], [
      pick('record_type', 'Record type', ['Equipment register', 'Preventive maintenance', 'Corrective maintenance', 'Breakdown', 'Equipment inspection'], { col: true, req: true }),
      text('asset_id', 'Asset ID', { col: true, req: true }), text('equipment_name', 'Equipment / machine', { col: true }), text('manufacturer', 'Manufacturer / model'), text('serial_number', 'Serial number'),
      text('location', 'Plant / work center'), date('commissioned_on', 'Commissioned on'), date('last_maintenance', 'Last maintenance'), date('next_maintenance', 'Next maintenance'),
      num('operating_hours', 'Operating hours'), num('downtime_hours', 'Downtime hours'), text('technician', 'Assigned technician'), text('spare_parts', 'Spare parts used'),
      money('maintenance_cost', 'Maintenance cost'), area('maintenance_notes', 'Maintenance / inspection notes'),
    ])),
];

/** Eight starting operations shared by every manufacturing sub-category. */
export const MANUFACTURING_DEFAULT_OPERATIONS = [
  'dashboard', 'mfg-products-bom', 'mfg-sales-orders', 'mfg-production-planning', 'mfg-work-orders',
  'mfg-inventory-procurement', 'mfg-quality-compliance', 'mfg-equipment-maintenance',
];

export function manufacturingSuggestedFor(moduleKey: string): string[] {
  return MANUFACTURING_DEFAULT_OPERATIONS.includes(moduleKey) && moduleKey.startsWith('mfg-')
    ? Object.keys(MANUFACTURING_PRODUCT_NAMES)
    : [];
}
