/**
 * The built-in operation library and the starting configuration of every
 * Consulting sub-category.
 *
 * This is seed data: os-bootstrap.ts inserts any operation that is missing
 * from os_operation_modules and publishes version 1 of every sub-category that
 * has no configuration yet. After that the database is the source of truth:
 * the Super Admin edits, adds, removes and reorders operations in the OS
 * Configuration Manager, and nothing here overwrites those edits.
 *
 * Shared operations (Business Valuation, Compliance Tracking, Organizational
 * Assessments…) are defined once and reused by every sub-category that needs them.
 */
import { OsModuleKind } from '@prisma/client';
import { FieldDef, FieldType, RecordSchema, StatusDef, StatusTone } from './os-schema';
import { CONSULTING_CATEGORY } from './consulting-products';

export interface CatalogModule {
  key: string;
  name: string;
  description: string;
  icon: string;
  kind: OsModuleKind;
  categorySlug: string | null;
  isCommon: boolean;
  route?: string;
  permission?: string;
  schema?: RecordSchema;
}

// ── Icons the configuration manager offers (all registered in the web app's icons.ts) ──
export const ICON_CHOICES = [
  'LayoutDashboard', 'Contact', 'BookUser', 'UserPlus', 'UsersRound', 'Users', 'UserCheck', 'UserCog', 'Briefcase', 'BriefcaseBusiness',
  'FolderKanban', 'Kanban', 'CalendarDays', 'CalendarClock', 'CalendarCheck', 'Clock', 'Timer', 'Hourglass', 'MessagesSquare', 'Presentation',
  'FileText', 'FileSignature', 'FilePen', 'FileCheck', 'FileSearch', 'FileClock', 'FileStack', 'FileLock', 'FileBarChart', 'Files', 'Folder',
  'Archive', 'Paperclip', 'ScrollText', 'Stamp', 'Wallet', 'Receipt', 'Coins', 'Banknote', 'CircleDollarSign', 'HandCoins', 'PiggyBank',
  'Calculator', 'Landmark', 'BarChart3', 'LineChart', 'PieChart', 'TrendingUp', 'TrendingDown', 'Activity', 'Gauge', 'Target', 'Trophy',
  'Award', 'Medal', 'Star', 'BadgeCheck', 'BadgePercent', 'Bell', 'Megaphone', 'Mail', 'Phone', 'Send', 'Inbox', 'ClipboardCheck',
  'ClipboardList', 'ClipboardPen', 'ListChecks', 'Search', 'SearchCheck', 'Microscope', 'Scale', 'Gavel', 'Handshake', 'ArrowRightLeft',
  'Store', 'Building', 'Building2', 'Factory', 'Home', 'Sofa', 'Network', 'GitBranch', 'Workflow', 'Layers', 'LayoutGrid', 'Puzzle',
  'Repeat', 'RefreshCw', 'Shuffle', 'Scissors', 'Wrench', 'Lightbulb', 'Rocket', 'Compass', 'Flag', 'Route', 'Map', 'Brain', 'BookOpen',
  'GraduationCap', 'Heart', 'HeartPulse', 'Smile', 'LifeBuoy', 'ShieldCheck', 'ShieldAlert', 'Lock', 'KeyRound', 'Fingerprint', 'Database',
  'Eye', 'Siren', 'TriangleAlert', 'Zap', 'Plug', 'Leaf', 'Sun', 'Flame', 'Droplets', 'Recycle', 'Ruler', 'Package', 'Boxes', 'Box',
  'Truck', 'Images', 'Camera', 'Globe', 'Tag', 'Sparkles', 'Settings2',
] as const;

// ── Shared department pages an operation can open (LINK) ──────────────────────
export const LINK_TARGETS: { route: string; label: string; permission: string }[] = [
  { route: '/sales/leads', label: 'Sales › Leads', permission: 'sales.lead.read' },
  { route: '/sales/pipeline', label: 'Sales › Pipeline', permission: 'sales.lead.read' },
  { route: '/sales/customers', label: 'Sales › Customers', permission: 'sales.customer.read' },
  { route: '/marketing', label: 'Marketing', permission: 'marketing.dashboard.view' },
  { route: '/operations/tasks', label: 'Operations › Tasks', permission: 'operations.task.read' },
  { route: '/hr/employees', label: 'HR › Employees', permission: 'hr.employee.read' },
  { route: '/hr/attendance', label: 'HR › Attendance', permission: 'hr.attendance.read' },
  { route: '/finance/invoices', label: 'Finance › Invoices', permission: 'finance.invoice.read' },
  { route: '/finance/payments', label: 'Finance › Payments', permission: 'finance.payment.read' },
  { route: '/finance/expenses', label: 'Finance › Expenses', permission: 'finance.expense.read' },
  { route: '/finance/budgets', label: 'Finance › Budgets', permission: 'finance.budget.read' },
  { route: '/website', label: 'Website', permission: 'website.view' },
];

// ── Builders ──────────────────────────────────────────────────────────────────
type FieldOpts = { req?: boolean; col?: boolean };
const f = (type: FieldType) => (key: string, label: string, o: FieldOpts = {}): FieldDef => ({
  key, label, type, ...(o.req ? { required: true } : {}), ...(o.col ? { column: true } : {}),
});
const text = f('text');
const area = f('textarea');
const num = f('number');
const money = f('money');
const pct = f('percent');
const date = f('date');
const bool = f('boolean');
const email = f('email');
const phone = f('phone');
const url = f('url');
const pick = (key: string, label: string, options: string[], o: FieldOpts = {}): FieldDef => ({ ...f('select')(key, label, o), options });

const st = (label: string, tone: StatusTone, closed = false): StatusDef => ({
  key: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30),
  label,
  tone,
  ...(closed ? { closed: true } : {}),
});

/** Status sets several operations share. */
const WORK = [st('Planned', 'slate'), st('In progress', 'blue'), st('In review', 'violet'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)];
const PLAN = [st('Draft', 'slate'), st('Active', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Abandoned', 'red', true)];
const REPORT = [st('Draft', 'slate'), st('In review', 'violet'), st('Delivered', 'emerald', true), st('Archived', 'slate', true)];
const RECOMMEND = [st('Proposed', 'slate'), st('Accepted', 'sky'), st('In progress', 'blue'), st('Implemented', 'emerald', true), st('Rejected', 'red', true)];
const POLICY = [st('Draft', 'slate'), st('Under review', 'violet'), st('Approved', 'sky'), st('Published', 'emerald'), st('Retired', 'slate', true)];

const HML = ['High', 'Medium', 'Low'];
const LMH = ['Low', 'Medium', 'High'];
const ISO = ['ISO 9001', 'ISO 14001', 'ISO 45001', 'ISO 27001', 'ISO 22000', 'ISO 13485', 'Other'];

const schema = (
  prefix: string,
  titleLabel: string,
  dueLabel: string | null,
  statuses: StatusDef[],
  fields: FieldDef[],
  client: RecordSchema['client'] = 'required',
): RecordSchema => ({ prefix, titleLabel, client, dueLabel, statuses, fields });

const records = (key: string, name: string, icon: string, description: string, s: RecordSchema, common = false): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: common ? null : CONSULTING_CATEGORY, isCommon: common, schema: s,
});

const reportOp = (key: string, name: string, prefix: string, extra: FieldDef[] = []): CatalogModule =>
  records(key, name, 'FileBarChart', `${name} prepared for clients: drafts, reviews and delivery, with the files attached.`,
    schema(prefix, 'Report title', 'Delivery date', REPORT, [
      pick('report_type', 'Report type', ['Diagnostic', 'Interim', 'Final', 'Board pack', 'Progress', 'Annual'], { col: true }),
      text('period', 'Period covered', { col: true }),
      ...extra,
      area('summary', 'Executive summary'),
      area('key_findings', 'Key findings'),
      date('delivered_on', 'Delivered on'),
    ]));

// ── Common operations (any industry category can use them) ───────────────────
const COMMON: CatalogModule[] = [
  { key: 'dashboard', name: 'Dashboard', icon: 'LayoutDashboard', kind: 'DASHBOARD', categorySlug: null, isCommon: true, description: 'Key figures: clients, open work, meetings this week, revenue and overdue items.' },
  { key: 'clients', name: 'Clients', icon: 'Contact', kind: 'CLIENTS', categorySlug: null, isCommon: true, description: 'Client list with details, contacts, records, meetings, documents, invoices and history.' },
  { key: 'leads', name: 'Leads', icon: 'UserPlus', kind: 'LINK', categorySlug: null, isCommon: true, route: '/sales/leads', permission: 'sales.lead.read', description: 'The shared Sales lead list: enquiries, follow-ups and conversion.' },
  records('contacts', 'Contacts', 'BookUser', 'People at your clients: decision makers, finance contacts, champions.',
    schema('CT', 'Full name', null, [st('Active', 'emerald'), st('Inactive', 'slate', true)], [
      text('designation', 'Designation', { col: true }), email('email', 'Email', { col: true }), phone('phone', 'Phone', { col: true }),
      text('department', 'Department'), pick('role', 'Role in decisions', ['Decision maker', 'Influencer', 'User', 'Finance', 'Champion', 'Other']),
      url('linkedin', 'LinkedIn'),
    ], 'optional'), true),
  records('engagements', 'Services & Engagements', 'Briefcase', 'What you deliver for each client: service, fee, billing basis, scope and dates.',
    schema('EN', 'Engagement', 'End date', [st('Proposed', 'slate'), st('Active', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('service', 'Service', ['Advisory', 'Strategy', 'Assessment', 'Implementation', 'Training', 'Retainer', 'Other'], { col: true, req: true }),
      pick('billing', 'Billing basis', ['Fixed fee', 'Hourly', 'Retainer', 'Success fee']), money('fee', 'Fee', { col: true }),
      date('start_date', 'Start date'), num('hours_budget', 'Hours budgeted'), area('scope', 'Scope of work'),
    ]), true),
  { key: 'projects', name: 'Projects & Tasks', icon: 'FolderKanban', kind: 'PROJECTS', categorySlug: null, isCommon: true, description: 'Projects with a lead, team, dates, status and progress; tasks with assignees and deadlines.' },
  { key: 'calendar', name: 'Calendar & Scheduling', icon: 'CalendarDays', kind: 'CALENDAR', categorySlug: null, isCommon: true, description: 'Month view of meetings, task deadlines and operation due dates.' },
  { key: 'meetings', name: 'Meetings & Appointments', icon: 'CalendarClock', kind: 'MEETINGS', categorySlug: null, isCommon: true, description: 'Book consultations and client meetings, assign consultants, record notes and outcomes.' },
  { key: 'team', name: 'Team & Employees', icon: 'UsersRound', kind: 'LINK', categorySlug: null, isCommon: true, route: '/hr/employees', permission: 'hr.employee.read', description: 'The shared HR employee directory.' },
  { key: 'documents', name: 'Documents & Files', icon: 'FileText', kind: 'DOCUMENTS', categorySlug: null, isCommon: true, description: 'Upload, categorise and download documents with version history and access control.' },
  records('contracts', 'Contracts & Agreements', 'FileSignature', 'Engagement letters, NDAs, statements of work and retainers with value, dates and status.',
    schema('CA', 'Contract', 'Expiry date', [st('Draft', 'slate'), st('Sent', 'sky'), st('Signed', 'violet'), st('Active', 'blue'), st('Expired', 'amber', true), st('Terminated', 'red', true)], [
      pick('contract_type', 'Type', ['Engagement letter', 'Master services agreement', 'NDA', 'Statement of work', 'Retainer', 'Other'], { col: true, req: true }),
      money('value', 'Contract value', { col: true }), date('start_date', 'Start date'), date('signed_on', 'Signed on'),
      pick('renewal', 'Renewal', ['None', 'Auto-renew', 'Manual renewal']), area('terms', 'Key terms'),
    ]), true),
  { key: 'finance', name: 'Finance & Expenses', icon: 'Wallet', kind: 'LINK', categorySlug: null, isCommon: true, route: '/finance/expenses', permission: 'finance.expense.read', description: 'The shared Finance expense register.' },
  { key: 'invoices', name: 'Invoices & Payments', icon: 'Receipt', kind: 'LINK', categorySlug: null, isCommon: true, route: '/finance/invoices', permission: 'finance.invoice.read', description: 'The shared Finance invoices and payments.' },
  { key: 'reports', name: 'Reports & Analytics', icon: 'BarChart3', kind: 'REPORTS', categorySlug: null, isCommon: true, description: 'Figures by date range for every operation, meetings and billing; export to CSV.' },
  { key: 'notifications', name: 'Notifications', icon: 'Bell', kind: 'NOTIFICATIONS', categorySlug: null, isCommon: true, description: 'Your assignments, reminders and alerts.' },
];

// ── Consulting operations ─────────────────────────────────────────────────────
const C = (key: string, name: string, icon: string, description: string, s: RecordSchema) => records(key, name, icon, description, s);

const CONSULTING: CatalogModule[] = [
  // Business Advisor
  C('business-assessments', 'Business Assessments', 'ClipboardCheck', 'Structured reviews of a client business: scores, strengths, weaknesses, opportunities and threats.',
    schema('BA', 'Assessment', 'Due date', WORK, [
      pick('assessment_type', 'Assessment type', ['Full business review', 'Operations', 'Finance', 'Sales & marketing', 'People', 'Technology'], { col: true, req: true }),
      pick('business_stage', 'Business stage', ['Startup', 'Growth', 'Mature', 'Declining']), pct('overall_score', 'Overall score (%)', { col: true }),
      area('strengths', 'Strengths'), area('weaknesses', 'Weaknesses'), area('opportunities', 'Opportunities'), area('threats', 'Threats'),
    ])),
  C('advisory-sessions', 'Advisory Sessions', 'Presentation', 'Advisory sessions with clients: topics, attendees, discussion and agreed actions.',
    schema('AS', 'Session topic', 'Session date', [st('Scheduled', 'slate'), st('Follow-up pending', 'amber'), st('Held', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('session_type', 'Session type', ['Strategy', 'Finance', 'Operations', 'Leadership', 'Growth', 'Other'], { col: true }),
      num('duration_hours', 'Duration (hours)'), text('attendees', 'Attendees', { col: true }), area('discussion', 'Discussion notes'),
      area('action_items', 'Action items'), date('next_session', 'Next session'),
    ])),
  C('business-valuation', 'Business Valuation', 'Calculator', 'Valuations for sale, investment, succession or disputes: method, figures and value range.',
    schema('BV', 'Valuation', 'Report due', [st('Requested', 'slate'), st('Data collection', 'sky'), st('Analysis', 'blue'), st('Draft report', 'violet'), st('Final', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('purpose', 'Purpose', ['Sale', 'Purchase', 'Investment', 'Succession', 'Dispute', 'Financing'], { col: true, req: true }),
      pick('method', 'Method', ['DCF', 'Market multiples', 'Asset based', 'EBITDA multiple', 'Rule of thumb'], { col: true }),
      money('annual_revenue', 'Annual revenue'), money('ebitda', 'EBITDA'), num('multiple', 'Multiple applied'),
      money('valuation_low', 'Value (low)'), money('valuation_high', 'Value (high)', { col: true }), date('valuation_date', 'Valuation date'),
    ])),
  C('growth-planning', 'Growth Planning', 'TrendingUp', 'Growth plans with horizon, revenue targets, focus areas, initiatives and KPIs.',
    schema('GP', 'Plan', 'Target date', PLAN, [
      pick('horizon', 'Horizon', ['6 months', '1 year', '3 years', '5 years'], { col: true }), money('revenue_target', 'Revenue target', { col: true }),
      pct('growth_target', 'Growth target (%)'), text('focus_areas', 'Focus areas'), area('initiatives', 'Initiatives'), area('kpis', 'KPIs'),
    ])),
  C('financial-reviews', 'Financial Reviews', 'LineChart', 'Periodic reviews of a client’s accounts: revenue, profit, margins, cash, debt and rating.',
    schema('FR', 'Review', 'Review date', WORK, [
      text('period', 'Period', { col: true, req: true }), money('revenue', 'Revenue'), money('net_profit', 'Net profit', { col: true }),
      pct('gross_margin', 'Gross margin (%)'), money('cash_position', 'Cash position'), money('debt', 'Total debt'),
      pick('rating', 'Rating', ['Healthy', 'Watch', 'Concern', 'Critical'], { col: true }), area('findings', 'Findings'),
    ])),
  C('strategic-recommendations', 'Strategic Recommendations', 'Lightbulb', 'Recommendations to clients with area, impact, expected benefit and how far they got.',
    schema('SR', 'Recommendation', 'Implement by', RECOMMEND, [
      pick('area', 'Area', ['Strategy', 'Finance', 'Operations', 'Sales', 'People', 'Technology'], { col: true }),
      pick('impact', 'Impact', HML, { col: true }), money('estimated_benefit', 'Estimated benefit'), pick('effort', 'Effort', LMH), area('rationale', 'Rationale'),
    ])),

  // Business Broker
  C('business-listings', 'Business Listings', 'Store', 'Businesses for sale: industry, location, asking price, financials and listing status.',
    schema('BL', 'Business name', 'Listing expiry', [st('Draft', 'slate'), st('Listed', 'blue'), st('Under offer', 'amber'), st('Sold', 'emerald', true), st('Withdrawn', 'red', true)], [
      text('industry', 'Industry', { col: true, req: true }), text('location', 'Location', { col: true }), money('asking_price', 'Asking price', { col: true, req: true }),
      money('annual_revenue', 'Annual revenue'), money('ebitda', 'EBITDA / SDE'), num('employees', 'Employees'), num('established', 'Year established'),
      text('reason_for_sale', 'Reason for sale'), bool('confidential', 'Confidential listing'), area('description', 'Description'),
    ], 'optional')),
  C('seller-management', 'Seller Management', 'UserCheck', 'Business owners who want to sell: motivation, timeline, price expectations and stage.',
    schema('SL', 'Seller name', 'Next follow-up', [st('New', 'slate'), st('Engaged', 'sky'), st('Agreement signed', 'violet'), st('Listed', 'blue'), st('Closed', 'emerald', true), st('Lost', 'red', true)], [
      text('business_name', 'Business', { col: true, req: true }), phone('phone', 'Phone', { col: true }), email('email', 'Email'),
      money('asking_price', 'Price expectation', { col: true }),
      pick('motivation', 'Motivation', ['Retirement', 'Relocation', 'Health', 'New venture', 'Partnership dispute', 'Other']),
      pick('timeline', 'Timeline', ['Under 3 months', '3-6 months', '6-12 months', '12+ months']), area('notes', 'Notes'),
    ], 'optional')),
  C('buyer-management', 'Buyer Management', 'Users', 'Prospective buyers: budget, sectors and locations of interest, funding and stage.',
    schema('BY', 'Buyer name', 'Next follow-up', [st('New', 'slate'), st('Qualified', 'sky'), st('NDA signed', 'violet'), st('Viewing', 'blue'), st('Offer made', 'amber'), st('Closed', 'emerald', true), st('Inactive', 'slate', true)], [
      phone('phone', 'Phone', { col: true }), email('email', 'Email'), money('budget_min', 'Budget from'), money('budget_max', 'Budget up to', { col: true }),
      text('industries', 'Industries of interest', { col: true }), text('locations', 'Preferred locations'), bool('proof_of_funds', 'Proof of funds seen'),
      pick('financing', 'Financing', ['Cash', 'Bank loan', 'Seller financing', 'Mixed']),
    ], 'optional')),
  C('deal-pipeline', 'Deal Pipeline', 'Kanban', 'Every deal from first interest to completion, with value, probability and next step.',
    schema('DL', 'Deal', 'Expected close', [st('Lead', 'slate'), st('Qualified', 'sky'), st('NDA', 'violet'), st('Offer', 'amber'), st('Due diligence', 'blue'), st('Closing', 'blue'), st('Won', 'emerald', true), st('Lost', 'red', true)], [
      text('business', 'Business', { col: true, req: true }), text('buyer', 'Buyer', { col: true }), money('deal_value', 'Deal value', { col: true }),
      pct('probability', 'Probability (%)'), pct('commission_rate', 'Commission (%)'), text('next_step', 'Next step'),
    ], 'optional')),
  C('buyer-seller-matching', 'Buyer-Seller Matching', 'ArrowRightLeft', 'Match buyers to listings, record introductions and feedback.',
    schema('MT', 'Match', 'Introduce by', [st('Suggested', 'slate'), st('Introduced', 'sky'), st('Interested', 'blue'), st('Not interested', 'red', true), st('Became a deal', 'emerald', true)], [
      text('buyer', 'Buyer', { col: true, req: true }), text('listing', 'Listing', { col: true, req: true }), pct('match_score', 'Match score (%)', { col: true }),
      area('criteria_met', 'Criteria met'), area('feedback', 'Feedback'),
    ], 'optional')),
  C('due-diligence', 'Due Diligence', 'FileSearch', 'Due diligence requests and findings by area, who owes what and the risk found.',
    schema('DD', 'Item', 'Due date', [st('Requested', 'slate'), st('Received', 'sky'), st('Under review', 'blue'), st('Issue found', 'amber'), st('Cleared', 'emerald', true)], [
      text('deal', 'Deal', { col: true }), pick('area', 'Area', ['Financial', 'Legal', 'Tax', 'Operations', 'HR', 'IT', 'Customers', 'Assets'], { col: true, req: true }),
      text('document_requested', 'Document requested'), pick('responsible', 'Responsible', ['Seller', 'Buyer', 'Broker', 'Lawyer', 'Accountant']),
      pick('risk', 'Risk', LMH, { col: true }), area('findings', 'Findings'),
    ], 'optional')),
  C('negotiations', 'Negotiations', 'Handshake', 'Offers, counter-offers, deal structure and contingencies until terms are agreed.',
    schema('NG', 'Negotiation', 'Respond by', [st('Open', 'slate'), st('Counter-offer', 'amber'), st('Agreed in principle', 'violet'), st('Accepted', 'emerald', true), st('Broken off', 'red', true)], [
      text('deal', 'Deal', { col: true, req: true }), money('offer_amount', 'Offer', { col: true }), money('counter_amount', 'Counter-offer'),
      pick('structure', 'Deal structure', ['Asset sale', 'Share sale', 'Merger', 'Earn-out', 'Other']), area('terms', 'Terms'), area('contingencies', 'Contingencies'),
    ], 'optional')),
  C('transaction-management', 'Transaction Management', 'Scale', 'From signed agreement to completion: escrow, lawyers, conditions and handover.',
    schema('TX', 'Transaction', 'Closing date', [st('Agreement drafted', 'slate'), st('Signed', 'violet'), st('Funds in escrow', 'sky'), st('Transfer in progress', 'blue'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      text('deal', 'Deal', { col: true, req: true }), money('sale_price', 'Sale price', { col: true }), text('escrow_agent', 'Escrow agent'), text('lawyers', 'Lawyers'),
      area('conditions', 'Conditions outstanding'), area('handover_plan', 'Handover plan'),
    ], 'optional')),
  C('commission-management', 'Commission Management', 'HandCoins', 'Commission earned on each deal, splits with co-brokers, invoicing and payment.',
    schema('CM', 'Commission', 'Due date', [st('Pending', 'slate'), st('Invoiced', 'sky'), st('Partly paid', 'amber'), st('Paid', 'emerald', true), st('Written off', 'red', true)], [
      text('deal', 'Deal', { col: true, req: true }), money('sale_price', 'Sale price'), pct('commission_rate', 'Commission (%)'),
      money('commission_amount', 'Commission amount', { col: true, req: true }), text('split_with', 'Split with'), pct('split_rate', 'Split (%)'), date('paid_on', 'Paid on'),
    ], 'optional')),

  // Business Consultant
  C('consulting-engagements', 'Consulting Engagements', 'BriefcaseBusiness', 'Consulting engagements with type, fee, objectives and deliverables.',
    schema('CE', 'Engagement', 'End date', [st('Proposed', 'slate'), st('Active', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('engagement_type', 'Type', ['Strategy', 'Operations', 'Finance', 'Market entry', 'Digital', 'Other'], { col: true, req: true }),
      money('fee', 'Fee', { col: true }), pick('billing', 'Billing basis', ['Fixed fee', 'Hourly', 'Retainer', 'Success fee']), date('start_date', 'Start date'),
      area('objectives', 'Objectives'), area('deliverables', 'Deliverables'),
    ])),
  C('consulting-proposals', 'Consulting Proposals', 'FilePen', 'Proposals sent to prospective and existing clients, their value and outcome.',
    schema('PR', 'Proposal', 'Valid until', [st('Draft', 'slate'), st('Sent', 'sky'), st('Negotiating', 'amber'), st('Won', 'emerald', true), st('Lost', 'red', true)], [
      money('value', 'Value', { col: true, req: true }), pct('probability', 'Probability (%)', { col: true }), date('sent_on', 'Sent on'),
      area('scope', 'Scope'), area('approach', 'Approach'), text('lost_reason', 'Reason lost'),
    ])),
  C('strategy-development', 'Strategy Development', 'Compass', 'Strategy work from discovery to an approved plan: vision, goals and initiatives.',
    schema('SD', 'Strategy', 'Target date', [st('Discovery', 'slate'), st('Analysis', 'sky'), st('Workshop', 'violet'), st('Drafting', 'blue'), st('Approved', 'emerald', true), st('Shelved', 'red', true)], [
      pick('horizon', 'Horizon', ['1 year', '3 years', '5 years'], { col: true }), text('stakeholders', 'Stakeholders', { col: true }),
      area('vision', 'Vision'), area('goals', 'Goals'), area('initiatives', 'Key initiatives'),
    ])),
  C('recommendations', 'Recommendations', 'Lightbulb', 'Recommendations from assessments and reviews, and whether the client acted on them.',
    schema('RC', 'Recommendation', 'Implement by', RECOMMEND, [
      text('source', 'From (assessment / review)', { col: true }), pick('impact', 'Impact', HML, { col: true }),
      text('client_owner', 'Owner at client'), area('expected_outcome', 'Expected outcome'),
    ])),
  C('client-reviews', 'Client Reviews', 'Star', 'Business reviews with clients: satisfaction, NPS, feedback and follow-up actions.',
    schema('CR', 'Review', 'Review date', [st('Scheduled', 'slate'), st('Action required', 'amber'), st('Completed', 'emerald', true)], [
      pick('review_type', 'Review type', ['Quarterly business review', 'Project close', 'Annual', 'Ad hoc'], { col: true }),
      pick('satisfaction', 'Satisfaction', ['5 - Excellent', '4 - Good', '3 - Fair', '2 - Poor', '1 - Very poor'], { col: true }), num('nps', 'NPS (0-10)'),
      area('feedback', 'Feedback'), area('actions', 'Follow-up actions'),
    ])),
  reportOp('consulting-reports', 'Consulting Reports', 'RP'),

  // Business Consultant – Management
  C('management-audits', 'Management Audits', 'SearchCheck', 'Audits of management practice by scope or department, with findings and rating.',
    schema('MA', 'Audit', 'Report due', WORK, [
      pick('scope', 'Scope', ['Whole company', 'Department', 'Function', 'Process'], { col: true }), text('department', 'Department'), text('auditor', 'Lead auditor'),
      num('findings_count', 'Findings', { col: true }), pick('rating', 'Rating', ['Satisfactory', 'Needs improvement', 'Unsatisfactory'], { col: true }),
      area('findings', 'Findings'), area('recommendations', 'Recommendations'),
    ])),
  C('organizational-assessments', 'Organizational Assessments', 'Network', 'Assessments of structure, culture, capability, process and governance maturity.',
    schema('OA', 'Assessment', 'Due date', WORK, [
      pick('focus', 'Focus', ['Structure', 'Culture', 'Capabilities', 'Processes', 'Governance'], { col: true, req: true }),
      num('employees_surveyed', 'Employees surveyed'), pct('maturity_score', 'Maturity score (%)', { col: true }), area('findings', 'Key findings'), area('gaps', 'Gaps'),
    ])),
  C('leadership-consulting', 'Leadership Consulting', 'Medal', 'Leadership and coaching programmes: leader, focus, sessions and progress.',
    schema('LC', 'Programme', 'End date', [st('Planned', 'slate'), st('Active', 'blue'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      text('leader', 'Leader', { col: true, req: true }), text('role_title', 'Role'),
      pick('focus', 'Focus', ['Executive coaching', 'Team leadership', 'Succession', 'Communication', 'Decision making'], { col: true }),
      num('sessions_planned', 'Sessions planned'), num('sessions_held', 'Sessions held'), area('goals', 'Goals'), area('progress_notes', 'Progress notes'),
    ])),
  C('process-improvement', 'Process Improvement', 'Workflow', 'Lean / Six Sigma style improvements with baseline, target and savings.',
    schema('PI', 'Process', 'Target date', [st('Identified', 'slate'), st('Mapping', 'sky'), st('Improving', 'blue'), st('Piloting', 'violet'), st('Implemented', 'emerald', true), st('Dropped', 'red', true)], [
      text('process_area', 'Process area', { col: true, req: true }), pick('methodology', 'Method', ['Lean', 'Six Sigma', 'Kaizen', 'BPR', 'Other'], { col: true }),
      text('baseline', 'Baseline metric'), text('target', 'Target metric'), money('annual_saving', 'Annual saving'),
      area('current_state', 'Current state'), area('future_state', 'Future state'),
    ])),
  C('performance-management', 'Performance Management', 'Gauge', 'KPIs and performance reviews set up for clients, with targets and actuals.',
    schema('PM', 'KPI / review', 'Review date', [st('Defined', 'slate'), st('Tracking', 'blue'), st('Off track', 'amber'), st('Achieved', 'emerald', true), st('Retired', 'slate', true)], [
      text('kpi', 'KPI', { col: true, req: true }), text('target', 'Target', { col: true }), text('actual', 'Actual'),
      pick('frequency', 'Frequency', ['Weekly', 'Monthly', 'Quarterly', 'Annual']), text('client_owner', 'Owner at client'), area('commentary', 'Commentary'),
    ])),
  C('change-management', 'Change Management', 'RefreshCw', 'Change initiatives: type, people affected, sponsor, readiness, risks and communications.',
    schema('CH', 'Change initiative', 'Go-live', [st('Planning', 'slate'), st('Communicating', 'sky'), st('Implementing', 'blue'), st('Embedding', 'violet'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('change_type', 'Type', ['Restructure', 'New system', 'New process', 'Culture', 'Merger'], { col: true }), num('people_affected', 'People affected', { col: true }),
      text('sponsor', 'Sponsor'), pick('readiness', 'Readiness', LMH), area('risks', 'Risks'), area('comms_plan', 'Communication plan'),
    ])),
  reportOp('management-reports', 'Management Reports', 'MR'),

  // Business Consultant – Organization
  C('organization-structure', 'Organization Structure', 'GitBranch', 'Current and proposed organisation structures: model, layers, headcount and span of control.',
    schema('OS', 'Structure version', 'Effective from', [st('Current state', 'slate'), st('Proposed', 'sky'), st('Approved', 'violet'), st('Implemented', 'emerald', true), st('Superseded', 'slate', true)], [
      pick('model', 'Model', ['Functional', 'Divisional', 'Matrix', 'Flat', 'Network'], { col: true }), num('headcount', 'Headcount', { col: true }),
      num('layers', 'Layers'), num('span_of_control', 'Average span of control'), area('description', 'Description'),
    ])),
  C('department-mapping', 'Department Mapping', 'LayoutGrid', 'Every department: head, headcount, parent, functions, interfaces and budget.',
    schema('DM', 'Department', null, [st('Mapped', 'slate'), st('Under review', 'violet'), st('Approved', 'emerald', true)], [
      text('head', 'Head', { col: true }), num('headcount', 'Headcount', { col: true }), text('parent', 'Reports into'), money('budget', 'Budget'),
      area('functions', 'Functions'), area('interfaces', 'Works with'),
    ])),
  C('roles-responsibilities', 'Role & Responsibility Management', 'UserCog', 'Role definitions with department, reporting line, grade and responsibilities (RACI).',
    schema('RR', 'Role', null, [st('Draft', 'slate'), st('Under review', 'violet'), st('Approved', 'emerald', true), st('Retired', 'slate', true)], [
      text('department', 'Department', { col: true }), text('reports_to', 'Reports to'), text('grade', 'Grade'), num('headcount', 'Headcount', { col: true }),
      area('responsibilities', 'Responsibilities'), area('raci', 'RACI notes'),
    ])),
  C('workflow-design', 'Workflow Design', 'Route', 'As-is and to-be workflows per department, with steps, tools and issues.',
    schema('WF', 'Workflow', 'Target date', [st('As-is mapping', 'slate'), st('Designing', 'blue'), st('Testing', 'violet'), st('Live', 'emerald', true), st('Dropped', 'red', true)], [
      text('department', 'Department', { col: true }), num('steps', 'Steps', { col: true }), text('tools', 'Tools / systems'), text('client_owner', 'Owner at client'),
      area('current_issues', 'Current issues'), area('new_design', 'New design'),
    ])),
  C('resource-planning', 'Resource Planning', 'Users', 'Headcount and skills plans: current vs required, budget and hiring plan.',
    schema('RS', 'Resource plan', 'Plan date', [st('Draft', 'slate'), st('Approved', 'violet'), st('In effect', 'blue'), st('Closed', 'emerald', true)], [
      text('period', 'Period', { col: true }), num('current_headcount', 'Current headcount'), num('required_headcount', 'Required headcount', { col: true }),
      money('budget', 'Budget'), area('skills_gap', 'Skills gap'), area('hiring_plan', 'Hiring plan'),
    ])),
  C('organization-improvement-plans', 'Organization Improvement Plans', 'Flag', 'Improvement plans by area with actions, budget, success measures and progress.',
    schema('IP', 'Improvement plan', 'Target date', PLAN, [
      pick('area', 'Area', ['Structure', 'Culture', 'Process', 'Capability', 'Governance'], { col: true }), pct('progress', 'Progress (%)', { col: true }),
      text('client_owner', 'Owner at client'), money('budget', 'Budget'), area('actions', 'Actions'), area('success_measures', 'Success measures'),
    ])),

  // Business Consultant – Quality Management
  C('quality-audits', 'Quality Audits', 'ClipboardCheck', 'Internal, supplier and certification-readiness audits with non-conformities found.',
    schema('QA', 'Audit', 'Audit date', [st('Planned', 'slate'), st('In progress', 'blue'), st('Report issued', 'violet'), st('Closed', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('audit_type', 'Audit type', ['Internal', 'Supplier', 'Certification readiness', 'Surveillance', 'Process'], { col: true, req: true }),
      pick('standard', 'Standard', ISO, { col: true }), text('auditor', 'Auditor'), num('major_ncs', 'Major NCs'), num('minor_ncs', 'Minor NCs'), area('observations', 'Observations'),
    ])),
  C('quality-management-systems', 'Quality Management Systems', 'Layers', 'QMS implementation projects from gap analysis to certification.',
    schema('QS', 'QMS project', 'Certification target', [st('Gap analysis', 'slate'), st('Documentation', 'sky'), st('Implementation', 'blue'), st('Internal audit', 'violet'), st('Certification audit', 'amber'), st('Certified', 'emerald', true), st('On hold', 'slate')], [
      pick('standard', 'Standard', ISO, { col: true, req: true }), pct('progress', 'Progress (%)', { col: true }), text('certification_body', 'Certification body'),
      num('sites', 'Sites in scope'), area('scope', 'Scope'),
    ])),
  C('sop-management', 'SOP Management', 'BookOpen', 'Standard operating procedures: code, department, version, approval and review dates.',
    schema('SOP', 'SOP title', 'Review date', POLICY, [
      text('sop_code', 'SOP code', { col: true, req: true }), text('department', 'Department', { col: true }), text('version', 'Version'), text('approver', 'Approver'),
      area('purpose', 'Purpose'), area('procedure', 'Procedure'),
    ])),
  C('compliance-tracking', 'Compliance Tracking', 'ShieldCheck', 'Regulatory and standard requirements, evidence, owner, risk and compliance status.',
    schema('CO', 'Requirement', 'Due date', [st('Not started', 'slate'), st('In progress', 'blue'), st('Non-compliant', 'red'), st('Compliant', 'emerald', true), st('Not applicable', 'slate', true)], [
      text('regulation', 'Regulation / standard', { col: true, req: true }), text('reference', 'Clause / article'), pick('risk', 'Risk', LMH, { col: true }),
      text('client_owner', 'Owner at client'), date('last_checked', 'Last checked'), area('evidence', 'Evidence'),
    ])),
  C('non-conformances', 'Non-Conformance Management', 'TriangleAlert', 'Non-conformities by severity and source, with root cause and closure.',
    schema('NC', 'Non-conformance', 'Close by', [st('Open', 'red'), st('Root cause analysis', 'amber'), st('Action planned', 'blue'), st('Verified', 'violet', true), st('Closed', 'emerald', true)], [
      pick('severity', 'Severity', ['Major', 'Minor', 'Observation'], { col: true, req: true }),
      pick('source', 'Source', ['Internal audit', 'External audit', 'Customer complaint', 'Process monitoring', 'Supplier'], { col: true }),
      text('clause', 'Clause'), date('raised_on', 'Raised on'), area('description', 'Description'), area('root_cause', 'Root cause'),
    ])),
  C('corrective-actions', 'Corrective Actions', 'Wrench', 'Corrective and preventive actions (CAPA) with owner, verification and cost.',
    schema('CAPA', 'Action', 'Due date', [st('Open', 'slate'), st('In progress', 'blue'), st('Awaiting verification', 'violet'), st('Not effective', 'red'), st('Effective', 'emerald', true)], [
      text('nc_reference', 'NC reference', { col: true }), pick('action_type', 'Type', ['Corrective', 'Preventive', 'Correction'], { col: true }),
      text('responsible', 'Responsible'), money('cost', 'Cost'), area('action', 'Action'), area('verification', 'Verification'),
    ])),
  C('quality-documentation', 'Quality Documentation', 'FileStack', 'Controlled quality documents: manuals, procedures, work instructions, forms and records.',
    schema('QD', 'Document', 'Review date', [st('Draft', 'slate'), st('Approved', 'violet'), st('Controlled', 'emerald'), st('Obsolete', 'slate', true)], [
      text('doc_code', 'Document code', { col: true, req: true }),
      pick('doc_type', 'Type', ['Manual', 'Procedure', 'Work instruction', 'Form', 'Record', 'Policy'], { col: true }), text('version', 'Version'),
      text('client_owner', 'Owner at client'), area('change_summary', 'Change summary'),
    ])),
  reportOp('audit-reports', 'Audit Reports', 'AR', [pick('conclusion', 'Conclusion', ['Recommend certification', 'Minor findings', 'Major findings'], { col: true })]),

  // Business Consultant – Small Business
  C('business-registrations', 'Business Registration Tracking', 'Stamp', 'Incorporations, tax and trade registrations: application, authority, status and expiry.',
    schema('REG', 'Registration', 'Expected by', [st('Documents pending', 'slate'), st('Filed', 'sky'), st('Under processing', 'blue'), st('Approved', 'emerald', true), st('Rejected', 'red', true)], [
      pick('registration_type', 'Type', ['Company incorporation', 'LLP', 'Partnership', 'Sole proprietorship', 'GST / VAT', 'Trade licence', 'Shop & establishment', 'MSME / Udyam', 'Import-export code', 'Trademark', 'Other'], { col: true, req: true }),
      text('authority', 'Authority'), text('application_no', 'Application no.', { col: true }), date('filed_on', 'Filed on'), money('fees', 'Fees'),
      text('registration_no', 'Registration no.'), date('expiry', 'Expiry'),
    ])),
  C('business-planning', 'Business Planning', 'FileText', 'Business plans for loans, investors or internal use: funding need, market and financials.',
    schema('BP', 'Business plan', 'Delivery date', [st('Discovery', 'slate'), st('Drafting', 'blue'), st('Client review', 'violet'), st('Final', 'emerald', true), st('On hold', 'amber')], [
      pick('purpose', 'Purpose', ['Bank loan', 'Investors', 'Internal', 'Grant', 'Other'], { col: true }), money('funding_required', 'Funding required', { col: true }),
      pick('horizon', 'Horizon', ['1 year', '3 years', '5 years']), area('market', 'Market'), area('financial_summary', 'Financial summary'),
    ])),
  C('startup-advisory', 'Startup Advisory', 'Rocket', 'Advice to founders by stage: funding status, advice given and next steps.',
    schema('SA', 'Topic', 'Next milestone', [st('Idea', 'slate'), st('Validation', 'sky'), st('MVP', 'blue'), st('Launch', 'violet'), st('Scaling', 'amber'), st('Closed', 'emerald', true)], [
      text('founder', 'Founder', { col: true }), pick('stage', 'Stage', ['Idea', 'Pre-revenue', 'Early revenue', 'Growth'], { col: true }),
      pick('funding', 'Funding', ['Bootstrapped', 'Friends & family', 'Angel', 'Seed', 'Series A+']), area('advice', 'Advice given'), area('next_steps', 'Next steps'),
    ])),
  C('financial-planning', 'Financial Planning', 'PiggyBank', 'Revenue and cost projections, break-even and funding gaps.',
    schema('FP', 'Plan', 'Plan date', PLAN, [
      text('period', 'Period', { col: true, req: true }), money('projected_revenue', 'Projected revenue', { col: true }), money('projected_expenses', 'Projected expenses'),
      text('break_even', 'Break-even month'), money('funding_gap', 'Funding gap'), area('assumptions', 'Assumptions'),
    ])),
  C('business-growth-plans', 'Business Growth Plans', 'TrendingUp', 'Growth routes for small businesses with targets, budget, actions and progress.',
    schema('BG', 'Growth plan', 'Target date', PLAN, [
      pick('route', 'Growth route', ['New customers', 'New products', 'New markets', 'Pricing', 'Partnerships', 'Acquisition'], { col: true }),
      money('revenue_target', 'Revenue target', { col: true }), money('budget', 'Budget'), pct('progress', 'Progress (%)'), area('actions', 'Actions'),
    ])),
  C('marketing-advisory', 'Marketing Advisory', 'Megaphone', 'Marketing advice by channel: budget, audience, recommendations and results.',
    schema('MK', 'Advisory topic', 'Next review', WORK, [
      pick('channel', 'Channel', ['Social media', 'Search', 'Website', 'Email', 'Events', 'Partnerships', 'Print', 'Other'], { col: true }),
      money('monthly_budget', 'Monthly budget', { col: true }), text('audience', 'Target audience'), area('recommendations', 'Recommendations'), area('results', 'Results'),
    ])),
  C('small-business-assessments', 'Small Business Assessments', 'ClipboardList', 'Quick health checks of small businesses: size, turnover, score, issues and quick wins.',
    schema('SB', 'Assessment', 'Due date', WORK, [
      text('business_type', 'Business type', { col: true }), num('employees', 'Employees'), money('turnover', 'Annual turnover', { col: true }),
      pct('health_score', 'Health score (%)', { col: true }), area('key_issues', 'Key issues'), area('quick_wins', 'Quick wins'),
    ])),

  // Business Consultant – Turnaround
  C('business-health-assessments', 'Business Health Assessments', 'HeartPulse', 'Early-warning reviews: health rating, months of cash, revenue trend and risks.',
    schema('BH', 'Assessment', 'Due date', WORK, [
      pick('health_rating', 'Health', ['Stable', 'Early warning', 'Distressed', 'Critical'], { col: true, req: true }), num('cash_months', 'Months of cash', { col: true }),
      pick('revenue_trend', 'Revenue trend', ['Growing', 'Flat', 'Declining', 'Declining sharply']), area('key_risks', 'Key risks'), area('immediate_actions', 'Immediate actions'),
    ])),
  C('financial-distress-analysis', 'Financial Distress Analysis', 'TrendingDown', 'Distress indicators: Z-score, liquidity, leverage, cash burn and overdue payables.',
    schema('FD', 'Analysis', 'Due date', WORK, [
      num('z_score', 'Altman Z-score', { col: true }), num('current_ratio', 'Current ratio'), num('debt_to_equity', 'Debt to equity'),
      money('cash_burn', 'Monthly cash burn', { col: true }), money('overdue_payables', 'Overdue payables'), area('causes', 'Causes of distress'),
    ])),
  C('turnaround-plans', 'Turnaround Plans', 'LifeBuoy', 'Turnaround plans by phase with EBITDA and cash targets, measures and milestones.',
    schema('TP', 'Plan', 'Target date', [st('Draft', 'slate'), st('Board approval', 'violet'), st('Lender approval', 'amber'), st('In execution', 'blue'), st('Completed', 'emerald', true), st('Failed', 'red', true)], [
      pick('phase', 'Phase', ['Stabilise', 'Restructure', 'Recover', 'Grow'], { col: true }), money('target_ebitda', 'Target EBITDA', { col: true }), money('cash_target', 'Cash target'),
      area('measures', 'Key measures'), area('milestones', 'Milestones'),
    ])),
  C('debt-management', 'Debt Management', 'Landmark', 'Every lender and creditor: outstanding, overdue, rate and the restructuring proposal.',
    schema('DT', 'Lender / creditor', 'Next deadline', [st('Current', 'emerald'), st('Overdue', 'red'), st('In negotiation', 'amber'), st('Restructured', 'violet'), st('Settled', 'emerald', true), st('Written off', 'slate', true)], [
      text('lender', 'Lender', { col: true, req: true }),
      pick('debt_type', 'Type', ['Term loan', 'Working capital', 'Overdraft', 'Supplier credit', 'Tax', 'Lease', 'Other'], { col: true }),
      money('outstanding', 'Outstanding', { col: true }), pct('interest_rate', 'Interest rate (%)'), money('overdue_amount', 'Overdue'), area('proposal', 'Proposal'),
    ])),
  C('cost-reduction', 'Cost Reduction', 'Scissors', 'Cost initiatives by area: current cost, target and realised savings.',
    schema('CX', 'Cost initiative', 'Target date', [st('Identified', 'slate'), st('Approved', 'violet'), st('Implementing', 'blue'), st('Realised', 'emerald', true), st('Rejected', 'red', true)], [
      pick('cost_area', 'Cost area', ['Payroll', 'Rent', 'Procurement', 'Energy', 'Logistics', 'Overheads', 'IT', 'Other'], { col: true }),
      money('current_cost', 'Current annual cost'), money('target_saving', 'Target saving', { col: true }), money('realised_saving', 'Realised saving', { col: true }),
      area('actions', 'Actions'),
    ])),
  C('restructuring-projects', 'Restructuring Projects', 'Shuffle', 'Operational, financial and legal restructuring with budget, people affected and plan.',
    schema('RX', 'Project', 'Completion', [st('Planning', 'slate'), st('Approved', 'violet'), st('In progress', 'blue'), st('Completed', 'emerald', true), st('Halted', 'red', true)], [
      pick('restructuring_type', 'Type', ['Operational', 'Financial', 'Legal entity', 'Workforce', 'Divestment'], { col: true }), money('budget', 'Budget', { col: true }),
      num('people_affected', 'People affected'), text('stakeholders', 'Stakeholders'), area('plan', 'Plan'),
    ])),
  C('recovery-tracking', 'Recovery Tracking', 'Activity', 'Checkpoints of revenue, EBITDA and cash against the turnaround plan.',
    schema('RT', 'Checkpoint', 'Checkpoint date', [st('On track', 'emerald'), st('At risk', 'amber'), st('Off track', 'red'), st('Recovered', 'emerald', true)], [
      text('period', 'Period', { col: true, req: true }), money('revenue', 'Revenue'), money('ebitda', 'EBITDA', { col: true }), money('cash', 'Cash'), area('commentary', 'Commentary'),
    ])),
  reportOp('turnaround-reports', 'Turnaround Reports', 'TR'),

  // Diversity, Equity and Inclusion
  C('dei-assessments', 'DEI Assessments', 'Scale', 'Baselines, culture surveys, pay equity and hiring-funnel reviews with an inclusion index.',
    schema('DA', 'Assessment', 'Due date', WORK, [
      pick('assessment_type', 'Type', ['Baseline', 'Culture survey', 'Pay equity', 'Hiring funnel', 'Leadership'], { col: true, req: true }),
      num('employees_covered', 'Employees covered'), pct('inclusion_index', 'Inclusion index (%)', { col: true }), area('findings', 'Findings'), area('priorities', 'Priorities'),
    ])),
  C('inclusion-strategies', 'Inclusion Strategies', 'Heart', 'Inclusion strategies by focus area: sponsor, budget, objectives and initiatives.',
    schema('IS', 'Strategy', 'Target date', PLAN, [
      pick('focus', 'Focus', ['Gender', 'Disability', 'Ethnicity', 'LGBTQ+', 'Age', 'Neurodiversity', 'Socio-economic'], { col: true }), text('sponsor', 'Sponsor', { col: true }),
      money('budget', 'Budget'), area('objectives', 'Objectives'), area('initiatives', 'Initiatives'),
    ])),
  C('workplace-audits', 'Workplace Audits', 'Building', 'Audits of policies, recruitment, promotion, pay, accessibility and facilities.',
    schema('WA', 'Audit', 'Audit date', WORK, [
      pick('area', 'Area', ['Policies', 'Recruitment', 'Promotion', 'Pay', 'Accessibility', 'Facilities'], { col: true }), num('sites', 'Sites'),
      num('issues_found', 'Issues found', { col: true }), area('findings', 'Findings'), area('recommendations', 'Recommendations'),
    ])),
  C('policy-management', 'Policy Management', 'ScrollText', 'Workplace policies: type, version, owner and approval status.',
    schema('PO', 'Policy', 'Review date', POLICY, [
      pick('policy_type', 'Type', ['Equal opportunity', 'Anti-harassment', 'Parental leave', 'Flexible work', 'Accessibility', 'Code of conduct', 'Other'], { col: true }),
      text('version', 'Version'), text('client_owner', 'Owner at client'), area('summary', 'Summary'),
    ])),
  C('training-programs', 'Training Programs', 'GraduationCap', 'DEI training: topic, format, participants, facilitator and feedback.',
    schema('TRN', 'Programme', 'Date', [st('Planned', 'slate'), st('Scheduled', 'sky'), st('Delivered', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('topic', 'Topic', ['Unconscious bias', 'Inclusive leadership', 'Allyship', 'Anti-harassment', 'Accessibility'], { col: true }),
      pick('format', 'Format', ['In person', 'Virtual', 'E-learning']), num('participants', 'Participants', { col: true }), text('facilitator', 'Facilitator'),
      num('feedback_score', 'Feedback score (1-5)'), area('notes', 'Notes'),
    ])),
  C('employee-engagement', 'Employee Engagement', 'Smile', 'Surveys, focus groups, ERGs and mentoring: participation, score, themes and actions.',
    schema('EE', 'Initiative', 'Date', [st('Planned', 'slate'), st('Running', 'blue'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('initiative_type', 'Type', ['Survey', 'Focus group', 'Employee resource group', 'Mentoring', 'Event'], { col: true }),
      num('participants', 'Participants', { col: true }), pct('engagement_score', 'Engagement score (%)'), area('themes', 'Themes'), area('actions', 'Actions'),
    ])),
  C('diversity-metrics', 'Diversity Metrics', 'PieChart', 'Diversity measures by period against baseline and target.',
    schema('DX', 'Metric', 'Reporting date', [st('Tracking', 'blue'), st('Below target', 'amber'), st('Target met', 'emerald', true)], [
      text('period', 'Period', { col: true, req: true }), pct('baseline', 'Baseline (%)'), pct('current', 'Current (%)', { col: true }), pct('target', 'Target (%)', { col: true }),
      area('commentary', 'Commentary'),
    ])),
  reportOp('dei-reports', 'DEI Reports', 'DR'),

  // Energy Consulting
  C('energy-audits', 'Energy Audits', 'Zap', 'Site energy audits by level: consumption, cost and savings potential.',
    schema('EA', 'Audit', 'Audit date', WORK, [
      pick('audit_level', 'Level', ['Walk-through', 'Level 1', 'Level 2', 'Level 3 / investment grade'], { col: true }), text('site', 'Site', { col: true, req: true }),
      num('floor_area', 'Floor area (sq m)'), num('annual_kwh', 'Annual energy (kWh)'), money('annual_cost', 'Annual energy cost'),
      pct('savings_potential', 'Savings potential (%)', { col: true }), area('findings', 'Findings'),
    ])),
  C('energy-assessments', 'Energy Assessments', 'Gauge', 'Building, process, fleet, renewables and carbon assessments.',
    schema('ES', 'Assessment', 'Due date', WORK, [
      pick('assessment_type', 'Type', ['Building', 'Process', 'Fleet', 'Renewable feasibility', 'Carbon footprint'], { col: true }), text('site', 'Site', { col: true }),
      num('baseline_kwh', 'Baseline (kWh / yr)'), num('carbon', 'Carbon (t CO2e)'), area('recommendations', 'Recommendations'),
    ])),
  C('utility-consumption', 'Utility Consumption', 'Plug', 'Utility bills and meter readings per site: consumption, unit and cost.',
    schema('UC', 'Bill / reading', 'Bill date', [st('Recorded', 'slate'), st('Disputed', 'amber'), st('Verified', 'emerald', true)], [
      pick('utility', 'Utility', ['Electricity', 'Gas', 'Water', 'Diesel', 'LPG', 'Steam'], { col: true, req: true }), text('site', 'Site'), text('period', 'Period', { col: true }),
      num('consumption', 'Consumption', { col: true, req: true }), pick('unit', 'Unit', ['kWh', 'm³', 'litres', 'kg', 'therms']), money('cost', 'Cost', { col: true }), text('meter_no', 'Meter no.'),
    ])),
  C('energy-usage-tracking', 'Energy Usage Tracking', 'Activity', 'Actual vs target energy use per site and period.',
    schema('EU', 'Tracking period', 'Period end', [st('Open', 'slate'), st('Above target', 'red'), st('Within target', 'emerald', true)], [
      text('site', 'Site', { col: true, req: true }), text('period', 'Period', { col: true }), num('target_kwh', 'Target (kWh)'), num('actual_kwh', 'Actual (kWh)', { col: true }),
      pct('variance', 'Variance (%)'), area('notes', 'Notes'),
    ])),
  C('efficiency-projects', 'Energy Efficiency Projects', 'Lightbulb', 'Efficiency measures from feasibility to commissioning: capex, savings and payback.',
    schema('EP', 'Project', 'Completion', [st('Identified', 'slate'), st('Feasibility', 'sky'), st('Approved', 'violet'), st('Installing', 'blue'), st('Commissioned', 'emerald', true), st('Rejected', 'red', true)], [
      pick('measure', 'Measure', ['LED lighting', 'HVAC upgrade', 'Solar PV', 'Motors / VFD', 'Insulation', 'Controls / BMS', 'Heat recovery', 'Other'], { col: true }),
      money('capex', 'Capex', { col: true }), money('annual_saving', 'Annual saving', { col: true }), num('payback_years', 'Payback (years)'),
      num('kwh_saved', 'kWh saved / yr'), num('co2_saved', 'CO2 saved (t / yr)'),
    ])),
  C('sustainability-plans', 'Sustainability Plans', 'Leaf', 'Net-zero and sustainability plans: framework, baseline, target and scope.',
    schema('SP', 'Plan', 'Target date', PLAN, [
      pick('framework', 'Framework', ['Net zero', 'SBTi', 'ISO 50001', 'ESG reporting', 'Internal'], { col: true }), num('baseline_year', 'Baseline year'),
      pct('reduction_target', 'Reduction target (%)', { col: true }), pick('scope', 'Emission scope', ['Scope 1', 'Scope 1+2', 'Scope 1+2+3']), area('initiatives', 'Initiatives'),
    ])),
  C('cost-savings-analysis', 'Cost Savings Analysis', 'Coins', 'Current vs projected energy cost, savings, investment and payback.',
    schema('CS', 'Analysis', 'Due date', WORK, [
      text('site', 'Site', { col: true }), money('current_cost', 'Current annual cost'), money('projected_cost', 'Projected annual cost'),
      money('annual_saving', 'Annual saving', { col: true }), money('investment', 'Investment'), num('payback_years', 'Payback (years)'), area('assumptions', 'Assumptions'),
    ])),
  reportOp('energy-reports', 'Energy Reports', 'ER'),

  // Privacy Expert / Data Protection Officer
  C('privacy-assessments', 'Privacy Assessments', 'ShieldCheck', 'Privacy maturity assessments against GDPR, DPDP and other frameworks.',
    schema('PA', 'Assessment', 'Due date', WORK, [
      pick('framework', 'Framework', ['GDPR', 'DPDP Act (India)', 'CCPA', 'ISO 27701', 'Other'], { col: true, req: true }), text('scope', 'Scope'),
      pct('maturity_score', 'Maturity score (%)', { col: true }), num('gaps_found', 'Gaps found'), area('findings', 'Findings'), area('roadmap', 'Roadmap'),
    ])),
  C('processing-records', 'Data Processing Records', 'Database', 'Records of processing activities (ROPA): purpose, lawful basis, data, recipients and retention.',
    schema('ROPA', 'Processing activity', 'Review date', [st('Draft', 'slate'), st('Active', 'emerald'), st('Under review', 'violet'), st('Retired', 'slate', true)], [
      text('purpose', 'Purpose', { col: true, req: true }),
      pick('lawful_basis', 'Lawful basis', ['Consent', 'Contract', 'Legal obligation', 'Vital interests', 'Public task', 'Legitimate interests'], { col: true, req: true }),
      text('data_categories', 'Personal data'), text('data_subjects', 'Data subjects'), text('recipients', 'Recipients'), text('retention', 'Retention'),
      bool('cross_border', 'Transferred abroad'),
    ])),
  C('data-inventory', 'Data Inventory', 'Archive', 'Systems and data assets: owner, classification, personal data and where they are stored.',
    schema('DI', 'System / data asset', 'Review date', [st('Identified', 'slate'), st('Classified', 'blue'), st('Reviewed', 'emerald', true), st('Decommissioned', 'slate', true)], [
      text('system', 'System', { col: true }), text('client_owner', 'Owner at client'),
      pick('classification', 'Classification', ['Public', 'Internal', 'Confidential', 'Restricted / special category'], { col: true }), bool('personal_data', 'Holds personal data'),
      pick('location', 'Location', ['On-premise', 'Cloud (in country)', 'Cloud (abroad)', 'Third party']), num('records_estimate', 'Records (approx.)'),
    ])),
  C('privacy-policies', 'Privacy Policies', 'FileLock', 'Privacy notices, cookie, retention, security and breach policies with versions.',
    schema('PP', 'Policy', 'Review date', [st('Draft', 'slate'), st('Legal review', 'violet'), st('Approved', 'sky'), st('Published', 'emerald'), st('Retired', 'slate', true)], [
      pick('policy_type', 'Type', ['Privacy notice', 'Cookie policy', 'Retention policy', 'Information security', 'Breach response', 'Data sharing', 'Other'], { col: true }),
      text('version', 'Version', { col: true }), url('published_url', 'Published at'), area('summary', 'Summary'),
    ])),
  C('consent-management', 'Consent Management', 'BadgeCheck', 'Consent purposes by channel: mechanism, opt-in rate and records collected.',
    schema('CN', 'Consent purpose', 'Review date', [st('Designing', 'slate'), st('Live', 'emerald'), st('Under review', 'violet'), st('Withdrawn', 'slate', true)], [
      text('purpose', 'Purpose', { col: true, req: true }), pick('channel', 'Channel', ['Website', 'App', 'Paper form', 'Email', 'Call centre'], { col: true }),
      pct('opt_in_rate', 'Opt-in rate (%)'), num('records_collected', 'Consents recorded'), text('mechanism', 'Mechanism'), area('notes', 'Notes'),
    ])),
  C('data-subject-requests', 'Data Subject Requests', 'Inbox', 'Access, erasure, correction and other requests with statutory deadlines.',
    schema('DSR', 'Request', 'Statutory deadline', [st('Received', 'slate'), st('Identity verified', 'sky'), st('In progress', 'blue'), st('Responded', 'emerald', true), st('Rejected', 'red', true)], [
      pick('request_type', 'Type', ['Access', 'Rectification', 'Erasure', 'Portability', 'Objection', 'Restriction', 'Withdraw consent'], { col: true, req: true }),
      text('requester', 'Requester', { col: true, req: true }), date('received_on', 'Received on'), pick('channel', 'Channel', ['Email', 'Web form', 'Letter', 'Phone']),
      area('response', 'Response summary'),
    ])),
  C('privacy-impact-assessments', 'Privacy Impact Assessments', 'Eye', 'DPIAs for new projects: risk level, risks, mitigations and DPO opinion.',
    schema('DPIA', 'Assessment', 'Due date', [st('Screening', 'slate'), st('In progress', 'blue'), st('DPO review', 'violet'), st('Approved', 'emerald', true), st('Rejected', 'red', true)], [
      text('project', 'Project', { col: true, req: true }), bool('high_risk', 'High risk processing'), pick('residual_risk', 'Residual risk', LMH, { col: true }),
      area('risks', 'Risks'), area('mitigations', 'Mitigations'), area('dpo_opinion', 'DPO opinion'),
    ])),
  C('data-breaches', 'Data Breach Management', 'Siren', 'Personal data breaches: severity, records affected, notification and remediation.',
    schema('BR', 'Incident', 'Notify authority by', [st('Reported', 'red'), st('Contained', 'amber'), st('Investigating', 'blue'), st('Notified', 'violet'), st('Closed', 'emerald', true)], [
      date('detected_on', 'Detected on', { col: true, req: true }), pick('severity', 'Severity', ['Low', 'Medium', 'High', 'Critical'], { col: true, req: true }),
      num('records_affected', 'Records affected', { col: true }), text('data_types', 'Data involved'), bool('notifiable', 'Notifiable to authority'),
      date('notified_on', 'Authority notified on'), area('root_cause', 'Root cause'), area('remediation', 'Remediation'),
    ])),
  reportOp('privacy-audit-reports', 'Privacy Audit Reports', 'PAR'),

  // Professional Organizer
  C('client-assessments', 'Client Assessments', 'ClipboardPen', 'First visits: space, rooms, clutter level, goals, challenges and estimated hours.',
    schema('CL', 'Assessment', 'Visit date', WORK, [
      pick('space_type', 'Space', ['Home', 'Office', 'Garage', 'Storage unit', 'Move / downsizing', 'Other'], { col: true }), num('rooms', 'Rooms'),
      pick('clutter_level', 'Clutter level', ['Light', 'Moderate', 'Heavy', 'Severe'], { col: true }), num('estimated_hours', 'Estimated hours'),
      area('goals', 'Goals'), area('challenges', 'Challenges'),
    ])),
  C('organization-projects', 'Organization Projects', 'Sofa', 'Organizing jobs: type, address, price, hours and team.',
    schema('OP', 'Project', 'Completion', [st('Booked', 'slate'), st('In progress', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      pick('project_type', 'Type', ['Home organizing', 'Office organizing', 'Move management', 'Downsizing', 'Estate clear-out'], { col: true }),
      text('address', 'Address'), money('quoted_price', 'Quoted price', { col: true }), num('hours_estimated', 'Hours estimated'), text('team', 'Team'), area('notes', 'Notes'),
    ])),
  C('space-planning', 'Space Planning', 'Ruler', 'Room-by-room space plans: area, layout, storage solutions and budget.',
    schema('SPL', 'Space plan', 'Delivery date', [st('Measuring', 'slate'), st('Designing', 'blue'), st('Client review', 'violet'), st('Approved', 'emerald', true)], [
      text('room', 'Room', { col: true, req: true }), num('area_sqft', 'Area (sq ft)', { col: true }), money('budget', 'Budget'),
      area('layout', 'Layout notes'), area('storage', 'Storage solutions'),
    ])),
  C('item-inventory', 'Inventory & Item Tracking', 'Package', 'Items by room and category with quantity, value and the keep / donate / sell decision.',
    schema('IT', 'Item', null, [st('Logged', 'slate'), st('Keep', 'emerald', true), st('Donate', 'sky', true), st('Sell', 'violet', true), st('Discard', 'red', true), st('Store', 'amber', true)], [
      text('room', 'Room', { col: true }),
      pick('category', 'Category', ['Clothing', 'Books', 'Kitchen', 'Furniture', 'Electronics', 'Documents', 'Sentimental', 'Other'], { col: true }),
      num('quantity', 'Quantity', { col: true }), money('estimated_value', 'Estimated value'), text('storage_location', 'Stored at'),
    ])),
  C('decluttering-plans', 'Decluttering Plans', 'Sparkles', 'Decluttering plans by area: sessions, bags removed and donation partner.',
    schema('DC', 'Plan', 'Target date', PLAN, [
      text('area', 'Area', { col: true, req: true }), num('sessions_planned', 'Sessions planned'), num('bags_removed', 'Bags removed', { col: true }),
      text('donation_partner', 'Donation partner'), area('plan', 'Plan'),
    ])),
  C('task-scheduling', 'Task Scheduling', 'CalendarCheck', 'Scheduled work sessions: time, duration, location, crew and instructions.',
    schema('TS', 'Task', 'Scheduled date', [st('Scheduled', 'slate'), st('In progress', 'blue'), st('Rescheduled', 'amber'), st('Done', 'emerald', true), st('Cancelled', 'red', true)], [
      text('start_time', 'Start time', { col: true }), num('duration_hours', 'Duration (hours)', { col: true }), text('location', 'Location'), text('crew', 'Crew'),
      area('instructions', 'Instructions'),
    ])),
  C('project-progress', 'Project Progress', 'Timer', 'Progress updates per project: percent complete, hours spent, work done and next steps.',
    schema('PG', 'Progress update', 'Update date', [st('On track', 'emerald'), st('Behind', 'amber'), st('Completed', 'emerald', true)], [
      text('project', 'Project', { col: true, req: true }), pct('progress', 'Progress (%)', { col: true }), num('hours_spent', 'Hours spent'),
      area('work_done', 'Work done'), area('next_steps', 'Next steps'),
    ])),
  C('before-after-records', 'Before & After Records', 'Images', 'Before and after notes per space, with photos attached and the client’s consent to share.',
    schema('BAR', 'Space', 'Shoot date', [st('Before captured', 'slate'), st('After captured', 'blue'), st('Shared with client', 'emerald', true)], [
      text('room', 'Room', { col: true, req: true }), bool('consent_to_share', 'Client consents to sharing', { col: true }),
      area('before_notes', 'Before'), area('after_notes', 'After'),
    ])),
  C('client-deliveries', 'Client Deliveries', 'Truck', 'Deliveries to clients, donation centres, storage and recycling.',
    schema('CD', 'Delivery', 'Delivery date', [st('Scheduled', 'slate'), st('Out for delivery', 'blue'), st('Failed', 'red'), st('Delivered', 'emerald', true)], [
      text('items', 'Items', { col: true, req: true }),
      pick('destination', 'Destination', ['Client home', 'Donation centre', 'Storage', 'Recycling', 'Sale / consignment'], { col: true }),
      text('address', 'Address'), text('vehicle', 'Vehicle'), text('received_by', 'Received by'),
    ])),

  // Tendering
  C('tender-opportunities', 'Tender Opportunities', 'Target', 'Tenders worth bidding for: issuer, value, category and go / no-go decision.',
    schema('TO', 'Tender', 'Submission deadline', [st('Identified', 'slate'), st('Reviewing', 'sky'), st('Go', 'blue'), st('No-go', 'red', true), st('Submitted', 'emerald', true)], [
      text('issuer', 'Issuer', { col: true, req: true }), text('reference_no', 'Reference no.', { col: true }), money('estimated_value', 'Estimated value', { col: true }),
      pick('category', 'Category', ['Works', 'Goods', 'Services', 'Consulting', 'IT'], { col: true }), url('portal', 'Portal link'), area('eligibility', 'Eligibility notes'),
    ], 'optional')),
  C('tender-database', 'Tender Database', 'Database', 'A searchable register of published tenders by sector, region and value.',
    schema('TD', 'Tender', 'Closing date', [st('Open', 'blue'), st('Closed', 'slate', true), st('Awarded', 'emerald', true), st('Cancelled', 'red', true)], [
      text('issuer', 'Issuer', { col: true, req: true }), text('reference_no', 'Reference no.', { col: true }), text('sector', 'Sector'), text('region', 'Region'),
      money('value', 'Value', { col: true }), date('published_on', 'Published on'), url('source', 'Source'),
    ], 'none')),
  C('bid-management', 'Bid Management', 'Gavel', 'Bids from preparation to result: value, margin, bid manager and EMD.',
    schema('BD', 'Bid', 'Bid deadline', [st('Preparing', 'slate'), st('Internal review', 'violet'), st('Approved', 'sky'), st('Submitted', 'blue'), st('Won', 'emerald', true), st('Lost', 'red', true)], [
      text('tender_reference', 'Tender', { col: true, req: true }), money('bid_value', 'Bid value', { col: true }), pct('margin', 'Margin (%)'), text('bid_manager', 'Bid manager'),
      money('emd_amount', 'EMD / bid security'), bool('emd_paid', 'EMD paid'), area('strategy', 'Win strategy'),
    ], 'optional')),
  C('proposal-management', 'Proposal Management', 'FilePen', 'Proposal writing per tender: sections, page limits, writers and win themes.',
    schema('PRP', 'Proposal', 'Due date', [st('Outline', 'slate'), st('Writing', 'blue'), st('Review', 'violet'), st('Final', 'emerald', true)], [
      text('tender_reference', 'Tender', { col: true, req: true }), num('sections', 'Sections'), num('page_limit', 'Page limit'), text('writer', 'Lead writer', { col: true }),
      area('win_themes', 'Win themes'),
    ], 'optional')),
  C('document-preparation', 'Document Preparation', 'Files', 'Every document a bid needs, who prepares it and whether it is ready.',
    schema('DP', 'Document', 'Due date', [st('To do', 'slate'), st('Drafting', 'blue'), st('Review', 'violet'), st('Ready', 'emerald', true)], [
      text('tender_reference', 'Tender', { col: true }),
      pick('document_type', 'Type', ['Technical bid', 'Financial bid', 'Company profile', 'Certificates', 'Declarations', 'Bank guarantee', 'Power of attorney', 'Other'], { col: true, req: true }),
      text('responsible', 'Responsible'), area('notes', 'Notes'),
    ], 'optional')),
  C('compliance-checklists', 'Compliance Checklist', 'ListChecks', 'Tender requirements and whether each one is met, with the evidence.',
    schema('CC', 'Requirement', 'Due date', [st('Pending', 'slate'), st('In progress', 'blue'), st('Not met', 'red'), st('Met', 'emerald', true)], [
      text('tender_reference', 'Tender', { col: true }), bool('mandatory', 'Mandatory', { col: true }), text('evidence', 'Evidence'), area('requirement', 'Requirement detail'),
    ], 'optional')),
  C('vendor-management', 'Vendor Management', 'Truck', 'Vendors and partners for bids: contacts, services, rating and registration.',
    schema('VN', 'Vendor / partner', 'Document expiry', [st('Prospective', 'slate'), st('Approved', 'emerald'), st('Suspended', 'amber'), st('Inactive', 'slate', true)], [
      text('contact_person', 'Contact person', { col: true }), phone('phone', 'Phone'), email('email', 'Email', { col: true }), text('services', 'Services'),
      pick('rating', 'Rating', ['A', 'B', 'C']), text('registration_no', 'Registration no.'),
    ], 'none')),
  C('submission-tracking', 'Submission Tracking', 'Send', 'Bid submissions: mode, acknowledgement and who submitted.',
    schema('SU', 'Submission', 'Submission date', [st('Scheduled', 'slate'), st('Submitted', 'blue'), st('Acknowledged', 'emerald', true), st('Late / rejected', 'red', true)], [
      text('tender_reference', 'Tender', { col: true, req: true }), pick('mode', 'Mode', ['E-portal', 'Physical', 'Email'], { col: true }),
      text('acknowledgement_no', 'Acknowledgement no.', { col: true }), text('submitted_by', 'Submitted by'), area('notes', 'Notes'),
    ], 'optional')),
  C('evaluation-tracking', 'Evaluation Tracking', 'Microscope', 'Technical and financial evaluation, clarifications and ranking.',
    schema('EV', 'Evaluation', 'Result expected', [st('Technical evaluation', 'slate'), st('Clarifications', 'amber'), st('Financial opening', 'blue'), st('Ranked', 'violet'), st('Closed', 'emerald', true)], [
      text('tender_reference', 'Tender', { col: true, req: true }), num('technical_score', 'Technical score', { col: true }), text('financial_rank', 'Financial rank (L1, L2…)', { col: true }),
      money('lowest_competitor', 'Lowest competing bid'), area('clarifications', 'Clarification notes'),
    ], 'optional')),
  C('contract-awards', 'Contract Awards', 'Trophy', 'Awarded contracts: value, award date, duration and performance security.',
    schema('AW', 'Award', 'Contract start', [st('Letter of award', 'sky'), st('Contract signed', 'violet'), st('Performance security', 'amber'), st('Mobilised', 'emerald', true), st('Declined', 'red', true)], [
      text('tender_reference', 'Tender', { col: true, req: true }), money('contract_value', 'Contract value', { col: true, req: true }), date('award_date', 'Award date'),
      num('duration_months', 'Duration (months)'), money('performance_security', 'Performance security'), area('notes', 'Notes'),
    ], 'optional')),
  reportOp('tender-reports', 'Tender Reports', 'TRP'),

  // Other
  C('custom-services', 'Custom Services', 'Briefcase', 'Services you deliver that fit no other list: type, fee and description.',
    schema('SV', 'Service', 'Due date', WORK, [text('service_type', 'Service type', { col: true }), money('fee', 'Fee', { col: true }), area('description', 'Description')])),
  C('custom-projects', 'Custom Projects', 'FolderKanban', 'Simple project register with budget and progress.',
    schema('CP', 'Project', 'Due date', [st('Planned', 'slate'), st('Active', 'blue'), st('On hold', 'amber'), st('Completed', 'emerald', true), st('Cancelled', 'red', true)], [
      money('budget', 'Budget', { col: true }), pct('progress', 'Progress (%)', { col: true }), area('description', 'Description'),
    ], 'optional')),
  C('custom-workflows', 'Custom Workflows', 'Workflow', 'A to-do / doing / review / done board for any workflow.',
    schema('CW', 'Item', 'Due date', [st('To do', 'slate'), st('Doing', 'blue'), st('Review', 'violet'), st('Done', 'emerald', true)], [
      text('category', 'Category', { col: true }), text('stage_owner', 'Stage owner', { col: true }), area('details', 'Details'),
    ], 'optional')),
  C('custom-documents', 'Custom Documents', 'FileText', 'A register of documents you produce, with version and summary (attach the files).',
    schema('DOC', 'Document', 'Review date', [st('Draft', 'slate'), st('Final', 'emerald', true)], [
      text('document_type', 'Document type', { col: true }), text('version', 'Version', { col: true }), area('summary', 'Summary'),
    ], 'optional')),
];

export const CATALOG: CatalogModule[] = [...COMMON, ...CONSULTING];

/** Operations every consulting sub-category starts with, around its own operations. */
const HEAD = ['dashboard', 'clients'];
const TAIL = ['leads', 'contacts', 'engagements', 'projects', 'meetings', 'calendar', 'documents', 'contracts', 'invoices', 'finance', 'team', 'reports', 'notifications'];

/** Sub-category slug → its own operations (in sidebar order) and common ones it leaves out. */
const DEFAULTS: Record<string, { ops: string[]; omit?: string[] }> = {
  'business-advisor': { ops: ['business-assessments', 'advisory-sessions', 'business-valuation', 'growth-planning', 'financial-reviews', 'strategic-recommendations'] },
  'business-broker': {
    ops: ['business-listings', 'seller-management', 'buyer-management', 'business-valuation', 'deal-pipeline', 'buyer-seller-matching', 'due-diligence', 'negotiations', 'transaction-management', 'commission-management'],
    omit: ['engagements'],
  },
  'business-consultant': {
    ops: ['consulting-engagements', 'business-assessments', 'consulting-proposals', 'strategy-development', 'recommendations', 'client-reviews', 'consulting-reports'],
    omit: ['engagements'],
  },
  'business-consultant-management': { ops: ['management-audits', 'organizational-assessments', 'leadership-consulting', 'process-improvement', 'performance-management', 'change-management', 'management-reports'] },
  'business-consultant-organization-and-process': {
    ops: ['organizational-assessments', 'organization-structure', 'department-mapping', 'roles-responsibilities', 'workflow-design', 'resource-planning', 'organization-improvement-plans'],
  },
  'business-consultant-quality-management': {
    ops: ['quality-audits', 'quality-management-systems', 'sop-management', 'compliance-tracking', 'non-conformances', 'corrective-actions', 'quality-documentation', 'audit-reports'],
  },
  'business-consultant-small-business': {
    ops: ['business-registrations', 'business-planning', 'startup-advisory', 'financial-planning', 'business-growth-plans', 'marketing-advisory', 'small-business-assessments'],
  },
  'business-consultant-turnaround': {
    ops: ['business-health-assessments', 'financial-distress-analysis', 'turnaround-plans', 'debt-management', 'cost-reduction', 'restructuring-projects', 'recovery-tracking', 'turnaround-reports'],
  },
  'diversity-equity-and-inclusion': {
    ops: ['dei-assessments', 'inclusion-strategies', 'workplace-audits', 'policy-management', 'training-programs', 'employee-engagement', 'diversity-metrics', 'dei-reports'],
  },
  'energy-consulting': {
    ops: ['energy-audits', 'energy-assessments', 'utility-consumption', 'energy-usage-tracking', 'efficiency-projects', 'sustainability-plans', 'cost-savings-analysis', 'energy-reports'],
  },
  'privacy-expert-data-protection-officer': {
    ops: ['privacy-assessments', 'processing-records', 'data-inventory', 'privacy-policies', 'consent-management', 'data-subject-requests', 'privacy-impact-assessments', 'data-breaches', 'compliance-tracking', 'privacy-audit-reports'],
  },
  'professional-organizer': {
    ops: ['client-assessments', 'organization-projects', 'space-planning', 'item-inventory', 'decluttering-plans', 'task-scheduling', 'project-progress', 'before-after-records', 'client-deliveries'],
    omit: ['engagements', 'contracts', 'contacts'],
  },
  tendering: {
    ops: ['tender-opportunities', 'tender-database', 'bid-management', 'proposal-management', 'document-preparation', 'compliance-checklists', 'vendor-management', 'submission-tracking', 'evaluation-tracking', 'contract-awards', 'tender-reports'],
    omit: ['engagements'],
  },
  other: { ops: ['custom-services', 'custom-projects', 'client-assessments', 'custom-workflows', 'custom-documents'] },
};

/** Starting operation keys of a sub-category (unknown ones get the common set). */
export function defaultOperations(subSlug: string): string[] {
  const d = DEFAULTS[subSlug] ?? { ops: [] };
  const omit = new Set(d.omit ?? []);
  return [...HEAD, ...d.ops, ...TAIL.filter((k) => !omit.has(k))];
}

/** Sub-categories whose default configuration includes an operation ("suggested for"). */
export function suggestedFor(moduleKey: string): string[] {
  return Object.entries(DEFAULTS).filter(([, d]) => d.ops.includes(moduleKey)).map(([slug]) => slug);
}
