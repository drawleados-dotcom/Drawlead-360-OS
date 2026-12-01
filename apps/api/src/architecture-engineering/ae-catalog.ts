/** Schema-driven Architecture & Engineering operations shared by all 15 sub-categories. */
import type { CatalogModule } from '../consulting/os-catalog';
import { area, date, money, num, pick, schema, st, text } from '../consulting/os-catalog';
import { AE_CATEGORY, AE_PRODUCT_NAMES } from './ae-products';

const M = (key: string, name: string, icon: string, description: string, s: ReturnType<typeof schema>): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: AE_CATEGORY, isCommon: false, schema: s,
});
const plan = [st('Requested', 'slate'), st('Planning', 'sky'), st('In progress', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)];
const sitePlan = [st('Scheduled', 'sky'), st('Pending', 'amber'), st('In progress', 'blue'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)];
const review = [st('Draft', 'slate'), st('Submitted', 'sky'), st('Under review', 'violet'), st('Changes requested', 'amber'), st('Approved', 'emerald', true), st('Rejected', 'red', true)];

export const AE_CATALOG: CatalogModule[] = [
  M('ae-work-planning', 'Work Requests & Project Planning', 'FolderKanban', 'Client requests, project scope, schedules, milestones and delivery progress.',
    schema('PRJ', 'Project / work request', 'Expected completion', plan, [
      pick('project_type', 'Project type', ['Residential', 'Commercial', 'Landscape', 'Industrial', 'Interior', 'Survey', 'Other'], { col: true, req: true }),
      text('project_reference', 'Project reference', { col: true }), text('location', 'Project location', { col: true, req: true }), money('budget', 'Approved budget', { col: true }),
      text('project_manager', 'Project manager'), date('start_date', 'Start date'), num('progress', 'Progress percent', { col: true }), area('scope', 'Project scope and milestones'),
    ])),
  M('ae-design-documents', 'Design & Technical Documentation', 'FileText', 'Designs, drawings, models, specifications, versions and review status.',
    schema('DOC', 'Drawing / technical document', 'Review date', review, [
      pick('document_type', 'Document category', ['Architectural plan', 'Structural drawing', 'Electrical layout', 'Plumbing layout', '3D model', 'Material specification', 'Survey plan', 'Other'], { col: true, req: true }),
      text('project_reference', 'Project reference', { col: true, req: true }), text('version', 'Version', { col: true }), text('file_placeholder', 'File placeholder'),
      text('created_by', 'Prepared by'), date('created_date', 'Created date'), text('reviewer', 'Reviewer'), area('design_notes', 'Design notes and review comments'),
    ])),
  M('ae-estimates', 'Estimates & Quotations', 'Receipt', 'Cost estimates, bill of quantities, material calculations, taxes and quotation revisions.',
    schema('EST', 'Estimate / quotation', 'Valid until', [st('Draft', 'slate'), st('Submitted', 'sky'), st('Revised', 'violet'), st('Accepted', 'emerald', true), st('Declined', 'red', true), st('Expired', 'amber', true)], [
      text('project_reference', 'Project reference', { col: true, req: true }), text('estimate_number', 'Estimate number', { col: true }), money('subtotal', 'Subtotal', { col: true }),
      num('tax_percent', 'Tax percent'), money('tax_amount', 'Tax amount'), money('total_amount', 'Final estimated amount', { col: true }),
      text('revision_history', 'Revision history'), area('bill_of_quantities', 'Itemized BOQ and quantities'),
    ])),
  M('ae-site-operations', 'Site & Field Operations', 'Map', 'Site visits, inspections, field activities, checklists and progress updates.',
    schema('SITE', 'Site activity / inspection', 'Visit date', sitePlan, [
      text('project_reference', 'Project reference', { col: true, req: true }), text('activity_type', 'Activity type', { col: true, req: true }), text('location', 'Site location', { col: true }),
      text('assigned_to', 'Assigned to'), date('visit_date', 'Visit date'), pick('progress_update', 'Progress update', ['Not started', 'On track', 'At risk', 'Blocked', 'Complete']),
      area('checklist', 'Inspection checklist'), area('notes', 'Site notes and findings'),
    ])),
  M('ae-approvals-quality', 'Approvals, Quality & Compliance', 'ShieldCheck', 'Plan approvals, quality reviews, safety checks and regulatory compliance.',
    schema('APR', 'Approval / quality review', 'Decision date', [st('Draft', 'slate'), st('Submitted', 'sky'), st('Under review', 'violet'), st('Approved', 'emerald', true), st('Changes requested', 'amber'), st('Rejected', 'red', true)], [
      text('project_reference', 'Project reference', { col: true, req: true }), pick('review_type', 'Review type', ['Plan approval', 'Drawing approval', 'Material quality', 'Safety inspection', 'Regulatory compliance', 'Other'], { col: true, req: true }),
      text('reviewer', 'Reviewer', { col: true }), date('submitted_date', 'Submission date'), date('approval_date', 'Approval date'), text('supporting_document', 'Supporting document reference'), area('comments', 'Comments / findings'),
    ])),
  M('ae-resources', 'Resources & Team Management', 'UsersRound', 'Team assignments, equipment and material allocation, availability and workload.',
    schema('RES', 'Team / resource allocation', 'Allocation end date', plan, [
      pick('resource_type', 'Resource type', ['Employee', 'Equipment', 'Material'], { col: true, req: true }), text('resource_name', 'Name / resource', { col: true, req: true }),
      text('role_department', 'Role / department'), text('project_reference', 'Project reference', { col: true }), text('availability', 'Availability'), num('workload_hours', 'Workload hours'),
      date('allocation_start', 'Allocation start'), area('allocation_notes', 'Allocation notes'),
    ])),
  M('ae-reports', 'Reports & Analytics', 'BarChart3', 'Project status, costs, budget variance, workload, task completion, inspections, procurement and approvals reports.',
    schema('RPT', 'Operations report', 'Reporting date', [st('Draft', 'slate'), st('Ready', 'sky'), st('Reviewed', 'emerald', true)], [
      pick('report_type', 'Report type', ['Project status', 'Project cost', 'Budget vs actual', 'Employee workload', 'Task completion', 'Site inspection', 'Procurement', 'Pending approvals'], { col: true, req: true }),
      text('project_reference', 'Project reference', { col: true }), date('reporting_period', 'Reporting period'), num('project_count', 'Projects included'), money('budget_total', 'Budget total'), money('actual_spend', 'Actual spend'),
      area('report_summary', 'Calculated summary and notes'),
    ])),
  M('ae-procurement', 'Procurement & Vendor Management', 'Truck', 'Purchase requests and orders, vendors, deliveries, goods received and vendor payment tracking.',
    schema('PO', 'Purchase request / order', 'Expected delivery', [st('Requested', 'slate'), st('Pending approval', 'amber'), st('Approved', 'violet'), st('Ordered', 'sky'), st('Part received', 'blue'), st('Received', 'emerald', true), st('Paid', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('record_type', 'Record type', ['Purchase request', 'Purchase order', 'Delivery', 'Goods received', 'Vendor invoice'], { col: true, req: true }), text('project_reference', 'Project reference', { col: true }),
      text('vendor', 'Vendor', { col: true, req: true }), text('vendor_category', 'Vendor category'), text('purchase_reference', 'Purchase reference', { col: true }), text('estimate_reference', 'Linked estimate / BOQ'), text('item', 'Material / equipment', { col: true }),
      num('quantity', 'Quantity'), text('unit', 'Unit'), money('unit_price', 'Unit price'), money('total_cost', 'Total cost', { col: true }), date('delivery_date', 'Delivery date'), text('payment_status', 'Vendor payment status'), area('procurement_notes', 'Procurement and delivery notes'),
    ])),
];

export const AE_DEFAULT_OPERATIONS = ['dashboard', ...AE_CATALOG.map((m) => m.key)];
export function aeSuggestedFor(moduleKey: string): string[] {
  return AE_DEFAULT_OPERATIONS.includes(moduleKey) && moduleKey.startsWith('ae-') ? Object.keys(AE_PRODUCT_NAMES) : [];
}
