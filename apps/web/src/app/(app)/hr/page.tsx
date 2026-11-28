'use client';

import Link from 'next/link';
import { ArrowUpRight, CalendarCheck, Clock, IndianRupee, UserCheck, Users } from 'lucide-react';
import { HrOverview } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';
import { Kpi, SectionTitle } from '@/components/overview-kit';
import { SkeletonPage } from '@/components/ops-teams';
import { formatMoney, formatMoneyShort } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { isConstruction } from '@/lib/products';
import { cn } from '@/lib/cn';

const TODAY = [
  { key: 'PRESENT', label: 'Present', cls: 'bg-emerald-500' },
  { key: 'HALF_DAY', label: 'Half day', cls: 'bg-amber-400' },
  { key: 'ABSENT', label: 'Absent', cls: 'bg-red-500' },
  { key: 'LEAVE', label: 'Leave', cls: 'bg-slate-400' },
  { key: 'notMarked', label: 'Not marked', cls: 'bg-slate-200' },
] as const;

function ViewLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
      {children} <ArrowUpRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export default function HrOverviewPage() {
  const { activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const construction = isConstruction(activeBusiness?.industryKey);
  const { data, loading, error, forbidden } = useApiData<HrOverview>('/hr/overview');

  if (loading) return <SkeletonPage />;
  if (!data) return <StateCard error={error} forbidden={forbidden} />;

  const active = data.employees.active;
  const present = data.today.PRESENT + data.today.HALF_DAY;
  const turnout = active ? Math.round((present / active) * 100) : 0;
  const trend = data.trend ?? [];
  const maxDay = Math.max(1, ...trend.map((d) => d.present + d.absent));
  const people = construction ? 'crew' : 'people';

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Users} label={construction ? 'Active crew' : 'Active people'} value={String(active)} tint="bg-brand-50 text-brand-600"
          href="/hr/employees" foot={`${data.employees.inactive} inactive · ${data.byDesignation.length} roles`} />
        <Kpi icon={UserCheck} label="Present today" value={`${present}/${active}`} tint="bg-emerald-50 text-emerald-600" href="/hr/attendance"
          foot={`${turnout}% turnout · ${data.today.HALF_DAY} half day`}>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${turnout}%` }} />
          </div>
        </Kpi>
        <Kpi icon={CalendarCheck} label="Not yet marked" value={String(data.today.notMarked)} href="/hr/attendance"
          tint={data.today.notMarked ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'}
          foot={data.today.notMarked ? <span className="font-medium text-brand-600">Mark today’s attendance →</span> : 'Everyone is marked'} />
        {data.month?.wages != null ? (
          <Kpi icon={IndianRupee} label={construction ? 'Wages this month' : 'Payroll this month'} value={formatMoneyShort(data.month.wages, currency)}
            title={formatMoney(data.month.wages, currency)} tint="bg-indigo-50 text-indigo-600" href="/hr/payroll"
            foot={`${data.month.overtimeHours} overtime hours`} />
        ) : (
          <Kpi icon={Clock} label="Overtime this month" value={`${data.month?.overtimeHours ?? 0} h`} tint="bg-indigo-50 text-indigo-600"
            foot={`${data.month?.presentDays ?? 0} days worked`} />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Today */}
        <Card>
          <SectionTitle title="Today's attendance" sub={`${active} ${people}`} action={hasPermission('hr.attendance.manage') ? <ViewLink href="/hr/attendance">Mark</ViewLink> : undefined} />
          <div className="space-y-4 p-5">
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
              {TODAY.map((t) => {
                const n = data.today[t.key];
                return n ? <div key={t.key} className={cn('h-full border-r-2 border-white last:border-r-0', t.cls)} style={{ width: `${(n / Math.max(active, 1)) * 100}%` }} /> : null;
              })}
            </div>
            <ul className="space-y-2.5">
              {TODAY.map((t) => (
                <li key={t.key} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className={cn('h-2 w-2 rounded-full', t.cls)} /> {t.label}
                  </span>
                  <span className={cn('tabular-nums', data.today[t.key] ? 'font-semibold text-slate-900' : 'text-slate-400')}>{data.today[t.key]}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        {/* Trend */}
        <Card className="lg:col-span-2">
          <SectionTitle
            title="Last 7 days"
            sub={`${people[0].toUpperCase()}${people.slice(1)} present vs absent per day`}
            action={
              <div className="hidden items-center gap-3 sm:flex">
                <span className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-sm bg-emerald-500" /> Present</span>
                <span className="flex items-center gap-1.5 text-xs text-slate-500"><span className="h-2 w-2 rounded-sm bg-red-300" /> Absent / leave</span>
              </div>
            }
          />
          <div className="grid grid-cols-7 gap-3 px-5 pb-5 pt-5">
            {trend.map((d, i) => (
              <div key={d.date} className="flex flex-col items-center gap-2">
                <div className="flex h-36 w-full max-w-[2.75rem] flex-col justify-end overflow-hidden rounded-md bg-slate-50">
                  <div className="bg-red-300" style={{ height: `${(d.absent / maxDay) * 100}%` }} title={`${d.absent} absent / leave`} />
                  <div className="bg-emerald-500" style={{ height: `${(d.present / maxDay) * 100}%` }} title={`${d.present} present`} />
                </div>
                <span className="text-xs font-semibold text-slate-800 tabular-nums">{d.present}</span>
                <span className={cn('text-[11px]', i === trend.length - 1 ? 'font-semibold text-brand-600' : 'text-slate-400')}>
                  {i === trend.length - 1 ? 'Today' : new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <SectionTitle title="Headcount by role" action={<ViewLink href="/hr/employees">All {people}</ViewLink>} />
          {data.byDesignation.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No employees yet.</p>
          ) : (
            <ul className="space-y-3 p-5">
              {data.byDesignation.map((d) => (
                <li key={d.designation} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_2rem] items-center gap-3 text-sm">
                  <span className="truncate text-slate-700">{d.designation}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${(d.count / Math.max(active, 1)) * 100}%` }} />
                  </div>
                  <span className="text-right font-semibold text-slate-900 tabular-nums">{d.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <SectionTitle
            title={construction ? 'Crew by site' : 'People by project'}
            action={construction ? <ViewLink href="/operations/labour">Labour board</ViewLink> : undefined}
          />
          {(data.bySite ?? []).length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">Nobody assigned yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {(data.bySite ?? []).map((s) => (
                <li key={s.project?.id ?? 'none'} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-600">
                    {s.project ? s.project.code.replace(/\D/g, '').slice(-3) || '—' : '—'}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{s.project ? s.project.name : 'Not assigned to a site'}</p>
                    {s.project && <p className="text-xs text-slate-500">{s.project.code}</p>}
                  </div>
                  <span className="text-sm font-semibold text-slate-900 tabular-nums">{s.count}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
