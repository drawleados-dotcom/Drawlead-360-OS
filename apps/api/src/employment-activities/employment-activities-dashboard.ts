import { isPlainObject, RecordsOp } from '../consulting/consulting-access';
import { closedKeys } from '../consulting/consulting-records.service';

export interface EmploymentActivitiesDashboardData {
  clients: number | null; activeAssignments: number | null; activeProjects: number | null;
  openTasks: number | null; overdueTasks: number | null; upcomingEvents: number | null;
  expiringDocuments: number | null; activeCandidates: number | null; placedCandidates: number | null;
  openVacancies: number | null; openPositions: number | null; upcomingInterviews: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface EaRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }

const DAY_MS = 86_400_000;

export function employmentActivitiesDashboard(ops: readonly RecordsOp[], rows: readonly EaRecord[]): EmploymentActivitiesDashboardData {
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10);
  const eaOps = ops.filter((op) => op.key.startsWith('ea-'));
  const opOf = (key: string) => eaOps.find((op) => op.key === key);
  const has = (key: string) => opOf(key) != null;
  const closed = (key: string) => { const op = opOf(key); return op ? closedKeys(op.schema) : []; };
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const open = (key: string) => { const c = closed(key); return of(key).filter((row) => !c.includes(row.status)); };
  const dataOf = (row: EaRecord): Record<string, unknown> => isPlainObject(row.data) ? row.data : {};
  const dateField = (row: EaRecord, field: string) => { const v = dataOf(row)[field]; return typeof v === 'string' && v ? v.slice(0, 10) : null; };
  const between = (row: EaRecord, field: string, from: string, to: string) => { const d = dateField(row, field); return d != null && d >= from && d <= to; };

  const openTasks = open('ea-tasks-followups');
  const openVacancies = open('ea-jobs-vacancies').filter((row) => row.status !== 'DRAFT' && row.status !== 'ON_HOLD');

  return {
    clients: has('ea-clients-contacts') ? of('ea-clients-contacts').filter((row) => dataOf(row).record_type === 'Client' && row.status === 'ACTIVE').length : null,
    activeAssignments: has('ea-services-assignments') ? open('ea-services-assignments').filter((row) => row.status !== 'PROPOSED' && row.status !== 'ON_HOLD').length : null,
    activeProjects: has('ea-projects-activities') ? open('ea-projects-activities').filter((row) => row.status !== 'PLANNED' && row.status !== 'ON_HOLD').length : null,
    openTasks: has('ea-tasks-followups') ? openTasks.length : null,
    overdueTasks: has('ea-tasks-followups') ? openTasks.filter((row) => { const d = dateField(row, 'task_due_date'); return d != null && d < today; }).length : null,
    upcomingEvents: has('ea-calendar-scheduling') ? open('ea-calendar-scheduling').filter((row) => between(row, 'start_date', today, in30)).length : null,
    expiringDocuments: has('ea-documents-records') ? open('ea-documents-records').filter((row) => row.status === 'EXPIRED' || between(row, 'expiry_date', today, in30)).length : null,
    activeCandidates: has('ea-candidates-applicants') ? open('ea-candidates-applicants').length : null,
    placedCandidates: has('ea-candidates-applicants') ? of('ea-candidates-applicants').filter((row) => row.status === 'PLACED').length : null,
    openVacancies: has('ea-jobs-vacancies') ? openVacancies.length : null,
    openPositions: has('ea-jobs-vacancies') ? openVacancies.reduce((sum, row) => { const n = dataOf(row).openings; return sum + (typeof n === 'number' && n > 0 ? n : 1); }, 0) : null,
    upcomingInterviews: has('ea-interviews-assessments') ? open('ea-interviews-assessments').filter((row) => between(row, 'interview_date', today, in30)).length : null,
    recentActivities: rows.filter((row) => has(row.moduleKey)).slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: opOf(row.moduleKey)?.label ?? 'Employment Activities', at: row.updatedAt })),
  };
}
