'use client';

import Link from 'next/link';
import { CalendarRange, ChevronRight, ClipboardCheck, Package, ShoppingCart, Users } from 'lucide-react';
import { LiveBadge, useLiveData } from '@/components/kit';
import { Card } from '@/components/ui';
import { SectionTitle } from '@/components/overview-kit';
import { Team, TeamsSummary } from '@/lib/ops-teams-types';
import { formatMoneyShort, formatRelative } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

const TEAM_META: Record<Team, { label: string; icon: typeof Users; tint: string; href: string }> = {
  PLANNING: { label: 'Planning', icon: CalendarRange, tint: 'bg-brand-50 text-brand-600', href: '/operations/planning' },
  PROCUREMENT: { label: 'Procurement', icon: ShoppingCart, tint: 'bg-amber-50 text-amber-600', href: '/operations/procurement' },
  MATERIALS: { label: 'Materials', icon: Package, tint: 'bg-sky-50 text-sky-600', href: '/operations/inventory' },
  LABOUR: { label: 'Labour', icon: Users, tint: 'bg-emerald-50 text-emerald-600', href: '/operations/labour' },
  QC: { label: 'Quality Control', icon: ClipboardCheck, tint: 'bg-rose-50 text-rose-600', href: '/operations/qc' },
};

/** Construction OS overview: the five teams as a flow, plus a live activity feed. */
export function TeamFlow() {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const { data, updatedAt } = useLiveData<TeamsSummary>('/operations/teams');
  if (!data) return <div className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white" />;

  const short = (v: number) => formatMoneyShort(v, currency);
  const cards: { team: Team; value: string; label: string; lines: { text: string; alert?: boolean }[] }[] = [
    {
      team: 'PLANNING',
      value: String(data.planning.projects),
      label: 'live projects',
      lines: [
        { text: `${data.planning.onTrack} on track` },
        { text: `${data.planning.atRisk + data.planning.delayed} at risk / delayed`, alert: data.planning.delayed > 0 },
        { text: `${data.planning.lateMilestones} late milestones`, alert: data.planning.lateMilestones > 0 },
      ],
    },
    {
      team: 'PROCUREMENT',
      value: String(data.procurement.requested + data.procurement.approved + data.procurement.ordered),
      label: 'open orders',
      lines: [
        { text: `${data.procurement.requested} awaiting approval`, alert: data.procurement.requested > 0 },
        { text: `${data.procurement.ordered} on the way` },
        { text: `${short(data.procurement.pendingValue)} in pipeline` },
      ],
    },
    {
      team: 'MATERIALS',
      value: String(data.materials.lowStock),
      label: 'low-stock items',
      lines: [
        { text: `${data.materials.items} materials tracked` },
        { text: `${short(data.materials.stockValue)} in stock` },
        { text: `${short(data.materials.issuedThisWeek)} issued this week` },
      ],
    },
    {
      team: 'LABOUR',
      value: `${data.labour.presentToday}/${data.labour.crew}`,
      label: 'crew on site today',
      lines: [
        { text: data.labour.crew ? `${Math.round((data.labour.presentToday / data.labour.crew) * 100)}% turnout` : 'No crew yet' },
        { text: `${Math.max(0, data.labour.crew - data.labour.presentToday)} not in yet`, alert: data.labour.crew - data.labour.presentToday > 0 },
      ],
    },
    {
      team: 'QC',
      value: data.qc.passRate != null ? `${data.qc.passRate}%` : '—',
      label: 'pass rate',
      lines: [
        { text: `${data.qc.scheduled} inspections scheduled` },
        { text: `${data.qc.failed} failed`, alert: data.qc.failed > 0 },
        { text: `${data.qc.openRework} rework open`, alert: data.qc.openRework > 0 },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Team flow</h2>
          <LiveBadge updatedAt={updatedAt} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {cards.map((c, i) => {
            const meta = TEAM_META[c.team];
            return (
              <Link
                key={c.team}
                href={meta.href}
                className="group relative rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-brand-300"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg', meta.tint)}>
                      <meta.icon className="h-4 w-4" />
                    </span>
                    {meta.label}
                  </span>
                  <ChevronRight className="h-4 w-4 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500" />
                </div>
                <p className="mt-3 text-2xl font-semibold leading-none text-slate-900 tabular-nums">{c.value}</p>
                <p className="mt-1 text-xs text-slate-500">{c.label}</p>
                <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3">
                  {c.lines.map((l) => (
                    <li key={l.text} className={cn('flex items-center gap-1.5 text-xs', l.alert ? 'font-medium text-amber-700' : 'text-slate-500')}>
                      <span className={cn('h-1.5 w-1.5 rounded-full', l.alert ? 'bg-amber-500' : 'bg-slate-300')} />
                      {l.text}
                    </li>
                  ))}
                </ul>
                {i < cards.length - 1 && (
                  <span className="absolute -right-2.5 top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400 lg:flex">
                    <ChevronRight className="h-3 w-3" />
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      <Card>
        <SectionTitle title="Live activity" sub="What the teams did most recently" />
        {data.activity.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.activity.map((a) => {
              const meta = TEAM_META[a.team];
              return (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                  <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', meta.tint)}>
                    <meta.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={cn('truncate text-sm', a.tone === 'bad' ? 'font-medium text-red-700' : a.tone === 'good' ? 'text-slate-900' : 'text-slate-800')}>
                      {a.text}
                    </p>
                    <p className="text-xs text-slate-500">
                      {meta.label}
                      {a.meta ? ` · ${a.meta}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    {a.amount != null && a.amount > 0 && <p className="text-xs font-medium text-slate-700 tabular-nums">{short(a.amount)}</p>}
                    <p className="text-[11px] text-slate-400">{formatRelative(a.at)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
