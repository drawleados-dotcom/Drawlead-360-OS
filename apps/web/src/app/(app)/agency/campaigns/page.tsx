'use client';

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { CampaignRow, CampaignStatus, OBJECTIVES, OBJECTIVE_LABEL, compact, fmtShort, pctLabel, roasLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { Avatar, PageTitle, Pills, SpendBar, useClientOptions } from '@/components/agency/shared';
import { CampaignModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

function CampaignsView() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const clients = useClientOptions();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'ALL' | CampaignStatus>((params.get('status') as CampaignStatus) ?? 'ALL');
  const [clientId, setClientId] = useState(params.get('clientId') ?? '');
  const [objective, setObjective] = useState('');
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [adding, setAdding] = useState(false);
  const path = `/agency/campaigns?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(clientId ? { clientId } : {}), ...(objective ? { objective } : {}) })}`;
  const { data, loading, error, forbidden } = useApiData<CampaignRow[]>(path);
  const rows = useMemo(() => (data ?? []).filter((c) => status === 'ALL' || c.status === status), [data, status]);
  const count = (s: CampaignStatus) => (data ?? []).filter((c) => c.status === s).length;
  const money = hasPermission('agency.budget.read');

  return (
    <div className="space-y-5">
      <PageTitle title="Campaigns" sub="Objectives, budgets, teams and live performance">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button onClick={() => setView('table')} className={cn('rounded-md p-1.5', view === 'table' ? 'bg-slate-100 text-slate-800' : 'text-slate-400')} aria-label="Table view"><List className="h-4 w-4" /></button>
          <button onClick={() => setView('cards')} className={cn('rounded-md p-1.5', view === 'cards' ? 'bg-slate-100 text-slate-800' : 'text-slate-400')} aria-label="Card view"><LayoutGrid className="h-4 w-4" /></button>
        </div>
        {hasPermission('agency.campaign.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New campaign</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search campaigns…" className="pl-9" />
        </div>
        <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="w-full sm:w-48">
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={objective} onChange={(e) => setObjective(e.target.value)} className="w-full sm:w-40">
          <option value="">All objectives</option>
          {OBJECTIVES.map((o) => <option key={o} value={o}>{OBJECTIVE_LABEL[o]}</option>)}
        </Select>
        <Pills
          value={status}
          onChange={setStatus}
          options={[
            { value: 'ALL', label: 'All', count: data?.length },
            { value: 'ACTIVE', label: 'Active', count: count('ACTIVE') },
            { value: 'PLANNING', label: 'Planning', count: count('PLANNING') },
            { value: 'PAUSED', label: 'Paused', count: count('PAUSED') },
            { value: 'COMPLETED', label: 'Completed', count: count('COMPLETED') },
          ]}
        />
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No campaigns match these filters.">
        {view === 'table' ? (
          <Table head={['Campaign', 'Status', 'Dates', 'Team', 'Progress', 'Clicks · CTR', 'Conv.', 'ROAS', ...(money ? ['Budget used'] : [])]}>
            {rows.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/agency/campaigns/${c.id}`)}>
                <Td>
                  <div className="font-medium text-slate-800">{c.name}</div>
                  <div className="text-xs text-slate-500">{c.code} · {c.client.name} · {OBJECTIVE_LABEL[c.objective]}</div>
                </Td>
                <Td><StatusBadge status={c.status} /></Td>
                <Td className="whitespace-nowrap text-xs">
                  {fmtShort(c.startDate)} → {fmtShort(c.endDate)}
                  {c.daysLeft != null && c.status === 'ACTIVE' && <div className={cn('mt-0.5', c.daysLeft < 0 ? 'text-red-600' : c.daysLeft <= 3 ? 'text-amber-600' : 'text-slate-400')}>{c.daysLeft < 0 ? `${-c.daysLeft}d overdue` : `${c.daysLeft}d left`}</div>}
                </Td>
                <Td>
                  <div className="flex -space-x-1.5">{[...(c.manager ? [c.manager] : []), ...c.team.filter((t) => t.id !== c.manager?.id)].slice(0, 5).map((m) => <span key={m.id} title={m.name} className="ring-2 ring-white rounded-full"><Avatar name={m.name} color={m.color} /></span>)}</div>
                </Td>
                <Td>
                  <div className="flex items-center gap-2"><div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-pink-500" style={{ width: `${c.progress}%` }} /></div><span className="text-xs text-slate-500">{c.progress}%</span></div>
                </Td>
                <Td className="tabular-nums">{compact(c.totals.clicks)} · {pctLabel(c.kpis.ctr)}</Td>
                <Td className="tabular-nums">{compact(c.totals.conversions || c.totals.leads)}</Td>
                <Td className={cn('font-semibold tabular-nums', (c.kpis.roas ?? 0) >= 1 ? 'text-emerald-700' : 'text-slate-600')}>{money ? roasLabel(c.kpis.roas) : '—'}</Td>
                {money && <Td><SpendBar pct={c.budgetUsedPct} /><div className="mt-0.5 text-[11px] text-slate-400">{inrShort(c.spent)} of {inrShort(c.budget)}</div></Td>}
              </tr>
            ))}
          </Table>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rows.map((c) => (
              <Card key={c.id} className="cursor-pointer p-4 transition-shadow hover:shadow-md" onClick={() => router.push(`/agency/campaigns/${c.id}`)}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-800">{c.name}</div>
                    <div className="truncate text-xs text-slate-500">{c.client.name} · {OBJECTIVE_LABEL[c.objective]}</div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1">{c.channels.map((ch) => <span key={ch} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{ch}</span>)}</div>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div><div className="text-base font-bold text-slate-900">{compact(c.totals.impressions)}</div><div className="text-[10px] text-slate-500">Impressions</div></div>
                  <div><div className="text-base font-bold text-slate-900">{pctLabel(c.kpis.ctr)}</div><div className="text-[10px] text-slate-500">CTR</div></div>
                  <div><div className="text-base font-bold text-slate-900">{money ? roasLabel(c.kpis.roas) : compact(c.totals.conversions)}</div><div className="text-[10px] text-slate-500">{money ? 'ROAS' : 'Conversions'}</div></div>
                </div>
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500"><span>Progress</span><span>{c.progress}%</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-pink-500" style={{ width: `${c.progress}%` }} /></div>
                  {money && <div className="flex items-center justify-between text-xs text-slate-500"><span>{inrShort(c.spent)} / {inrShort(c.budget)}</span><SpendBar pct={c.budgetUsedPct} /></div>}
                </div>
              </Card>
            ))}
          </div>
        )}
      </StateCard>

      {adding && <CampaignModal campaign={null} defaultClientId={clientId || undefined} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/agency/campaigns/${id}`)} />}
    </div>
  );
}

export default function AgencyCampaignsPage() {
  return (
    <Suspense fallback={null}>
      <CampaignsView />
    </Suspense>
  );
}
