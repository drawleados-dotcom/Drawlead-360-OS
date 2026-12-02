/**
 * Finance & Insurance OS: the built-in operations and the starting
 * configuration shared by all 35 sub-categories.
 *
 * Seed data only, like consulting/os-catalog.ts: os-bootstrap.ts inserts any
 * missing operation and publishes version 1 of every sub-category that has no
 * configuration yet. After that the Super Admin edits each sub-category
 * independently in the OS Configuration Manager.
 *
 * Every operation is schema-driven (RECORDS). Records are registers with
 * statuses: nothing here moves money or approves anything automatically.
 * Compliance defaults are jurisdiction-neutral; each organisation records its
 * own jurisdiction, regulator and checklist.
 */
import type { CatalogModule } from '../consulting/os-catalog';
import { area, bool, date, money, num, pct, pick, schema, st, text } from '../consulting/os-catalog';
import type { RecordSchema } from '../consulting/os-schema';
import { FI_CATEGORY, FI_PRODUCT_NAMES } from './fi-products';

const FI = (key: string, name: string, icon: string, description: string, s: RecordSchema): CatalogModule => ({
  key, name, icon, description, kind: 'RECORDS', categorySlug: FI_CATEGORY, isCommon: false, schema: s,
});

const PAY_FREQ = ['Monthly', 'Quarterly', 'Half-yearly', 'Annual', 'Single payment'];
const RISK = ['Low', 'Medium', 'High', 'Very high'];

export const FI_CATALOG: CatalogModule[] = [
  FI('fi-products', 'Financial Products & Services', 'Landmark',
    'Products and services you offer: category, pricing, fees, interest, eligibility, terms and status, with documents and change history.',
    schema('FP', 'Product name', 'Next review date', [
      st('Draft', 'slate'), st('Under review', 'violet'), st('Active', 'emerald'), st('Suspended', 'amber'), st('Retired', 'slate', true),
    ], [
      pick('product_category', 'Product category', [
        'Loan', 'Mortgage', 'Insurance', 'Savings & deposits', 'Current account', 'Card & payments', 'Investment',
        'Pension & retirement', 'Foreign exchange', 'Advisory service', 'Trust & fiduciary', 'Collections service', 'Other',
      ], { col: true, req: true }),
      text('product_code', 'Product code', { col: true }),
      text('provider', 'Provider / underwriter'),
      pick('pricing_basis', 'Pricing basis', ['Interest rate', 'Premium', 'Flat fee', 'Percentage fee', 'Commission', 'Subscription', 'No charge']),
      pct('interest_rate', 'Interest rate (% a year)', { col: true }),
      money('fee', 'Fee / premium'),
      pick('fee_frequency', 'Fee frequency', ['One-time', ...PAY_FREQ.slice(0, 4)]),
      money('min_amount', 'Minimum amount'),
      money('max_amount', 'Maximum amount'),
      num('min_term_months', 'Minimum term (months)'),
      num('max_term_months', 'Maximum term (months)'),
      date('launch_date', 'Launch date'),
      text('terms_version', 'Terms version'),
      area('description', 'Description'),
      area('eligibility', 'Eligibility criteria'),
      area('required_documents', 'Documents required from applicants'),
      area('terms', 'Terms & conditions'),
    ], 'none')),

  FI('fi-applications', 'Applications & Onboarding', 'ClipboardList',
    'Applications from submission to decision: applicant details, documents, identity verification, eligibility, reviewer and outcome.',
    schema('AP', 'Application', 'Decision due', [
      st('Draft', 'slate'), st('Submitted', 'sky'), st('Documents pending', 'amber'), st('Under review', 'violet'),
      st('Approved', 'emerald'), st('Onboarded', 'emerald', true), st('Rejected', 'red', true), st('Withdrawn', 'slate', true),
    ], [
      pick('application_type', 'Application type', ['New account', 'Loan', 'Mortgage', 'Insurance policy', 'Investment', 'Card / merchant', 'Advisory', 'Other'], { col: true, req: true }),
      text('product', 'Product applied for', { col: true }),
      money('amount_requested', 'Amount requested / cover', { col: true }),
      num('term_months', 'Term (months)'),
      pick('channel', 'Channel', ['Branch', 'Online', 'Phone', 'Agent / broker', 'Referral']),
      pick('applicant_type', 'Applicant type', ['Individual', 'Joint', 'Business', 'Trust']),
      date('date_of_birth', 'Date of birth / incorporation'),
      pick('employment', 'Employment', ['Salaried', 'Self-employed', 'Business owner', 'Retired', 'Not employed', 'Not applicable']),
      money('annual_income', 'Annual income / turnover'),
      pick('id_type', 'Identity document', ['Passport', 'National ID', 'Driving licence', 'Tax ID', 'Company registration', 'Other']),
      text('id_last4', 'ID number (last 4 characters only)'),
      bool('id_verified', 'Identity verified'),
      bool('documents_complete', 'Documents complete'),
      pick('eligibility_result', 'Eligibility check', ['Not checked', 'Eligible', 'Conditionally eligible', 'Not eligible'], { col: true }),
      date('submitted_on', 'Submitted on'),
      area('decision_notes', 'Review / decision notes'),
      text('rejection_reason', 'Rejection reason'),
    ])),

  FI('fi-accounts-transactions', 'Accounts & Transactions', 'ArrowRightLeft',
    'Account register and transaction records (deposits, withdrawals, payments, transfers) with verification and reconciliation. Records only: nothing is executed.',
    schema('TX', 'Reference', 'Value date', [
      st('Pending', 'slate'), st('Awaiting approval', 'amber'), st('Approved', 'sky'), st('Active', 'blue'), st('Completed', 'violet'),
      st('Dormant', 'amber'), st('Reconciled', 'emerald', true), st('Closed', 'slate', true), st('Failed', 'red', true), st('Reversed', 'red', true),
    ], [
      pick('record_type', 'Record type', ['Account', 'Deposit', 'Withdrawal', 'Payment', 'Transfer', 'Fee / charge', 'Interest', 'Refund', 'Adjustment'], { col: true, req: true }),
      text('account_number', 'Account number', { col: true }),
      pick('account_type', 'Account type', ['Savings', 'Current', 'Loan account', 'Card account', 'Investment account', 'Escrow / trust', 'Merchant account', 'Other']),
      money('amount', 'Amount', { col: true }),
      pick('direction', 'Direction', ['Credit (money in)', 'Debit (money out)', 'Not applicable']),
      pick('payment_method', 'Payment method', ['Cash', 'Bank transfer', 'Cheque', 'Card', 'Direct debit', 'Wire', 'Mobile / wallet', 'Internal']),
      text('counterparty', 'Counterparty'),
      text('counterparty_account', 'Counterparty account'),
      text('external_reference', 'Bank / gateway reference'),
      money('balance_after', 'Balance after'),
      date('opened_on', 'Account opened on'),
      bool('verified', 'Verified'),
      bool('reconciled', 'Reconciled'),
      date('reconciled_on', 'Reconciled on'),
      text('statement_period', 'Statement period'),
      area('notes', 'Notes'),
    ])),

  FI('fi-policies-loans-claims', 'Policies, Loans & Claims', 'ShieldCheck',
    'Insurance policies, loans and claims: agreements, repayment or premium schedule, balances, renewals, claim assessment and settlement.',
    schema('PLC', 'Policy / loan / claim', 'Next due or expiry date', [
      st('Draft', 'slate'), st('Pending approval', 'amber'), st('Active', 'blue'), st('Under assessment', 'violet'), st('Renewal due', 'amber'),
      st('In arrears', 'red'), st('Approved', 'sky'), st('Settled', 'emerald', true), st('Matured / paid off', 'emerald', true),
      st('Expired', 'slate', true), st('Rejected', 'red', true), st('Cancelled', 'slate', true),
    ], [
      pick('record_type', 'Record type', ['Insurance policy', 'Loan', 'Insurance claim'], { col: true, req: true }),
      text('reference_number', 'Policy / loan / claim number', { col: true }),
      text('product', 'Product'),
      text('linked_reference', 'Linked policy or loan (claims)'),
      money('principal_amount', 'Loan amount / sum insured / claimed', { col: true }),
      pct('interest_rate', 'Interest rate (% a year)'),
      num('term_months', 'Term (months)'),
      pick('payment_frequency', 'Repayment / premium frequency', PAY_FREQ),
      money('instalment', 'Instalment / premium'),
      date('start_date', 'Start date'),
      date('end_date', 'Maturity / expiry date'),
      money('outstanding_balance', 'Outstanding balance', { col: true }),
      money('paid_to_date', 'Paid to date'),
      date('last_payment_on', 'Last payment on'),
      num('missed_payments', 'Missed payments'),
      bool('agreement_signed', 'Agreement signed'),
      text('collateral', 'Collateral / insured asset'),
      text('beneficiary', 'Beneficiary'),
      pick('renewal_status', 'Renewal', ['Not due', 'Reminder sent', 'Renewed', 'Lapsed', 'Not renewable']),
      date('incident_date', 'Incident / loss date'),
      text('claim_cause', 'Cause of claim'),
      text('assessor', 'Assessor / adjuster'),
      money('assessed_amount', 'Assessed amount'),
      money('settled_amount', 'Settled amount'),
      date('settled_on', 'Settled on'),
      area('notes', 'Notes'),
    ])),

  FI('fi-underwriting', 'Underwriting & Risk Assessment', 'Scale',
    'Risk profiles and underwriting decisions: credit and financial assessment, risk category and score, conditions, reviewer and ongoing monitoring.',
    schema('UW', 'Assessment', 'Decision due', [
      st('Pending', 'slate'), st('In assessment', 'blue'), st('Referred', 'amber'), st('Recommended', 'violet'), st('Under monitoring', 'sky'),
      st('Approved', 'emerald', true), st('Approved with conditions', 'emerald', true), st('Declined', 'red', true),
    ], [
      pick('assessment_type', 'Assessment type', ['Credit assessment', 'Insurance underwriting', 'Affordability', 'Collateral valuation', 'Fraud check', 'Periodic review', 'Other'], { col: true, req: true }),
      text('application_ref', 'Application / policy reference', { col: true }),
      pick('risk_category', 'Risk category', RISK, { col: true }),
      num('risk_score', 'Risk score (0 to 100)', { col: true }),
      num('credit_score', 'Credit score'),
      pct('debt_to_income', 'Debt-to-income'),
      pct('loan_to_value', 'Loan-to-value'),
      money('annual_income', 'Annual income / turnover'),
      money('existing_liabilities', 'Existing liabilities'),
      money('collateral_value', 'Collateral value'),
      money('exposure', 'Exposure / sum at risk'),
      pick('eligibility', 'Eligibility', ['Eligible', 'Conditionally eligible', 'Not eligible']),
      area('risk_factors', 'Risk factors'),
      area('recommended_terms', 'Recommended terms'),
      area('conditions', 'Conditions / exclusions'),
      area('reviewer_notes', 'Reviewer notes'),
      date('next_review', 'Next monitoring review'),
    ])),

  FI('fi-compliance', 'Compliance & Regulatory Management', 'ClipboardCheck',
    'KYC and AML reviews, checklists, verification, audits, filings and deadlines. Set the jurisdiction and regulator that apply to your business.',
    schema('CMP', 'Compliance item', 'Deadline', [
      st('Open', 'slate'), st('In progress', 'blue'), st('Awaiting verification', 'amber'), st('Under review', 'violet'),
      st('Non-compliant', 'red'), st('Escalated', 'red'), st('Compliant', 'emerald', true), st('Closed', 'slate', true),
    ], [
      pick('compliance_type', 'Type', [
        'KYC review', 'AML review', 'Sanctions screening', 'Regulatory filing', 'Licence / registration', 'Internal audit',
        'External audit', 'Policy attestation', 'Complaint', 'Data protection', 'Other',
      ], { col: true, req: true }),
      text('jurisdiction', 'Jurisdiction', { col: true }),
      text('regulator', 'Regulator / authority'),
      text('requirement', 'Requirement / rule reference'),
      pick('risk_rating', 'Risk rating', ['Low', 'Medium', 'High', 'Critical'], { col: true }),
      area('checklist', 'Checklist (one item per line)'),
      bool('checklist_complete', 'Checklist complete'),
      pick('verification_method', 'Verification method', ['Document check', 'Electronic verification', 'In person', 'Third party', 'Not applicable']),
      date('verified_on', 'Verified on'),
      date('document_expiry', 'Document expiry date'),
      text('filing_reference', 'Filing / submission reference'),
      date('submitted_on', 'Submitted on'),
      bool('alert', 'Risk alert raised'),
      area('findings', 'Findings'),
      area('remediation', 'Remediation actions'),
    ], 'optional')),
];

/** The eight operations every Finance & Insurance sub-category starts with, in sidebar order. */
export const FI_DEFAULT_OPERATIONS = [
  'dashboard',
  'fi-products',
  'fi-applications',
  'fi-accounts-transactions',
  'fi-policies-loans-claims',
  'fi-underwriting',
  'fi-compliance',
  'reports',
];

/** Sub-category slugs whose default configuration includes a Finance operation (all 35). */
export function fiSuggestedFor(moduleKey: string): string[] {
  return FI_DEFAULT_OPERATIONS.includes(moduleKey) && moduleKey.startsWith('fi-') ? Object.keys(FI_PRODUCT_NAMES) : [];
}
