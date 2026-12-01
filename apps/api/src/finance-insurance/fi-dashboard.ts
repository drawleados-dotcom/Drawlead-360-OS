/**
 * Finance & Insurance OS: dashboard KPIs computed from the six schema-driven
 * finance operations (fi-catalog.ts). Records are registers, so every figure
 * here is a count or a sum of recorded field values, never a calculation of
 * interest, repayments or settlement.
 *
 * The Super Admin can rename, hide or re-status an operation, so each block is
 * null when its operation is not in the user's workspace, and status keys that
 * no longer exist simply count zero.
 */
import type { RecordSchema } from '../consulting/os-schema';

export const FI_DASHBOARD_KEYS = ['fi-products', 'fi-applications', 'fi-accounts-transactions', 'fi-policies-loans-claims', 'fi-underwriting', 'fi-compliance'] as const;

export interface FiRow {
  moduleKey: string;
  status: string;
  dueDate: Date | null;
  data: unknown;
}
interface FiOp {
  key: string;
  label: string;
  schema: RecordSchema;
}

const DAY_MS = 86_400_000;
/** Statuses that mean "a second person has to decide", per operation. */
const WAITING: Record<string, string[]> = {
  'fi-products': ['UNDER_REVIEW'],
  'fi-applications': ['UNDER_REVIEW'],
  'fi-accounts-transactions': ['AWAITING_APPROVAL'],
  'fi-policies-loans-claims': ['PENDING_APPROVAL'],
  'fi-underwriting': ['REFERRED', 'RECOMMENDED'],
  'fi-compliance': ['AWAITING_VERIFICATION'],
};
const APPROVAL_KEY = /(PENDING|AWAITING)_APPROVAL/;

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const s = (v: unknown) => (typeof v === 'string' ? v : '');
const fields = (r: FiRow) => (r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : {});
const sum = (rows: FiRow[], key: string) => Math.round(rows.reduce((t, r) => t + n(fields(r)[key]), 0) * 100) / 100;
/** Date fields are stored as YYYY-MM-DD. */
const dayOf = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(`${v.slice(0, 10)}T00:00:00Z`) : null);

export function financeKpis(ops: FiOp[], rows: FiRow[], today: Date, monthStart: Date) {
  const opOf = (key: string) => ops.find((o) => o.key === key) ?? null;
  const rowsOf = (key: string) => rows.filter((r) => r.moduleKey === key);
  const closedOf = (op: FiOp) => new Set(op.schema.statuses.filter((x) => x.closed).map((x) => x.key));
  const in30 = new Date(today.getTime() + 30 * DAY_MS);
  const nextMonth = new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 1));

  // Approvals waiting across operations.
  const approvals = ops.map((op) => {
    const closed = closedOf(op);
    const keys = new Set([...(WAITING[op.key] ?? []), ...op.schema.statuses.filter((x) => APPROVAL_KEY.test(x.key) && !closed.has(x.key)).map((x) => x.key)]);
    return { key: op.key, label: op.label, count: rowsOf(op.key).filter((r) => keys.has(r.status)).length };
  });

  // Applications & Onboarding: pipeline by status.
  let applications = null;
  const appOp = opOf('fi-applications');
  if (appOp) {
    const closed = closedOf(appOp);
    const all = rowsOf(appOp.key);
    const pipeline = all.filter((r) => !closed.has(r.status) && r.status !== 'DRAFT');
    const approved = all.filter((r) => r.status === 'APPROVED' || r.status === 'ONBOARDED').length;
    const rejected = all.filter((r) => r.status === 'REJECTED').length;
    applications = {
      key: appOp.key,
      label: appOp.label,
      pipeline: pipeline.length,
      pipelineAmount: sum(pipeline, 'amount_requested'),
      approvalRate: approved + rejected > 0 ? Math.round((approved / (approved + rejected)) * 100) : null,
      byStatus: appOp.schema.statuses.map((st) => {
        const inStatus = all.filter((r) => r.status === st.key);
        return { status: st.key, label: st.label, tone: st.tone, closed: !!st.closed, count: inStatus.length, amount: sum(inStatus, 'amount_requested') };
      }),
    };
  }

  // Policies, Loans & Claims: the book.
  let book = null;
  const plcOp = opOf('fi-policies-loans-claims');
  if (plcOp) {
    const closed = closedOf(plcOp);
    const all = rowsOf(plcOp.key);
    const live = all.filter((r) => !closed.has(r.status) && r.status !== 'DRAFT' && r.status !== 'PENDING_APPROVAL');
    const type = (r: FiRow) => s(fields(r).record_type);
    const loans = live.filter((r) => type(r) === 'Loan');
    const policies = live.filter((r) => type(r) === 'Insurance policy');
    const arrears = live.filter((r) => type(r) !== 'Insurance claim' && (r.status === 'IN_ARREARS' || n(fields(r).missed_payments) > 0));
    const renewals = policies.filter((r) => {
      if (r.status === 'RENEWAL_DUE') return true;
      const end = dayOf(fields(r).end_date);
      const due = r.dueDate ?? end;
      return !!due && due >= today && due < in30;
    });
    const claims = all.filter((r) => type(r) === 'Insurance claim');
    const openClaims = claims.filter((r) => !closed.has(r.status));
    const settled = claims.filter((r) => {
      const d = dayOf(fields(r).settled_on);
      return !!d && d >= monthStart && d < nextMonth;
    });
    book = {
      key: plcOp.key,
      label: plcOp.label,
      loans: { count: loans.length, outstanding: sum(loans, 'outstanding_balance') },
      arrears: { count: arrears.length, outstanding: sum(arrears, 'outstanding_balance') },
      policies: { count: policies.length, sumInsured: sum(policies, 'principal_amount') },
      renewalsDue: renewals.length,
      claims: { open: openClaims.length, claimed: sum(openClaims, 'principal_amount'), settledThisMonth: sum(settled, 'settled_amount'), settledCount: settled.length },
    };
  }

  // Accounts & Transactions.
  let transactions = null;
  const txOp = opOf('fi-accounts-transactions');
  if (txOp) {
    const closed = closedOf(txOp);
    const all = rowsOf(txOp.key);
    const moves = all.filter((r) => s(fields(r).record_type) !== 'Account');
    const counted = moves.filter((r) => r.status !== 'FAILED' && r.status !== 'REVERSED' && !!r.dueDate && r.dueDate >= monthStart && r.dueDate < nextMonth);
    const dir = (r: FiRow) => s(fields(r).direction);
    transactions = {
      key: txOp.key,
      label: txOp.label,
      accounts: all.filter((r) => s(fields(r).record_type) === 'Account' && !closed.has(r.status)).length,
      awaitingApproval: all.filter((r) => r.status === 'AWAITING_APPROVAL').length,
      unreconciled: moves.filter((r) => !closed.has(r.status) && fields(r).reconciled !== true && r.status !== 'PENDING' && r.status !== 'AWAITING_APPROVAL').length,
      inThisMonth: sum(counted.filter((r) => dir(r).startsWith('Credit')), 'amount'),
      outThisMonth: sum(counted.filter((r) => dir(r).startsWith('Debit')), 'amount'),
    };
  }

  // Underwriting & Risk Assessment.
  let underwriting = null;
  const uwOp = opOf('fi-underwriting');
  if (uwOp) {
    const closed = closedOf(uwOp);
    const open = rowsOf(uwOp.key).filter((r) => !closed.has(r.status));
    underwriting = {
      key: uwOp.key,
      label: uwOp.label,
      open: open.length,
      highRisk: open.filter((r) => ['High', 'Very high'].includes(s(fields(r).risk_category))).length,
      referred: open.filter((r) => r.status === 'REFERRED').length,
      exposure: sum(open, 'exposure'),
    };
  }

  // Compliance & Regulatory Management.
  let compliance = null;
  const cmpOp = opOf('fi-compliance');
  if (cmpOp) {
    const closed = closedOf(cmpOp);
    const open = rowsOf(cmpOp.key).filter((r) => !closed.has(r.status));
    compliance = {
      key: cmpOp.key,
      label: cmpOp.label,
      open: open.length,
      nonCompliant: open.filter((r) => r.status === 'NON_COMPLIANT' || r.status === 'ESCALATED').length,
      overdue: open.filter((r) => !!r.dueDate && r.dueDate < today).length,
      alerts: open.filter((r) => fields(r).alert === true).length,
      dueIn30: open.filter((r) => !!r.dueDate && r.dueDate >= today && r.dueDate < in30).length,
    };
  }

  const prodOp = opOf('fi-products');
  const products = prodOp ? { key: prodOp.key, label: prodOp.label, active: rowsOf(prodOp.key).filter((r) => r.status === 'ACTIVE').length } : null;

  return {
    approvals: { total: approvals.reduce((t, a) => t + a.count, 0), byOperation: approvals.filter((a) => a.count > 0) },
    applications,
    book,
    transactions,
    underwriting,
    compliance,
    products,
  };
}

export type FinanceKpis = ReturnType<typeof financeKpis>;
