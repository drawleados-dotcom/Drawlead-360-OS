'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, ExternalLink } from 'lucide-react';
import { PLATFORM_LABEL, Reports, compact, fmtShort, pctLabel, roasLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Card, Input, Select } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { Columns, HBars, LineChart, PageTitle, PlatformChip, useClientOptions } from '@/components/agency/shared';
import { cn } from '@/lib/cn';

type Section = 'campaigns' | 'clients' | 'social' | 'leads' | 'finance';
const SECTIONS: [Section, string][] = [['campaigns', 'Campaign performance'], ['clients', 'Clients'], ['social', 'Social engagement'], ['leads', 'Lead conversion'], ['finance', 'Revenue, expenses & ROI']];

function presetRange(p: string): [string, string] {
  const now = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (p === '30') return [iso(new Date(Date.now() - 30 * 86_400_000)), iso(now)];
  if (p === '90') return [iso(new Date(Date.now() - 90 * 86_400_000)), iso(now)];
  if (p === 'month') return [iso(new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1))), iso(now)];
  return [`${now.getFullYear()}-01-01`, iso(now)];
}

/** Exports a table as CSV (opens in Excel / Sheets). */
function downloadCsv(name: string, head: string[], rows: (string | number | null)[][]) {
  const esc = (v: string | number | null) => (v == null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const blob = new Blob([[head, ...rows].map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function AgencyReportsPage() {
  const clients = useClientOptions();
  const [preset, setPreset] = useState('year');
  const [[from, to], setRange] = useState(presetRange('year'));
  const [clientId, setClientId] = useState('');
  const [section, setSection] = useState<Section>('campaigns');
  const { data: r, loading, error, forbidden } = useApiData<Reports>(`/agency/reports?from=${from}&to=${to}${clientId ? `&clientId=${clientId}` : ''}`);

  return (
    <div className="space-y-5">
      <PageTitle title="Reports & Analytics" sub={r ? `${fmtShort(r.range.from)} → ${fmtShort(r.range.to)}` : undefined}>
        <Select value={preset} onChange={(e) => { setPreset(e.target.value); if (e.target.value !== 'custom') setRange(presetRange(e.target.value)); }} className="w-36">
          <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="month">This month</option><option value="year">This year</option><option value="custom">Custom</option>
        </Select>
        {preset === 'custom' && (
          <>
            <Input type="date" value={from} onChange={(e) => setRange([e.target.value, to])} className="w-40" aria-label="From" />
            <Input type="date" value={to} onChange={(e) => setRange([from, e.target.value])} className="w-40" aria-label="To" />
          </>
        )}
        <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-44">
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </PageTitle>

      <StateCard loading={loading && !r} error={error} forbidden={forbidden}>
        {r && (
          <>
            <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
              <Mini label="Impressions" value={compact(r.performance.impressions)} />
              <Mini label="Clicks · CTR" value={`${compact(r.performance.clicks)} · ${pctLabel(r.performance.ctr)}`} />
              <Mini label="Leads" value={compact(r.performance.leads)} />
              <Mini label="Conversions" value={compact(r.performance.conversions)} />
              <Mini label="Attributed value" value={inrShort(r.performance.revenue)} />
              <Mini label="Media ROAS" value={r.roi ? roasLabel(r.roi.roas) : '—'} good={(r.roi?.roas ?? 0) >= 1} />
            </div>

            <nav className="flex gap-1 overflow-x-auto border-b border-slate-200">
              {SECTIONS.filter(([k]) => (k !== 'leads' || r.leads) && (k !== 'finance' || r.finance)).map(([k, label]) => (
                <button key={k} onClick={() => setSection(k)} className={cn('-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium', section === k ? 'border-pink-600 text-pink-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>{label}</button>
              ))}
            </nav>

            {section === 'campaigns' && (
              <div className="space-y-6">
                <div className="grid gap-6 xl:grid-cols-3">
                  <div className="xl:col-span-2">
                    <SectionTitle>Monthly trend</SectionTitle>
                    <Card className="p-5"><LineChart rows={r.trend} series={[{ key: 'clicks', label: 'Clicks', color: '#db2777' }, { key: 'conversions', label: 'Conversions', color: '#7c3aed' }]} /></Card>
                  </div>
                  <div>
                    <SectionTitle>Clicks by channel</SectionTitle>
                    <Card className="p-4"><HBars data={r.channels.map((c) => [c.channel, c.clicks])} format={compact} color="bg-pink-500" /></Card>
                  </div>
                </div>
                <div>
                  <SectionTitle action={<CsvButton onClick={() => downloadCsv('campaign-performance', ['Code', 'Campaign', 'Client', 'Status', 'Impressions', 'Clicks', 'CTR %', 'Leads', 'Conversions', 'Value', 'Spend', 'ROAS', 'ROI %'], r.campaigns.map((c) => [c.code, c.name, c.clientName, c.status, c.totals.impressions, c.totals.clicks, c.kpis.ctr, c.totals.leads, c.totals.conversions, c.totals.revenue, c.spent, c.kpis.roas, c.kpis.roi]))} />}>Campaign performance</SectionTitle>
                  <Table head={['Campaign', 'Status', 'Impressions', 'Clicks', 'CTR', 'Leads', 'Conv.', 'Value', 'Spend', 'CPL', 'ROAS', 'ROI']}>
                    {r.campaigns.map((c) => (
                      <tr key={c.id}>
                        <Td><Link href={`/agency/campaigns/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600">{c.name}</Link><div className="text-xs text-slate-500">{c.code} · {c.clientName}</div></Td>
                        <Td><StatusBadge status={c.status} /></Td>
                        <Td className="tabular-nums">{compact(c.totals.impressions)}</Td>
                        <Td className="tabular-nums">{compact(c.totals.clicks)}</Td>
                        <Td className="tabular-nums">{pctLabel(c.kpis.ctr)}</Td>
                        <Td className="tabular-nums">{compact(c.totals.leads)}</Td>
                        <Td className="tabular-nums">{compact(c.totals.conversions)}</Td>
                        <Td className="tabular-nums">{inrShort(c.totals.revenue)}</Td>
                        <Td className="tabular-nums">{inrShort(c.spent)}</Td>
                        <Td className="tabular-nums">{inrShort(c.kpis.cpl)}</Td>
                        <Td className={cn('font-semibold tabular-nums', (c.kpis.roas ?? 0) >= 1 ? 'text-emerald-700' : 'text-slate-600')}>{roasLabel(c.kpis.roas)}</Td>
                        <Td className={cn('tabular-nums', (c.kpis.roi ?? 0) < 0 && 'text-red-600')}>{pctLabel(c.kpis.roi, 0)}</Td>
                      </tr>
                    ))}
                  </Table>
                </div>
              </div>
            )}

            {section === 'clients' && (
              <div>
                <SectionTitle action={<CsvButton onClick={() => downloadCsv('client-performance', ['Code', 'Client', 'Campaigns', 'Impressions', 'Clicks', 'Conversions', 'Value', 'Spend', 'Billed', 'Paid', 'ROAS'], r.clients.map((c) => [c.code, c.name, c.campaigns, c.totals.impressions, c.totals.clicks, c.totals.conversions, c.totals.revenue, c.spent, c.billed, c.paid, c.roas]))} />}>Client performance</SectionTitle>
                <Table head={['Client', 'Campaigns', 'Impressions', 'Clicks', 'Conversions', 'Value', 'Spend', 'ROAS', 'Billed', 'Paid']}>
                  {r.clients.map((c) => (
                    <tr key={c.id}>
                      <Td><Link href={`/agency/clients/${c.id}`} className="font-medium text-slate-800 hover:text-brand-600">{c.name}</Link><div className="text-xs text-slate-500">{c.code}{c.retainerFee ? ` · ${inrShort(c.retainerFee)}/mo` : ''}</div></Td>
                      <Td className="tabular-nums">{c.campaigns}</Td>
                      <Td className="tabular-nums">{compact(c.totals.impressions)}</Td>
                      <Td className="tabular-nums">{compact(c.totals.clicks)}</Td>
                      <Td className="tabular-nums">{compact(c.totals.conversions)}</Td>
                      <Td className="tabular-nums">{inrShort(c.totals.revenue)}</Td>
                      <Td className="tabular-nums">{inrShort(c.spent)}</Td>
                      <Td className="font-semibold tabular-nums">{roasLabel(c.roas)}</Td>
                      <Td className="tabular-nums">{inrShort(c.billed)}</Td>
                      <Td className="tabular-nums">{inrShort(c.paid)}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}

            {section === 'social' && (
              <div className="space-y-6">
                <div>
                  <SectionTitle>By platform · {r.social.posts} posts published</SectionTitle>
                  <Table head={['Platform', 'Posts', 'Reach', 'Impressions', 'Engagements', 'Engagement rate', 'Link clicks']}>
                    {r.social.platforms.map((p) => (
                      <tr key={p.platform}>
                        <Td><PlatformChip platform={p.platform} /></Td>
                        <Td className="tabular-nums">{p.posts}</Td>
                        <Td className="tabular-nums">{compact(p.reach)}</Td>
                        <Td className="tabular-nums">{compact(p.impressions)}</Td>
                        <Td className="tabular-nums">{compact(p.engagements)}</Td>
                        <Td className="font-semibold tabular-nums">{pctLabel(p.rate)}</Td>
                        <Td className="tabular-nums">{compact(p.clicks)}</Td>
                      </tr>
                    ))}
                  </Table>
                </div>
                <div>
                  <SectionTitle>Top posts</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {r.social.topPosts.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No published posts in this period.</p>}
                    {r.social.topPosts.map((p, i) => (
                      <div key={p.id} className="flex items-center gap-4 p-3 text-sm">
                        <span className="w-5 text-center font-bold text-slate-300">{i + 1}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium text-slate-800">{p.title || p.caption}</div>
                          <div className="text-xs text-slate-500">{p.clientName} · {PLATFORM_LABEL[p.platform]} {p.postType} · {fmtShort(p.publishedAt)}</div>
                        </div>
                        <div className="text-right"><div className="font-semibold tabular-nums text-slate-800">{compact(p.engagement.total)}</div><div className="text-xs text-slate-500">{pctLabel(p.engagement.rate)} of {compact(p.reach)}</div></div>
                        {p.postUrl && <a href={p.postUrl} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-slate-600" aria-label="Open post"><ExternalLink className="h-4 w-4" /></a>}
                      </div>
                    ))}
                  </Card>
                </div>
              </div>
            )}

            {section === 'leads' && r.leads && (
              <div className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-4">
                  <Mini label="New leads" value={String(r.leads.total)} />
                  <Mini label="Won" value={String(r.leads.won)} good />
                  <Mini label="Won value" value={inrShort(r.leads.wonValue)} />
                  <Mini label="Conversion rate" value={pctLabel(r.leads.conversionRate, 0)} />
                </div>
                <div className="grid gap-6 xl:grid-cols-3">
                  <div>
                    <SectionTitle>Funnel</SectionTitle>
                    <Card className="p-4"><HBars data={r.leads.byStage.map(([s, n]) => [s.charAt(0) + s.slice(1).toLowerCase(), n])} color="bg-violet-500" /></Card>
                  </div>
                  <div className="xl:col-span-2 space-y-6">
                    <ConvTable title="By source" rows={r.leads.bySource} />
                    <ConvTable title="By sales rep" rows={r.leads.byOwner} />
                  </div>
                </div>
              </div>
            )}

            {section === 'finance' && r.finance && (
              <div className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-4">
                  <Mini label="Revenue received" value={inrShort(r.finance.revenue)} />
                  <Mini label="Expenses" value={inrShort(r.finance.expenses)} />
                  <Mini label="Net" value={inrShort(r.finance.net)} good={r.finance.net >= 0} />
                  <Mini label="Margin" value={pctLabel(r.finance.margin, 0)} />
                </div>
                <div className="grid gap-6 xl:grid-cols-3">
                  <div className="xl:col-span-2">
                    <SectionTitle action={<CsvButton onClick={() => downloadCsv('revenue-expenses', ['Month', 'Revenue', 'Campaign spend', 'Agency costs', 'Net'], r.finance!.monthly.map((m) => [m.label, m.revenue, m.media, m.overheads, m.net]))} />}>Revenue vs expenses</SectionTitle>
                    <Card className="p-5"><Columns rows={r.finance.monthly} series={[{ key: 'revenue', label: 'Revenue', color: 'bg-emerald-500' }, { key: 'media', label: 'Campaign spend', color: 'bg-pink-400' }, { key: 'overheads', label: 'Agency costs', color: 'bg-slate-400' }]} /></Card>
                  </div>
                  <div>
                    <SectionTitle>Expenses by category</SectionTitle>
                    <Card className="p-4"><HBars data={r.finance.byCategory} format={(n) => inrShort(n)} color="bg-amber-500" /></Card>
                  </div>
                </div>
                {r.roi && (
                  <Card className="grid gap-4 p-5 sm:grid-cols-4">
                    <div className="sm:col-span-4 text-sm font-semibold text-slate-700">Marketing ROI (media)</div>
                    <Mini label="Media & production spend" value={inrShort(r.roi.mediaSpend)} />
                    <Mini label="Attributed conversion value" value={inrShort(r.roi.attributedRevenue)} />
                    <Mini label="ROAS" value={roasLabel(r.roi.roas)} good={(r.roi.roas ?? 0) >= 1} />
                    <Mini label="ROI" value={pctLabel(r.roi.roi, 0)} good={(r.roi.roi ?? 0) >= 0} />
                  </Card>
                )}
              </div>
            )}
          </>
        )}
      </StateCard>
    </div>
  );
}

function Mini({ label, value, good }: { label: string; value: string; good?: boolean }) {
  return (
    <Card data-kpi className="p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={cn('mt-1 text-lg font-bold tabular-nums', good ? 'text-emerald-700' : 'text-slate-900')}>{value}</div>
    </Card>
  );
}

function CsvButton({ onClick }: { onClick: () => void }) {
  return <button onClick={onClick} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600"><Download className="h-3.5 w-3.5" /> CSV</button>;
}

function ConvTable({ title, rows }: { title: string; rows: { name: string; total: number; won: number; value: number; rate: number | null }[] }) {
  return (
    <div>
      <SectionTitle>{title}</SectionTitle>
      <Table head={['', 'Leads', 'Won', 'Won value', 'Conversion']}>
        {rows.map((x) => (
          <tr key={x.name}>
            <Td className="font-medium text-slate-800">{x.name}</Td>
            <Td className="tabular-nums">{x.total}</Td>
            <Td className="tabular-nums">{x.won}</Td>
            <Td className="tabular-nums">{inrShort(x.value)}</Td>
            <Td className="font-semibold tabular-nums">{pctLabel(x.rate, 0)}</Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
