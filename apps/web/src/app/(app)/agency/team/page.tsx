'use client';

import { useMemo, useState } from 'react';
import { Mail, Pencil, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Member, SPECIALTIES, SPECIALTY_LABEL, Specialty, fmtShort, pctLabel } from '@/lib/agency-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { StateCard, StatusBadge, useApiData } from '@/components/kit';
import { Avatar, PageTitle, Pills } from '@/components/agency/shared';
import { MemberModal } from '@/components/agency/modals';
import { cn } from '@/lib/cn';

export default function AgencyTeamPage() {
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Member[]>('/agency/team');
  const [q, setQ] = useState('');
  const [specialty, setSpecialty] = useState<'' | Specialty>('');
  const [avail, setAvail] = useState<'ALL' | 'AVAILABLE' | 'BUSY' | 'ON_LEAVE'>('ALL');
  const [editing, setEditing] = useState<Member | 'new' | null>(null);
  const rows = useMemo(
    () =>
      (data ?? []).filter(
        (m) =>
          (!q.trim() || `${m.name} ${m.title ?? ''} ${m.skills.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())) &&
          (!specialty || m.specialty === specialty) &&
          (avail === 'ALL' || m.availability === avail),
      ),
    [data, q, specialty, avail],
  );
  const count = (a: Member['availability']) => (data ?? []).filter((m) => m.isActive && m.availability === a).length;

  return (
    <div className="space-y-5">
      <PageTitle title="Team" sub="Specialties, availability, workload and 30-day performance">
        {hasPermission('agency.team.manage') && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add member</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or skill…" className="pl-9" />
        </div>
        <Select value={specialty} onChange={(e) => setSpecialty(e.target.value as Specialty | '')} className="w-full sm:w-52">
          <option value="">All specialties</option>
          {SPECIALTIES.map((s) => <option key={s} value={s}>{SPECIALTY_LABEL[s]}</option>)}
        </Select>
        <Pills value={avail} onChange={setAvail} options={[{ value: 'ALL', label: 'Everyone' }, { value: 'AVAILABLE', label: 'Available', count: count('AVAILABLE') }, { value: 'BUSY', label: 'Busy', count: count('BUSY') }, { value: 'ON_LEAVE', label: 'On leave', count: count('ON_LEAVE') }]} />
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No team members match.">
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((m) => (
            <Card key={m.id} className={cn('p-4', !m.isActive && 'opacity-60')}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="scale-125"><Avatar name={m.name} color={m.color} /></span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-800">{m.name}</div>
                    <div className="truncate text-xs text-slate-500">{m.title ?? SPECIALTY_LABEL[m.specialty]}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <StatusBadge status={m.availability} label={m.availability === 'ON_LEAVE' && m.availableFrom ? `Back ${fmtShort(m.availableFrom)}` : undefined} />
                  {hasPermission('agency.team.manage') && <button onClick={() => setEditing(m)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Edit"><Pencil className="h-4 w-4" /></button>}
                </div>
              </div>
              {m.skills.length > 0 && <div className="mt-3 flex flex-wrap gap-1">{m.skills.map((s) => <span key={s} className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">{s}</span>)}</div>}
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                <div><div className="text-base font-bold text-slate-900">{m.activeCampaigns}</div><div className="text-[10px] text-slate-500">Campaigns</div></div>
                <div><div className="text-base font-bold text-slate-900">{m.tasks.open}</div><div className="text-[10px] text-slate-500">Open tasks</div></div>
                <div><div className="text-base font-bold text-slate-900">{m.tasks.done30}</div><div className="text-[10px] text-slate-500">Done · 30d</div></div>
                <div><div className={cn('text-base font-bold', (m.tasks.onTimePct ?? 100) < 70 ? 'text-amber-600' : 'text-emerald-700')}>{pctLabel(m.tasks.onTimePct, 0)}</div><div className="text-[10px] text-slate-500">On time</div></div>
              </div>
              {m.loadPct != null && m.userId && (
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-slate-500"><span>Workload ({m.weeklyCapacity}h/week)</span><span>{m.loadPct}%</span></div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className={cn('h-full rounded-full', m.loadPct > 100 ? 'bg-red-500' : m.loadPct > 80 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, m.loadPct)}%` }} /></div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span>
                  {m.clients > 0 && `${m.clients} clients · `}
                  {m.posts30 > 0 && `${m.posts30} posts published · `}
                  {m.approved30 > 0 && `${m.approved30} creatives approved · `}
                  {m.tasks.overdue > 0 ? <span className="font-semibold text-red-600">{m.tasks.overdue} overdue</span> : 'Nothing overdue'}
                </span>
                {m.email && <a href={`mailto:${m.email}`} className="text-slate-400 hover:text-slate-600" aria-label="Email"><Mail className="h-3.5 w-3.5" /></a>}
              </div>
              {!m.userId && <p className="mt-2 text-[11px] text-slate-400">No login: can be put on campaigns but not assigned tasks.</p>}
            </Card>
          ))}
        </div>
      </StateCard>

      {editing && <MemberModal member={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
}
