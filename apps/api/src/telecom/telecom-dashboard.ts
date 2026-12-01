/** Telecommunications overview: every figure is counted from the workspace's own records. */
import { isPlainObject, RecordsOp } from '../consulting/consulting-access';
import { closedKeys } from '../consulting/consulting-records.service';

type Bar = { label: string; value: number };
export interface TelecomDashboardData {
  customers: { total: number; active: number } | null;
  activeServices: { connections: number; catalog: number } | null;
  orders: { total: number; pending: number } | null;
  pendingActivations: { total: number; dueToday: number } | null;
  openTickets: { total: number; high: number } | null;
  inventory: { items: number; units: number; lowStock: number; assigned: number } | null;
  openTasks: number | null;
  charts: { key: string; title: string; href: string; bars: Bar[] }[];
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface TelecomRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }

const dataOf = (row: TelecomRecord): Record<string, unknown> => (isPlainObject(row.data) ? row.data : {});
const numOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
function countBy(rows: TelecomRecord[], keyOf: (row: TelecomRecord) => string, weight: (row: TelecomRecord) => number = () => 1): Bar[] {
  const m = new Map<string, number>();
  for (const row of rows) m.set(keyOf(row), (m.get(keyOf(row)) ?? 0) + weight(row));
  return [...m.entries()].map(([label, value]) => ({ label, value })).filter((b) => b.value > 0).sort((a, b) => b.value - a.value);
}

export function telecomDashboard(ops: readonly RecordsOp[], rows: readonly TelecomRecord[]): TelecomDashboardData {
  const tcOps = ops.filter((op) => op.key.startsWith('tc-'));
  const op = (key: string) => tcOps.find((o) => o.key === key);
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const open = (key: string) => { const o = op(key); const closed = o ? closedKeys(o.schema) : []; return of(key).filter((row) => !closed.includes(row.status)); };
  const statusLabel = (key: string) => (row: TelecomRecord) => op(key)?.schema.statuses.find((s) => s.key === row.status)?.label ?? row.status;
  const field = (name: string, fallback = 'Not set') => (row: TelecomRecord) => { const v = dataOf(row)[name]; return typeof v === 'string' && v ? v : fallback; };
  const today = new Date().toISOString().slice(0, 10);

  const customers = of('tc-customers');
  const products = of('tc-products');
  const orders = of('tc-orders');
  const activations = open('tc-activations');
  const tickets = open('tc-support');
  const stock = of('tc-inventory').filter((row) => row.status !== 'RETIRED');
  const tasks = open('tc-team').filter((row) => dataOf(row).record_type === 'Task');
  const lowStock = stock.filter((row) => row.status === 'LOW_STOCK' || (typeof dataOf(row).reorder_level === 'number' && numOf(dataOf(row).quantity) <= numOf(dataOf(row).reorder_level)));

  const charts: TelecomDashboardData['charts'] = [];
  if (op('tc-orders')) charts.push({ key: 'orders', title: 'Orders by status', href: '/consulting/m/tc-orders', bars: countBy(orders, statusLabel('tc-orders')) });
  if (op('tc-support')) charts.push({ key: 'tickets', title: 'Open tickets by issue type', href: '/consulting/m/tc-support', bars: countBy(tickets, field('ticket_type')) });
  if (op('tc-inventory')) charts.push({ key: 'inventory', title: 'Inventory units by item type', href: '/consulting/m/tc-inventory', bars: countBy(stock, field('item_type'), (row) => numOf(dataOf(row).quantity)) });
  if (op('tc-customers')) charts.push({ key: 'connections', title: 'Customers by connection type', href: '/consulting/m/tc-customers', bars: countBy(customers, field('connection_type')) });

  return {
    customers: op('tc-customers') ? { total: customers.length, active: customers.filter((row) => row.status === 'ACTIVE').length } : null,
    activeServices: op('tc-customers') || op('tc-products')
      ? { connections: customers.filter((row) => row.status === 'ACTIVE' && field('plan_code', '')(row)).length, catalog: products.filter((row) => row.status === 'ACTIVE').length }
      : null,
    orders: op('tc-orders') ? { total: orders.length, pending: orders.filter((row) => row.status === 'PENDING').length } : null,
    pendingActivations: op('tc-activations') ? { total: activations.length, dueToday: activations.filter((row) => dataOf(row).scheduled_date === today).length } : null,
    openTickets: op('tc-support') ? { total: tickets.length, high: tickets.filter((row) => dataOf(row).priority === 'High').length } : null,
    inventory: op('tc-inventory') ? { items: stock.length, units: stock.reduce((n, row) => n + numOf(dataOf(row).quantity), 0), lowStock: lowStock.length, assigned: stock.filter((row) => row.status === 'ASSIGNED').length } : null,
    openTasks: op('tc-team') ? tasks.length : null,
    charts: charts.filter((c) => c.bars.length),
    recentActivities: rows.filter((row) => op(row.moduleKey)).slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: op(row.moduleKey)?.label ?? 'Telecommunications', at: row.updatedAt })),
  };
}
