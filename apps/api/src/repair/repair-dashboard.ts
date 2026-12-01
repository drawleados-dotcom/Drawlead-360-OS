import { isPlainObject, RecordsOp } from '../consulting/consulting-access';
import { closedKeys } from '../consulting/consulting-records.service';

export interface RepairDashboardData {
  openJobs: number | null; overdueJobs: number | null; readyForDelivery: number | null; deliveredThisMonth: number | null;
  receivedToday: number | null; customers: number | null;
  pipeline: { label: string; count: number }[];
  revenueThisMonth: number | null; outstanding: number | null; pendingEstimates: number | null; pendingEstimateValue: number | null;
  monthlyRevenue: { month: string; amount: number }[];
  lowStock: number | null; stockValue: number | null;
  lowStockParts: { id: string; title: string; quantity: number; reorder: number; status: string }[];
  visitsToday: number | null; upcomingVisits: number | null;
  nextVisits: { id: string; title: string; date: string; time: string; type: string; technician: string }[];
  activeContracts: number | null; expiringContracts: number | null;
  technicianLoad: { label: string; count: number }[];
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface RpRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }

const DAY_MS = 86_400_000;
const CUSTOMERS = 'rp-customers-equipment', JOBS = 'rp-job-cards', BILLING = 'rp-estimates-billing';
const PARTS = 'rp-spare-parts', VISITS = 'rp-schedule-visits', CONTRACTS = 'rp-warranty-amc';
const STAGES: [string, string][] = [['RECEIVED', 'Received'], ['DIAGNOSING', 'Diagnosing'], ['AWAITING_APPROVAL', 'Awaiting approval'], ['AWAITING_PARTS', 'Awaiting parts'], ['IN_REPAIR', 'In repair'], ['READY_FOR_DELIVERY', 'Ready for delivery']];

export function repairDashboard(ops: readonly RecordsOp[], rows: readonly RpRecord[]): RepairDashboardData {
  const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);
  const today = iso(0), in7 = iso(7), in30 = iso(30), thisMonth = today.slice(0, 7);
  const rpOps = ops.filter((op) => op.key.startsWith('rp-'));
  const opOf = (key: string) => rpOps.find((op) => op.key === key);
  const has = (key: string) => opOf(key) != null;
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const open = (key: string) => { const op = opOf(key); const c = op ? closedKeys(op.schema) : []; return of(key).filter((row) => !c.includes(row.status)); };
  const dataOf = (row: RpRecord): Record<string, unknown> => isPlainObject(row.data) ? row.data : {};
  const str = (row: RpRecord, field: string) => { const v = dataOf(row)[field]; return typeof v === 'string' ? v : ''; };
  const n = (row: RpRecord, field: string) => { const v = dataOf(row)[field]; return typeof v === 'number' && Number.isFinite(v) ? v : 0; };
  const day = (row: RpRecord, field: string) => str(row, field).slice(0, 10) || null;
  const between = (row: RpRecord, field: string, from: string, to: string) => { const d = day(row, field); return d != null && d >= from && d <= to; };
  const sum = (list: RpRecord[], f: (row: RpRecord) => number) => list.reduce((s, row) => s + f(row), 0);

  // Job cards.
  const openJobs = open(JOBS);
  const load = new Map<string, number>();
  for (const row of openJobs) { const t = str(row, 'technician') || 'Unassigned'; load.set(t, (load.get(t) ?? 0) + 1); }

  // Billing: invoices drive revenue; sent estimates wait for customer approval.
  const invoices = of(BILLING).filter((row) => str(row, 'doc_type') === 'Invoice');
  const estimates = of(BILLING).filter((row) => str(row, 'doc_type') === 'Estimate' && row.status === 'SENT');
  const months: { month: string; amount: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    months.push({ month: m, amount: sum(invoices.filter((row) => (day(row, 'issue_date') ?? '').startsWith(m)), (row) => n(row, 'amount_paid')) });
  }

  // Parts at or below their reorder level.
  const parts = open(PARTS);
  const low = parts.filter((row) => row.status === 'LOW_STOCK' || row.status === 'OUT_OF_STOCK' || n(row, 'quantity') <= n(row, 'reorder_level'));

  // Visits.
  const upcoming = open(VISITS).filter((row) => between(row, 'visit_date', today, in7))
    .sort((a, b) => `${day(a, 'visit_date')} ${str(a, 'visit_time')}`.localeCompare(`${day(b, 'visit_date')} ${str(b, 'visit_time')}`));

  return {
    openJobs: has(JOBS) ? openJobs.length : null,
    overdueJobs: has(JOBS) ? openJobs.filter((row) => { const d = day(row, 'promised_date'); return d != null && d < today; }).length : null,
    readyForDelivery: has(JOBS) ? openJobs.filter((row) => row.status === 'READY_FOR_DELIVERY').length : null,
    deliveredThisMonth: has(JOBS) ? of(JOBS).filter((row) => row.status === 'DELIVERED' && row.updatedAt.toISOString().startsWith(thisMonth)).length : null,
    receivedToday: has(JOBS) ? of(JOBS).filter((row) => day(row, 'received_date') === today).length : null,
    customers: has(CUSTOMERS) ? of(CUSTOMERS).filter((row) => str(row, 'record_type') === 'Customer' && row.status === 'ACTIVE').length : null,
    pipeline: has(JOBS) ? STAGES.map(([key, label]) => ({ label, count: openJobs.filter((row) => row.status === key).length })) : [],
    revenueThisMonth: has(BILLING) ? sum(invoices.filter((row) => (day(row, 'issue_date') ?? '').startsWith(thisMonth)), (row) => n(row, 'amount_paid')) : null,
    outstanding: has(BILLING) ? sum(invoices.filter((row) => row.status !== 'PAID' && row.status !== 'REJECTED' && row.status !== 'DRAFT'), (row) => Math.max(n(row, 'total') - n(row, 'amount_paid'), 0)) : null,
    pendingEstimates: has(BILLING) ? estimates.length : null,
    pendingEstimateValue: has(BILLING) ? sum(estimates, (row) => n(row, 'total')) : null,
    monthlyRevenue: has(BILLING) ? months : [],
    lowStock: has(PARTS) ? low.length : null,
    stockValue: has(PARTS) ? sum(parts, (row) => n(row, 'quantity') * n(row, 'unit_cost')) : null,
    lowStockParts: low.sort((a, b) => n(a, 'quantity') - n(b, 'quantity')).slice(0, 5).map((row) => ({ id: row.id, title: row.title, quantity: n(row, 'quantity'), reorder: n(row, 'reorder_level'), status: row.status })),
    visitsToday: has(VISITS) ? upcoming.filter((row) => day(row, 'visit_date') === today).length : null,
    upcomingVisits: has(VISITS) ? upcoming.length : null,
    nextVisits: upcoming.slice(0, 5).map((row) => ({ id: row.id, title: row.title, date: day(row, 'visit_date') ?? '', time: str(row, 'visit_time'), type: str(row, 'visit_type'), technician: str(row, 'technician') })),
    activeContracts: has(CONTRACTS) ? open(CONTRACTS).length : null,
    expiringContracts: has(CONTRACTS) ? open(CONTRACTS).filter((row) => row.status === 'EXPIRING_SOON' || between(row, 'end_date', today, in30)).length : null,
    technicianLoad: [...load.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    recentActivities: rows.filter((row) => has(row.moduleKey)).slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: opOf(row.moduleKey)?.label ?? 'Repair', at: row.updatedAt })),
  };
}
