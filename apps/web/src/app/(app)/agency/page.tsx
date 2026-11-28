'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BadgeIndianRupee,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Megaphone,
  MousePointerClick,
  Plus,
  Receipt,
  Target,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import { PRODUCTS } from '@/lib/products';
import { ACTIVITY_LABEL, Dashboard, OBJECTIVE_LABEL, ago, compact, fmtDateTime, fmtShort, pctLabel, roasLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, StatusBadge, useApiData } from '@/components/kit';
import { Columns, PlatformChip, SpendBar } from '@/components/agency/shared';
import { CampaignModal, ClientModal, TaskModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

const KIND_TINT = { campaign: 'bg-pink-100 text-pink-700', task: 'bg-sky-100 text-sky-700', creative: 'bg-violet-100 text-violet-700' } as const;

export default function AgencyDashboardPage() {
  const router = useRouter();
  const { activeBusiness, hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Dashboard>('/agency/dashboard');
  const [modal, setModal] = useState<'client' | 'campaign' | 'task' | null>(null);
  const approvals = (data?.approvals.creatives ?? 0) + (data?.approvals.posts ?? 0);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-pink-600 via-fuchsia-600 to-violet-700 p-5 text-white">
        <Megaphone className="absolute -right-6 -top-6 h-36 w-36 text-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-pink-100">{PRODUCTS.advertising.name} · Active</div>
            <h1 className="text-xl font-bold">{activeBusiness?.name}</h1>
            <p className="text-sm text-pink-50">
              {data?.me ? `Hi ${data.me.name.split(' ')[0]}, ${data.seeAll ? 'here’s the agency today' : 'here’s your work'}. ` : ''}
              {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('agency.client.manage') && (
              <button onClick={() => setModal('client')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <Plus className="h-4 w-4" /> Add client
              </button>
            )}
            {hasPermission('sales.lead.create') && (
              <Link href="/agency/leads" className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <UserPlus className="h-4 w-4" /> New lead
              </Link>
            )}
            {hasPermission('operations.task.manage') && (
              <button onClick={() => setModal('task')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30">
                <ClipboardCheck className="h-4 w-4" /> New task
              </button>
            )}
            {hasPermission('agency.campaign.manage') && (
              <button onClick={() => setModal('campaign')} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-pink-700 hover:bg-pink-50">
                <Target className="h-4 w-4" /> New campaign
              </button>
            )}
          </div>
        </div>
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Users} label={data.seeAll ? 'Total clients' : 'My clients'} value={data.clients.total} hint={`${data.clients.active} active · ${data.clients.prospects} prospects`} tint="bg-pink-50 text-pink-600" href="/agency/clients" />
              <Stat icon={Target} label="Active campaigns" value={data.campaigns.active} hint={`${data.campaigns.planning} planning · ${data.campaigns.paused} paused`} tint="bg-fuchsia-50 text-fuchsia-600" href="/agency/campaigns?status=ACTIVE" />
              <Stat icon={CheckCircle2} label="Completed campaigns" value={data.campaigns.completed} tint="bg-emerald-50 text-emerald-600" href="/agency/campaigns?status=COMPLETED" />
              <Stat
                icon={ClipboardCheck}
                label="Waiting for approval"
                value={approvals}
                hint={`${data.approvals.creatives} creatives · ${data.approvals.posts} posts`}
                tint={approvals ? 'bg-violet-50 text-violet-600' : 'bg-slate-100 text-slate-500'}
                href="/agency/creative?status=IN_REVIEW"
              />
              <Stat icon={MousePointerClick} label="Live campaign clicks" value={compact(data.performance.clicks)} hint={`${compact(data.performance.impressions)} impressions · CTR ${pctLabel(data.performance.ctr)}`} tint="bg-sky-50 text-sky-600" href="/agency/reports" />
              <Stat icon={TrendingUp} label="Live campaign ROAS" value={roasLabel(data.performance.roas)} hint={`${compact(data.performance.conversions)} conversions · ${inrShort(data.performance.revenue)} value`} tint="bg-emerald-50 text-emerald-600" href="/agency/reports" />
              {data.finance ? (
                <>
                  <Stat icon={BadgeIndianRupee} label="Revenue this month" value={inrShort(data.finance.revenueThisMonth)} hint="Payments received" tint="bg-emerald-50 text-emerald-600" href="/agency/budget" />
                  <Stat icon={Receipt} label="Expenses this month" value={inrShort(data.finance.expensesThisMonth)} hint="Media, production & overheads" tint="bg-amber-50 text-amber-600" href="/agency/budget" />
                </>
              ) : (
                data.leads && (
                  <Stat icon={UserPlus} label="Open leads" value={data.leads.open} hint={`${inrShort(data.leads.pipeline)} pipeline · ${pctLabel(data.leads.conversionRate, 0)} win rate`} tint="bg-sky-50 text-sky-600" href="/agency/leads" />
                )
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                {data.finance && (
                  <div>
                    <SectionTitle action={hasPermission('agency.report.read') && <Link href="/agency/reports" className="text-xs font-medium text-brand-600">Full reports →</Link>}>
                      Revenue vs expenses · last 6 months
                    </SectionTitle>
                    <Card className="p-5">
                      <Columns rows={data.finance.monthly} series={[{ key: 'revenue', label: 'Revenue received', color: 'bg-emerald-500' }, { key: 'expenses', label: 'Expenses', color: 'bg-pink-400' }]} />
                    </Card>
                  </div>
                )}

                <div>
                  <SectionTitle action={<Link href="/agency/campaigns" className="text-xs font-medium text-brand-600">All campaigns →</Link>}>Campaign performance</SectionTitle>
                  <Card className="overflow-x-auto">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                          <th className="px-4 py-3 font-medium">Campaign</th>
                          <th className="px-4 py-3 font-medium">Progress</th>
                          <th className="px-4 py-3 text-right font-medium">Clicks</th>
                          <th className="px-4 py-3 text-right font-medium">CTR</th>
                          <th className="px-4 py-3 text-right font-medium">ROAS</th>
                          {data.finance && <th className="px-4 py-3 font-medium">Budget used</th>}
                        </tr>
                      </thead>
                      <tbody>
                        {data.activeCampaigns.length === 0 && (
                          <tr><td colSpan={6} className="p-8 text-center text-slate-400">No live campaigns.</td></tr>
                        )}
                        {data.activeCampaigns.map((c) => (
                          <tr key={c.id} className="cursor-pointer border-b border-slate-50 last:border-0 hover:bg-slate-50" onClick={() => router.push(`/agency/campaigns/${c.id}`)}>
                            <td className="px-4 py-3">
                              <div className="font-medium text-slate-800">{c.name}</div>
                              <div className="text-xs text-slate-500">{c.clientName} · {OBJECTIVE_LABEL[c.objective]}{c.endDate ? ` · ends ${fmtShort(c.endDate)}` : ''}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-pink-500" style={{ width: `${c.progress}%` }} /></div>
                                <span className="text-xs text-slate-500">{c.progress}%</span>
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">{compact(c.totals.clicks)}</td>
                            <td className="px-4 py-3 text-right tabular-nums">{pctLabel(c.kpis.ctr)}</td>
                            <td className={cn('px-4 py-3 text-right font-semibold tabular-nums', (c.kpis.roas ?? 0) >= 1 ? 'text-emerald-700' : 'text-slate-600')}>{roasLabel(c.kpis.roas)}</td>
                            {data.finance && <td className="px-4 py-3"><SpendBar pct={c.usedPct} /></td>}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                </div>

                <div>
                  <SectionTitle action={<Link href="/agency/social" className="text-xs font-medium text-brand-600">Content calendar →</Link>}>Going out in the next 7 days</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {data.upcomingPosts.length === 0 && <p className="p-8 text-center text-sm text-slate-400">Nothing scheduled this week.</p>}
                    {data.upcomingPosts.map((p) => (
                      <Link key={p.id} href={`/agency/social?post=${p.id}`} className="flex items-center gap-4 p-3 hover:bg-slate-50">
                        <div className="w-32 shrink-0 text-sm font-semibold text-slate-700">{fmtDateTime(p.scheduledAt)}</div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-800">{p.title || p.caption}</div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500"><PlatformChip platform={p.account.platform} handle={p.account.handle} /> {p.postType}</div>
                        </div>
                        <StatusBadge status={p.status} />
                      </Link>
                    ))}
                  </Card>
                </div>
              </div>

              <div className="space-y-6">
                <div>
                  <SectionTitle>Upcoming deadlines</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {data.deadlines.length === 0 && <p className="p-6 text-center text-sm text-slate-400">Nothing due in the next two weeks.</p>}
                    {data.deadlines.map((d) => (
                      <Link key={`${d.kind}-${d.id}`} href={d.link} className="flex items-start gap-3 p-3 text-sm hover:bg-slate-50">
                        <span className={cn('mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase', KIND_TINT[d.kind])}>{d.kind}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-slate-800">{d.title}</div>
                          <div className="truncate text-xs text-slate-500">{d.sub}</div>
                        </div>
                        <span className={cn('shrink-0 text-xs font-semibold', d.overdue ? 'text-red-600' : 'text-slate-500')}>
                          {d.overdue && <AlertTriangle className="mr-0.5 inline h-3 w-3" />}
                          {fmtShort(d.date)}
                        </span>
                      </Link>
                    ))}
                  </Card>
                </div>

                {data.leads && data.finance && (
                  <Card className="p-4">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-semibold text-slate-700">New business</div>
                      <Link href="/agency/leads" className="text-xs font-medium text-brand-600">Leads →</Link>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div><div className="text-lg font-bold text-slate-900">{data.leads.open}</div><div className="text-[11px] text-slate-500">Open</div></div>
                      <div><div className="text-lg font-bold text-slate-900">{inrShort(data.leads.pipeline)}</div><div className="text-[11px] text-slate-500">Pipeline</div></div>
                      <div><div className="text-lg font-bold text-emerald-700">{pctLabel(data.leads.conversionRate, 0)}</div><div className="text-[11px] text-slate-500">Win rate</div></div>
                    </div>
                  </Card>
                )}

                <div>
                  <SectionTitle>Team activity</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {data.activity.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No recent activity.</p>}
                    {data.activity.map((a) => {
                      const m = a.metadata ?? {};
                      const detail = (m.title ?? m.name ?? m.code ?? m.number) as string | undefined;
                      return (
                        <div key={a.id} className="p-3 text-sm">
                          <span className="font-medium text-slate-800">{a.actor}</span>{' '}
                          <span className="text-slate-500">{ACTIVITY_LABEL[a.action] ?? a.action.replace(/^agency\./, '').replace(/[._]/g, ' ')}</span>
                          {detail && <span className="text-slate-700"> · {detail}</span>}
                          <div className="text-xs text-slate-400"><CalendarClock className="mr-1 inline h-3 w-3" />{ago(a.createdAt)}</div>
                        </div>
                      );
                    })}
                  </Card>
                </div>
              </div>
            </div>
          </>
        )}
      </StateCard>

      {modal === 'client' && <ClientModal client={null} onClose={() => setModal(null)} onSaved={(id) => router.push(`/agency/clients/${id}`)} />}
      {modal === 'campaign' && <CampaignModal campaign={null} onClose={() => setModal(null)} onSaved={(id) => router.push(`/agency/campaigns/${id}`)} />}
      {modal === 'task' && <TaskModal task={null} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
    </div>
  );
}
