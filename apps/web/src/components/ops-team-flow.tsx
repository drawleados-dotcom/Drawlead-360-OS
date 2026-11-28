'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  CalendarClock,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  HardHat,
  Package,
  ShoppingCart,
  Users,
} from 'lucide-react';
import { LiveBadge, StateCard, fmtNum, useLiveData } from '@/components/kit';
import { Card } from '@/components/ui';
import { Kpi, SectionTitle } from '@/components/overview-kit';
import { SkeletonPage, shortDate } from '@/components/ops-teams';
import { OperationsOverview } from '@/lib/dept-types';
import { Team, TeamsSummary } from '@/lib/ops-teams-types';
import { formatMoney, formatMoneyShort, formatRelative } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

type Icon = React.ComponentType<{ className?: string }>;

const TEAM_META: Record<Team, { label: string; icon: Icon; tint: string; href: string }> = {
  PLANNING: { label: 'Planning', icon: CalendarRange, tint: 'bg-brand-50 text-brand-600', href: '/operations/planning' },
  PROCUREMENT: { label: 'Procurement', icon: ShoppingCart, tint: 'bg-amber-50 text-amber-600', href: '/operations/procurement' },
  MATERIALS: { label: 'Materials', icon: Package, tint: 'bg-sky-50 text-sky-600', href: '/operations/inventory' },
  LABOUR: { label: 'Labour', icon: Users, tint: 'bg-emerald-50 text-emerald-600', href: '/operations/labour' },
  QC: { label: 'Quality Control', icon: ClipboardCheck, tint: 'bg-rose-50 text-rose-600', href: '/operations/qc' },
};

function ViewLink({ href, children = 'View all' }: { href: string; children?: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700">
      {children} <ArrowUpRight className="h-3.5 w-3.5" />
    </Link>
  );
}

/** Construction OS operations overview: KPIs, the five teams as a flow, live activity, milestones and reorders. */
export function ConstructionOverview() {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const short = (v: number) => formatMoneyShort(v, currency);
  const teams = useLiveData<TeamsSummary>('/operations/teams');
  const ops = useLiveData<OperationsOverview>('/operations/overview');

  if (teams.loading || ops.loading) return <SkeletonPage />;
  if (!teams.data || !ops.data) {
    return <StateCard error={teams.error ?? ops.error} forbidden={teams.forbidden || ops.forbidden} />;
  }
  const t = teams.data;
  const o = ops.data;
  const openOrders = t.procurement.requested + t.procurement.approved + t.procurement.ordered;
  const turnout = t.labour.crew ? Math.round((t.labour.presentToday / t.labour.crew) * 100) : 0;

  const steps: { team: Team; value: string; label: string; lines: { text: string; alert?: boolean }[] }[] = [
    {
      team: 'PLANNING',
      value: String(t.planning.projects),
      label: 'Live projects',
      lines: [
        { text: `${t.planning.onTrack} on track` },
        { text: `${t.planning.atRisk + t.planning.delayed} at risk or delayed`, alert: t.planning.delayed > 0 },
        { text: `${t.planning.lateMilestones} late milestones`, alert: t.planning.lateMilestones > 0 },
      ],
    },
    {
      team: 'PROCUREMENT',
      value: String(openOrders),
      label: 'Open orders',
      lines: [
        { text: `${t.procurement.requested} awaiting approval`, alert: t.procurement.requested > 0 },
        { text: `${t.procurement.ordered} on the way` },
        { text: `${short(t.procurement.pendingValue)} in pipeline` },
      ],
    },
    {
      team: 'MATERIALS',
      value: String(t.materials.items),
      label: 'Materials tracked',
      lines: [
        { text: `${t.materials.lowStock} below reorder level`, alert: t.materials.lowStock > 0 },
        { text: `${short(t.materials.stockValue)} in stock` },
        { text: `${short(t.materials.issuedThisWeek)} issued this week` },
      ],
    },
    {
      team: 'LABOUR',
      value: `${t.labour.presentToday}/${t.labour.crew}`,
      label: 'Crew on site today',
      lines: [
        { text: t.labour.crew ? `${turnout}% turnout` : 'No crew yet' },
        {
          text: `${Math.max(0, t.labour.crew - t.labour.presentToday)} not checked in`,
          alert: t.labour.crew - t.labour.presentToday > 0,
        },
      ],
    },
    {
      team: 'QC',
      value: t.qc.passRate != null ? `${t.qc.passRate}%` : '—',
      label: 'Inspection pass rate',
      lines: [
        { text: `${t.qc.scheduled} scheduled` },
        { text: `${t.qc.failed} failed`, alert: t.qc.failed > 0 },
        { text: `${t.qc.openRework} rework open`, alert: t.qc.openRework > 0 },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={HardHat}
          label="Active projects"
          value={String(o.projects.ACTIVE ?? 0)}
          tint="bg-brand-50 text-brand-600"
          foot={`${o.projects.PLANNING ?? 0} in planning · ${o.projects.COMPLETED ?? 0} completed`}
        />
        <Kpi
          icon={ClipboardList}
          label="Open tasks"
          value={String(o.tasks.open)}
          tint={o.tasks.overdue ? 'bg-red-50 text-red-600' : 'bg-sky-50 text-sky-600'}
          foot={
            <>
              <span className={cn('font-medium', o.tasks.overdue ? 'text-red-600' : 'text-slate-700')}>{o.tasks.overdue} overdue</span> ·{' '}
              {o.tasks.mine} assigned to you
            </>
          }
        />
        <Kpi
          icon={Users}
          label="Crew on site"
          value={`${t.labour.presentToday}/${t.labour.crew}`}
          tint="bg-emerald-50 text-emerald-600"
          foot={t.labour.crew ? `${turnout}% turnout today` : 'No crew assigned yet'}
        >
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${turnout}%` }} />
          </div>
        </Kpi>
        <Kpi
          icon={ShoppingCart}
          label="Procurement pipeline"
          value={short(t.procurement.pendingValue)}
          title={formatMoney(t.procurement.pendingValue, currency)}
          tint="bg-amber-50 text-amber-600"
          foot={`${openOrders} open orders · ${t.procurement.requested} to approve`}
        />
      </div>

      {/* Team flow */}
      <Card>
        <SectionTitle
          title="Team flow"
          sub="Work moves from planning to procurement, materials, labour and quality control"
          action={<LiveBadge updatedAt={teams.updatedAt} />}
        />
        <ol className="grid divide-y divide-slate-100 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x">
          {steps.map((s, i) => {
            const meta = TEAM_META[s.team];
            return (
              <li key={s.team} className="min-w-0">
                <Link href={meta.href} className="group flex h-full flex-col px-5 py-4 transition-colors hover:bg-slate-50">
                  <div className="flex items-center gap-2.5">
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', meta.tint)}>
                      <meta.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium tabular-nums text-slate-400">Step {i + 1}</p>
                      <p className="truncate text-sm font-semibold text-slate-900">{meta.label}</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition-colors group-hover:text-brand-500" />
                  </div>
                  <p className="mt-4 text-2xl font-semibold leading-none tracking-tight text-slate-900 tabular-nums">{s.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{s.label}</p>
                  <ul className="mt-4 space-y-1.5">
                    {s.lines.map((l) => (
                      <li key={l.text} className={cn('flex items-center gap-2 text-xs', l.alert ? 'font-medium text-amber-700' : 'text-slate-500')}>
                        <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', l.alert ? 'bg-amber-500' : 'bg-slate-300')} />
                        <span className="truncate">{l.text}</span>
                      </li>
                    ))}
                  </ul>
                </Link>
              </li>
            );
          })}
        </ol>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Live activity */}
        <Card className="lg:col-span-2">
          <SectionTitle title="Live activity" sub="Latest updates from every team" />
          {t.activity.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">No activity yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {t.activity.map((a) => {
                const meta = TEAM_META[a.team];
                return (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', meta.tint)}>
                      <meta.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn('truncate text-sm', a.tone === 'bad' ? 'font-medium text-red-700' : 'text-slate-800')}>{a.text}</p>
                      <p className="text-xs text-slate-500">
                        {meta.label}
                        {a.meta ? ` · ${a.meta}` : ''}
                      </p>
                    </div>
                    <div className="w-20 shrink-0 text-right">
                      {a.amount != null && a.amount > 0 && (
                        <p className="text-xs font-medium text-slate-800 tabular-nums">{short(a.amount)}</p>
                      )}
                      <p className="text-[11px] text-slate-400">{formatRelative(a.at)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {/* Upcoming milestones */}
          <Card>
            <SectionTitle title="Upcoming milestones" action={<ViewLink href="/operations/planning">Planning</ViewLink>} />
            {o.upcomingMilestones.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No upcoming milestones.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {o.upcomingMilestones.slice(0, 5).map((m) => {
                  const late = m.dueDate && new Date(m.dueDate) < new Date();
                  return (
                    <li key={m.id}>
                      <Link href={`/operations/projects/${m.project.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                        <CalendarClock className={cn('h-4 w-4 shrink-0', late ? 'text-red-500' : 'text-slate-400')} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-800">{m.name}</p>
                          <p className="truncate text-xs text-slate-500">{m.project.code} · {m.project.name}</p>
                        </div>
                        <span className={cn('shrink-0 text-xs tabular-nums', late ? 'font-semibold text-red-600' : 'text-slate-500')}>
                          {late ? 'Late' : shortDate(m.dueDate)}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* Reorder */}
          <Card>
            <SectionTitle title="Reorder needed" action={<ViewLink href="/operations/procurement">Procurement</ViewLink>} />
            {o.lowStock.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">All stock above reorder levels.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {o.lowStock.map((i) => {
                  const pct = i.reorderLevel ? Math.min(100, Math.round((i.quantity / i.reorderLevel) * 100)) : 0;
                  return (
                    <li key={i.id} className="px-5 py-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-sm font-medium text-slate-800">{i.name}</p>
                        <p className="shrink-0 text-xs tabular-nums text-slate-500">
                          <span className="font-semibold text-amber-700">{fmtNum(i.quantity)}</span> / {fmtNum(i.reorderLevel)} {i.unit}
                        </p>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
