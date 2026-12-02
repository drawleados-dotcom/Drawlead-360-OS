'use client';

import { ClipboardCheck, ClipboardList, Compass, FolderKanban, MapPin, Receipt, UsersRound } from 'lucide-react';
import { SectionTitle, Stat, useMoney } from '@/components/kit';

export interface ArchitectureKpis {
  totalProjects: number | null;
  activeProjects: number | null;
  completedProjects: number | null;
  planningProjects: number | null;
  tasks: number | null;
  workRequests: number | null;
  budget: number | null;
  actual: number | null;
  siteVisits: number | null;
  activeSiteVisits: number | null;
  pendingApprovals: number | null;
  openPurchaseOrders: number | null;
}

const href = (key: string) => `/consulting/m/${key}`;

/** Architecture & Engineering KPIs are calculated from the shared project and record tables. */
export function ArchitectureOverview({ kpis }: { kpis: ArchitectureKpis }) {
  const money = useMoney();
  return (
    <div>
      <SectionTitle>Project & site overview</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.totalProjects != null && <Stat icon={FolderKanban} label="Total projects" value={kpis.totalProjects} hint={`${kpis.activeProjects ?? 0} active · ${kpis.completedProjects ?? 0} completed · ${kpis.planningProjects ?? 0} planning`} href={href('ae-work-planning')} tint="bg-indigo-50 text-indigo-600" />}
        {kpis.tasks != null && <Stat icon={ClipboardList} label="Project tasks" value={kpis.tasks} href={href('ae-work-planning')} tint="bg-sky-50 text-sky-600" />}
        {kpis.workRequests != null && <Stat icon={ClipboardList} label="Work requests" value={kpis.workRequests} href={href('ae-work-planning')} tint="bg-violet-50 text-violet-600" />}
        {kpis.pendingApprovals != null && <Stat icon={ClipboardCheck} label="Pending approvals" value={kpis.pendingApprovals} href={href('ae-approvals-quality')} tint={kpis.pendingApprovals ? 'bg-amber-50 text-amber-600' : 'bg-emerald-50 text-emerald-600'} />}
        {kpis.siteVisits != null && <Stat icon={MapPin} label="Active site visits" value={kpis.activeSiteVisits ?? kpis.siteVisits} hint={`${kpis.siteVisits} total activities`} href={href('ae-site-operations')} tint="bg-sky-50 text-sky-600" />}
        {kpis.openPurchaseOrders != null && <Stat icon={Receipt} label="Open purchase orders" value={kpis.openPurchaseOrders} href={href('ae-procurement')} tint="bg-amber-50 text-amber-600" />}
        {kpis.budget != null && <Stat icon={Compass} label="Project budgets" value={money(kpis.budget)} href={href('ae-estimates')} tint="bg-violet-50 text-violet-600" />}
        {kpis.actual != null && <Stat icon={UsersRound} label="Progress-based spend" value={money(kpis.actual)} hint="Estimated from project progress" href={href('ae-reports')} tint="bg-emerald-50 text-emerald-600" />}
      </div>
    </div>
  );
}
