'use client';

import Link from 'next/link';
import { AlertTriangle, CalendarClock, ClipboardList, HardHat, Package } from 'lucide-react';
import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { OperationsOverview } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, fmtDate, fmtNum, useApiData } from '@/components/kit';
import { ConstructionOverview } from '@/components/ops-team-flow';
import { isConstruction } from '@/lib/products';

export default function OperationsOverviewPage() {
  const { activeBusiness } = useSession();
  // Construction OS has its own team-based overview.
  if (isConstruction(activeBusiness?.industryKey)) return <ConstructionOverview />;
  return <GenericOverview />;
}

function GenericOverview() {
  const { activeBusiness } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const { data, loading, error, forbidden } = useApiData<OperationsOverview>('/operations/overview');

  return (
    <StateCard loading={loading} error={error} forbidden={forbidden}>
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={HardHat} label={`Active ${terms.projects.toLowerCase()}`} value={data.projects.ACTIVE ?? 0}
              hint={`${data.projects.PLANNING ?? 0} planning · ${data.projects.COMPLETED ?? 0} completed`} href="/operations/projects" />
            <Stat icon={ClipboardList} label="Open tasks" value={data.tasks.open} hint={`${data.tasks.mine} assigned to you`}
              tint="bg-blue-50 text-blue-600" href="/operations/tasks" />
            <Stat icon={AlertTriangle} label="Overdue tasks" value={data.tasks.overdue}
              tint={data.tasks.overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} href="/operations/tasks" />
            <Stat icon={Package} label={`Low-stock ${terms.inventory.toLowerCase()}`} value={data.lowStock.length}
              tint={data.lowStock.length ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'} href="/operations/inventory" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div>
              <SectionTitle>Upcoming milestones</SectionTitle>
              <Card className="divide-y divide-slate-50">
                {data.upcomingMilestones.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-400">No upcoming milestones.</p>
                ) : (
                  data.upcomingMilestones.map((m) => {
                    const late = m.dueDate && new Date(m.dueDate) < new Date();
                    return (
                      <Link key={m.id} href={`/operations/projects/${m.project.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                        <CalendarClock className={late ? 'h-4 w-4 text-red-500' : 'h-4 w-4 text-slate-400'} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-800">{m.name}</div>
                          <div className="truncate text-xs text-slate-500">{m.project.code} · {m.project.name}</div>
                        </div>
                        <div className="text-right">
                          <div className={late ? 'text-xs font-semibold text-red-600' : 'text-xs text-slate-500'}>{fmtDate(m.dueDate)}</div>
                          <StatusBadge status={m.status} />
                        </div>
                      </Link>
                    );
                  })
                )}
              </Card>
            </div>
            <div>
              <SectionTitle>Reorder needed</SectionTitle>
              <Card className="divide-y divide-slate-50">
                {data.lowStock.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-400">All stock above reorder levels.</p>
                ) : (
                  data.lowStock.map((i) => (
                    <div key={i.id} className="flex items-center justify-between p-4">
                      <span className="text-sm font-medium text-slate-800">{i.name}</span>
                      <span className="text-sm text-amber-700">
                        {fmtNum(i.quantity)} {i.unit} <span className="text-slate-400">/ min {fmtNum(i.reorderLevel)}</span>
                      </span>
                    </div>
                  ))
                )}
              </Card>
            </div>
          </div>
        </div>
      )}
    </StateCard>
  );
}
