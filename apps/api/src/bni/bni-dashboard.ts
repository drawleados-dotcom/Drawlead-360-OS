import { isPlainObject, RecordsOp } from '../consulting/consulting-access';

export interface BniDashboardData {
  activeMembers: number | null; referralsGiven: number | null; referralsReceived: number | null; openReferrals: number | null;
  oneToOnes: number | null; upcomingOneToOnes: number | null; attendanceRate: number | null; visitors: number | null;
  closedBusiness: number | null; ceuCredits: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface BniRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }

/** Monthly referral-networking numbers; "this month" means the last 30 days. */
export function bniDashboard(ops: readonly RecordsOp[], rows: readonly BniRecord[]): BniDashboardData {
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const bniOps = ops.filter((op) => op.key.startsWith('bn-'));
  const has = (key: string) => bniOps.some((op) => op.key === key);
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const dataOf = (row: BniRecord): Record<string, unknown> => (isPlainObject(row.data) ? row.data : {});
  const str = (row: BniRecord, field: string) => (typeof dataOf(row)[field] === 'string' ? (dataOf(row)[field] as string) : '');
  const numOf = (row: BniRecord, field: string) => (typeof dataOf(row)[field] === 'number' ? (dataOf(row)[field] as number) : 0);
  const inMonth = (value: string) => value >= monthAgo && value <= today;

  const referrals = of('bn-referrals').filter((row) => inMonth(str(row, 'referral_date')));
  const attendance = of('bn-meetings').filter((row) => str(row, 'record_type') === 'Attendance' && row.status !== 'SCHEDULED');
  const attended = attendance.filter((row) => ['PRESENT', 'LATE', 'SUBSTITUTE_SENT'].includes(row.status)).length;
  return {
    activeMembers: has('bn-members') ? of('bn-members').filter((row) => row.status !== 'INACTIVE').length : null,
    referralsGiven: has('bn-referrals') ? referrals.filter((row) => str(row, 'direction') === 'Given').length : null,
    referralsReceived: has('bn-referrals') ? referrals.filter((row) => str(row, 'direction') === 'Received').length : null,
    openReferrals: has('bn-referrals') ? of('bn-referrals').filter((row) => !['CLOSED_WON', 'NOT_CONVERTED'].includes(row.status)).length : null,
    oneToOnes: has('bn-one-to-ones') ? of('bn-one-to-ones').filter((row) => row.status === 'COMPLETED' && inMonth(str(row, 'meeting_date'))).length : null,
    upcomingOneToOnes: has('bn-one-to-ones') ? of('bn-one-to-ones').filter((row) => ['SCHEDULED', 'RESCHEDULED'].includes(row.status) && str(row, 'meeting_date') >= today).length : null,
    attendanceRate: has('bn-meetings') ? (attendance.length ? Math.round((attended / attendance.length) * 100) : 0) : null,
    visitors: has('bn-visitors') ? of('bn-visitors').filter((row) => row.status !== 'INVITED' && inMonth(str(row, 'visit_date'))).length : null,
    closedBusiness: has('bn-closed-business') ? of('bn-closed-business').filter((row) => row.status !== 'DISPUTED' && str(row, 'direction').startsWith('Received')).reduce((sum, row) => sum + numOf(row, 'amount'), 0) : null,
    ceuCredits: has('bn-education') ? of('bn-education').filter((row) => row.status === 'COMPLETED').reduce((sum, row) => sum + numOf(row, 'ceu_credits'), 0) : null,
    recentActivities: rows.slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: bniOps.find((op) => op.key === row.moduleKey)?.label ?? 'BNI', at: row.updatedAt })),
  };
}
