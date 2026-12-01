'use client';

import Link from 'next/link';
import { Briefcase, CalendarDays, ClipboardCheck, ClipboardList, FileText, FolderKanban, Handshake, ListChecks, UsersRound, Building2 } from 'lucide-react';
import { Card } from '@/components/ui';
import { SectionTitle, Stat } from '@/components/kit';
import { fmtDateTime } from '@/lib/consulting';

export interface EmploymentActivitiesKpis {
  clients: number | null; activeAssignments: number | null; activeProjects: number | null;
  openTasks: number | null; overdueTasks: number | null; upcomingEvents: number | null;
  expiringDocuments: number | null; activeCandidates: number | null; placedCandidates: number | null;
  openVacancies: number | null; openPositions: number | null; upcomingInterviews: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: string }[];
}
const href = (key: string) => `/consulting/m/ea-${key}`;

export function EmploymentActivitiesOverview({ kpis }: { kpis: EmploymentActivitiesKpis }) {
  return <div className="space-y-6">
    <div>
      <SectionTitle>Employment activities overview</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.clients != null && <Stat icon={Building2} label="Active clients" value={kpis.clients} href={href('clients-contacts')} tint="bg-indigo-50 text-indigo-600" />}
        {kpis.activeAssignments != null && <Stat icon={Handshake} label="Active assignments" value={kpis.activeAssignments} href={href('services-assignments')} tint="bg-sky-50 text-sky-700" />}
        {kpis.activeProjects != null && <Stat icon={FolderKanban} label="Active projects" value={kpis.activeProjects} href={href('projects-activities')} tint="bg-violet-50 text-violet-600" />}
        {kpis.openTasks != null && <Stat icon={ListChecks} label="Open tasks" value={kpis.openTasks} hint={`${kpis.overdueTasks ?? 0} overdue`} href={href('tasks-followups')} tint={kpis.overdueTasks ? 'bg-red-50 text-red-600' : 'bg-emerald-50 text-emerald-600'} />}
        {kpis.upcomingEvents != null && <Stat icon={CalendarDays} label="Events (next 30 days)" value={kpis.upcomingEvents} href={href('calendar-scheduling')} tint="bg-teal-50 text-teal-700" />}
        {kpis.expiringDocuments != null && <Stat icon={FileText} label="Documents expiring" value={kpis.expiringDocuments} hint="expired or within 30 days" href={href('documents-records')} tint={kpis.expiringDocuments ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-700'} />}
        {kpis.activeCandidates != null && <Stat icon={UsersRound} label="Candidates in pipeline" value={kpis.activeCandidates} hint={`${kpis.placedCandidates ?? 0} placed`} href={href('candidates-applicants')} tint="bg-amber-50 text-amber-700" />}
        {kpis.openVacancies != null && <Stat icon={Briefcase} label="Open vacancies" value={kpis.openVacancies} hint={`${kpis.openPositions ?? 0} positions`} href={href('jobs-vacancies')} tint="bg-blue-50 text-blue-700" />}
        {kpis.upcomingInterviews != null && <Stat icon={ClipboardCheck} label="Interviews (next 30 days)" value={kpis.upcomingInterviews} href={href('interviews-assessments')} tint="bg-fuchsia-50 text-fuchsia-700" />}
      </div>
    </div>
    <Card>
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-800"><ClipboardList className="h-4 w-4 text-indigo-600" /> Recent activities</div>
      {kpis.recentActivities.length === 0 ? <p className="p-5 text-sm text-slate-400">No activity recorded yet.</p> : <ul className="divide-y divide-slate-50">{kpis.recentActivities.map((item) => <li key={item.id}>
        <Link href={`/consulting/m/${item.moduleKey}?open=${item.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-slate-50">
          <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-800">{item.title}</div><div className="truncate text-xs text-slate-500">{item.operation}</div></div>
          <span className="shrink-0 text-xs text-slate-400">{fmtDateTime(item.at)}</span>
        </Link>
      </li>)}</ul>}
    </Card>
  </div>;
}
