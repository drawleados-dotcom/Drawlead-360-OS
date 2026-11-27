'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Percent, Plus, Trophy, Users, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { LeadStage, SalesOverview } from '@/lib/types';
import {
  LEAD_STAGES,
  formatMoney,
  formatMoneyShort,
  formatRelative,
  stageLabel,
  stageMeta,
} from '@/lib/sales';
import { getIndustryConfig } from '@/lib/industry-config';
import { isConstruction } from '@/lib/products';
import { Card } from '@/components/ui';
import { cn } from '@/lib/cn';

const OPEN: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL'];

function Kpi({
  icon: Icon,
  label,
  value,
  title,
  foot,
  tint,
  children,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  title?: string;
  foot: React.ReactNode;
  tint: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
          <p
            title={title}
            className="mt-2 truncate text-[26px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums"
          >
            {value}
          </p>
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', tint)}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {children}
      <p className="mt-3 truncate text-xs text-slate-500">{foot}</p>
    </Card>
  );
}

function SectionTitle({ title, sub, action }: { title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export default function SalesOverviewPage() {
  const { activeBusinessId, activeBusiness, hasPermission } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const leadsHref = isConstruction(activeBusiness?.industryKey) ? '/sales/pipeline' : '/sales/leads';
  const [data, setData] = useState<SalesOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<SalesOverview>('/sales/overview')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-[132px] animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }
  if (!data) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500">Couldn’t load the sales overview.</Card>
    );
  }

  const plural = cfg.leadLabelPlural.toLowerCase();
  const { totals } = data;
  const closed = totals.won + totals.lost;
  const avgOpen = totals.open ? Math.round(totals.openValue / totals.open) : 0;
  const maxValue = Math.max(1, ...LEAD_STAGES.map((s) => data.byStage[s.key].value));
  const sources = data.bySource ?? [];
  const maxSource = Math.max(1, ...sources.map((s) => s.count));

  if (totals.total === 0) {
    return (
      <Card className="flex flex-col items-center px-6 py-16 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Users className="h-6 w-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">No {plural} yet</h2>
        <p className="mt-1 max-w-sm text-sm text-slate-500">
          Add your first {cfg.leadLabel.toLowerCase()} to start tracking your pipeline and conversion.
        </p>
        {hasPermission('sales.lead.create') && (
          <Link
            href={leadsHref}
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" /> Create {cfg.leadLabel.toLowerCase()}
          </Link>
        )}
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Users}
          label={`Total ${plural}`}
          value={String(totals.total)}
          tint="bg-brand-50 text-brand-600"
          foot={
            <>
              <span className="font-medium text-slate-700">{totals.open}</span> open ·{' '}
              <span className="font-medium text-slate-700">{totals.won}</span> won ·{' '}
              <span className="font-medium text-slate-700">{totals.lost}</span> lost
            </>
          }
        />
        <Kpi
          icon={Wallet}
          label="Open pipeline"
          value={formatMoneyShort(totals.openValue, currency)}
          title={formatMoney(totals.openValue, currency)}
          tint="bg-amber-50 text-amber-600"
          foot={
            <>
              Avg <span className="font-medium text-slate-700">{formatMoneyShort(avgOpen, currency)}</span> across{' '}
              {totals.open} active
            </>
          }
        />
        <Kpi
          icon={Trophy}
          label="Won value"
          value={formatMoneyShort(totals.wonValue, currency)}
          title={formatMoney(totals.wonValue, currency)}
          tint="bg-emerald-50 text-emerald-600"
          foot={
            <>
              <span className="font-medium text-slate-700">{totals.won}</span>{' '}
              {stageLabel('WON', cfg).toLowerCase()} {totals.won === 1 ? 'deal' : 'deals'}
            </>
          }
        />
        <Kpi
          icon={Percent}
          label="Conversion"
          value={`${totals.conversionRate}%`}
          tint="bg-indigo-50 text-indigo-600"
          foot={closed ? `${totals.won} won of ${closed} closed` : 'No closed deals yet'}
        >
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-indigo-500" style={{ width: `${totals.conversionRate}%` }} />
          </div>
        </Kpi>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Pipeline by stage */}
        <Card className="lg:col-span-3">
          <SectionTitle
            title="Pipeline by stage"
            sub={`${totals.total} ${plural} · ${formatMoney(totals.openValue, currency)} open`}
            action={
              <Link
                href="/sales/pipeline"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                Open board <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="p-5">
            {/* Share of leads by stage */}
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              {LEAD_STAGES.map((s) => {
                const c = data.byStage[s.key].count;
                return c ? (
                  <div
                    key={s.key}
                    title={`${stageLabel(s.key, cfg)}: ${c}`}
                    className={cn('h-full border-r-2 border-white last:border-r-0', s.dot)}
                    style={{ width: `${(c / totals.total) * 100}%` }}
                  />
                ) : null;
              })}
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              {LEAD_STAGES.map((s) => {
                const cell = data.byStage[s.key];
                const share = totals.total ? Math.round((cell.count / totals.total) * 100) : 0;
                return (
                  <div
                    key={s.key}
                    className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)_2.5rem_6.5rem] items-center gap-4 py-3"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', s.dot)} />
                      <span className="truncate text-sm text-slate-700">{stageLabel(s.key, cfg)}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={cn('h-full rounded-full', s.dot, !OPEN.includes(s.key) && 'opacity-70')}
                        style={{ width: `${(cell.value / maxValue) * 100}%` }}
                      />
                    </div>
                    <span className="text-right text-sm font-semibold text-slate-900 tabular-nums" title={`${share}% of ${plural}`}>
                      {cell.count}
                    </span>
                    <span
                      className="text-right text-sm text-slate-500 tabular-nums"
                      title={formatMoney(cell.value, currency)}
                    >
                      {formatMoneyShort(cell.value, currency)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        {/* Recent leads */}
        <Card className="flex flex-col lg:col-span-2">
          <SectionTitle
            title={`Recent ${plural}`}
            sub="Latest enquiries first"
            action={
              <Link
                href={leadsHref}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <ul className="flex-1 divide-y divide-slate-100 px-2 py-1">
            {data.recent.map((lead) => {
              const sm = stageMeta(lead.stage);
              const initials = lead.name
                .split(/\s+/)
                .slice(0, 2)
                .map((w) => w[0])
                .join('')
                .toUpperCase();
              return (
                <li key={lead.id}>
                  <Link
                    href={leadsHref}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 transition-colors hover:bg-slate-50"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                      {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">{lead.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {[lead.company, lead.source?.name ?? 'Direct'].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-medium', sm.badge)}>
                        {stageLabel(lead.stage, cfg)}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {lead.value != null && `${formatMoneyShort(lead.value, currency)} · `}
                        {formatRelative(lead.createdAt)}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Lead sources */}
      {sources.length > 0 && (
        <Card>
          <SectionTitle title={`${cfg.leadLabel} sources`} sub={`Where your ${plural} come from`} />
          <div className="grid gap-x-10 gap-y-4 p-5 md:grid-cols-2">
            {sources.map((s) => (
              <div key={s.name} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_2rem_5.5rem] items-center gap-3">
                <span className="truncate text-sm text-slate-700">{s.name}</span>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(s.count / maxSource) * 100}%` }} />
                </div>
                <span className="text-right text-sm font-semibold text-slate-900 tabular-nums">{s.count}</span>
                <span className="text-right text-xs text-slate-500 tabular-nums" title={formatMoney(s.value, currency)}>
                  {formatMoneyShort(s.value, currency)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
