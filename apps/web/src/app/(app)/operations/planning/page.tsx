'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowUpRight, CalendarRange, CheckCircle2, Clock, MapPin, TimerOff } from 'lucide-react';
import { StateCard, StatusBadge, useLiveData } from '@/components/kit';
import { Card } from '@/components/ui';
import { Kpi } from '@/components/overview-kit';
import { SkeletonPage, TeamHeader, shortDate } from '@/components/ops-teams';
import { PlanningProject, ScheduleHealth } from '@/lib/ops-teams-types';
import { formatMoneyShort } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

const HEALTH_LABEL: Record<ScheduleHealth, string> = {
  ON_TRACK: 'On track',
  AT_RISK: 'At risk',
  DELAYED: 'Delayed',
  NOT_STARTED: 'Not started',
};
const HEALTH_BAR: Record<ScheduleHealth, string> = {
  ON_TRACK: 'bg-emerald-500',
  AT_RISK: 'bg-amber-500',
  DELAYED: 'bg-red-500',
  NOT_STARTED: 'bg-slate-300',
};

export default function PlanningPage() {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const { data, loading, error, forbidden, updatedAt } = useLiveData<PlanningProject[]>('/operations/planning');

  if (loading) return <SkeletonPage />;
  if (!data) return <StateCard error={error} forbidden={forbidden} />;

  const count = (h: ScheduleHealth) => data.filter((p) => p.health === h).length;
  const late = data.reduce((n, p) => n + p.lateMilestones, 0);

  return (
    <div className="space-y-6">
      <TeamHeader
        team="Planning team"
        description="Schedule health of every site: progress against the plan, milestones and overdue work."
        updatedAt={updatedAt}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CalendarRange} label="Live projects" value={String(data.length)} tint="bg-brand-50 text-brand-600"
          foot={`${count('NOT_STARTED')} in planning`} />
        <Kpi icon={CheckCircle2} label="On track" value={String(count('ON_TRACK'))} tint="bg-emerald-50 text-emerald-600"
          foot="Progress in line with the schedule" />
        <Kpi icon={AlertTriangle} label="At risk / delayed" value={`${count('AT_RISK')} / ${count('DELAYED')}`}
          tint={count('DELAYED') ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600'} foot="Behind expected progress" />
        <Kpi icon={TimerOff} label="Late milestones" value={String(late)}
          tint={late ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} foot="Past due and not done" />
      </div>

      {data.length === 0 ? (
        <Card className="p-10 text-center text-sm text-slate-500">
          No live projects.{' '}
          <Link href="/operations/projects" className="font-medium text-brand-600 hover:underline">Create a project</Link>
        </Card>
      ) : (
        <div className="space-y-4">
          {data.map((p) => (
            <Card key={p.id} className="overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">{p.code}</span>
                    <h3 className="truncate text-sm font-semibold text-slate-900">{p.name}</h3>
                    <StatusBadge status={p.health} label={HEALTH_LABEL[p.health]} />
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    {p.location && (
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{p.location}</span>
                    )}
                    <span>{shortDate(p.startDate)} → {shortDate(p.endDate)}</span>
                    {p.daysLeft != null && (
                      <span className={cn('inline-flex items-center gap-1', p.daysLeft < 0 && 'font-medium text-red-600')}>
                        <Clock className="h-3.5 w-3.5" />
                        {p.daysLeft >= 0 ? `${p.daysLeft} days left` : `${-p.daysLeft} days over`}
                      </span>
                    )}
                    <span>{formatMoneyShort(p.contractValue, currency)} contract</span>
                  </p>
                </div>
                <Link href={`/operations/projects/${p.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
                  Open <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid gap-6 px-5 py-4 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
                {/* Progress vs plan */}
                <div>
                  <div className="flex items-baseline justify-between text-xs">
                    <span className="font-medium text-slate-700">Progress</span>
                    <span className="tabular-nums text-slate-500">
                      <span className="text-base font-semibold text-slate-900">{p.progress}%</span>
                      {p.expectedProgress != null && ` · plan ${p.expectedProgress}%`}
                    </span>
                  </div>
                  <div className="relative mt-2 h-2.5 rounded-full bg-slate-100">
                    <div className={cn('h-full rounded-full', HEALTH_BAR[p.health])} style={{ width: `${p.progress}%` }} />
                    {p.expectedProgress != null && (
                      <div
                        className="absolute -top-1 h-[18px] w-0.5 rounded bg-slate-700"
                        style={{ left: `calc(${p.expectedProgress}% - 1px)` }}
                        title={`Planned: ${p.expectedProgress}%`}
                      />
                    )}
                  </div>
                  <div className="mt-3 flex gap-4 text-xs text-slate-500">
                    <span><span className="font-semibold text-slate-800 tabular-nums">{p.openTasks}</span> open tasks</span>
                    <span className={cn(p.overdueTasks && 'text-red-600')}>
                      <span className="font-semibold tabular-nums">{p.overdueTasks}</span> overdue
                    </span>
                  </div>
                </div>

                {/* Milestone timeline */}
                <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {p.milestones.map((m, i) => {
                    const late = m.status !== 'DONE' && m.dueDate && new Date(m.dueDate) < new Date();
                    return (
                      <li key={m.id} className="relative flex gap-3 sm:block">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                              m.status === 'DONE'
                                ? 'bg-emerald-500 text-white'
                                : m.status === 'IN_PROGRESS'
                                  ? 'bg-blue-500 text-white'
                                  : late
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-slate-100 text-slate-500',
                            )}
                          >
                            {m.status === 'DONE' ? '✓' : i + 1}
                          </span>
                          <span className="hidden h-px flex-1 bg-slate-200 sm:block" />
                        </div>
                        <div className="min-w-0 sm:mt-2">
                          <p className="truncate text-sm font-medium text-slate-800" title={m.name}>{m.name}</p>
                          <p className={cn('text-xs', late ? 'font-medium text-red-600' : 'text-slate-500')}>
                            {m.status === 'DONE' ? 'Done' : late ? `Late · was due ${shortDate(m.dueDate)}` : `Due ${shortDate(m.dueDate)}`}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                  {p.milestones.length === 0 && <p className="text-sm text-slate-400">No milestones planned.</p>}
                </ol>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
