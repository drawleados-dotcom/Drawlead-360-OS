import { isPlainObject, RecordsOp } from '../consulting/consulting-access';

export interface TravelDashboardData {
  travellers: number | null; openEnquiries: number | null; upcomingTrips: number | null; todayDepartures: number | null;
  openPackages: number | null; pendingPayments: number | null; amountDue: number | null; refundsPending: number | null;
  activeSuppliers: number | null; activeStaff: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface TravelRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }

export function travelDashboard(ops: readonly RecordsOp[], rows: readonly TravelRecord[]): TravelDashboardData {
  const today = new Date().toISOString().slice(0, 10);
  const travelOps = ops.filter((op) => op.key.startsWith('tv-'));
  const has = (key: string) => travelOps.some((op) => op.key === key);
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const dataOf = (row: TravelRecord): Record<string, unknown> => (isPlainObject(row.data) ? row.data : {});
  const str = (row: TravelRecord, field: string) => (typeof dataOf(row)[field] === 'string' ? (dataOf(row)[field] as string) : '');
  const numOf = (row: TravelRecord, field: string) => (typeof dataOf(row)[field] === 'number' ? (dataOf(row)[field] as number) : 0);

  const liveBookings = of('tv-bookings').filter((row) => !['COMPLETED', 'CANCELLED'].includes(row.status));
  const unpaid = of('tv-payments').filter((row) => ['UNPAID', 'PARTIALLY_PAID'].includes(row.status));
  return {
    travellers: has('tv-travellers') ? of('tv-travellers').filter((row) => row.status !== 'INACTIVE').length : null,
    openEnquiries: has('tv-enquiries') ? of('tv-enquiries').filter((row) => !['WON', 'LOST'].includes(row.status)).length : null,
    upcomingTrips: has('tv-bookings') ? liveBookings.filter((row) => str(row, 'travel_date') >= today).length : null,
    todayDepartures: has('tv-bookings') ? liveBookings.filter((row) => str(row, 'travel_date') === today).length : null,
    openPackages: has('tv-packages') ? of('tv-packages').filter((row) => ['OPEN', 'FILLING_FAST'].includes(row.status)).length : null,
    pendingPayments: has('tv-payments') ? unpaid.length : null,
    amountDue: has('tv-payments') ? unpaid.reduce((sum, row) => sum + (numOf(row, 'balance') || Math.max(0, numOf(row, 'amount') - numOf(row, 'paid_amount'))), 0) : null,
    refundsPending: has('tv-payments') ? of('tv-payments').filter((row) => row.status === 'REFUND_PENDING').length : null,
    activeSuppliers: has('tv-suppliers') ? of('tv-suppliers').filter((row) => row.status === 'ACTIVE').length : null,
    activeStaff: has('tv-staff') ? of('tv-staff').filter((row) => ['ACTIVE', 'ON_TOUR'].includes(row.status)).length : null,
    recentActivities: rows.slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: travelOps.find((op) => op.key === row.moduleKey)?.label ?? 'Travel', at: row.updatedAt })),
  };
}
