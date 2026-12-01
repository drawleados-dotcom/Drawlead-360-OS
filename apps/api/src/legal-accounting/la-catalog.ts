/**
 * Legal & Accounting OS: the built-in operations and the starting
 * configuration of the 33 sub-categories.
 *
 * Seed data only, like consulting/os-catalog.ts: os-bootstrap.ts inserts any
 * missing operation and publishes version 1 of every sub-category that has no
 * configuration yet. After that the Super Admin edits each sub-category
 * independently in the OS Configuration Manager.
 *
 * Every sub-category starts with the same eight operations. Only the third
 * one, Cases, Matters & Service Management, comes in three field sets (law
 * practice, accounting/tax/payroll, corporate & notarial) so a bookkeeping
 * firm is not asked for a court and a law firm is not asked for an audit
 * opinion. All three carry the same sidebar name.
 *
 * Records are registers with statuses. Nothing here files anything, moves
 * money or approves anything automatically. Statuses marked `approval` need a
 * second person (see consulting-records.service.ts). Compliance defaults are
 * jurisdiction-neutral: each firm records its own jurisdiction and regulator.
 */
import type { CatalogModule } from '../consulting/os-catalog';
import { area, bool, date, email, money, num, pct, phone, pick, schema, st, text } from '../consulting/os-catalog';
import type { RecordSchema, StatusDef, StatusTone } from '../consulting/os-schema';
import { LA_CATEGORY, LA_SUBCATEGORIES, PracticeGroup, laGroupOf } from './la-products';

const LA = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: LA_CATEGORY, isCommon: false, schema: s,
});

/** A status that only a second person with approval permission may set. */
const approval = (label: string, tone: StatusTone, closed = false): StatusDef => ({ ...st(label, tone, closed), approval: true });

const MATTERS_LABEL = 'Cases, Matters & Service Management';

export const LA_CATALOG: CatalogModule[] = [
  LA('la-engagements', 'Clients & Engagements', 'Handshake',
    'Client onboarding and engagements: client type and classification, identity checks, conflict check, engagement letter, fee basis, responsible person and communication notes.',
    schema('ENG', 'Engagement', 'Engagement end / renewal', [
      st('Enquiry', 'slate'), st('Conflict check', 'amber'), st('Proposal sent', 'sky'), approval('Approved to act', 'sky'),
      st('Letter signed', 'violet'), st('Active', 'blue'), st('On hold', 'amber'),
      st('Completed', 'emerald', true), st('Declined', 'red', true), st('Withdrawn', 'slate', true),
    ], [
      pick('client_type', 'Client type', ['Individual', 'Company', 'Partnership', 'Trust', 'Non-profit', 'Government body'], { col: true, req: true }),
      pick('client_classification', 'Client classification', ['New client', 'Existing client', 'Key account', 'Pro bono', 'Legal aid / subsidised', 'Referral'], { col: true }),
      text('service_area', 'Service / practice area', { col: true }),
      pick('engagement_type', 'Engagement type', ['One-off matter', 'Ongoing retainer', 'Fixed-scope project', 'Annual compliance', 'Advisory', 'Subscription plan']),
      pick('onboarding_status', 'Onboarding', ['Not started', 'ID requested', 'ID verified', 'Documents received', 'Onboarding complete'], { col: true }),
      bool('id_verified', 'Identity verified (KYC)'),
      pick('conflict_check', 'Conflict check', ['Not checked', 'Clear', 'Potential conflict', 'Conflict - declined']),
      date('conflict_checked_on', 'Conflict checked on'),
      pick('fee_basis', 'Fee basis', ['Hourly', 'Fixed fee', 'Retainer', 'Contingency / success fee', 'Capped fee', 'Pro bono', 'Subscription']),
      money('fee_amount', 'Agreed fee / hourly rate'),
      money('retainer_amount', 'Retainer / deposit'),
      pick('billing_frequency', 'Billing', ['On completion', 'Monthly', 'Quarterly', 'Annually', 'Milestones']),
      date('letter_sent_on', 'Engagement letter sent'),
      date('letter_signed_on', 'Engagement letter signed'),
      date('start_date', 'Start date'),
      text('responsible_person', 'Responsible partner / manager'),
      text('primary_contact', 'Client contact person'),
      email('contact_email', 'Contact email'),
      phone('contact_phone', 'Contact phone'),
      pick('preferred_channel', 'Preferred contact', ['Email', 'Phone', 'In person', 'Video call', 'Post']),
      text('referral_source', 'Referral source'),
      area('scope', 'Scope of work'),
      area('terms', 'Key terms / exclusions'),
      area('communication_log', 'Communication notes'),
    ])),

  LA('la-matters-law', 'Cases & Matters (law practice)', 'Gavel',
    'Cases and matters: reference and court numbers, court and hearings, parties, limitation dates, assigned team, mediation, case notes, progress and outcome.',
    schema('MAT', 'Case / matter', 'Next court date / deadline', [
      st('Intake', 'slate'), st('Open', 'blue'), st('In preparation', 'sky'), st('Filed', 'violet'), st('Hearing scheduled', 'amber'),
      st('Awaiting decision', 'violet'), st('In negotiation', 'sky'), st('On hold', 'amber'),
      st('Resolved', 'emerald', true), st('Settled', 'emerald', true), st('Unsuccessful', 'red', true), st('Closed', 'slate', true),
    ], [
      pick('matter_type', 'Matter type', [
        'Litigation', 'Advisory', 'Transaction', 'Mediation', 'Arbitration', 'Criminal defence', 'Family proceedings',
        'Immigration application', 'IP filing / dispute', 'Estate / probate', 'Bankruptcy / insolvency', 'Employment claim',
        'Personal injury claim', 'Regulatory / investigation', 'Other',
      ], { col: true, req: true }),
      text('case_category', 'Case category / practice area', { col: true }),
      text('case_number', 'Court case number', { col: true }),
      text('court', 'Court / tribunal'),
      text('judge', 'Judge / presiding officer'),
      text('jurisdiction', 'Jurisdiction'),
      pick('client_role', 'Client role', ['Claimant / plaintiff', 'Defendant / respondent', 'Applicant', 'Appellant', 'Accused', 'Witness', 'Advisory only', 'Mediating party']),
      text('opposing_party', 'Opposing party'),
      text('opposing_counsel', 'Opposing counsel'),
      date('next_hearing', 'Next hearing'),
      pick('hearing_type', 'Hearing type', ['Mention', 'Directions', 'Interlocutory', 'Trial', 'Sentencing', 'Appeal', 'Mediation session', 'Other']),
      date('filed_on', 'Filed on'),
      date('limitation_date', 'Limitation / statutory deadline'),
      money('claim_value', 'Claim / dispute value'),
      money('estimated_fees', 'Estimated fees'),
      text('assigned_team', 'Assigned team'),
      bool('conflict_cleared', 'Conflict check cleared'),
      pick('mediation_outcome', 'Mediation outcome', ['Not applicable', 'Pending', 'Agreement reached', 'Partial agreement', 'No agreement']),
      pct('progress', 'Progress'),
      text('outcome', 'Outcome / judgment'),
      date('outcome_date', 'Outcome date'),
      area('case_summary', 'Case summary'),
      area('case_notes', 'Case notes'),
      area('next_steps', 'Next steps'),
    ])),

  LA('la-matters-accounting', 'Service assignments (accounting, tax & payroll)', 'Calculator',
    'Bookkeeping, accounts, audit, tax and payroll assignments: period, filing type and authority, preparer and reviewer, deadlines, hours, audit opinion and filing reference.',
    schema('JOB', 'Assignment', 'Filing / delivery deadline', [
      st('Not started', 'slate'), st('Awaiting client records', 'amber'), st('In progress', 'blue'), st('In review', 'violet'),
      st('Awaiting client sign-off', 'amber'), approval('Approved for filing', 'sky'),
      st('Filed / delivered', 'emerald', true), st('Completed', 'emerald', true), st('Cancelled', 'red', true),
    ], [
      pick('service_type', 'Service', [
        'Bookkeeping', 'Annual accounts', 'Management accounts', 'Audit', 'Review engagement', 'Tax return - individual',
        'Tax return - company', 'Sales tax / VAT / GST return', 'Payroll run', 'Payroll year-end', 'Tax planning',
        'Tax investigation support', 'Company secretarial', 'Advisory', 'Other',
      ], { col: true, req: true }),
      text('period', 'Period covered', { col: true }),
      date('period_end', 'Period end'),
      text('filing_type', 'Filing / return type'),
      text('authority', 'Tax / filing authority'),
      text('authority_reference', 'Authority reference'),
      text('preparer', 'Prepared by', { col: true }),
      text('reviewer', 'Reviewed by'),
      date('records_received_on', 'Client records received on'),
      pick('recurrence', 'Repeats', ['Does not repeat', 'Monthly', 'Quarterly', 'Annually']),
      area('audit_scope', 'Audit / review scope'),
      pick('audit_opinion', 'Audit opinion', ['Not applicable', 'Unmodified', 'Qualified', 'Adverse', 'Disclaimer']),
      money('materiality', 'Materiality'),
      money('tax_payable', 'Tax payable (negative = refund)'),
      money('fee', 'Fee'),
      num('hours_budget', 'Budgeted hours'),
      num('hours_spent', 'Hours spent'),
      pct('progress', 'Progress'),
      date('filed_on', 'Filed / delivered on'),
      text('filing_reference', 'Filing confirmation reference'),
      area('review_notes', 'Review notes'),
      area('notes', 'Notes'),
    ])),

  LA('la-matters-corporate', 'Service requests (corporate & notarial)', 'Stamp',
    'Company formation, offshore set-up, notarial acts, conveyancing and government services: authority, application numbers, entities, parties, fees and completion.',
    schema('SRV', 'Service request', 'Target completion', [
      st('Received', 'slate'), st('Documents pending', 'amber'), st('In progress', 'blue'), approval('Approved for submission', 'sky'),
      st('Submitted to authority', 'violet'), st('Awaiting authority', 'amber'),
      st('Completed', 'emerald', true), st('Rejected', 'red', true), st('Cancelled', 'slate', true),
    ], [
      pick('service_type', 'Service', [
        'Company incorporation', 'Offshore company set-up', 'Company amendment', 'Annual return / renewal', 'Company closure',
        'Notarisation', 'Apostille / legalisation', 'Certified copy', 'Affidavit / statutory declaration', 'Property conveyance',
        'Title search', 'Government licence / permit', 'Visa / residency support', 'Registered agent service', 'Other',
      ], { col: true, req: true }),
      text('jurisdiction', 'Jurisdiction', { col: true }),
      text('entity_name', 'Entity / property / document'),
      pick('entity_type', 'Entity type', ['Private company', 'Public company', 'LLC', 'Partnership', 'Branch', 'Foundation', 'Trust', 'Individual', 'Property', 'Not applicable']),
      text('authority', 'Registry / authority'),
      text('application_number', 'Application / registration number', { col: true }),
      date('submitted_on', 'Submitted on'),
      date('granted_on', 'Granted / registered on'),
      text('certificate_number', 'Certificate number'),
      date('renewal_date', 'Renewal / annual return date'),
      text('registered_agent', 'Registered agent'),
      area('directors', 'Directors / signatories'),
      area('owners', 'Shareholders / beneficial owners'),
      text('property_address', 'Property address'),
      money('transaction_value', 'Transaction / property value'),
      date('settlement_date', 'Settlement / completion date'),
      pick('notarial_act', 'Notarial act', ['Not applicable', 'Acknowledgment', 'Jurat', 'Oath / affirmation', 'Copy certification', 'Signature witnessing', 'Protest']),
      bool('signer_id_checked', 'Signer identity checked'),
      text('register_entry', 'Notary register entry number'),
      money('government_fees', 'Government fees'),
      money('service_fee', 'Service fee'),
      area('requirements', 'Requirements / checklist'),
      area('notes', 'Notes'),
    ])),

  LA('la-accounting', 'Accounting & Financial Management', 'Wallet',
    'Income, expenses, journal entries, bank transactions, payroll, tax and trust-account records with approval, payment tracking and reconciliation. Records only: nothing is paid or posted to a bank automatically.',
    schema('ACC', 'Entry', 'Due date', [
      st('Draft', 'slate'), st('Pending approval', 'amber'), approval('Approved', 'sky'), st('Posted', 'blue'), st('Partially paid', 'amber'),
      st('Paid / settled', 'emerald', true), st('Reconciled', 'emerald', true), st('Rejected', 'red', true), st('Void', 'slate', true),
    ], [
      pick('entry_type', 'Entry type', [
        'Income', 'Expense', 'Journal entry', 'Bank transaction', 'Payroll record', 'Tax record',
        'Client trust / escrow movement', 'Disbursement', 'Budget line', 'Adjustment',
      ], { col: true, req: true }),
      text('account', 'Account (ledger)', { col: true }),
      text('account_code', 'Account code'),
      money('amount', 'Amount', { col: true, req: true }),
      pick('direction', 'Debit / credit', ['Debit', 'Credit', 'Not applicable']),
      text('contra_account', 'Contra account (journal)'),
      date('transaction_date', 'Transaction date', { col: true }),
      text('period', 'Accounting period'),
      pick('tax_type', 'Tax', ['None', 'Sales tax / VAT / GST', 'Withholding tax', 'Income tax', 'Payroll tax', 'Other']),
      money('tax_amount', 'Tax amount'),
      pick('payment_method', 'Payment method', ['Bank transfer', 'Card', 'Cash', 'Cheque', 'Direct debit', 'Trust account', 'Other']),
      text('counterparty', 'Payee / payer'),
      text('reference', 'Invoice / bank reference'),
      text('employee_name', 'Employee (payroll)'),
      money('gross_pay', 'Gross pay'),
      money('deductions', 'Deductions'),
      money('net_pay', 'Net pay'),
      money('budget_amount', 'Budgeted amount'),
      money('amount_paid', 'Amount paid'),
      money('outstanding', 'Outstanding balance', { col: true }),
      bool('reconciled', 'Reconciled'),
      date('reconciled_on', 'Reconciled on'),
      text('statement_ref', 'Bank statement reference'),
      area('notes', 'Notes'),
    ], 'optional')),

  LA('la-deadlines', 'Tasks, Appointments & Deadlines', 'CalendarClock',
    'Tasks, appointments, client meetings, court hearings, filing and tax deadlines and audit schedules, with priority, owner, reminders and repeat schedules. Add the Calendar operation to see them on a month view.',
    schema('TSK', 'Item', 'Date / deadline', [
      st('To do', 'slate'), st('Scheduled', 'sky'), st('In progress', 'blue'), st('Waiting on others', 'amber'),
      st('Done', 'emerald', true), st('Missed', 'red', true), st('Cancelled', 'slate', true),
    ], [
      pick('item_type', 'Type', [
        'Task', 'Appointment', 'Client meeting', 'Court hearing', 'Filing deadline', 'Tax deadline', 'Audit schedule',
        'Limitation date', 'Compliance deadline', 'Reminder', 'Other',
      ], { col: true, req: true }),
      text('time', 'Time (e.g. 10:30)', { col: true }),
      num('duration_minutes', 'Duration (minutes)'),
      text('location', 'Location / court / video link', { col: true }),
      text('related_matter', 'Related case / matter reference', { col: true }),
      text('attendees', 'Attendees'),
      pick('reminder', 'Remind the owner', ['No reminder', 'On the day', '1 day before', '3 days before', '1 week before', '2 weeks before', '1 month before']),
      pick('recurrence', 'Repeats', ['Does not repeat', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Annually']),
      pct('progress', 'Progress'),
      date('completed_on', 'Completed on'),
      area('description', 'Description'),
      area('outcome', 'Outcome / notes'),
    ], 'optional')),

  LA('la-compliance', 'Compliance & Risk Management', 'ShieldCheck',
    'Regulatory requirements, checklists, risk assessments, internal audits, client due diligence, licences and tax compliance, with verification, sign-off and alerts. Set the jurisdiction and regulator that apply to your firm.',
    schema('CR', 'Compliance item', 'Deadline', [
      st('Open', 'slate'), st('In progress', 'blue'), st('Awaiting verification', 'amber'), st('Under review', 'violet'),
      st('Non-compliant', 'red'), st('Escalated', 'red'), approval('Signed off', 'emerald', true), st('Closed', 'slate', true),
    ], [
      pick('item_type', 'Type', [
        'Regulatory requirement', 'Compliance checklist', 'Risk assessment', 'Internal audit', 'Client due diligence (KYC / AML)',
        'Conflict of interest check', 'Licence / practising certificate', 'Professional indemnity insurance', 'Data protection review',
        'Trust account audit', 'Tax compliance', 'Continuing professional development', 'Complaint', 'Policy review', 'Other',
      ], { col: true, req: true }),
      text('jurisdiction', 'Jurisdiction', { col: true }),
      text('regulator', 'Regulator / professional body'),
      text('requirement', 'Requirement / rule reference'),
      pick('risk_area', 'Risk area', ['Client', 'Matter', 'Financial', 'Operational', 'Regulatory', 'Data & confidentiality', 'Reputational', 'Other']),
      pick('likelihood', 'Likelihood', ['Rare', 'Unlikely', 'Possible', 'Likely', 'Almost certain']),
      pick('impact', 'Impact', ['Minor', 'Moderate', 'Major', 'Severe']),
      pick('risk_rating', 'Risk rating', ['Low', 'Medium', 'High', 'Critical'], { col: true }),
      area('checklist', 'Checklist (one item per line)'),
      bool('checklist_complete', 'Checklist complete'),
      area('controls', 'Controls in place'),
      pick('verification_method', 'Verification method', ['Document check', 'Electronic verification', 'In person', 'Third party', 'Not applicable']),
      bool('documents_verified', 'Documents verified'),
      date('verified_on', 'Verified on'),
      date('document_expiry', 'Licence / document expiry'),
      area('findings', 'Findings'),
      area('remediation', 'Remediation actions'),
      date('remediation_due', 'Remediation due'),
      text('reviewer', 'Reviewer'),
      date('next_review', 'Next review date'),
      text('filing_reference', 'Filing / submission reference'),
      bool('alert', 'Raise compliance alert'),
    ], 'optional')),
];

const MATTERS_BY_GROUP: Record<PracticeGroup, string> = {
  law: 'la-matters-law',
  accounting: 'la-matters-accounting',
  corporate: 'la-matters-corporate',
};

/** The eight operations a Legal & Accounting sub-category starts with, in sidebar order. */
export function laDefaultOperations(industryKey: string): string[] {
  return ['dashboard', 'la-engagements', MATTERS_BY_GROUP[laGroupOf(industryKey)], 'la-accounting', 'documents', 'la-deadlines', 'la-compliance', 'reports'];
}

/** Sidebar names the starting configuration gives operations whose library name differs. */
export const LA_DEFAULT_LABELS: Record<string, string> = {
  'la-matters-law': MATTERS_LABEL,
  'la-matters-accounting': MATTERS_LABEL,
  'la-matters-corporate': MATTERS_LABEL,
  documents: 'Documents, Contracts & Records',
};

/** Sub-category slugs whose default configuration includes a Legal & Accounting operation. */
export function laSuggestedFor(moduleKey: string): string[] {
  if (!moduleKey.startsWith('la-')) return [];
  return Object.keys(LA_SUBCATEGORIES).filter((slug) => laDefaultOperations(`${LA_CATEGORY}.${slug}`).includes(moduleKey));
}
