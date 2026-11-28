'use client';

import { useMemo, useState } from 'react';
import { AlarmClock, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Lead, LeadSource, LeadStage } from '@/lib/types';
import { fmtDateTime, localDateTime, pctLabel } from '@/lib/agency-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { Stat, StateCard, useApiData } from '@/components/kit';
import { PageTitle, usePeople } from '@/components/agency/shared';
import { LeadFormModal } from '../../sales/leads/lead-form-modal';
import { LeadDetailModal } from '../../sales/leads/lead-detail-modal';
import { cn } from '@/lib/cn';
import { CheckCircle2, Target, TrendingUp, UserPlus } from 'lucide-react';

type AgencyLead = Lead & { followUpAt: string | null };
const STAGES: { stage: LeadStage; label: string; tint: string }[] = [
  { stage: 'NEW', label: 'New', tint: 'bg-slate-400' },
  { stage: 'CONTACTED', label: 'Contacted', tint: 'bg-sky-500' },
  { stage: 'QUALIFIED', label: 'Qualified', tint: 'bg-violet-500' },
  { stage: 'PROPOSAL', label: 'Proposal sent', tint: 'bg-amber-500' },
  { stage: 'WON', label: 'Won', tint: 'bg-emerald-500' },
  { stage: 'LOST', label: 'Lost', tint: 'bg-slate-300' },
];

export default function AgencyLeadsPage() {
  const { activeBusiness, hasPermission, user } = useSession();
  const people = usePeople();
  const [q, setQ] = useState('');
  const [owner, setOwner] = useState('');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, loading, error, forbidden, reload } = useApiData<AgencyLead[]>(`/sales/leads?${new URLSearchParams({ ...(q.trim() ? { q: q.trim() } : {}), ...(owner ? { ownerUserId: owner } : {}) })}`);
  const { data: sources } = useApiData<LeadSource[]>('/sales/sources');
  const members = people.map((p) => ({ userId: p.id, name: `${p.firstName} ${p.lastName}` }));
  const leads = data ?? [];
  const open = leads.filter((l) => l.stage !== 'WON' && l.stage !== 'LOST');
  const won = leads.filter((l) => l.stage === 'WON');
  const closed = won.length + leads.filter((l) => l.stage === 'LOST').length;
  const now = Date.now();
  const followUps = useMemo(
    () => open.filter((l) => l.followUpAt).sort((a, b) => new Date(a.followUpAt!).getTime() - new Date(b.followUpAt!).getTime()),
    [open],
  );
  const canUpdate = hasPermission('sales.lead.update');

  async function setFollowUp(id: string, value: string) {
    await api(`/sales/leads/${id}`, { method: 'PATCH', body: { followUpAt: value ? new Date(value).toISOString() : null } });
    void reload();
  }
  async function moveStage(id: string, stage: LeadStage) {
    await api(`/sales/leads/${id}/stage`, { method: 'PATCH', body: { stage } });
    void reload();
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Leads" sub="New-business pipeline, follow-ups and conversions">
        <Button variant="secondary" onClick={() => setOwner(owner === user?.id ? '' : (user?.id ?? ''))}>{owner === user?.id ? 'All leads' : 'My leads'}</Button>
        {hasPermission('sales.lead.create') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New lead</Button>}
      </PageTitle>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={UserPlus} label="Open leads" value={open.length} tint="bg-sky-50 text-sky-600" />
        <Stat icon={Target} label="Pipeline value" value={inrShort(open.reduce((n, l) => n + (l.value ?? 0), 0))} tint="bg-violet-50 text-violet-600" />
        <Stat icon={CheckCircle2} label="Won" value={won.length} hint={inrShort(won.reduce((n, l) => n + (l.value ?? 0), 0))} tint="bg-emerald-50 text-emerald-600" />
        <Stat icon={TrendingUp} label="Conversion rate" value={pctLabel(closed ? (won.length / closed) * 100 : null, 0)} hint="Won ÷ closed" tint="bg-pink-50 text-pink-600" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, company, phone…" className="pl-9" />
        </div>
        <Select value={owner} onChange={(e) => setOwner(e.target.value)} className="w-full sm:w-52">
          <option value="">All sales reps</option>
          {members.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
        </Select>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
          {/* One column per stage, each at least 210px; scrolls sideways instead of overlapping. */}
          <div className="grid auto-cols-[minmax(210px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
            {STAGES.map((s) => {
              const list = leads.filter((l) => l.stage === s.stage);
              return (
                <div key={s.stage} className="min-w-0 rounded-xl bg-slate-100/70 p-2.5">
                  <div className="mb-2 flex items-center justify-between px-1 text-xs font-semibold text-slate-600">
                    <span className="flex items-center gap-1.5"><span className={cn('h-2 w-2 rounded-full', s.tint)} />{s.label} <span className="text-slate-400">{list.length}</span></span>
                    <span className="text-slate-400">{inrShort(list.reduce((n, l) => n + (l.value ?? 0), 0))}</span>
                  </div>
                  <div className="space-y-2">
                    {list.map((l) => {
                      const due = l.followUpAt && new Date(l.followUpAt).getTime() < now;
                      return (
                        <div key={l.id} onClick={() => setOpenId(l.id)} className="cursor-pointer rounded-lg bg-white p-2.5 text-sm shadow-sm ring-1 ring-slate-200 hover:ring-slate-300">
                          <div className="truncate font-medium text-slate-800">{l.company || l.name}</div>
                          <div className="truncate text-xs text-slate-500">{l.company ? l.name : l.phone}{l.source ? ` · ${l.source.name}` : ''}</div>
                          <div className="mt-1.5 flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">{inrShort(l.value)}</span>
                            {l.followUpAt && <span className={cn('inline-flex items-center gap-1', due ? 'font-semibold text-red-600' : 'text-amber-700')}><AlarmClock className="h-3 w-3" />{new Date(l.followUpAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>}
                          </div>
                          {canUpdate && s.stage !== 'WON' && s.stage !== 'LOST' && (
                            <select
                              value=""
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => e.target.value && void moveStage(l.id, e.target.value as LeadStage)}
                              className="mt-2 w-full rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[11px] text-slate-500"
                              aria-label="Move to stage"
                            >
                              <option value="">Move to…</option>
                              {STAGES.filter((x) => x.stage !== s.stage).map((x) => <option key={x.stage} value={x.stage}>{x.label}</option>)}
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </StateCard>

        <Card className="h-fit p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700"><AlarmClock className="h-4 w-4 text-amber-600" /> Follow-ups</div>
          {followUps.length === 0 && <p className="text-xs text-slate-400">No follow-ups planned. Set one on any open lead below.</p>}
          <div className="space-y-2.5">
            {followUps.map((l) => (
              <div key={l.id} className="text-sm">
                <button onClick={() => setOpenId(l.id)} className="block truncate text-left font-medium text-slate-800 hover:text-brand-600">{l.company || l.name}</button>
                <div className={cn('text-xs', new Date(l.followUpAt!).getTime() < now ? 'font-semibold text-red-600' : 'text-slate-500')}>{fmtDateTime(l.followUpAt)} · {l.owner ? `${l.owner.firstName}` : 'Unassigned'}</div>
              </div>
            ))}
          </div>
          {canUpdate && open.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="mb-1.5 text-xs font-medium text-slate-500">Plan a follow-up</div>
              <FollowUpPicker leads={open} onSet={setFollowUp} />
            </div>
          )}
          <p className="mt-3 text-[11px] text-slate-400">The lead owner gets a reminder when a follow-up is due.</p>
        </Card>
      </div>

      {adding && sources && <LeadFormModal sources={sources} members={members} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void reload(); }} />}
      {openId && sources && <LeadDetailModal leadId={openId} sources={sources} members={members} currency={activeBusiness?.currency ?? 'INR'} onClose={() => setOpenId(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function FollowUpPicker({ leads, onSet }: { leads: AgencyLead[]; onSet: (id: string, v: string) => Promise<void> }) {
  const [id, setId] = useState(leads[0]?.id ?? '');
  const [when, setWhen] = useState(localDateTime(new Date(Date.now() + 86_400_000).toISOString()));
  const [busy, setBusy] = useState(false);
  return (
    <div className="space-y-2">
      <Select value={id} onChange={(e) => setId(e.target.value)}>
        {leads.map((l) => <option key={l.id} value={l.id}>{l.company || l.name}</option>)}
      </Select>
      <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" disabled={busy || !id} onClick={async () => { setBusy(true); await onSet(id, when).finally(() => setBusy(false)); }}>Save</Button>
        <Button size="sm" variant="ghost" disabled={busy || !id} onClick={async () => { setBusy(true); await onSet(id, '').finally(() => setBusy(false)); }}>Clear</Button>
      </div>
    </div>
  );
}
