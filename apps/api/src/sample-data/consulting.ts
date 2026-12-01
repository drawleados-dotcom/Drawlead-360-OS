/**
 * Consulting OS sample data (all 14 Consulting sub-categories). Which
 * operations a practice has comes from its sub-category's published OS
 * configuration, so the operation records are built from each operation's own
 * field schema: three per operation in different statuses (one per client for
 * Contacts), with realistic titles for the built-in operations. Plus clients,
 * projects with tasks, meetings a few weeks either side of today and
 * documents with version history.
 *
 * Callers check the business has no Consulting records or meetings yet;
 * clients and projects are only added while those lists are still empty.
 */
import { CsDocAccess, CsMeetingMode, CsMeetingStatus, Prisma } from '@prisma/client';
import { toDay, todayIn } from '../common/refs';
import { zonedDateTime } from '../common/timezone';
import { fileStorage, newStorageKey } from '../real-estate/storage';
import { subSlugOf } from '../consulting/consulting-products';
import { parseSnapshot } from '../consulting/os-runtime';
import { FieldDef, RecordSchema, StatusDef, searchTextFor, validateData } from '../consulting/os-schema';
import { GeneralCtx } from './general';
import { EB_CLIENTS, EB_DOCS, EB_MEETING_KINDS, EB_PROJECTS, EB_SAMPLE } from './event-business';

type Tx = Prisma.TransactionClient;
const DAY = 86_400_000;

interface Client { id: string; name: string; company: string | null; email: string | null; phone: string | null; address: string | null }
const short = (c: Client | null) => (c ? c.company ?? c.name : null);

// ── Clients ──────────────────────────────────────────────────────────────────
type ClientRow = [name: string, company: string | null, phone: string, email: string, address: string, industry: string, status: 'ACTIVE' | 'PROSPECT' | 'FORMER'];
const COMPANIES: ClientRow[] = [
  ['Ramesh Iyer', 'Iyer Precision Components Pvt Ltd', '+91 98400 31001', 'ramesh@iyerprecision.example', 'Ambattur Industrial Estate, Chennai', 'Manufacturing', 'ACTIVE'],
  ['Neha Kapoor', 'Kapoor Foods & Beverages', '+91 98100 31002', 'neha@kapoorfoods.example', 'Sector 63, Noida', 'Food & beverage', 'ACTIVE'],
  ['Suresh Reddy', 'Reddy Logistics Ltd', '+91 99490 31003', 'suresh@reddylogistics.example', 'Gachibowli, Hyderabad', 'Logistics', 'ACTIVE'],
  ['Anita Desai', 'Desai Healthcare Pvt Ltd', '+91 98200 31004', 'anita@desaihealth.example', 'Powai, Mumbai', 'Healthcare', 'ACTIVE'],
  ['Vikram Menon', 'BrightPath EdTech', '+91 99000 31005', 'vikram@brightpath.example', 'Koramangala, Bengaluru', 'Education technology', 'ACTIVE'],
  ['Priya Nair', 'Nair Textiles & Exports', '+91 94470 31006', 'priya@nairtextiles.example', 'Tiruppur, Tamil Nadu', 'Textiles', 'ACTIVE'],
  ['Arjun Malhotra', 'Malhotra Retail Group', '+91 98110 31007', 'arjun@malhotraretail.example', 'Connaught Place, New Delhi', 'Retail', 'PROSPECT'],
  ['Kavita Joshi', 'Joshi Hospitality LLP', '+91 98220 31008', 'kavita@joshihospitality.example', 'Koregaon Park, Pune', 'Hospitality', 'FORMER'],
];
const HOUSEHOLDS: ClientRow[] = [
  ['Divya Raghavan', null, '+91 98400 41001', 'divya@raghavan.example', 'Besant Nagar, Chennai', 'Home', 'ACTIVE'],
  ['Sanjay & Ritu Mehra', null, '+91 98200 41002', 'sanjay@mehra.example', 'Bandra West, Mumbai', 'Home', 'ACTIVE'],
  ['Aisha Siddiqui', null, '+91 99000 41003', 'aisha@siddiqui.example', 'HSR Layout, Bengaluru', 'Home office', 'ACTIVE'],
  ['Thomas Varghese', null, '+91 94470 41004', 'thomas@varghese.example', 'Panampilly Nagar, Kochi', 'Home', 'ACTIVE'],
  ['Nisha Agarwal', 'Agarwal Dental Clinic', '+91 98110 41005', 'nisha@agarwaldental.example', 'Saket, New Delhi', 'Small office', 'ACTIVE'],
  ['Gopal Krishnan', null, '+91 94430 41006', 'gopal@krishnan.example', 'RS Puram, Coimbatore', 'Home (moving)', 'PROSPECT'],
];

async function ensureClients(prisma: Tx, businessId: string, sub: string, cat: string): Promise<Client[]> {
  const select = { id: true, name: true, company: true, email: true, phone: true, address: true };
  if (cat === 'event-and-business-service') {
    // Event & Business Service: its own six demo clients (matched by email), in EB_CLIENTS order, so
    // scripted records always link to the client their title names, even when generic customers exist.
    const out: Client[] = [];
    for (const [name, company, phone, email, address, industry, status] of EB_CLIENTS) {
      out.push(
        (await prisma.customer.findFirst({ where: { businessId, email }, select }))
          ?? (await prisma.customer.create({ data: { businessId, name, company, phone, email, address, preferences: { consulting: { status, industry, demoSample: true } } }, select })),
      );
    }
    return out;
  }
  const customerWhere = cat === 'architecture-and-engineering'
    ? { businessId, company: { startsWith: '[DEMO]' } }
    : { businessId };
  if (!(await prisma.customer.count({ where: customerWhere }))) {
    const aeClients: ClientRow[] = [
      ['Ananya Rao', '[DEMO] Greenfield Homes', '+91 90000 10101', 'ananya@greenfield.example', 'Adyar, Chennai', 'Residential design', 'ACTIVE'],
      ['Rohan Mehta', '[DEMO] Skyline Workspaces', '+91 90000 10102', 'rohan@skyline.example', 'Whitefield, Bengaluru', 'Commercial design', 'ACTIVE'],
      ['Kavya Nair', '[DEMO] Green Park Estates', '+91 90000 10103', 'kavya@greenpark.example', 'RS Puram, Coimbatore', 'Landscape', 'ACTIVE'],
      ['Imran Ali', '[DEMO] SmartWorks Manufacturing', '+91 90000 10104', 'imran@smartworks.example', 'HITEC City, Hyderabad', 'Industrial automation', 'ACTIVE'],
      ['Nisha Iyer', '[DEMO] Cedarline Interiors', '+91 90000 10105', 'nisha@cedarline.example', 'T Nagar, Chennai', 'Interior architecture', 'PROSPECT'],
      ['Dev Shah', '[DEMO] Meridian Survey Partners', '+91 90000 10106', 'dev@meridiansurvey.example', 'Velachery, Chennai', 'Surveying', 'ACTIVE'],
    ];
    for (const [name, company, phone, email, address, industry, status] of cat === 'architecture-and-engineering' ? aeClients : cat === 'event-and-business-service' ? EB_CLIENTS : sub === 'professional-organizer' ? HOUSEHOLDS : COMPANIES) {
      const website = company ? `https://www.${email.split('@')[1]}` : null;
      await prisma.customer.create({
        data: { businessId, name, company, phone, email, address, preferences: { consulting: { status, industry, website, ...(cat === 'architecture-and-engineering' ? { demoSample: true } : {}) } } },
      });
    }
  }
  return prisma.customer.findMany({ where: customerWhere, orderBy: { createdAt: 'asc' }, take: 8, select });
}

// ── Projects ─────────────────────────────────────────────────────────────────
const PROJECTS: Record<string, [string, string, string]> = {
  '3d-modelling': ['Greenfield Residential Villa · 3D model', 'Skyline Office · BIM coordination', 'Smart Factory · equipment model'],
  architect: ['Greenfield Residential Villa', 'Skyline Commercial Office', 'Modern Interior Renovation'],
  'architectural-services': ['Greenfield Residential Villa · full design', 'Skyline Office · permit set', 'Modern Interior Renovation'],
  'civil-structural-engineer': ['Greenfield Villa · structural package', 'Skyline Office · frame design', 'Smart Factory · foundation design'],
  'feng-shui': ['Greenfield Villa · spatial review', 'Skyline Office · workspace review', 'Modern Interior · room planning'],
  'garden-and-landscape-architect': ['Green Park Landscape Design', 'Greenfield Villa · garden plan', 'Skyline Office · rooftop garden'],
  'industrial-automation': ['Smart Factory Automation', 'Greenfield Villa · smart controls', 'Skyline Office · building systems'],
  'interior-architecture': ['Modern Interior Renovation', 'Skyline Office · workplace fit-out', 'Greenfield Villa · interior package'],
  'landscape-services': ['Green Park Landscape Design', 'Greenfield Villa · planting works', 'Skyline Office · site landscaping'],
  'lawn-care': ['Green Park Lawn Installation', 'Greenfield Villa · lawn establishment', 'Skyline Office · grounds maintenance'],
  'quantity-surveyor': ['Greenfield Villa · cost plan', 'Skyline Office · bill of quantities', 'Green Park · landscape estimate'],
  surveyor: ['Greenfield Villa · topographic survey', 'Skyline Office · boundary survey', 'Green Park · level survey'],
  'tree-services': ['Green Park Tree Assessment', 'Greenfield Villa · arborist survey', 'Skyline Office · tree protection'],
  'vaastu-consultant': ['Greenfield Villa · Vaastu review', 'Skyline Office · layout consultation', 'Modern Interior · room review'],
  'business-advisor': ['Growth plan implementation', 'Annual business review', 'Finance function set-up'],
  'business-broker': ['Sale of packaging unit', 'Café chain buy-side search', 'IT services merger'],
  'business-consultant': ['Market entry programme', 'Cost optimisation programme', 'CRM implementation support'],
  'business-consultant-management': ['Operating model redesign', 'Leadership development year', 'KPI and dashboard roll-out'],
  'business-consultant-organization-and-process': ['Head office restructuring', 'Order-to-cash redesign', 'Shared services set-up'],
  'business-consultant-quality-management': ['ISO 9001 certification', 'Supplier quality programme', 'ISO 14001 implementation'],
  'business-consultant-small-business': ['Second outlet launch', 'Bank loan application', 'Online sales set-up'],
  'business-consultant-turnaround': ['100-day turnaround', 'Debt restructuring', 'Branch network rationalisation'],
  'diversity-equity-and-inclusion': ['DEI strategy roll-out', 'Inclusive hiring programme', 'POSH compliance programme'],
  'energy-consulting': ['Plant 1 efficiency programme', 'Solar rooftop project', 'Net-zero roadmap'],
  'privacy-expert-data-protection-officer': ['DPDP Act compliance programme', 'Consent management roll-out', 'Vendor privacy review'],
  'professional-organizer': ['Whole-home organisation', 'Home office makeover', 'Move-in unpacking'],
  tendering: ['Smart city CCTV bid', 'Hospital housekeeping bid', 'Annual tender calendar'],
  other: ['Process documentation', 'Vendor selection', 'Policy refresh'],
};

type TaskRow = [title: string, status: 'TODO' | 'IN_PROGRESS' | 'DONE', priority: 'LOW' | 'MEDIUM' | 'HIGH', due: number];
const PROJECT_PLAN: { status: 'ACTIVE' | 'COMPLETED' | 'PLANNING'; start: number; end: number; value: number; progress: number; tasks: TaskRow[] }[] = [
  {
    status: 'ACTIVE', start: -35, end: 40, value: 850000, progress: 45,
    tasks: [
      ['Kick-off with the client team', 'DONE', 'HIGH', -32], ['Collect information and documents', 'DONE', 'MEDIUM', -20],
      ['Follow up on pending client inputs', 'TODO', 'HIGH', -2], ['Working sessions with stakeholders', 'IN_PROGRESS', 'MEDIUM', 3],
      ['Draft the deliverable', 'TODO', 'HIGH', 10], ['Client review meeting', 'TODO', 'MEDIUM', 17],
    ],
  },
  {
    status: 'COMPLETED', start: -120, end: -30, value: 480000, progress: 100,
    tasks: [['Final presentation', 'DONE', 'HIGH', -34], ['Handover and close-out', 'DONE', 'MEDIUM', -30]],
  },
  {
    status: 'PLANNING', start: 12, end: 90, value: 320000, progress: 0,
    tasks: [['Send the engagement letter', 'TODO', 'MEDIUM', 4], ['Agree scope and timeline', 'TODO', 'MEDIUM', 7]],
  },
];
const AE_PROJECT_NAMES = [
  'Greenfield Residential Villa', 'Skyline Commercial Office', 'Green Park Landscape Design',
  'Smart Factory Automation', 'Modern Interior Renovation',
  'Northstar Apartment Extension', 'Harbour Point Office Fit-out', 'Greenfield Phase 2 Landscape',
  'Automated Assembly Line Retrofit', 'Chennai Heritage Facade Survey', 'Orchid Grove Residence Interior', 'Meadowview Arborist & Tree Plan',
];
const AE_PROJECT_PLAN: typeof PROJECT_PLAN = [
  { status: 'ACTIVE', start: -40, end: 75, value: 4500000, progress: 42, tasks: [
    ['Approve architectural floor plan', 'DONE', 'HIGH', -22], ['Complete foundation inspection', 'DONE', 'HIGH', -8],
    ['Review structural drawings', 'IN_PROGRESS', 'HIGH', 4], ['Submit electrical layout for approval', 'TODO', 'MEDIUM', 12],
  ] },
  { status: 'PLANNING', start: 8, end: 140, value: 8000000, progress: 8, tasks: [
    ['Confirm office design brief', 'DONE', 'MEDIUM', 2], ['Prepare concept and schedule', 'TODO', 'HIGH', 14],
  ] },
  { status: 'ACTIVE', start: -18, end: 55, value: 1200000, progress: 35, tasks: [
    ['Complete site levels survey and review planting plan', 'IN_PROGRESS', 'HIGH', 6],
  ] },
  { status: 'PLANNING', start: 15, end: 180, value: 6500000, progress: 0, tasks: [
    ['Confirm automation requirements', 'TODO', 'HIGH', 20], ['Complete controls design', 'TODO', 'MEDIUM', 32],
  ] },
  { status: 'COMPLETED', start: -100, end: -15, value: 1800000, progress: 100, tasks: [
    ['Approve renovation drawings', 'DONE', 'HIGH', -35], ['Complete client handover', 'DONE', 'MEDIUM', -15],
  ] },
  { status: 'ACTIVE', start: -26, end: 68, value: 2000000, progress: 54, tasks: [
    ['Complete extension survey', 'DONE', 'MEDIUM', -18], ['Review structural connection detail', 'IN_PROGRESS', 'HIGH', 8],
  ] },
  { status: 'ACTIVE', start: -14, end: 92, value: 1500000, progress: 28, tasks: [
    ['Approve fit-out concept', 'DONE', 'MEDIUM', -7], ['Coordinate services layout', 'TODO', 'HIGH', 16],
  ] },
  { status: 'ACTIVE', start: -20, end: 42, value: 3200000, progress: 63, tasks: [
    ['Issue planting schedule', 'DONE', 'MEDIUM', -12], ['Complete landscape installation review', 'IN_PROGRESS', 'HIGH', 9],
  ] },
  { status: 'ACTIVE', start: -8, end: 160, value: 2400000, progress: 16, tasks: [
    ['Confirm control system scope', 'DONE', 'HIGH', -2], ['Issue automation concept design', 'TODO', 'MEDIUM', 22],
  ] },
  { status: 'ACTIVE', start: -11, end: 24, value: 900000, progress: 72, tasks: [
    ['Complete facade survey and submit measured drawing package', 'IN_PROGRESS', 'HIGH', 5],
  ] },
  { status: 'COMPLETED', start: -140, end: -28, value: 1800000, progress: 100, tasks: [
    ['Approve interior finish schedule', 'DONE', 'HIGH', -50], ['Complete interior handover', 'DONE', 'MEDIUM', -28],
  ] },
  { status: 'COMPLETED', start: -110, end: -22, value: 1100000, progress: 100, tasks: [
    ['Complete arborist inspection', 'DONE', 'HIGH', -35], ['Issue tree protection plan', 'DONE', 'MEDIUM', -22],
  ] },
];

// ── Operation records ────────────────────────────────────────────────────────
const TITLES: Record<string, string[]> = {
  'ae-work-planning': ['Greenfield Residential Villa', 'Skyline Commercial Office', 'Green Park Landscape Design'],
  'ae-design-documents': ['Architectural Floor Plan · Version 1', 'Structural Drawing · Version 1', 'Electrical Layout · Draft', 'Plumbing Layout · Under Review', '3D Exterior Model · Completed', 'Material Specification · Approved'],
  'ae-estimates': ['Greenfield Villa · Estimate AE-EST-001', 'Skyline Office · Estimate AE-EST-002', 'Green Park · Estimate AE-EST-003'],
  'ae-site-operations': ['Foundation Inspection · Greenfield Villa', 'Structural Inspection · Greenfield Villa', 'Electrical Inspection · Greenfield Villa', 'Material Delivery Verification · Greenfield Villa', 'Final Site Measurement · Greenfield Villa', 'Site Progress Visit · Greenfield Villa', 'Delivery Verification · Skyline Office', 'Landscape Progress Visit · Green Park', 'Automation Progress Visit · Smart Factory'],
  'ae-approvals-quality': ['Architectural Plan Approval · Greenfield Villa', 'Structural Drawing Approval · Greenfield Villa', 'Electrical Layout Approval · Greenfield Villa', 'Material Quality Inspection · Greenfield Villa', 'Safety Inspection · Skyline Office', 'Building Permit Review · Greenfield Villa', 'Fire Safety Compliance · Skyline Office'],
  'ae-resources': ['Arun Kumar · Project Manager', 'Priya Sharma · Architect', 'Rahul Kumar · Civil Engineer'],
  'ae-reports': ['Project Status Report · Demo Portfolio', 'Cost & Budget Report · Greenfield Villa', 'Employee Workload Report · Demo Team'],
  'ae-procurement': ['Cement Purchase Request · Greenfield Villa', 'Steel Purchase Order · Greenfield Villa', 'Electrical Materials Purchase Request · Greenfield Villa', 'Delivery · Cement · Greenfield Villa', 'Goods Received · Steel · Greenfield Villa', 'Vendor Invoice · ABC Building Materials', 'Purchase Order · Green Park Landscape', 'Vendor Invoice · Smart Electrical Solutions'],
  'mfg-products-bom': ['Precision pump assembly', 'Industrial valve housing', 'Control panel enclosure'],
  'mfg-sales-orders': ['Iyer Components order SO-1048', 'Kapoor Foods order SO-1049', 'Nair Textiles order SO-1050'],
  'mfg-production-planning': ['Week 24 pump assembly schedule', 'Valve housing line plan', 'Control panel shift plan'],
  'mfg-work-orders': ['WO-2041 · pump assembly', 'WO-2042 · valve housing', 'WO-2043 · control panel'],
  'mfg-inventory-procurement': ['Stainless steel sheet · lot SS-482', 'Motor assemblies · PO-3081', 'Packaging cartons · GRN-1192'],
  'mfg-quality-compliance': ['Incoming steel inspection · lot SS-482', 'Pump pressure test · batch P-2406', 'Final panel inspection · batch CP-118'],
  'mfg-equipment-maintenance': ['CNC lathe · preventive service', 'Press line 2 · vibration check', 'Compressor 4 · filter replacement'],
  engagements: ['Strategy advisory retainer', 'Operations diagnostic', 'Leadership coaching programme'],
  contracts: ['Engagement letter 2026', 'Mutual NDA', 'Statement of work: phase 2'],
  'business-assessments': ['Full business review', 'Sales & marketing assessment', 'Finance function review'],
  'advisory-sessions': ['Quarterly strategy review', 'Pricing and margins', 'Cash flow planning'],
  'business-valuation': ['Valuation for minority stake sale', 'Succession valuation', 'Valuation for bank refinance'],
  'growth-planning': ['Three-year growth plan', 'Export market entry plan', 'New product line launch'],
  'financial-reviews': ['FY 2025-26 financial review', 'Q2 management accounts review', 'Working capital review'],
  'strategic-recommendations': ['Consolidate suppliers', 'Open a second sales office', 'Move clients to annual contracts'],
  'business-listings': ['Packaging unit, Chennai', 'Café chain (4 outlets), Bengaluru', 'IT services firm, Pune'],
  'seller-management': ['Founder exit: packaging unit', 'Owner retiring: café chain', 'Partner exit: IT services firm'],
  'buyer-management': ['Sundaram FMCG Group', 'Horizon Growth Fund', 'Rahul Verma (first-time buyer)'],
  'deal-pipeline': ['Packaging unit sale', 'Café chain acquisition', 'IT services merger'],
  'buyer-seller-matching': ['Sundaram FMCG ↔ packaging unit', 'Horizon Growth ↔ IT services firm', 'Rahul Verma ↔ café chain'],
  'due-diligence': ['Financial due diligence', 'Legal & title due diligence', 'Tax due diligence'],
  negotiations: ['Price and earn-out terms', 'Working capital adjustment', 'Non-compete period'],
  'transaction-management': ['Share purchase: packaging unit', 'Asset sale: café chain', 'Merger: IT services firm'],
  'commission-management': ['Success fee: packaging unit', 'Retainer: café chain mandate', 'Co-broker split: IT services'],
  'consulting-engagements': ['Market entry strategy', 'Cost optimisation programme', 'Digital transformation roadmap'],
  'consulting-proposals': ['Proposal: market entry study', 'Proposal: cost optimisation', 'Proposal: CRM selection'],
  'strategy-development': ['Five-year corporate strategy', 'Go-to-market strategy', 'Channel partner strategy'],
  recommendations: ['Centralise procurement', 'Introduce key account management', 'Automate the month-end close'],
  'client-reviews': ['Mid-engagement review', 'Quarterly client review', 'Close-out review'],
  'management-audits': ['Management audit: operations', 'Board effectiveness review', 'Delegation of authority audit'],
  'organizational-assessments': ['Organisation health check', 'Spans and layers review', 'Capability assessment'],
  'leadership-consulting': ['CEO coaching programme', 'Leadership team offsite', 'Second-line leaders programme'],
  'process-improvement': ['Order-to-cash redesign', 'Procure-to-pay improvement', 'Month-end close in 5 days'],
  'performance-management': ['Balanced scorecard roll-out', 'Sales team KPIs', 'Annual appraisal redesign'],
  'change-management': ['ERP go-live change plan', 'Office relocation', 'New operating model'],
  'organization-structure': ['Head office structure', 'Regional sales structure', 'Shared services centre'],
  'department-mapping': ['Finance department', 'Operations department', 'Customer service'],
  'roles-responsibilities': ['Plant Head', 'Regional Sales Manager', 'Finance Controller'],
  'workflow-design': ['Purchase approval workflow', 'Customer onboarding workflow', 'Leave approval workflow'],
  'resource-planning': ['FY 2026-27 headcount plan', 'Plant 2 staffing', 'Sales team expansion'],
  'organization-improvement-plans': ['Reduce management layers', 'Set up a PMO', 'Cross-train service staff'],
  'quality-audits': ['ISO 9001 internal audit', 'Supplier quality audit', 'Surveillance audit readiness'],
  'quality-management-systems': ['ISO 9001:2015 implementation', 'ISO 14001 implementation', 'ISO 45001 gap closure'],
  'sop-management': ['Incoming material inspection', 'Calibration of instruments', 'Customer complaint handling'],
  'compliance-tracking': ['Document control', 'Management review', 'Internal audit programme'],
  'non-conformances': ['Calibration records missing', 'Customer complaint closed late', 'Outdated drawing on the shop floor'],
  'corrective-actions': ['Introduce a calibration register', 'Complaint closure SLA', 'Controlled drawing issue'],
  'quality-documentation': ['Quality manual', 'Control of documented information', 'Risk & opportunity register'],
  'audit-reports': ['Internal audit report: Q2', 'Supplier audit report', 'Pre-certification audit report'],
  'business-registrations': ['GST registration', 'Udyam (MSME) registration', 'Trademark filing'],
  'business-planning': ['Business plan for a bank loan', 'Franchise business plan', 'Second outlet plan'],
  'startup-advisory': ['Founder agreement and equity split', 'Seed round readiness', 'Pricing for first customers'],
  'financial-planning': ['12-month cash flow forecast', 'Break-even analysis', 'Working capital loan plan'],
  'business-growth-plans': ['Grow online sales', 'Add corporate clients', 'Expand to two new cities'],
  'marketing-advisory': ['Local SEO and Google profile', 'Festival campaign plan', 'Referral programme'],
  'small-business-assessments': ['Business health check', 'Digital readiness check', 'Compliance check'],
  'business-health-assessments': ['Liquidity and solvency check', 'Operational health check', 'Lender readiness review'],
  'financial-distress-analysis': ['13-week cash flow analysis', 'Covenant breach review', 'Creditor stretch analysis'],
  'turnaround-plans': ['100-day turnaround plan', 'Margin recovery plan', 'Debt restructuring plan'],
  'debt-management': ['Term loan: State Bank of India', 'Working capital: HDFC Bank', 'Supplier credit: steel vendor'],
  'cost-reduction': ['Renegotiate raw material contracts', 'Reduce power cost', 'Rationalise office space'],
  'restructuring-projects': ['Close a loss-making branch', 'Merge two plants', 'Divest a non-core unit'],
  'recovery-tracking': ['Monthly cash target', 'Gross margin recovery', 'Overdue receivables'],
  'dei-assessments': ['Workforce diversity assessment', 'Inclusion survey', 'Pay equity review'],
  'inclusion-strategies': ['Three-year DEI strategy', 'Women in leadership', 'Accessible workplace plan'],
  'workplace-audits': ['Recruitment process audit', 'Accessibility audit: head office', 'Promotion process audit'],
  'policy-management': ['Equal opportunity policy', 'Anti-harassment (POSH) policy', 'Parental leave policy'],
  'training-programs': ['Unconscious bias workshop', 'Inclusive leadership programme', 'POSH awareness training'],
  'employee-engagement': ['Annual engagement survey', 'Employee resource groups launch', 'Pulse survey: Q3'],
  'diversity-metrics': ['Women in the workforce', 'Women in management', 'Persons with disabilities hired'],
  'energy-audits': ['Detailed energy audit: Plant 1', 'Walk-through audit: head office', 'Compressed air audit'],
  'energy-assessments': ['Solar rooftop feasibility', 'HVAC efficiency assessment', 'Lighting retrofit assessment'],
  'utility-consumption': ['Electricity: Plant 1', 'Diesel: DG sets', 'Water: head office'],
  'energy-usage-tracking': ['Plant 1 monthly kWh', 'Head office monthly kWh', 'Warehouse monthly kWh'],
  'efficiency-projects': ['LED retrofit', 'VFDs on cooling tower pumps', 'Compressed air leak repair'],
  'sustainability-plans': ['Net-zero roadmap 2035', 'Water neutrality plan', 'Scope 1 & 2 reduction plan'],
  'cost-savings-analysis': ['Tariff optimisation', 'Power factor correction', 'Open access power purchase'],
  'privacy-assessments': ['DPDP Act readiness assessment', 'GDPR gap assessment', 'Vendor privacy assessment'],
  'processing-records': ['Payroll processing', 'Customer CRM', 'CCTV monitoring'],
  'data-inventory': ['HRMS', 'Website contact forms', 'Customer support tickets'],
  'privacy-policies': ['Website privacy notice', 'Employee privacy notice', 'Data retention policy'],
  'consent-management': ['Marketing email consent', 'Mobile app consent', 'Event registration consent'],
  'data-subject-requests': ['Access request: customer', 'Erasure request: former employee', 'Correction request: customer'],
  'privacy-impact-assessments': ['New CRM roll-out', 'Biometric attendance', 'Customer analytics platform'],
  'data-breaches': ['Misdirected payroll email', 'Lost laptop', 'Phishing incident'],
  'privacy-audit-reports': ['Annual privacy audit report', 'Vendor audit report', 'DPDP readiness report'],
  'client-assessments': ['Home walkthrough assessment', 'Home office assessment', 'Move-in assessment'],
  'organization-projects': ['Whole-home organisation', 'Kitchen and pantry', 'Home office set-up'],
  'space-planning': ['Kitchen layout', 'Wardrobe system', "Kids' playroom"],
  'item-inventory': ['Kitchenware', 'Books and papers', 'Clothing and linen'],
  'decluttering-plans': ['Wardrobe declutter', 'Garage clear-out', 'Paperwork purge'],
  'task-scheduling': ['Sort kitchen cupboards', 'Install wardrobe organisers', 'Donation drop-off'],
  'project-progress': ['Week 1 progress', 'Week 2 progress', 'Final week progress'],
  'before-after-records': ['Kitchen', 'Master wardrobe', 'Study'],
  'client-deliveries': ['Storage boxes and labels', 'Wardrobe organisers', 'Shelving units'],
  'tender-opportunities': ['Smart city CCTV tender', 'Hospital housekeeping tender', 'Road maintenance contract'],
  'tender-database': ['CPPP: smart city CCTV', 'GeM: office furniture', 'State PWD: road maintenance'],
  'bid-management': ['Bid: smart city CCTV', 'Bid: hospital housekeeping', 'Bid: office furniture'],
  'proposal-management': ['Technical proposal: smart city CCTV', 'Financial bid: hospital housekeeping', 'Technical proposal: road maintenance'],
  'document-preparation': ['Company profile and experience', 'Financial statements (3 years)', 'EMD bank guarantee'],
  'compliance-checklists': ['Eligibility: turnover of ₹5 crore', 'ISO 9001 certificate', 'Similar work experience'],
  'vendor-management': ['CCTV equipment supplier', 'Housekeeping staffing partner', 'Furniture manufacturer'],
  'submission-tracking': ['Submission: smart city CCTV', 'Submission: hospital housekeeping', 'Submission: office furniture'],
  'evaluation-tracking': ['Technical evaluation: CCTV', 'Financial opening: housekeeping', 'Evaluation: office furniture'],
  'contract-awards': ['Award: hospital housekeeping', 'Award: office furniture', 'Award: road maintenance'],
  'tender-reports': ['Monthly bid pipeline report', 'Win/loss analysis', 'Quarterly tender report'],
  'custom-services': ['Advisory retainer', 'One-off review', 'Training workshop'],
  'custom-projects': ['Process documentation', 'Vendor selection', 'Policy refresh'],
  'custom-workflows': ['Client onboarding', 'Monthly reporting', 'Year-end review'],
  'custom-documents': ['Client onboarding pack', 'Monthly report template', 'Engagement checklist'],
  'consulting-reports': ['Diagnostic report', 'Interim progress report', 'Final recommendations report'],
  'management-reports': ['Management audit report', 'Organisation review report', 'Board pack: Q2'],
  'turnaround-reports': ['Independent business review', 'Lender update: month 2', 'Turnaround progress report'],
  'dei-reports': ['Annual DEI report', 'Pay equity report', 'Inclusion survey results'],
  'energy-reports': ['Energy audit report: Plant 1', 'Monthly energy dashboard', 'Annual sustainability report'],
  // Finance & Insurance OS (same filler: its operations are schema-driven too)
  'fi-products': ['Equipment Finance Plan', 'Business Term Loan', 'Commercial Vehicle Cover'],
  'fi-applications': ['Equipment loan application', 'Working capital application', 'Fleet insurance application'],
  'fi-accounts-transactions': ['Loan account opening', 'EMI receipt: June', 'Disbursement transfer'],
  'fi-policies-loans-claims': ['Equipment loan agreement', 'Fleet insurance policy', 'Vehicle damage claim'],
  'fi-underwriting': ['Credit assessment', 'Collateral valuation', 'Annual risk review'],
  'fi-compliance': ['KYC review', 'AML transaction review', 'Annual regulatory filing'],
  // Legal & Accounting OS
  'la-engagements': ['Commercial dispute retainer', 'Annual tax compliance', 'Company incorporation'],
  'la-matters-law': ['Iyer v Sundaram Traders (recovery suit)', 'Employment claim: wrongful dismissal', 'Lease dispute with Apex Builders'],
  'la-matters-accounting': ['FY 2025-26 statutory audit', 'GST annual return FY 2025-26', 'June 2026 payroll run'],
  'la-matters-corporate': ['Private company incorporation', 'Offshore holding company set-up', 'Power of attorney notarisation'],
  'la-accounting': ['Professional fees: June retainer', 'Office rent: June', 'Client trust receipt: settlement funds'],
  'la-deadlines': ['Hearing: recovery suit', 'Advance tax instalment due', 'Client meeting: annual review'],
  'la-compliance': ['Client due diligence review', 'Practising certificate renewal', 'Trust account annual audit'],
};

/** People at the clients (the Contacts operation). */
const CONTACTS = ['Lakshmi Narayanan', 'Deepak Sharma', 'Sneha Kulkarni', 'Imran Qureshi', 'Pooja Bhatt', 'Harish Gowda'];
const PEOPLE = ['Ananya Rao', 'Karthik Subramanian', 'Meera Pillai', 'Rahul Verma'];
const PEOPLE_KEYS = new Set(['responsible_person', 'preparer', 'reviewer', 'responsible', 'client_owner', 'auditor', 'bid_manager', 'writer', 'facilitator', 'approver', 'stage_owner', 'head', 'sponsor', 'leader', 'contact_person', 'submitted_by', 'founder', 'received_by']);

/** Values for text fields, by field key. */
const TEXT: Record<string, string[]> = {
  period: ['Apr–Jun 2026', 'FY 2025-26', 'Jul–Sep 2026'],
  attendees: ['MD, CFO', 'CEO, Head of Sales', 'Founders'],
  stakeholders: ['Board, leadership team', 'CFO, plant heads', 'HR, department heads'],
  designation: ['Managing Director', 'Chief Financial Officer', 'Head of Operations', 'HR Manager', 'Plant Head', 'Purchase Manager'],
  department: ['Finance', 'Operations', 'Sales', 'Human Resources', 'IT'],
  version: ['1.2', '1.0', '2.0'],
  site: ['Plant 1, Ambattur', 'Head office', 'Warehouse, Sriperumbudur'],
  room: ['Kitchen', 'Master bedroom', 'Study'],
  area: ['Kitchen', 'Wardrobe', 'Garage'],
  items: ['Kitchenware', 'Books and papers', 'Clothing and linen'],
  location: ['Chennai', 'Bengaluru', 'Pune'],
  locations: ['Chennai, Bengaluru', 'Pune, Mumbai', 'Hyderabad'],
  region: ['South', 'West', 'North'],
  tender_reference: ['GEM/2026/B/4815162', 'CPPP/2026/SC/2342', 'PWD/RM/2026/118'],
  deal: ['Packaging unit sale', 'Café chain acquisition', 'IT services merger'],
  listing: ['Packaging unit, Chennai', 'Café chain, Bengaluru', 'IT services firm, Pune'],
  buyer: ['Sundaram FMCG Group', 'Horizon Growth Fund', 'Rahul Verma'],
  business: ['Precision Packaging Works', 'Brew & Bite Cafés', 'CodeCraft Solutions'],
  business_name: ['Precision Packaging Works', 'Brew & Bite Cafés', 'CodeCraft Solutions'],
  business_type: ['Private limited company', 'Partnership', 'Proprietorship'],
  industry: ['Packaging', 'Food & beverage', 'IT services'],
  industries: ['Manufacturing, FMCG', 'Food & beverage', 'IT services'],
  sector: ['Manufacturing', 'Food & beverage', 'IT services'],
  reason_for_sale: ['Founder retiring', 'Focus on core business', 'Partner exit'],
  purpose: ['Payroll and statutory filings', 'Marketing communications', 'Security monitoring'],
  project: ['ERP roll-out', 'New plant set-up', 'CRM roll-out'],
  issuer: ['Chennai Smart City Ltd', 'Government Hospital, Coimbatore', 'State PWD'],
  authority: ['Chennai Smart City Ltd', 'GST department', 'Registrar of Companies'],
  sop_code: ['SOP-QA-001', 'SOP-QA-014', 'SOP-CS-003'],
  doc_code: ['QM-01', 'QP-07', 'QF-12'],
  requester: ['Customer (email)', 'Former employee', 'Customer (web form)'],
  regulation: ['ISO 9001:2015', 'ISO 9001:2015', 'ISO 14001:2015'],
  certification_body: ['TÜV SÜD', 'Bureau Veritas', 'BSI'],
  process_area: ['Order to cash', 'Procure to pay', 'Record to report'],
  lender: ['State Bank of India', 'HDFC Bank', 'Tata Steel (supplier credit)'],
  target: ['Reduce by 15%', '₹2 crore a month', '35%'],
  baseline: ['FY 2024-25 actuals', 'Last 12 months', 'March 2026'],
  actual: ['Down 9%', '₹1.6 crore', '31%'],
  system: ['HRMS (Zoho People)', 'CRM (Salesforce)', 'CCTV recorder'],
  data_categories: ['Name, contact and bank details', 'Name, email and purchase history', 'Images of visitors'],
  data_subjects: ['Employees', 'Customers', 'Visitors'],
  data_types: ['Salary slips', 'Customer emails', 'Laptop files'],
  recipients: ['Payroll provider, tax authorities', 'Email marketing provider', 'Security agency'],
  retention: ['7 years after exit', '3 years after last purchase', '30 days'],
  mechanism: ['Web form checkbox', 'In-app toggle', 'Paper form'],
  storage_location: ['AWS Mumbai region', 'Office server', 'Google Drive'],
  services: ['Advisory, reviews', 'Implementation support', 'Training'],
  service_type: ['Advisory', 'Implementation', 'Training'],
  team: ['Ananya, Karthik', 'Meera, Rahul', 'Karthik'],
  tools: ['Excel, Power BI', 'Miro, Notion', 'SAP'],
  role_title: ['Plant Head', 'Regional Sales Manager', 'Finance Controller'],
  reports_to: ['Managing Director', 'Chief Operating Officer', 'Chief Financial Officer'],
  parent: ['Managing Director', 'Chief Operating Officer', 'Chief Financial Officer'],
  next_step: ['Share the draft', 'Book a review call', 'Collect signatures'],
  focus_areas: ['Pricing, cash flow', 'Hiring, culture', 'Sales pipeline'],
  audience: ['First-time buyers', 'Corporate clients', 'Local families'],
  scope: ['Head office and Plant 1', 'All sites', 'Sales and marketing'],
  document_type: ['Template', 'Checklist', 'Report'],
  document_requested: ['Copy of personal data', 'Deletion confirmation', 'Corrected address'],
  clause: ['7.5', '9.3', '10.2'],
  reference: ['Section 8', 'Article 15', 'Rule 6'],
  source: ['Business assessment', 'Client review', 'Strategy workshop'],
  financial_rank: ['L1', 'L2', 'L3'],
  start_time: ['10:00', '14:30', '09:30'],
  break_even: ['Month 14', 'Month 9', 'Month 18'],
  meter_no: ['TNEB-0441872', 'TNEB-0441873', 'TNEB-0559210'],
  escrow_agent: ['Axis Trustee Services', 'IDBI Trusteeship', 'SBICAP Trustee'],
  lawyers: ['Rao & Associates', 'Khaitan & Co', 'Menon Legal'],
  vehicle: ['Tata Ace', 'Mahindra Bolero Pickup', 'Maruti Eeco'],
  crew: ['Two organisers', 'Three organisers', 'One organiser'],
  donation_partner: ['Goonj', 'Local orphanage', 'Robin Hood Army'],
  grade: ['M2', 'M3', 'E1'],
  split_with: ['Pinnacle Business Brokers', 'Apex Advisors', 'Self'],
  // Finance & Insurance OS
  product_code: ['EFP-01', 'BTL-02', 'CVC-03'],
  provider: ['In-house', 'Partner insurer', 'In-house'],
  terms_version: ['v3.1', 'v2.0', 'v1.4'],
  product: ['Equipment Finance Plan', 'Business Term Loan', 'Commercial Vehicle Cover'],
  id_last4: ['4821', '9173', '0456'],
  rejection_reason: ['Income below the product minimum', 'Incomplete documents', 'Outside risk appetite'],
  account_number: ['LA-100245', 'LA-100246', 'CA-200118'],
  counterparty: ['Iyer Precision Components', 'Kapoor Foods & Beverages', 'Reddy Logistics'],
  counterparty_account: ['XXXX4821', 'XXXX9173', 'XXXX0456'],
  external_reference: ['UTR2026061400123', 'NEFT-88213', 'IMPS-45177'],
  statement_period: ['Jun 2026', 'May 2026', 'Q1 FY 2026-27'],
  reference_number: ['LN-2026-0141', 'POL-2026-0388', 'CLM-2026-0052'],
  linked_reference: ['POL-2026-0388', 'LN-2026-0141', 'POL-2026-0388'],
  collateral: ['CNC machining centre', 'Fleet of 6 trucks', 'Delivery van'],
  beneficiary: ['The borrower', 'Kapoor Foods & Beverages', 'Reddy Logistics'],
  claim_cause: ['Collision damage', 'Theft of equipment', 'Flood damage'],
  assessor: ['Meera Pillai', 'Rahul Verma', 'Karthik Subramanian'],
  application_ref: ['AP-0001', 'AP-0002', 'PLC-0002'],
  jurisdiction: ['India', 'India', 'India'],
  regulator: ['Financial services regulator', 'Financial intelligence unit', 'Registrar of companies'],
  requirement: ['Customer due diligence', 'Suspicious transaction reporting', 'Annual return'],
  filing_reference: ['FIL-2026-0012', 'FIL-2026-0019', 'FIL-2026-0027'],
  // Legal & Accounting OS
  service_area: ['Commercial litigation', 'Tax compliance', 'Corporate services'],
  referral_source: ['Existing client referral', 'Website enquiry', 'Professional body referral'],
  primary_contact: ['Lakshmi Narayanan', 'Deepak Sharma', 'Sneha Kulkarni'],
  case_category: ['Commercial dispute', 'Employment dispute', 'Property dispute'],
  case_number: ['CS(COMM) 412/2026', 'LC 1187/2026', 'OS 9921/2026'],
  court: ['High Court, Commercial Division', 'Labour Court', 'City Civil Court'],
  judge: ['Hon. Justice R. Krishnan', 'Presiding Officer A. Rao', 'Hon. Judge S. Menon'],
  opposing_party: ['Sundaram Traders', 'Former employee', 'Apex Builders Ltd'],
  opposing_counsel: ['Khaitan & Co', 'Rao & Associates', 'Menon Legal'],
  assigned_team: ['Ananya Rao, Karthik Subramanian', 'Meera Pillai', 'Rahul Verma, Ananya Rao'],
  outcome: ['Decree in favour of the client', 'Settled out of court', 'Claim dismissed'],
  filing_type: ['Statutory audit report', 'GST annual return', 'Payroll statutory return'],
  authority_reference: ['AUD-2026-118', 'GSTR9-ARN-4471', 'PF-ECR-2026-06'],
  entity_name: ['Iyer Precision Components Pvt Ltd', 'Kapoor Holdings Ltd', 'Reddy Logistics Ltd'],
  application_number: ['SPICe-2026-48213', 'REG-2026-7712', 'NOT-2026-2291'],
  certificate_number: ['U74999TN2026PTC180412', 'HC-2026-0091', 'NR-2026-0412'],
  registered_agent: ['In-house', 'Registered agent partner', 'In-house'],
  property_address: ['Plot 14, Besant Nagar, Chennai', 'Flat 3B, Bandra West, Mumbai', 'Villa 7, Whitefield, Bengaluru'],
  register_entry: ['NR-2026-0412', 'NR-2026-0413', 'NR-2026-0414'],
  account: ['Professional fees income', 'Office rent', 'Client trust account'],
  account_code: ['4000', '6100', '2100'],
  contra_account: ['Bank: current account', 'Accounts payable', 'Client ledger'],
  statement_ref: ['Statement Jun 2026', 'Statement May 2026', 'Statement Jun 2026'],
  related_matter: ['MAT-0001', 'ENG-0002', 'MAT-0002'],
  time: ['10:30', '14:00', '09:15'],
};

/** Category-specific values that win over TEXT (same field key, different meaning). */
const CATEGORY_TEXT: Record<string, Record<string, string[]>> = {
  'architecture-and-engineering': {
    project_reference: AE_PROJECT_NAMES.map((name, i) => `AE-DEMO-PRJ-${String(i + 1).padStart(4, '0')} · ${name}`),
    location: ['Chennai', 'Bengaluru', 'Coimbatore'],
    project_manager: ['Arun Kumar', 'Arun Kumar', 'Arun Kumar'],
    document_type: ['Architectural plan', 'Structural drawing', '3D model'],
    version: ['Version 1', 'Version 1', 'Version 1'],
    file_placeholder: ['Sample placeholder · no downloadable drawing attached', 'Sample placeholder · no downloadable drawing attached', 'Sample placeholder · no downloadable model attached'],
    reviewer: ['Priya Sharma', 'Rahul Kumar', 'Arun Kumar'],
    created_by: ['Priya Sharma', 'Rahul Kumar', 'Priya Sharma'],
    activity_type: ['Foundation Inspection', 'Structural Inspection', 'Electrical Inspection', 'Material Delivery Verification', 'Final Site Measurement', 'Site Progress Visit', 'Delivery Verification', 'Landscape Progress Visit'],
    assigned_to: ['Rahul Kumar · Civil Engineer', 'Karthik Raj · Site Supervisor', 'Karthik Raj · Site Supervisor'],
    review_type: ['Plan approval', 'Drawing approval', 'Safety inspection'],
    resource_name: ['Arun Kumar', 'Priya Sharma', 'Rahul Kumar', 'Total Station TS-04', 'Laser Level LL-08', 'Cement and steel allocation'],
    role_department: ['Project Manager · Project Management', 'Architect · Design', 'Civil Engineer · Engineering', 'Survey equipment', 'Site equipment', 'Construction materials'],
    availability: ['Available', 'Allocated to Greenfield Villa', 'Available'],
    report_type: ['Project status', 'Project cost', 'Employee workload'],
    vendor: ['ABC Building Materials · Chennai', 'Prime Steel Suppliers · Chennai', 'Smart Electrical Solutions · Bengaluru'],
    vendor_category: ['Construction Materials', 'Steel', 'Electrical'],
    record_type: ['Purchase request', 'Purchase order', 'Purchase request'],
    item: ['Cement', 'Steel', 'Electrical materials'],
    unit: ['Bags', 'Kg', 'Lot'],
    payment_status: ['Pending', 'Awaiting delivery', 'Not yet invoiced'],
    estimate_number: ['AE-EST-001', 'AE-EST-002', 'AE-EST-003'],
    estimate_reference: ['AE-EST-001 · Greenfield Villa BOQ', 'AE-EST-001 · Greenfield Villa BOQ', 'AE-EST-001 · Greenfield Villa BOQ'],
    revision_history: ['Revision 1 · initial sample estimate · 1 Dec 2026', 'Revision 2 · adjusted electrical allowance · sample data', 'Revision 1 · landscape quantities · sample data'],
    supporting_document: ['AE-DOC-001 · Architectural Floor Plan v1', 'AE-DOC-002 · Structural Drawing v1', 'AE-DOC-003 · Electrical Layout draft', 'AE-DOC-006 · Material Specification'],
    purchase_reference: ['AE-PR-001', 'AE-PO-001', 'AE-PR-002'],
    tax_percent: ['18', '18', '18'],
  },
  'legal-and-accounting': {
    regulator: ['Bar council / law society', 'Institute of chartered accountants', 'Data protection authority'],
    requirement: ['Client due diligence', 'Practising certificate renewal', 'Trust account annual audit'],
    authority: ['Income tax department', 'GST department', 'Registrar of Companies'],
    period: ['FY 2025-26', 'Q1 FY 2026-27', 'Jun 2026'],
    reference: ['INV-2026-0141', 'NEFT-88213', 'JV-2026-0007'],
    counterparty: ['Iyer Precision Components', 'Office landlord', 'Kapoor Foods & Beverages'],
    location: ['High Court, Chennai', 'Our office', 'Video call'],
    attendees: ['Partner, client CFO', 'Associate and client', 'Whole team'],
    filing_reference: ['ACK-2026-58213', 'ARN-2026-4471', 'FIL-2026-0027'],
    jurisdiction: ['India', 'India', 'United Arab Emirates'],
  },
};
const SUB_TEXT: Record<string, Record<string, string[]>> = {
  'privacy-expert-data-protection-officer': { regulation: ['DPDP Act 2023', 'GDPR', 'DPDP Rules 2025'] },
};
const CODES: Record<string, (k: number) => string> = {
  reference_no: (k) => `REF/2026/${104 + k}`,
  registration_no: (k) => `U74999TN2026PTC${180412 + k}`,
  application_no: (k) => `ARN-2026-${4581 + k}`,
  acknowledgement_no: (k) => `ACK-${88213 + k}`,
  nc_reference: (k) => `NC-2026-0${k + 1}`,
};
const NUMS: Record<string, number[]> = {
  feedback_score: [5, 4, 4], nps: [9, 8, 6], z_score: [1.6, 2.4, 1.1], current_ratio: [1.1, 1.6, 0.8], debt_to_equity: [1.8, 0.9, 2.6],
  baseline_year: [2024, 2025, 2024], established: [2009, 2016, 1998], payback_years: [2.5, 1.5, 3], multiple: [3.5, 4, 2.8],
  layers: [6, 5, 7], span_of_control: [5, 7, 4], technical_score: [82, 76, 68], cash_months: [3, 5, 2], findings_count: [6, 3, 9],
  major_ncs: [1, 0, 2], minor_ncs: [4, 2, 6], duration_hours: [2, 1.5, 3], duration_months: [6, 3, 12], rooms: [4, 2, 6],
  participants: [24, 18, 40], employees: [180, 45, 320], employees_covered: [180, 45, 320], employees_surveyed: [150, 40, 260],
  headcount: [180, 45, 320], current_headcount: [180, 45, 320], required_headcount: [195, 52, 300], carbon: [410, 180, 75],
  sites: [3, 1, 2], steps: [7, 5, 9], sections: [8, 5, 12], page_limit: [40, 25, 60], bags_removed: [18, 9, 26],
  // Finance & Insurance OS
  risk_score: [42, 68, 25], credit_score: [742, 688, 801], missed_payments: [0, 2, 0], term_months: [60, 36, 12],
  min_term_months: [12, 6, 12], max_term_months: [84, 60, 36],
  // Legal & Accounting OS
  hours_budget: [120, 16, 10], hours_spent: [96, 12, 4], duration_minutes: [60, 30, 45],
  // Architecture & Engineering sample estimate and procurement quantities.
  tax_percent: [18, 18, 18], quantity: [500, 5000, 1], workload_hours: [32, 24, 18], project_count: [5, 5, 5],
};

/** Legal & Accounting money fields with plausible values (null = leave blank, e.g. payroll fields on a fee entry). */
const MONEY: Record<string, (number | null)[]> = {
  amount: [185000, 65000, 3200000], tax_amount: [33300, 11700, null], amount_paid: [185000, 30000, 3200000], outstanding: [0, 35000, 0],
  gross_pay: [null, null, null], deductions: [null, null, null], net_pay: [null, null, null], budget_amount: [null, null, null],
  fee_amount: [15000, 250000, 45000], retainer_amount: [100000, 50000, 25000], claim_value: [4800000, 1200000, 2600000],
  estimated_fees: [350000, 150000, 220000], materiality: [500000, 250000, 150000], tax_payable: [0, 184500, -12000],
  fee: [250000, 45000, 18000], transaction_value: [null, null, 8500000], government_fees: [12000, 85000, 500], service_fee: [45000, 180000, 2500],
};
const PCTS: Record<string, number[]> = {
  probability: [60, 35, 90], variance: [-4, 6, 2], commission_rate: [3, 2.5, 4], split_rate: [50, 40, 50],
  interest_rate: [10.5, 9.25, 12], reduction_target: [15, 20, 10], growth_target: [20, 15, 30],
  debt_to_income: [32, 45, 28], loan_to_value: [70, 80, 60],
};

function prose(f: FieldDef, title: string, who: string): string {
  const k = f.key;
  if (/summary|finding|result|observation|issue|current_state|gaps|commentary|response/.test(k))
    return `${title} reviewed with ${who}. Three priority areas agreed; details are in the attached working papers.`;
  if (/action|next_step|remediation|quick_win|recommendation|mitigation/.test(k))
    return `1. Share the draft with ${who} by Friday.\n2. Agree owners and dates for each item.\n3. Review progress at the next meeting.`;
  if (/risk|threat|weakness|challenge|cause/.test(k))
    return 'Limited time from the client team and gaps in the data; handled with a weekly check-in and one point of contact.';
  if (/strength|opportunit/.test(k)) return 'Loyal customers, an experienced team and room to grow in nearby markets.';
  if (/scope|deliverable|plan|approach|procedure|roadmap|milestone|objective|goal|initiative|priorit/.test(k))
    return `Phase 1: understand the current position. Phase 2: agree priorities with ${who}. Phase 3: put them in place and review the results.`;
  return `${f.label} for ${title.toLowerCase()}, recorded with ${who}.`;
}

/** A sample value for one field of a record, or undefined to leave it blank. */
function valueFor(
  f: FieldDef, fi: number, k: number,
  r: { title: string; client: Client | null; contact: string | null; closed: boolean; fillArea: boolean; sub: string; cat: string; ymd: (n: number) => string; projectCount?: number; projectBudget?: number; projectActual?: number; reportSummary?: string },
): string | number | boolean | undefined {
  const pick3 = <T>(list: T[]) => list[k % list.length];
  const domain = r.client?.email?.split('@')[1] ?? 'client.example';
  switch (f.type) {
    case 'select': {
      const aeChoices: Record<string, string[]> = {
        document_type: ['Architectural plan', 'Structural drawing', 'Electrical layout', 'Plumbing layout', '3D model', 'Material specification'],
    review_type: ['Plan approval', 'Drawing approval', 'Drawing approval', 'Material quality', 'Safety inspection', 'Regulatory compliance', 'Safety inspection'],
        resource_type: ['Employee', 'Employee', 'Employee', 'Equipment', 'Equipment', 'Material'],
      };
      return (r.cat === 'architecture-and-engineering' ? aeChoices[f.key]?.[k] : undefined) ?? (f.options?.length ? f.options[(k + fi) % f.options.length] : undefined);
    }
    case 'boolean': return k % 2 === 0;
    case 'number':
      if (r.cat === 'architecture-and-engineering' && f.key === 'project_count') return r.projectCount ?? 0;
      return f.key in NUMS ? pick3(NUMS[f.key]) : /kwh|consumption/.test(f.key) ? pick3([480000, 215000, 96000]) : /area|sqft/.test(f.key) ? pick3([12000, 2400, 850]) : pick3([12, 6, 24]);
    case 'percent': return pick3(PCTS[f.key] ?? [72, 58, 85]);
    case 'money': {
      if (r.cat === 'architecture-and-engineering') {
        const aeMoney: Record<string, number[]> = {
          budget: [4500000, 8000000, 1200000], subtotal: [1000000, 1000000, 520000], tax_amount: [180000, 180000, 93600],
          total_amount: [1180000, 1180000, 613600], unit_price: [420, 72, 120000], total_cost: [210000, 360000, 120000],
          budget_total: [4500000, 8000000, 1200000], actual_spend: [1850000, 1200000, 340000],
        };
        if (f.key === 'budget_total') return r.projectBudget ?? 0;
        if (f.key === 'actual_spend') return r.projectActual ?? 0;
        if (aeMoney[f.key]) return pick3(aeMoney[f.key]);
      }
      if (r.cat === 'legal-and-accounting' && f.key in MONEY) return MONEY[f.key][k % 3] ?? undefined;
      const base = pick3([1250000, 480000, 3200000]);
      if (/high|max/.test(f.key)) return Math.round(base * 1.35);
      if (/fee|commission|emd|security|saving|burn|monthly|overdue/.test(f.key)) return Math.round(base / 5);
      if (/instalment/.test(f.key)) return Math.round(base / 40);
      return base;
    }
    case 'date':
      if (f.key === 'approval_date') return r.closed ? r.ymd(-(6 + 3 * k)) : undefined;
      if (/next|expiry|renewal/.test(f.key)) return r.ymd(12 + 7 * k);
      if (/delivered|paid_on|signed|published|filed|notified|sent_on|award/.test(f.key)) return r.closed ? r.ymd(-(6 + 3 * k)) : undefined;
      return r.ymd(-(14 + 9 * k + fi));
    case 'email': return r.contact ? `${r.contact.split(' ')[0].toLowerCase()}@${domain}` : r.client?.email ?? undefined;
    case 'phone': return r.client?.phone ?? undefined;
    case 'url':
      if (r.contact) return `https://www.linkedin.com/in/${r.contact.toLowerCase().replace(/[^a-z]+/g, '-')}`;
      return r.client?.company ? `https://www.${domain}` : undefined;
    case 'textarea':
      if (!r.fillArea) return undefined;
      if (r.cat === 'architecture-and-engineering' && f.key === 'bill_of_quantities') return [
        'SAMPLE BOQ · Greenfield Residential Villa (AE-DEMO-PRJ-0001)',
        'Cement · 500 bags × ₹420 = ₹2,10,000', 'Steel · 5,000 kg × ₹72 = ₹3,60,000',
        'Sand · 100 loads × ₹1,500 = ₹1,50,000', 'Bricks · 20,000 pieces × ₹8 = ₹1,60,000',
        'Electrical materials · 1 lot × ₹1,20,000 = ₹1,20,000', 'Subtotal ₹10,00,000 · GST 18% ₹1,80,000 · Total ₹11,80,000',
      ].join('\n');
      if (r.cat === 'architecture-and-engineering' && f.key === 'report_summary') return r.reportSummary ?? `SAMPLE REPORT · ${r.projectCount ?? 0} projects · total budget ₹${(r.projectBudget ?? 0).toLocaleString('en-IN')} · actual spend to date ₹${(r.projectActual ?? 0).toLocaleString('en-IN')}. Values calculated from the demo project register.`;
      return prose(f, r.title, short(r.client) ?? 'the client');
    case 'text': {
      if (f.key === 'kpi') return r.title;
      if (f.key === 'address') return r.client?.address ?? undefined;
      if (PEOPLE_KEYS.has(f.key)) return PEOPLE[(k + fi) % PEOPLE.length];
      if (CODES[f.key]) return CODES[f.key](k);
      const list = SUB_TEXT[r.sub]?.[f.key] ?? CATEGORY_TEXT[r.cat]?.[f.key] ?? TEXT[f.key];
      if (list) return r.cat === 'architecture-and-engineering' && ['project_reference', 'purchase_reference'].includes(f.key) ? list[k % list.length] : pick3(list);
      return f.required ? `${f.label} ${k + 1}` : undefined;
    }
  }
  return undefined;
}

/**
 * Status of the k-th sample record: in progress, new, finished, then new again.
 * Never a status that needs approval: the sample's creator could not approve it.
 */
function statusFor(statuses: StatusDef[], k: number): StatusDef {
  const open = statuses.filter((s) => !s.closed && !s.approval);
  const closed = statuses.filter((s) => s.closed && !s.approval);
  if (k === 0) return open[1] ?? open[0] ?? statuses[0];
  if (k === 2) return closed[0] ?? open[open.length - 1] ?? statuses[0];
  return open[0] ?? statuses[0];
}

function architectureStatus(opKey: string, statuses: StatusDef[], k: number): StatusDef | undefined {
  const desired: Record<string, string[]> = {
    'ae-design-documents': ['Approved', 'Under review', 'Draft', 'Under review', 'Approved', 'Approved'],
    'ae-site-operations': ['Completed', 'In progress', 'Scheduled', 'Pending', 'Scheduled'],
    'ae-approvals-quality': ['Approved', 'Submitted', 'Under review', 'Approved', 'Submitted', 'Submitted', 'Submitted'],
    'ae-procurement': ['Requested', 'Approved', 'Ordered', 'Part received', 'Received', 'Paid', 'Requested', 'Ordered'],
  };
  const label = desired[opKey]?.[k];
  return label ? statuses.find((s) => s.label === label) : undefined;
}

async function architectureReportSummaries(prisma: Tx, businessId: string): Promise<string[]> {
  const demoProjects = await prisma.project.findMany({ where: { businessId, description: { startsWith: '[DEMO SAMPLE]' } }, select: { id: true, status: true, contractValue: true, progress: true } });
  const projectIds = demoProjects.map((p) => p.id);
  const tasks = projectIds.length ? await prisma.task.findMany({ where: { businessId, projectId: { in: projectIds } }, select: { status: true } }) : [];
  const resources = await prisma.csRecord.findMany({ where: { businessId, moduleKey: 'ae-resources', title: { startsWith: '[DEMO]' } }, select: { data: true } });
  const inspections = await prisma.csRecord.findMany({ where: { businessId, moduleKey: 'ae-site-operations', title: { startsWith: '[DEMO]' } }, select: { status: true } });
  const approvals = await prisma.csRecord.findMany({ where: { businessId, moduleKey: 'ae-approvals-quality', title: { startsWith: '[DEMO]' } }, select: { status: true } });
  const orders = await prisma.purchaseOrder.findMany({ where: { businessId, number: { startsWith: 'AE-DEMO-PO-' } }, select: { status: true, total: true } });
  const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;
  const totalBudget = demoProjects.reduce((sum, p) => sum + p.contractValue, 0);
  const actualSpend = demoProjects.reduce((sum, p) => sum + Math.round(p.contractValue * p.progress / 100), 0);
  const statusCount = (status: string) => demoProjects.filter((p) => p.status === status).length;
  const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
  const allocatedHours = resources.reduce((sum, item) => {
    const data = item.data && typeof item.data === 'object' && !Array.isArray(item.data) ? item.data as Record<string, unknown> : {};
    return sum + (typeof data.workload_hours === 'number' ? data.workload_hours : 0);
  }, 0);
  const pendingInspections = inspections.filter((i) => !['COMPLETED', 'CANCELLED'].includes(i.status)).length;
  const pendingApprovals = approvals.filter((a) => !['APPROVED', 'REJECTED'].includes(a.status)).length;
  const openOrders = orders.filter((o) => !['RECEIVED', 'CANCELLED'].includes(o.status)).length;
  const poValue = orders.reduce((sum, o) => sum + o.total, 0);
  return [
    `SAMPLE PROJECT STATUS · ${demoProjects.length} projects: ${statusCount('ACTIVE')} active, ${statusCount('COMPLETED')} completed, ${statusCount('PLANNING')} planning. Derived from the demo project register.`,
    `SAMPLE PROJECT COST · budget ${money(totalBudget)}; estimated actual spend ${money(actualSpend)} based on each project's progress and contract value.`,
    `SAMPLE BUDGET VARIANCE · budget ${money(totalBudget)} less progress-based spend ${money(actualSpend)} = ${money(totalBudget - actualSpend)} remaining.`,
    `SAMPLE TEAM WORKLOAD · ${resources.length} allocated team records totaling ${allocatedHours} hours; ${demoProjects.length} projects in scope.`,
    `SAMPLE TASK COMPLETION · ${doneTasks} of ${tasks.length} project tasks complete (${tasks.length ? Math.round(doneTasks * 100 / tasks.length) : 0}%).`,
    `SAMPLE SITE INSPECTIONS · ${inspections.length} site activities; ${pendingInspections} remain open or scheduled.`,
    `SAMPLE PROCUREMENT · ${orders.length} purchase orders totaling ${money(poValue)}; ${openOrders} are still open.`,
    `SAMPLE APPROVALS · ${approvals.length} review records; ${pendingApprovals} are awaiting a decision.`,
  ];
}

// ── Meetings and documents ───────────────────────────────────────────────────
const MEETINGS: [day: number, time: string, mins: number, kind: string, status: CsMeetingStatus, mode: CsMeetingMode][] = [
  [-24, '11:00', 60, 'Discovery call', 'COMPLETED', 'VIDEO'],
  [-17, '15:00', 90, 'Workshop', 'COMPLETED', 'IN_PERSON'],
  [-10, '10:30', 60, 'Consultation', 'COMPLETED', 'IN_PERSON'],
  [-6, '16:00', 45, 'Review', 'COMPLETED', 'VIDEO'],
  [-4, '12:00', 30, 'Consultation', 'NO_SHOW', 'PHONE'],
  [-2, '11:00', 60, 'Advisory session', 'CANCELLED', 'IN_PERSON'],
  [-1, '14:00', 60, 'Presentation', 'COMPLETED', 'IN_PERSON'],
  [1, '10:00', 60, 'Consultation', 'SCHEDULED', 'IN_PERSON'],
  [2, '15:00', 30, 'Discovery call', 'SCHEDULED', 'PHONE'],
  [4, '11:30', 90, 'Workshop', 'SCHEDULED', 'IN_PERSON'],
  [6, '09:30', 30, 'Internal', 'SCHEDULED', 'VIDEO'],
  [8, '10:00', 60, 'Advisory session', 'SCHEDULED', 'VIDEO'],
  [13, '14:30', 60, 'Review', 'SCHEDULED', 'IN_PERSON'],
];
/** Professional organisers visit homes rather than run workshops. */
const ORGANIZER_KINDS: Record<string, string> = { Workshop: 'Site visit', 'Advisory session': 'Consultation', Presentation: 'Review' };
const OUTCOMES = ['Proposal requested', 'Scope agreed', 'Findings accepted', 'Next session booked'];

type DocRow = [title: string, category: string, fileName: string, access: CsDocAccess, versions: number, client: number, linkRecord: boolean, expiresInDays?: number];
const DOCS: DocRow[] = [
  ['Engagement letter', 'Contract', 'engagement-letter.txt', 'ALL_STAFF', 1, 0, false],
  ['Proposal', 'Proposal', 'proposal.txt', 'ALL_STAFF', 1, 1, false],
  ['Findings report', 'Report', 'findings-report.txt', 'ALL_STAFF', 2, 0, true],
  ['Financial statements FY 2025-26', 'Financials', 'financial-statements.txt', 'RESTRICTED', 1, 2, false],
  ['Kick-off meeting minutes', 'Correspondence', 'kick-off-minutes.txt', 'ALL_STAFF', 1, 3, false],
];
const LEGAL_DOCS: DocRow[] = [
  ['Engagement letter', 'Contract', 'engagement-letter.txt', 'ALL_STAFF', 1, 0, false, 340],
  ['Statement of claim', 'Court filing', 'statement-of-claim.txt', 'ALL_STAFF', 2, 0, true],
  ['Client passport copy', 'Identity / KYC', 'passport-copy.txt', 'RESTRICTED', 1, 1, false, -4],
  ['Tax return FY 2025-26', 'Tax', 'tax-return.txt', 'RESTRICTED', 1, 2, false],
  ['Professional indemnity policy', 'Agreement', 'indemnity-policy.txt', 'ALL_STAFF', 1, 3, false, 21],
];
const ORGANIZER_DOCS: DocRow[] = [
  ['Service agreement', 'Contract', 'service-agreement.txt', 'ALL_STAFF', 1, 0, false],
  ['Quote', 'Proposal', 'quote.txt', 'ALL_STAFF', 1, 1, false],
  ['Room-by-room plan', 'Deliverable', 'room-plan.txt', 'ALL_STAFF', 2, 0, true],
  ['Donation receipts', 'Other', 'donation-receipts.txt', 'PRIVATE', 1, 2, false],
  ['Walkthrough notes', 'Correspondence', 'walkthrough-notes.txt', 'ALL_STAFF', 1, 3, false],
];

export async function fillConsultingSample(prisma: Tx, ctx: GeneralCtx & { industryKey: string }) {
  const { businessId, ownerUserId } = ctx;
  const sub = subSlugOf(ctx.industryKey);
  const cat = ctx.industryKey.split('.')[0];
  const legal = cat === 'legal-and-accounting';
  const organizer = sub === 'professional-organizer';
  const events = cat === 'event-and-business-service';
  const biz = await prisma.business.findUnique({ where: { id: businessId }, select: { name: true, timezone: true } });
  const tz = biz?.timezone || 'Asia/Kolkata';
  const today = toDay(todayIn(tz));
  const day = (n: number) => new Date(today.getTime() + n * DAY);
  const ymd = (n: number) => day(n).toISOString().slice(0, 10);
  const at = (n: number, hhmm: string) => zonedDateTime(ymd(n), hhmm, tz);

  const clients = await ensureClients(prisma, businessId, sub, cat);
  const clientAt = (i: number) => (clients.length ? clients[i % clients.length] : null);
  const projectPlan = cat === 'architecture-and-engineering' ? AE_PROJECT_PLAN : PROJECT_PLAN;

  // Projects and tasks (the generic Operations tables), unless the business already has projects.
  let projects = 0;
  const shouldCreateProjects = cat === 'architecture-and-engineering'
    ? !(await prisma.project.count({ where: { businessId, description: { startsWith: '[DEMO SAMPLE]' } } }))
    : !(await prisma.project.count({ where: { businessId } }));
  if (shouldCreateProjects) {
    const names = cat === 'architecture-and-engineering' ? AE_PROJECT_NAMES : events ? EB_PROJECTS : PROJECTS[sub] ?? PROJECTS.other;
    for (const [i, p] of projectPlan.entries()) {
      const client = clientAt(i);
      const project = await prisma.project.create({
        data: {
          businessId, code: cat === 'architecture-and-engineering' ? `AE-DEMO-PRJ-${String(i + 1).padStart(4, '0')}` : `PRJ-${String(i + 1).padStart(4, '0')}`, name: names[i], customerId: client?.id ?? null,
          description: `[DEMO SAMPLE] ${names[i]} for ${short(client) ?? 'a client'}. Scope and progress are fictional demonstration data.`, managerUserId: ownerUserId, status: p.status,
          priority: i === 0 ? 'HIGH' : 'MEDIUM', startDate: day(p.start), endDate: day(p.end), contractValue: p.value, progress: p.progress,
          customFields: { team: [] },
        },
      });
      await prisma.task.createMany({
        data: p.tasks.map(([title, status, priority, due]) => ({
          businessId, projectId: project.id, title: cat === 'architecture-and-engineering' ? `[DEMO] ${title}` : title, status, priority, assigneeUserId: ownerUserId, dueDate: day(due), completedAt: status === 'DONE' ? day(due) : null,
        })),
      });
      projects++;
    }
  }
  if (cat === 'architecture-and-engineering') {
    const greenfield = await prisma.project.findFirst({ where: { businessId, name: 'Greenfield Residential Villa', description: { startsWith: '[DEMO SAMPLE]' } }, select: { id: true } });
    if (greenfield && !(await prisma.milestone.count({ where: { businessId, projectId: greenfield.id, name: { startsWith: '[DEMO]' } } }))) {
      await prisma.milestone.createMany({ data: [
        { businessId, projectId: greenfield.id, name: '[DEMO] Architectural floor plan approved', status: 'DONE', dueDate: day(-20), completedAt: day(-20), sortOrder: 0, billingAmount: 450000 },
        { businessId, projectId: greenfield.id, name: '[DEMO] Foundation inspection complete', status: 'DONE', dueDate: day(-8), completedAt: day(-8), sortOrder: 1, billingAmount: 900000 },
        { businessId, projectId: greenfield.id, name: '[DEMO] Structural frame review', status: 'IN_PROGRESS', dueDate: day(12), sortOrder: 2, billingAmount: 1200000 },
        { businessId, projectId: greenfield.id, name: '[DEMO] Electrical and plumbing sign-off', status: 'PENDING', dueDate: day(28), sortOrder: 3, billingAmount: 850000 },
        { businessId, projectId: greenfield.id, name: '[DEMO] Practical completion', status: 'PENDING', dueDate: day(70), sortOrder: 4, billingAmount: 1100000 },
      ] });
    }

    const sampleEmployees = [
      ['AE-DEMO-EMP-001', 'Arun Kumar', 'Project Manager', 'Project Management', 65000],
      ['AE-DEMO-EMP-002', 'Priya Sharma', 'Architect', 'Design', 58000],
      ['AE-DEMO-EMP-003', 'Rahul Kumar', 'Civil Engineer', 'Engineering', 52000],
      ['AE-DEMO-EMP-004', 'Karthik Raj', 'Site Supervisor', 'Site Operations', 42000],
      ['AE-DEMO-EMP-005', 'Meena Devi', 'Quantity Surveyor', 'Estimation', 48000],
      ['AE-DEMO-EMP-006', 'Vignesh Kumar', 'Procurement Officer', 'Procurement', 44000],
    ] as const;
    for (const [code, name, designation, department, wageRate] of sampleEmployees) {
      if (!(await prisma.employee.findFirst({ where: { businessId, code } }))) {
        await prisma.employee.create({ data: { businessId, code, name: `[DEMO] ${name}`, designation, department, wageRate, wageType: 'MONTHLY', joinDate: day(-180), projectId: greenfield?.id ?? null } });
      }
    }

    if (greenfield && !(await prisma.qcInspection.count({ where: { businessId, projectId: greenfield.id, title: { startsWith: '[DEMO]' } } }))) {
      const foundation = await prisma.milestone.findFirst({ where: { businessId, projectId: greenfield.id, name: '[DEMO] Foundation inspection complete' }, select: { id: true } });
      await prisma.qcInspection.createMany({ data: [
        { businessId, projectId: greenfield.id, milestoneId: foundation?.id, title: '[DEMO] Foundation Inspection', area: 'Villa foundation', status: 'PASSED', scheduledFor: day(-8), inspectedAt: at(-8, '10:00'), inspectorUserId: ownerUserId, remarks: 'Sample record: reinforcement and concrete checks passed.' },
        { businessId, projectId: greenfield.id, title: '[DEMO] Structural Inspection', area: 'Ground floor frame', status: 'SCHEDULED', scheduledFor: day(4), inspectorUserId: ownerUserId, remarks: 'Sample record: verify columns and beam connections.' },
        { businessId, projectId: greenfield.id, title: '[DEMO] Electrical Inspection', area: 'First floor', status: 'SCHEDULED', scheduledFor: day(12), inspectorUserId: ownerUserId, remarks: 'Sample record: check wiring against approved layout.' },
      ] });
    }

    const orderExamples = [
      { number: 'AE-DEMO-PO-001', vendor: 'ABC Building Materials · Chennai', sku: 'AE-DEMO-CEMENT', item: 'Cement', unit: 'Bags', quantity: 500, unitCost: 420, total: 210000, status: 'REQUESTED' as const },
      { number: 'AE-DEMO-PO-002', vendor: 'Prime Steel Suppliers · Chennai', sku: 'AE-DEMO-STEEL', item: 'Steel', unit: 'Kg', quantity: 5000, unitCost: 72, total: 360000, status: 'APPROVED' as const },
      { number: 'AE-DEMO-PO-003', vendor: 'Smart Electrical Solutions · Bengaluru', sku: 'AE-DEMO-ELECTRICAL', item: 'Electrical Materials', unit: 'Lot', quantity: 1, unitCost: 120000, total: 120000, status: 'ORDERED' as const },
      { number: 'AE-DEMO-PO-004', vendor: 'ABC Building Materials · Chennai', sku: 'AE-DEMO-SAND', item: 'Sand', unit: 'Loads', quantity: 100, unitCost: 1500, total: 150000, status: 'REQUESTED' as const },
    ];
    for (const sample of orderExamples) {
      let sku = sample.sku;
      let item = null as { id: string } | null;
      for (let suffix = 1; suffix <= 20; suffix++) {
        const candidateSku = suffix === 1 ? sku : `${sample.sku}-SAMPLE-${suffix}`;
        const candidate = await prisma.inventoryItem.findFirst({ where: { businessId, sku: candidateSku }, select: { id: true, name: true } });
        if (!candidate || candidate.name.startsWith('[DEMO]')) {
          sku = candidateSku;
          item = candidate;
          break;
        }
      }
      if (!item) item = await prisma.inventoryItem.create({ data: { businessId, sku: `${sample.sku}-SAMPLE-21`, name: `[DEMO] ${sample.item}`, category: 'Architecture & Engineering demo materials', unit: sample.unit, quantity: 0, unitCost: sample.unitCost }, select: { id: true } });
      let orderNumber = sample.number;
      let order = null as { id: string; note?: string | null } | null;
      for (let suffix = 1; suffix <= 20; suffix++) {
        const candidateNumber = suffix === 1 ? orderNumber : `${sample.number}-SAMPLE-${suffix}`;
        const candidate = await prisma.purchaseOrder.findFirst({ where: { businessId, number: candidateNumber }, select: { id: true, note: true } });
        if (!candidate || candidate.note?.startsWith('[DEMO SAMPLE]')) {
          orderNumber = candidateNumber;
          order = candidate;
          break;
        }
      }
      if (!order) {
        order = await prisma.purchaseOrder.create({ data: {
          businessId, projectId: greenfield?.id ?? null, number: orderNumber, vendor: sample.vendor, status: sample.status,
          neededBy: day(15), total: sample.total, requestedByUserId: ownerUserId, note: '[DEMO SAMPLE] Procurement example linked to Greenfield Residential Villa.',
        }, select: { id: true } });
        await prisma.purchaseOrderLine.create({ data: { businessId, orderId: order.id, itemId: item.id, quantity: sample.quantity, unitCost: sample.unitCost, total: sample.total } });
      }
    }
  }
  const aeProjectRollup = cat === 'architecture-and-engineering'
    ? (await prisma.project.findMany({ where: { businessId, description: { startsWith: '[DEMO SAMPLE]' } }, select: { contractValue: true, progress: true } })).reduce((totals, project) => ({
      count: totals.count + 1,
      budget: totals.budget + Number(project.contractValue ?? 0),
      actual: totals.actual + Math.round(Number(project.contractValue ?? 0) * project.progress / 100),
    }), { count: 0, budget: 0, actual: 0 })
    : undefined;

  // Operation records, built from the sub-category's published configuration.
  const cfg = await prisma.osConfiguration.findUnique({ where: { industryKey: ctx.industryKey }, select: { id: true, publishedVersion: true } });
  const published = cfg?.publishedVersion
    ? await prisma.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } }, select: { items: true } })
    : null;
  const ops = (published ? parseSnapshot(published.items) : []).filter((o) => o.kind === 'RECORDS' && o.visible && o.schema);
  const linkable: { id: string; customerId: string | null }[] = [];
  let records = 0;
  const orderedOps = cat === 'architecture-and-engineering' ? [...ops].sort((a, b) => Number(a.key === 'ae-reports') - Number(b.key === 'ae-reports')) : ops;
  for (const [i, op] of orderedOps.entries()) {
    const schema = op.schema as RecordSchema;
    if (!schema.statuses?.length) continue;
    const isContacts = op.key === 'contacts';
    const aeCounts: Record<string, number> = { 'ae-work-planning': 24, 'ae-design-documents': 6, 'ae-site-operations': 9, 'ae-approvals-quality': 7, 'ae-resources': 6, 'ae-reports': 8, 'ae-procurement': 8 };
    const ebRows = events ? EB_SAMPLE[op.key] : undefined;
    const count = isContacts ? Math.min(CONTACTS.length, Math.max(clients.length, 3)) : cat === 'architecture-and-engineering' ? aeCounts[op.key] ?? 3 : ebRows?.length ?? 3;
    const reportSummaries = cat === 'architecture-and-engineering' && op.key === 'ae-reports' ? await architectureReportSummaries(prisma, businessId) : undefined;
    const firstArea = schema.fields.findIndex((f) => f.type === 'textarea');
    for (let k = 0; k < count; k++) {
      const eb = ebRows?.[k];
      const status = (eb ? schema.statuses.find((s) => s.label === eb.status && !s.approval) : undefined) ?? (cat === 'architecture-and-engineering' ? architectureStatus(op.key, schema.statuses, k) : undefined) ?? statusFor(schema.statuses, k);
      const closed = !!status.closed;
      const client = schema.client === 'none' ? null : clientAt(eb?.client ?? (isContacts ? k : i + k));
      const contact = isContacts ? CONTACTS[k] : null;
      const operationTitles = TITLES[op.key];
      const repeatedTitle = operationTitles ? `${operationTitles[k % operationTitles.length]}${k >= operationTitles.length ? ` · Request ${k + 1}` : ''}` : null;
      const baseTitle = eb?.title ?? contact ?? repeatedTitle ?? (client ? `${schema.titleLabel}: ${short(client)}` : `${schema.titleLabel} ${k + 1}`);
      const title = cat === 'architecture-and-engineering' ? `[DEMO] ${baseTitle}` : baseTitle;
      const raw: Record<string, unknown> = {};
      schema.fields.forEach((f, fi) => {
        const v = valueFor(f, fi, k, { title, client, contact, closed, fillArea: op.key === 'ae-reports' || k === 0 || (k === 1 && fi === firstArea), sub, cat, ymd, projectCount: aeProjectRollup?.count, projectBudget: aeProjectRollup?.budget, projectActual: aeProjectRollup?.actual, reportSummary: reportSummaries?.[k] });
        if (v !== undefined) raw[f.key] = v;
      });
      if (eb) {
        // Event & Business Service: the scripted values, where the field (and select option) still exists.
        for (const f of schema.fields) {
          const v = eb.data[f.key] ?? (eb.dates?.[f.key] !== undefined ? ymd(eb.dates[f.key]) : undefined);
          if (v === undefined || (f.type === 'select' && !f.options?.includes(String(v)))) continue;
          raw[f.key] = v;
        }
      }
      const data = validateData(schema, raw);
      const created = at(-(30 - 4 * k - (i % 4)), '10:30');
      const events: { kind: string; content: string; changes?: Prisma.InputJsonValue; createdAt: Date }[] = [
        { kind: 'CREATED', content: `${op.label} created`, createdAt: created },
      ];
      const first = schema.statuses[0];
      if (status.key !== first.key) {
        events.push({ kind: 'STATUS', content: `${first.label} → ${status.label}`, changes: { from: first.key, to: status.key }, createdAt: new Date(created.getTime() + 2 * DAY) });
      }
      if (k === 0 && !isContacts) events.push({ kind: 'NOTE', content: 'Kick-off call held; information request sent to the client.', createdAt: new Date(created.getTime() + 3 * DAY) });
      const record = await prisma.csRecord.create({
        data: {
          businessId, moduleKey: op.key, number: k + 1, title, status: status.key,
          priority: (['HIGH', 'MEDIUM', 'LOW'] as const)[(k + i) % 3], customerId: client?.id ?? null, ownerUserId,
          dueDate: schema.dueLabel && eb?.due !== undefined ? day(eb.due) : schema.dueLabel ? (closed ? day(-(18 + k)) : k === 1 && i % 2 === 0 ? day(-3) : day(6 + 5 * k + (i % 5))) : null,
          data: data as Prisma.InputJsonValue, searchText: searchTextFor(schema, title, data, client?.name),
          createdById: ownerUserId, updatedById: ownerUserId, createdAt: created, updatedAt: events[events.length - 1].createdAt,
        },
      });
      await prisma.csRecordEvent.createMany({ data: events.map((e) => ({ businessId, recordId: record.id, actorUserId: ownerUserId, ...e })) });
      if (k === 0 && !isContacts) linkable.push({ id: record.id, customerId: record.customerId });
      records++;
    }
  }

  // Meetings: a few weeks of history and the coming two weeks, one at a time (no double-booking).
  for (const [i, [d, time, mins, kind0, status, mode]] of MEETINGS.entries()) {
    const kind = organizer ? ORGANIZER_KINDS[kind0] ?? kind0 : events ? EB_MEETING_KINDS[kind0] ?? kind0 : kind0;
    const internal = kind === 'Internal';
    const link = !internal && i % 3 === 0 && linkable.length ? linkable[(i / 3) % linkable.length] : null;
    const client = internal ? null : (link?.customerId && clients.find((c) => c.id === link.customerId)) || clientAt(i);
    const startAt = at(d, time);
    const meetingTitle = internal ? 'Weekly team huddle' : `${kind}: ${short(client)}`;
    await prisma.csMeeting.create({
      data: {
        businessId, title: cat === 'architecture-and-engineering' ? `[DEMO] ${meetingTitle}` : meetingTitle, kind, customerId: client?.id ?? null,
        consultantUserId: ownerUserId, recordId: link?.id ?? null, startAt, endAt: new Date(startAt.getTime() + mins * 60_000), mode,
        location: mode === 'IN_PERSON' ? (client?.address ?? 'Our office') : mode === 'VIDEO' ? 'Google Meet' : client?.phone ?? null,
        status, createdById: ownerUserId, createdAt: at(Math.min(d, 0) - 5, '09:00'),
        agenda: '1. Progress since the last meeting\n2. Open questions\n3. Next steps',
        notes: status === 'COMPLETED' ? 'Walked through the current position and priorities; the client will share the remaining data this week.'
          : status === 'NO_SHOW' ? 'Client did not join; message sent to reschedule.'
          : status === 'CANCELLED' ? 'Client asked to move this to next week.' : null,
        outcome: status === 'COMPLETED' ? OUTCOMES[i % OUTCOMES.length] : null,
      },
    });
  }

  // Documents with a stored file (one with two versions), so download and version history work.
  let documents = 0;
  const storage = fileStorage();
  for (const [title0, category, fileName, access, versions, ci, linkRecord, expiresIn] of organizer ? ORGANIZER_DOCS : legal ? LEGAL_DOCS : events ? EB_DOCS : DOCS) {
    const title = cat === 'architecture-and-engineering' ? `[DEMO] ${title0}` : title0;
    const client = clientAt(ci);
    const link = linkRecord ? linkable[0] ?? null : null;
    const files: { key: string; size: number; createdAt: Date; note: string }[] = [];
    for (let v = 1; v <= versions; v++) {
      const body = Buffer.from(
        `${title}${v > 1 ? ` (version ${v})` : ''}\nClient: ${short(client) ?? '-'}\nPrepared by: ${biz?.name ?? 'Your practice'}\n\n` +
          'This is a sample document added by Drawlead so you can try the Documents page: download it, upload a new version and choose who can see it. Replace it with your own file.\n',
        'utf8',
      );
      const key = newStorageKey(businessId, '.txt');
      await storage.put(key, body);
      files.push({ key, size: body.length, createdAt: at(-(20 - 6 * v + documents), '12:00'), note: v === 1 ? (versions > 1 ? 'First draft' : 'First upload') : 'Final after client comments' });
    }
    const last = files[files.length - 1];
    const doc = await prisma.csDocument.create({
      data: {
        businessId, title, category, description: null, customerId: client?.id ?? null, recordId: link?.id ?? null,
        access, accessRoles: access === 'RESTRICTED' ? [legal ? 'managing-partner' : events ? 'eb-manager' : 'practice-manager'] : [], version: versions, fileName, mimeType: 'text/plain',
        expiresOn: expiresIn !== undefined ? day(expiresIn) : null,
        size: last.size, storageKey: last.key, uploadedById: ownerUserId, updatedById: ownerUserId, createdAt: files[0].createdAt,
      },
    });
    await prisma.csDocumentVersion.createMany({
      data: files.map((f, v) => ({ businessId, documentId: doc.id, version: v + 1, fileName, mimeType: 'text/plain', size: f.size, storageKey: f.key, note: f.note, uploadedById: ownerUserId, createdAt: f.createdAt })),
    });
    documents++;
  }

  return { clients: clients.length, projects, records, meetings: MEETINGS.length, documents };
}
