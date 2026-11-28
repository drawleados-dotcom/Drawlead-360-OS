'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  BadgeIndianRupee,
  CalendarDays,
  Crown,
  Globe,
  Mail,
  Megaphone,
  MessageCircle,
  Newspaper,
  Search,
  Target,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { CampaignStatus, MarketingOverview } from '@/lib/dept-types';
import { formatMoney, formatMoneyShort } from '@/lib/sales';
import { useSession } from '@/lib/session';
import { StateCard, useApiData } from '@/components/kit';
import { Card } from '@/components/ui';
import { Kpi, SectionTitle } from '@/components/overview-kit';
import { cn } from '@/lib/cn';

type Icon = React.ComponentType<{ className?: string }>;

const CHANNEL_ICON: Record<string, Icon> = {
  'Meta Ads': Megaphone,
  'Google Ads': Search,
  WhatsApp: MessageCircle,
  Website: Globe,
  Referral: Users,
  Print: Newspaper,
  Event: CalendarDays,
  Email: Mail,
};

const STATUS_STYLE: Record<CampaignStatus, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PAUSED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  COMPLETED: 'bg-slate-100 text-slate-600 ring-slate-500/20',
  DRAFT: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
};
const STATUS_ORDER: CampaignStatus[] = ['ACTIVE', 'PAUSED', 'COMPLETED', 'DRAFT'];

const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : 0);

export default function MarketingOverviewPage() {
  const { activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const short = (v: number | null | undefined) => formatMoneyShort(v, currency);
  const full = (v: number | null | undefined) => formatMoney(v, currency);
  const { data, loading, error, forbidden } = useApiData<MarketingOverview>('/marketing/overview');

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
  if (!data) return <StateCard loading={false} error={error} forbidden={forbidden} />;

  const sources = data.sources;
  const campaigns = [...(data.campaigns ?? [])].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || b.spent - a.spent,
  );
  const byStatus = data.campaignsByStatus;
  const leads = sources.reduce((s, r) => s + r.leads, 0);
  const wonLeads = sources.reduce((s, r) => s + r.won, 0);
  const { spent, budget } = data.spend;
  const attributedWon = campaigns.reduce((s, c) => s + (c.results?.wonValue ?? 0), 0);
  const roiX = spent > 0 ? attributedWon / spent : 0;
  const maxLeads = Math.max(1, ...sources.map((s) => s.leads));

  // Quick insights from the source table.
  const withLeads = sources.filter((s) => s.leads > 0);
  const best = [...withLeads].sort((a, b) => b.conversionRate - a.conversionRate || b.wonValue - a.wonValue)[0];
  const cheapest = withLeads.filter((s) => s.costPerLead).sort((a, b) => a.costPerLead! - b.costPerLead!)[0];
  const topValue = [...withLeads].sort((a, b) => b.wonValue - a.wonValue)[0];
  const topSpend = [...campaigns].sort((a, b) => b.spent - a.spent)[0];
  const insights: { icon: Icon; tint: string; label: string; value: string; hint: string }[] = [];
  if (best?.conversionRate)
    insights.push({ icon: Crown, tint: 'bg-emerald-50 text-emerald-600', label: 'Best converting source', value: best.source.name, hint: `${best.conversionRate}% of leads won` });
  if (cheapest)
    insights.push({ icon: Target, tint: 'bg-brand-50 text-brand-600', label: 'Cheapest leads', value: cheapest.source.name, hint: `${short(cheapest.costPerLead)} per lead` });
  if (topValue?.wonValue)
    insights.push({ icon: BadgeIndianRupee, tint: 'bg-amber-50 text-amber-600', label: 'Most revenue', value: topValue.source.name, hint: `${short(topValue.wonValue)} won` });
  if (topSpend?.spent)
    insights.push({ icon: Wallet, tint: 'bg-rose-50 text-rose-600', label: 'Biggest spend', value: topSpend.channel, hint: `${short(topSpend.spent)} on “${topSpend.name}”` });

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Megaphone}
          label="Active campaigns"
          value={String(data.activeCampaigns)}
          tint="bg-brand-50 text-brand-600"
          foot={
            byStatus ? (
              <>
                {campaigns.length} total · {byStatus.PAUSED} paused · {byStatus.DRAFT} draft
              </>
            ) : (
              'Running right now'
            )
          }
        />
        <Kpi
          icon={Wallet}
          label="Campaign spend"
          value={short(spent)}
          title={full(spent)}
          tint="bg-amber-50 text-amber-600"
          foot={budget ? `${pct(spent, budget)}% of ${short(budget)} budget` : 'No budget set'}
        >
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-amber-500" style={{ width: `${pct(spent, budget)}%` }} />
          </div>
        </Kpi>
        <Kpi
          icon={Target}
          label="Leads tracked"
          value={String(leads)}
          tint="bg-emerald-50 text-emerald-600"
          foot={
            leads && spent ? (
              <>
                <span className="font-medium text-slate-700">{short(Math.round(spent / leads))}</span> per lead ·{' '}
                {wonLeads} won
              </>
            ) : (
              `Across ${withLeads.length} sources`
            )
          }
        />
        <Kpi
          icon={TrendingUp}
          label="Return on spend"
          value={spent ? `${roiX.toFixed(1)}×` : '—'}
          tint="bg-indigo-50 text-indigo-600"
          foot={
            spent ? (
              <>
                <span className="font-medium text-slate-700">{short(attributedWon)}</span> won from campaigns
              </>
            ) : (
              'Add spend to campaigns to see ROI'
            )
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Campaign performance */}
        <Card className="lg:col-span-2">
          <SectionTitle
            title="Campaign performance"
            sub="Spend against budget, and the leads each campaign brought in"
            action={
              <Link
                href="/marketing/campaigns"
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
              >
                Manage <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          {campaigns.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-slate-500">
              No campaigns yet.{' '}
              <Link href="/marketing/campaigns" className="font-medium text-brand-600 hover:underline">
                Create one
              </Link>
            </div>
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_9rem_3.5rem_5.5rem] gap-4 border-b border-slate-100 px-5 py-2 text-[11px] font-medium uppercase tracking-wide text-slate-400 md:grid">
                <span>Campaign</span>
                <span>Spend</span>
                <span className="text-right">Leads</span>
                <span className="text-right">Cost / lead</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {campaigns.map((c) => {
                  const Ico = CHANNEL_ICON[c.channel] ?? Megaphone;
                  return (
                    <li
                      key={c.id}
                      className="grid grid-cols-1 gap-3 px-5 py-3.5 md:grid-cols-[minmax(0,1fr)_9rem_3.5rem_5.5rem] md:items-center md:gap-4"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                          <Ico className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="truncate text-sm font-medium text-slate-900" title={c.name}>
                              {c.name}
                            </p>
                            <span
                              className={cn(
                                'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ring-inset',
                                STATUS_STYLE[c.status],
                              )}
                            >
                              {c.status.toLowerCase()}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500" title={c.notes ?? undefined}>
                            {c.channel}
                            {c.source && c.source.name !== c.channel ? ` · ${c.source.name}` : ''}
                            {c.notes ? ` · ${c.notes}` : ''}
                          </p>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-baseline justify-between text-xs tabular-nums">
                          <span className="font-medium text-slate-800" title={full(c.spent)}>
                            {short(c.spent)}
                          </span>
                          <span className="text-slate-400">of {short(c.budget)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn('h-full rounded-full', pct(c.spent, c.budget) >= 90 ? 'bg-rose-500' : 'bg-brand-500')}
                            style={{ width: `${pct(c.spent, c.budget)}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-slate-900 tabular-nums md:text-right">
                        <span className="mr-1 text-xs font-normal text-slate-500 md:hidden">Leads</span>
                        {c.results ? c.results.leads : '—'}
                      </span>
                      <span className="text-sm text-slate-600 tabular-nums md:text-right">
                        <span className="mr-1 text-xs text-slate-500 md:hidden">Cost / lead</span>
                        {c.results?.costPerLead ? short(c.results.costPerLead) : '—'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </Card>

        {/* Insights */}
        <Card className="flex flex-col">
          <SectionTitle title="Insights" sub="What's working for this business" />
          {insights.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">Insights appear once leads come in.</p>
          ) : (
            <ul className="flex-1 divide-y divide-slate-100">
              {insights.map((i) => (
                <li key={i.label} className="flex items-center gap-3 px-5 py-4">
                  <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', i.tint)}>
                    <i.icon className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{i.label}</p>
                    <p className="truncate text-sm font-semibold text-slate-900">{i.value}</p>
                    <p className="truncate text-xs text-slate-500" title={i.hint}>
                      {i.hint}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Lead sources */}
      <Card>
        <SectionTitle title="Lead sources" sub="What brings business: volume, conversion and cost per source" />
        {sources.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-slate-500">
            No leads yet. Leads added in Sales are attributed to their source.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-2.5 text-left font-medium">Source</th>
                  <th className="px-3 py-2.5 text-left font-medium">Leads</th>
                  <th className="px-3 py-2.5 text-right font-medium">Won</th>
                  <th className="px-3 py-2.5 text-left font-medium">Conversion</th>
                  <th className="px-3 py-2.5 text-right font-medium">Won value</th>
                  <th className="px-3 py-2.5 text-right font-medium">Spend</th>
                  <th className="px-5 py-2.5 text-right font-medium">Cost / lead</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sources.map((s) => {
                  const Ico = CHANNEL_ICON[s.source.name] ?? Globe;
                  return (
                    <tr key={s.source.id ?? 'none'} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-500">
                            <Ico className="h-3.5 w-3.5" />
                          </span>
                          <span className="font-medium text-slate-800">{s.source.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 text-right font-semibold text-slate-900 tabular-nums">{s.leads}</span>
                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-brand-400" style={{ width: `${(s.leads / maxLeads) * 100}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right text-slate-700 tabular-nums">{s.won}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${s.conversionRate}%` }} />
                          </div>
                          <span className="w-9 text-xs text-slate-600 tabular-nums">{s.conversionRate}%</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-medium text-slate-900 tabular-nums" title={full(s.wonValue)}>
                        {s.wonValue ? short(s.wonValue) : '—'}
                      </td>
                      <td className="px-3 py-3 text-right text-slate-600 tabular-nums" title={s.spent ? full(s.spent) : undefined}>
                        {s.spent ? short(s.spent) : '—'}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-600 tabular-nums">
                        {s.costPerLead ? short(s.costPerLead) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
