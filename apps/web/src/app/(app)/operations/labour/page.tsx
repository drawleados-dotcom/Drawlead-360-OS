'use client';

import Link from 'next/link';
import { ArrowUpRight, ClipboardList, HardHat, IndianRupee, UserCheck, UserX, Users } from 'lucide-react';
import { StateCard, useLiveData } from '@/components/kit';
import { Card } from '@/components/ui';
import { Kpi, SectionTitle } from '@/components/overview-kit';
import { SkeletonPage, TeamHeader } from '@/components/ops-teams';
import { LabourData, LabourSite } from '@/lib/ops-teams-types';
import { formatMoney, formatMoneyShort } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

const TODAY_STYLE: Record<string, { label: string; cls: string }> = {
  PRESENT: { label: 'Present', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20' },
  HALF_DAY: { label: 'Half day', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20' },
  ABSENT: { label: 'Absent', cls: 'bg-red-50 text-red-700 ring-red-600/20' },
  LEAVE: { label: 'Leave', cls: 'bg-slate-100 text-slate-600 ring-slate-500/20' },
  NONE: { label: 'Not marked', cls: 'bg-white text-slate-400 ring-slate-300 ring-dashed' },
};

function SiteCard({ title, sub, site, currency }: { title: string; sub?: string; site: LabourSite; currency: string }) {
  const total = site.crew.length;
  const pct = total ? Math.round((site.present / total) * 100) : 0;
  return (
    <Card className="flex flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-900">{title}</h3>
          {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold leading-none text-slate-900 tabular-nums">
            {site.present}<span className="text-sm font-normal text-slate-400">/{total}</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-500">on site today</p>
        </div>
      </div>
      <div className="px-5 pt-4">
        <div className="flex h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="bg-emerald-500" style={{ width: `${pct}%` }} />
          <div className="bg-red-400" style={{ width: `${total ? ((site.absent + site.leave) / total) * 100 : 0}%` }} />
        </div>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          <span><span className="font-semibold text-emerald-700">{site.present}</span> present</span>
          <span><span className="font-semibold text-red-600">{site.absent + site.leave}</span> absent / leave</span>
          <span><span className="font-semibold text-slate-700">{site.unmarked}</span> not marked</span>
          {site.monthCost != null && (
            <span className="ml-auto" title={formatMoney(site.monthCost, currency)}>
              <span className="font-semibold text-slate-800">{formatMoneyShort(site.monthCost, currency)}</span> this month
            </span>
          )}
        </div>
      </div>
      <ul className="flex-1 divide-y divide-slate-50 px-2 py-2">
        {site.crew.map((c) => {
          const st = TODAY_STYLE[c.today ?? 'NONE'];
          return (
            <li key={c.id} className="flex items-center gap-3 rounded-lg px-3 py-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-600">
                {c.name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{c.name}</p>
                <p className="truncate text-xs text-slate-500">{c.designation ?? 'Crew'}</p>
              </div>
              <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', st.cls)}>{st.label}</span>
            </li>
          );
        })}
        {site.crew.length === 0 && <li className="px-3 py-4 text-center text-xs text-slate-400">No crew assigned.</li>}
      </ul>
    </Card>
  );
}

export default function LabourPage() {
  const { activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const { data, loading, error, forbidden, updatedAt } = useLiveData<LabourData>('/operations/labour');

  if (loading) return <SkeletonPage />;
  if (!data) return <StateCard error={error} forbidden={forbidden} />;

  const { totals } = data;
  const maxDay = Math.max(1, ...data.trend.map((d) => d.present + d.absent));

  return (
    <div className="space-y-6">
      <TeamHeader
        team="Labour team"
        description="Crew on every site, today's attendance and labour cost. Clock-ins and the HR roster update this live."
        updatedAt={updatedAt}
      >
        {hasPermission('hr.attendance.manage') && (
          <Link
            href="/hr/attendance"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white shadow-sm hover:bg-brand-700"
          >
            <ClipboardList className="h-4 w-4" /> Mark attendance
          </Link>
        )}
      </TeamHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Users} label="Total crew" value={String(totals.crew)} tint="bg-brand-50 text-brand-600"
          foot={`${data.sites.length} live sites`} />
        <Kpi icon={UserCheck} label="Present today" value={String(totals.present)} tint="bg-emerald-50 text-emerald-600"
          foot={totals.crew ? `${Math.round((totals.present / totals.crew) * 100)}% turnout` : '—'}>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${totals.crew ? (totals.present / totals.crew) * 100 : 0}%` }} />
          </div>
        </Kpi>
        <Kpi icon={UserX} label="Absent / not marked" value={`${totals.absent} / ${totals.unmarked}`}
          tint={totals.unmarked ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'} foot="Mark the roster to close the day" />
        {totals.monthCost != null ? (
          <Kpi icon={IndianRupee} label="Labour cost · month" value={formatMoneyShort(totals.monthCost, currency)}
            title={formatMoney(totals.monthCost, currency)} tint="bg-indigo-50 text-indigo-600" foot="Wages incl. overtime, by site" />
        ) : (
          <Kpi icon={HardHat} label="Sites staffed" value={String(data.sites.filter((s) => s.crew.length).length)}
            tint="bg-indigo-50 text-indigo-600" foot="Sites with crew assigned" />
        )}
      </div>

      {/* 7-day trend */}
      <Card>
        <SectionTitle title="Last 7 days" sub="Crew present vs absent per day" />
        <div className="grid grid-cols-7 gap-3 px-5 pb-5 pt-4">
          {data.trend.map((d) => {
            const isToday = d.date === data.date;
            return (
              <div key={d.date} className="flex flex-col items-center gap-2">
                <div className="flex h-28 w-full max-w-[3rem] flex-col justify-end overflow-hidden rounded-md bg-slate-50">
                  <div className="bg-red-300" style={{ height: `${(d.absent / maxDay) * 100}%` }} title={`${d.absent} absent`} />
                  <div className="bg-emerald-500" style={{ height: `${(d.present / maxDay) * 100}%` }} title={`${d.present} present`} />
                </div>
                <span className="text-xs font-semibold text-slate-800 tabular-nums">{d.present}</span>
                <span className={cn('text-[11px]', isToday ? 'font-semibold text-brand-600' : 'text-slate-400')}>
                  {isToday ? 'Today' : new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' })}
                </span>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {data.sites.map((s) => (
          <SiteCard
            key={s.project.id}
            title={`${s.project.code} · ${s.project.name}`}
            sub={s.project.location ?? undefined}
            site={s}
            currency={currency}
          />
        ))}
        {data.unassigned && <SiteCard title="Not assigned to a site" site={data.unassigned} currency={currency} />}
      </div>

      <p className="flex items-center gap-1 text-xs text-slate-400">
        Crew and wages are managed in HR.
        <Link href="/hr/employees" className="inline-flex items-center gap-0.5 font-medium text-brand-600 hover:underline">
          Open HR <ArrowUpRight className="h-3 w-3" />
        </Link>
      </p>
    </div>
  );
}
