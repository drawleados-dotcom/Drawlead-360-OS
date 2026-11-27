'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarPlus, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Visit, VisitStatus, fmtTime, humanizeStatus } from '@/lib/real-estate-types';
import { Button, Card, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, localDay, useAction, useApiData } from '@/components/kit';
import { Avatar, useAgentOptions } from '@/components/real-estate/shared';
import { VisitModal } from '@/components/real-estate/modals';
import { cn } from '@/lib/cn';

const startOfWeek = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); // Monday
  return x;
};
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export default function VisitsPage() {
  const { hasPermission } = useSession();
  const agents = useAgentOptions();
  const [week, setWeek] = useState(() => startOfWeek(new Date()));
  const [view, setView] = useState<'week' | 'list'>('week');
  const [agentId, setAgentId] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<Visit | null>(null);
  const [scheduling, setScheduling] = useState(false);
  const from = localDay(view === 'week' ? week : addDays(new Date(), -30));
  const to = localDay(view === 'week' ? addDays(week, 6) : addDays(new Date(), 60));
  const qs = new URLSearchParams({ from, to, ...(agentId ? { agentId } : {}), ...(status ? { status } : {}) }).toString();
  const { data, loading, error, forbidden, reload } = useApiData<Visit[]>(`/real-estate/visits?${qs}`);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(week, i)), [week]);
  const today = localDay();
  const canManage = hasPermission('realestate.visit.manage');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Site visits</h1>
          <p className="text-sm text-slate-500">Property viewings and client appointments, with reminders to agents and clients.</p>
        </div>
        {canManage && <Button onClick={() => setScheduling(true)}><CalendarPlus className="h-4 w-4" /> Schedule visit</Button>}
      </div>

      <Card className="flex flex-wrap items-center gap-2 p-3">
        <div className="flex rounded-lg border border-slate-300 p-0.5">
          {(['week', 'list'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cn('rounded-md px-3 py-1.5 text-sm capitalize', view === v ? 'bg-slate-900 text-white' : 'text-slate-600')}>{v === 'week' ? 'Calendar' : 'List'}</button>
          ))}
        </div>
        {view === 'week' && (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="secondary" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft className="h-4 w-4" /></Button>
            <Button size="sm" variant="secondary" onClick={() => setWeek(startOfWeek(new Date()))}>This week</Button>
            <Button size="sm" variant="secondary" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}><ChevronRight className="h-4 w-4" /></Button>
            <span className="ml-2 text-sm font-medium text-slate-700">
              {week.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – {addDays(week, 6).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </div>
        )}
        <div className="ml-auto flex gap-2">
          {hasPermission('realestate.data.all') && (
            <Select className="h-9 w-40" value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              <option value="">All agents</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          )}
          <Select className="h-9 w-36" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Any status</option>
            {['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'].map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
          </Select>
        </div>
      </Card>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && view === 'week' && (
          <div className="grid gap-2 overflow-x-auto md:grid-cols-7">
            {days.map((d) => {
              const key = localDay(d);
              const items = data.filter((v) => localDay(new Date(v.scheduledAt)) === key);
              return (
                <div key={key} className={cn('min-h-[180px] rounded-xl border bg-white p-2', key === today ? 'border-indigo-400 ring-1 ring-indigo-200' : 'border-slate-200')}>
                  <div className={cn('mb-2 text-xs font-semibold uppercase', key === today ? 'text-indigo-700' : 'text-slate-500')}>
                    {d.toLocaleDateString(undefined, { weekday: 'short' })} <span className="text-base">{d.getDate()}</span>
                  </div>
                  <div className="space-y-1.5">
                    {items.length === 0 && <div className="text-xs text-slate-300">—</div>}
                    {items.map((v) => (
                      <button key={v.id} onClick={() => setOpen(v)}
                        className={cn('block w-full rounded-lg border-l-4 bg-slate-50 p-2 text-left text-xs hover:bg-slate-100', ['CANCELLED', 'NO_SHOW'].includes(v.status) && 'opacity-50')}
                        style={{ borderLeftColor: v.agent?.color ?? '#94a3b8' }}>
                        <div className="font-semibold text-slate-800">{fmtTime(v.scheduledAt)} · {v.visitorName}</div>
                        <div className="truncate text-slate-500">{v.property?.title}</div>
                        <div className="mt-1"><StatusBadge status={v.status} /></div>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {data && view === 'list' && (
          <Table head={['When', 'Visitor', 'Property', 'Agent', 'Interest', 'Status']}>
            {data.length === 0 && <tr><Td className="py-8 text-center text-slate-400" colSpan={6}>No visits in this range.</Td></tr>}
            {[...data].reverse().map((v) => (
              <tr key={v.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(v)}>
                <Td className="whitespace-nowrap">{new Date(v.scheduledAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</Td>
                <Td><div className="font-medium text-slate-800">{v.visitorName}</div><div className="text-xs text-slate-400">{v.visitorPhone}</div></Td>
                <Td>{v.property?.code} · {v.property?.title}</Td>
                <Td>{v.agent?.name ?? '—'}</Td>
                <Td>{v.interest ? <StatusBadge status={v.interest} /> : '—'}</Td>
                <Td><StatusBadge status={v.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>

      {open && <VisitDrawer visit={open} canManage={canManage} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); void reload(); }} />}
      {scheduling && <VisitModal onClose={() => setScheduling(false)} onSaved={() => { setScheduling(false); void reload(); }} />}
    </div>
  );
}

function VisitDrawer({ visit, canManage, onClose, onChanged }: { visit: Visit; canManage: boolean; onClose: () => void; onChanged: () => void }) {
  const [mode, setMode] = useState<'view' | 'complete' | 'reschedule'>('view');
  const [feedback, setFeedback] = useState(visit.feedback ?? '');
  const [interest, setInterest] = useState(visit.interest ?? 'WARM');
  const { busy, error, run } = useAction();
  const open = visit.status === 'SCHEDULED' || visit.status === 'CONFIRMED';

  async function update(body: Record<string, unknown>) {
    if (await run(() => api(`/real-estate/visits/${visit.id}`, { method: 'PATCH', body }))) onChanged();
  }

  if (mode === 'reschedule') return <VisitModal visit={visit} onClose={onClose} onSaved={onChanged} />;

  return (
    <Modal open onClose={onClose} title={`Site visit · ${visit.visitorName}`}>
      <div className="space-y-4 text-sm">
        <div className="flex items-center justify-between">
          <div className="font-semibold text-slate-800">{new Date(visit.scheduledAt).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })}</div>
          <StatusBadge status={visit.status} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <div className="text-xs text-slate-400">Property</div>
            <Link href={`/real-estate/properties/${visit.property?.id}`} className="font-medium text-brand-600 hover:underline">{visit.property?.code} · {visit.property?.title}</Link>
            <div className="text-xs text-slate-500">{visit.property?.address ?? visit.property?.locality}</div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Visitor</div>
            <div className="font-medium text-slate-800">{visit.visitorName}</div>
            {visit.visitorPhone && <a href={`tel:${visit.visitorPhone}`} className="inline-flex items-center gap-1 text-xs text-brand-600"><Phone className="h-3 w-3" /> {visit.visitorPhone}</a>}
            {visit.customer && <div><Link href={`/real-estate/clients/${visit.customer.id}`} className="text-xs text-brand-600">Client profile →</Link></div>}
          </div>
          <div>
            <div className="text-xs text-slate-400">Agent</div>
            {visit.agent ? <span className="inline-flex items-center gap-2"><Avatar name={visit.agent.name} color={visit.agent.color} /> {visit.agent.name}</span> : '—'}
          </div>
          <div><div className="text-xs text-slate-400">Duration</div>{visit.durationMin} min</div>
        </div>
        {visit.notes && <p className="rounded-lg bg-slate-50 p-3 text-slate-600">{visit.notes}</p>}
        {visit.feedback && <p className="rounded-lg bg-emerald-50 p-3 text-emerald-800">Feedback: {visit.feedback} {visit.interest && <StatusBadge status={visit.interest} />}</p>}

        {mode === 'complete' && (
          <div className="space-y-3 rounded-lg border border-slate-200 p-3">
            <Field label="Client feedback"><Textarea rows={3} value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="What did they like / object to?" /></Field>
            <div className="flex gap-2">
              {(['HOT', 'WARM', 'COLD'] as const).map((i) => (
                <button key={i} type="button" onClick={() => setInterest(i)} className={cn('rounded-full border px-3 py-1 text-xs font-medium', interest === i ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600')}>{humanizeStatus(i)}</button>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="secondary" onClick={() => setMode('view')}>Back</Button>
              <Button size="sm" disabled={busy} onClick={() => void update({ status: 'COMPLETED', feedback, interest })}>Save outcome</Button>
            </div>
          </div>
        )}
        <ErrorNote error={error} />
        {canManage && open && mode === 'view' && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            {visit.status === 'SCHEDULED' && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void update({ status: 'CONFIRMED' as VisitStatus })}>Confirm</Button>}
            <Button size="sm" variant="secondary" onClick={() => setMode('reschedule')}>Reschedule</Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void update({ status: 'NO_SHOW' })}>No-show</Button>
            <Button size="sm" variant="ghost" className="text-red-600" disabled={busy} onClick={() => confirm('Cancel this visit?') && void update({ status: 'CANCELLED' })}>Cancel visit</Button>
            <Button size="sm" onClick={() => setMode('complete')}>Mark completed</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
