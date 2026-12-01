import { isPlainObject, RecordsOp } from '../consulting/consulting-access';
import { closedKeys } from '../consulting/consulting-records.service';

export interface OrganizationsDashboardData {
  activeMembers: number | null; newMembers: number | null; contacts: number | null;
  memberMix: { label: string; count: number }[];
  activeMemberships: number | null; renewalsDue: number | null; duesCollected: number | null; duesOutstanding: number | null;
  upcomingEvents: number | null; eventsHeld: number | null; attendees: number | null;
  nextEvents: { id: string; title: string; date: string; type: string; venue: string }[];
  totalRaised: number | null; pledged: number | null; contributors: number | null;
  monthlyRaised: { month: string; amount: number }[];
  activePrograms: number | null; volunteers: number | null;
  campaigns: { id: string; title: string; goal: number; raised: number }[];
  openTasks: number | null; overdueTasks: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface OrgRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }

const DAY_MS = 86_400_000;
const MEMBERS = 'org-members-contacts', MEMBERSHIPS = 'org-memberships-dues', EVENTS = 'org-events-meetings';
const FUNDS = 'org-fundraising-contributions', PROGRAMS = 'org-programs-campaigns', TASKS = 'org-tasks-followups';

export function organizationsDashboard(ops: readonly RecordsOp[], rows: readonly OrgRecord[]): OrganizationsDashboardData {
  const iso = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY_MS).toISOString().slice(0, 10);
  const today = iso(0), in30 = iso(30), ago30 = iso(-30);
  const orgOps = ops.filter((op) => op.key.startsWith('org-'));
  const opOf = (key: string) => orgOps.find((op) => op.key === key);
  const has = (key: string) => opOf(key) != null;
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const open = (key: string) => { const op = opOf(key); const c = op ? closedKeys(op.schema) : []; return of(key).filter((row) => !c.includes(row.status)); };
  const dataOf = (row: OrgRecord): Record<string, unknown> => isPlainObject(row.data) ? row.data : {};
  const str = (row: OrgRecord, field: string) => { const v = dataOf(row)[field]; return typeof v === 'string' ? v : ''; };
  const n = (row: OrgRecord, field: string) => { const v = dataOf(row)[field]; return typeof v === 'number' && Number.isFinite(v) ? v : 0; };
  const day = (row: OrgRecord, field: string) => str(row, field).slice(0, 10) || null;
  const between = (row: OrgRecord, field: string, from: string, to: string) => { const d = day(row, field); return d != null && d >= from && d <= to; };
  const sum = (list: OrgRecord[], f: (row: OrgRecord) => number) => list.reduce((s, row) => s + f(row), 0);

  // Members.
  const members = of(MEMBERS);
  const mix = new Map<string, number>();
  for (const row of members.filter((r) => r.status === 'ACTIVE')) { const t = str(row, 'member_type') || 'Contact'; mix.set(t, (mix.get(t) ?? 0) + 1); }

  // Memberships and dues.
  const openMemberships = open(MEMBERSHIPS);
  const renewals = openMemberships.filter((row) => row.status === 'RENEWAL_DUE' || row.status === 'OVERDUE' || between(row, 'renewal_date', today, in30));

  // Events.
  const upcoming = open(EVENTS).filter((row) => between(row, 'event_date', today, in30)).sort((a, b) => (day(a, 'event_date') ?? '').localeCompare(day(b, 'event_date') ?? ''));
  const held = of(EVENTS).filter((row) => row.status === 'COMPLETED');

  // Fundraising.
  const funds = of(FUNDS);
  const received = funds.filter((row) => row.status === 'RECEIVED');
  const months: { month: string; amount: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7);
    months.push({ month: m, amount: sum(received.filter((row) => (day(row, 'contribution_date') ?? '').startsWith(m)), (row) => n(row, 'amount')) });
  }

  // Programs and campaigns, with money raised against each campaign's goal.
  const activePrograms = open(PROGRAMS).filter((row) => row.status !== 'PLANNED' && row.status !== 'ON_HOLD');
  const campaigns = open(PROGRAMS)
    .filter((row) => n(row, 'goal_amount') > 0)
    .map((row) => { const id = str(row, 'program_code'); return { id: row.id, title: row.title, goal: n(row, 'goal_amount'), raised: id ? sum(received.filter((f) => str(f, 'campaign_code') === id), (f) => n(f, 'amount')) : 0 }; })
    .sort((a, b) => b.raised / b.goal - a.raised / a.goal)
    .slice(0, 4);

  const openTasks = open(TASKS);

  return {
    activeMembers: has(MEMBERS) ? members.filter((row) => row.status === 'ACTIVE' && str(row, 'member_type') === 'Member').length : null,
    newMembers: has(MEMBERS) ? members.filter((row) => between(row, 'joined_date', ago30, today)).length : null,
    contacts: has(MEMBERS) ? members.length : null,
    memberMix: [...mix.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count),
    activeMemberships: has(MEMBERSHIPS) ? openMemberships.length : null,
    renewalsDue: has(MEMBERSHIPS) ? renewals.length : null,
    duesCollected: has(MEMBERSHIPS) ? sum(of(MEMBERSHIPS), (row) => n(row, 'amount_paid')) : null,
    duesOutstanding: has(MEMBERSHIPS) ? sum(openMemberships, (row) => Math.max(n(row, 'fee') - n(row, 'amount_paid'), 0)) : null,
    upcomingEvents: has(EVENTS) ? upcoming.length : null,
    eventsHeld: has(EVENTS) ? held.length : null,
    attendees: has(EVENTS) ? sum(held, (row) => n(row, 'actual_attendees')) : null,
    nextEvents: upcoming.slice(0, 5).map((row) => ({ id: row.id, title: row.title, date: day(row, 'event_date') ?? '', type: str(row, 'event_type'), venue: str(row, 'venue') })),
    totalRaised: has(FUNDS) ? sum(received, (row) => n(row, 'amount')) : null,
    pledged: has(FUNDS) ? sum(funds.filter((row) => row.status === 'PLEDGED' || row.status === 'PENDING'), (row) => n(row, 'amount')) : null,
    contributors: has(FUNDS) ? new Set(received.map((row) => str(row, 'contributor_name')).filter(Boolean)).size : null,
    monthlyRaised: has(FUNDS) ? months : [],
    activePrograms: has(PROGRAMS) ? activePrograms.length : null,
    volunteers: has(PROGRAMS) ? sum(activePrograms, (row) => n(row, 'volunteers')) : null,
    campaigns: has(PROGRAMS) ? campaigns : [],
    openTasks: has(TASKS) ? openTasks.length : null,
    overdueTasks: has(TASKS) ? openTasks.filter((row) => { const d = day(row, 'task_due_date'); return d != null && d < today; }).length : null,
    recentActivities: rows.filter((row) => has(row.moduleKey)).slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: opOf(row.moduleKey)?.label ?? 'Organization', at: row.updatedAt })),
  };
}
