'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, CalendarCheck, Check, CheckCircle2, Globe, Hourglass, MapPin, Phone, Play, Printer, Receipt, Send, ThumbsDown, ThumbsUp, Trash2, User, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, fmtDate, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { PS_FLOW, PsJob, UNITS, fmtDateTime, psFlowIndex } from '@/lib/ps-types';
import { Avatars, PsBadge, Stars, usePsPeople, usePsSettings } from '@/components/psvc/shared';

type Action = 'send_quote' | 'accept' | 'decline' | 'start' | 'cancel';

export default function PsJobPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const { data: j, loading, error, forbidden, setData } = useApiData<PsJob>(`/psvc/jobs/${id}`);
  const act = useAction();
  const manage = hasPermission('psvc.job.manage');
  const work = hasPermission('psvc.job.work') || manage;
  if (!j) return <StateCard loading={loading} error={error} forbidden={forbidden} />;

  const doAction = (action: Action) => act.run(async () => setData(await api<PsJob>(`/psvc/jobs/${id}/action`, { method: 'POST', body: { action } })));
  const step = psFlowIndex(j.status);
  const closed = j.status === 'COMPLETED' || j.status === 'CANCELLED';
  const canSchedule = manage && (['ACCEPTED', 'SCHEDULED'].includes(j.status) || (!j.requireQuote && ['REQUESTED', 'QUOTED'].includes(j.status)));
  const actions: { a: Action; label: string; icon: React.ElementType; variant?: 'primary' | 'secondary'; show: boolean }[] = [
    { a: 'send_quote', label: j.status === 'DECLINED' ? 'Send revised quote' : 'Send quote', icon: Send, show: manage && ['REQUESTED', 'DECLINED'].includes(j.status) },
    { a: 'accept', label: 'Customer accepted', icon: ThumbsUp, show: manage && j.status === 'QUOTED' },
    { a: 'decline', label: 'Customer declined', icon: ThumbsDown, variant: 'secondary', show: manage && j.status === 'QUOTED' },
    { a: 'start', label: 'Start work on site', icon: Play, show: work && j.status === 'SCHEDULED' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/services/jobs" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700 print:hidden"><ArrowLeft className="h-3.5 w-3.5" /> {j.jobLabel}s</Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">{j.service}</h1>
            <PsBadge status={j.status} />
            {j.source === 'PORTAL' && <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"><Globe className="h-3 w-3" /> Requested online</span>}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">{j.number} · opened {fmtDateTime(j.createdAt)}{j.quoteRevision > 1 ? ` · quote rev. ${j.quoteRevision}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {actions.filter((x) => x.show).map((x) => (
            <Button key={x.a} variant={x.variant ?? 'primary'} disabled={act.busy} onClick={() => doAction(x.a)}><x.icon className="h-4 w-4" /> {x.label}</Button>
          ))}
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          {manage && !closed && <Button variant="ghost" disabled={act.busy} onClick={() => { if (confirm(`Cancel ${j.number}?`)) void doAction('cancel'); }}><X className="h-4 w-4" /> Cancel</Button>}
        </div>
      </div>
      <ErrorNote error={act.error} />

      {j.status !== 'CANCELLED' && (
        <Card className="px-4 py-3">
          <ol className="flex items-center gap-1 overflow-x-auto">
            {PS_FLOW.map((f, i) => {
              const done = i < step || j.status === 'COMPLETED';
              const current = i === step && j.status !== 'COMPLETED';
              const bad = current && j.status === 'DECLINED';
              return (
                <li key={f.label} className="flex flex-1 items-center gap-1">
                  <div className={cn('flex min-w-max items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium', done ? 'text-emerald-700' : current ? (bad ? 'bg-red-50 text-red-700' : 'bg-violet-50 text-violet-800') : 'text-slate-400')}>
                    <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold', done ? 'bg-emerald-500 text-white' : current ? (bad ? 'bg-red-500 text-white' : 'bg-violet-600 text-white') : 'bg-slate-100 text-slate-500')}>{done ? <Check className="h-3 w-3" /> : i + 1}</span>
                    {bad ? 'Declined' : f.label}
                  </div>
                  {i < PS_FLOW.length - 1 && <div className={cn('h-px min-w-[12px] flex-1', done ? 'bg-emerald-300' : 'bg-slate-200')} />}
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      {j.status === 'QUOTED' && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0" />
          <div><b>Waiting for the customer.</b> They can accept the quote in their portal{j.quoteValidUntil ? ` until ${fmtDate(j.quoteValidUntil)}` : ''}, or record their answer here after a call.</div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Quote j={j} editable={manage && ['REQUESTED', 'QUOTED', 'ACCEPTED', 'DECLINED'].includes(j.status)} onChange={setData} />
          {canSchedule && <Schedule j={j} onChange={setData} />}
          {j.checklist && j.checklist.length > 0 && ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'].includes(j.status) && <Checklist j={j} canTick={work && j.status === 'IN_PROGRESS'} onChange={setData} />}
          {hasPermission('psvc.billing.read') && <Billing j={j} onChange={setData} />}
        </div>
        <div className="space-y-5">
          <Card className="p-4">
            <Link href={`/services/customers/${j.customer.id}`} className="flex items-center gap-2 font-semibold text-slate-800 hover:text-violet-700"><User className="h-4 w-4 text-slate-400" /> {j.customer.name}</Link>
            {j.customer.phone && <a href={`tel:${j.customer.phone}`} className="mt-1 flex items-center gap-2 text-sm text-violet-700"><Phone className="h-3.5 w-3.5" /> {j.customer.phone}</a>}
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
              <div className="flex items-start gap-2 text-slate-700"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" /> {j.siteAddress}</div>
              <div className="mt-1 pl-6 text-xs text-slate-500">{[j.siteType, j.siteArea ? `${j.siteArea.toLocaleString()} sq ft` : null].filter(Boolean).join(' · ')}</div>
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(j.siteAddress)}`} target="_blank" rel="noreferrer" className="mt-1 block pl-6 text-xs font-medium text-violet-700 hover:underline print:hidden">Open in Maps →</a>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{j.description}</p>
            {j.preferredDate && <p className="mt-2 text-xs text-slate-500">Preferred date: <b className="text-slate-700">{fmtDate(j.preferredDate)}</b></p>}
          </Card>
          {(j.scheduledStart || j.lead) && (
            <Card className="p-4">
              <SectionTitle>Visit</SectionTitle>
              <div className="text-sm font-semibold text-slate-800">{fmtDateTime(j.scheduledStart)} – {j.scheduledEnd ? new Date(j.scheduledEnd).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''}</div>
              <div className="mt-2 flex items-center gap-2"><Avatars names={[j.lead ?? '', ...j.team.map((t) => t.name)].filter(Boolean)} size="md" /><span className="text-xs text-slate-600">{[j.lead, ...j.team.map((t) => t.name)].filter(Boolean).join(', ')}</span></div>
              {j.completedAt && <p className="mt-2 text-xs text-emerald-700">Completed {fmtDateTime(j.completedAt)}{j.completedBy ? ` by ${j.completedBy}` : ''}</p>}
            </Card>
          )}
          {j.rating && (
            <Card className="p-4">
              <SectionTitle>Customer rating</SectionTitle>
              <Stars value={j.rating} size="lg" />
              {j.feedback && <p className="mt-2 text-sm italic text-slate-600">“{j.feedback}”</p>}
            </Card>
          )}
          <Card className="p-4">
            <SectionTitle>History</SectionTitle>
            <ol className="relative space-y-3 border-l border-slate-200 pl-4">
              {[...j.events].reverse().map((e) => (
                <li key={e.id} className="relative">
                  <span className={cn('absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white', e.action === 'declined' ? 'bg-red-500' : ['accepted', 'completed', 'rated'].includes(e.action) ? 'bg-emerald-500' : ['payment', 'invoiced'].includes(e.action) ? 'bg-violet-500' : 'bg-slate-400')} />
                  <div className="text-sm text-slate-800">{e.note ?? e.status}</div>
                  <div className="text-[11px] text-slate-400">{fmtDateTime(e.createdAt)}{e.actorName ? ` · ${e.actorName}` : ''}</div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Quote({ j, editable, onChange }: { j: PsJob; editable: boolean; onChange: (j: PsJob) => void }) {
  const money = useMoney();
  const settings = usePsSettings();
  const [f, setF] = useState({ description: '', quantity: '1', unit: 'job', rate: '' });
  const [discount, setDiscount] = useState<string | null>(null);
  const act = useAction();
  const call = (path: string, body?: unknown, method = 'POST') => act.run(async () => onChange(await api<PsJob>(`/psvc/jobs/${j.id}${path}`, { method, body })));
  const pick = (name: string) => {
    const s = settings?.services.find((x) => x.name === name);
    setF(s ? { description: s.name, quantity: s.unit === 'sq ft' && j.siteArea ? String(j.siteArea) : '1', unit: s.unit, rate: String(s.rate) } : { ...f, description: name });
  };
  const add = () =>
    act.run(async () => {
      if (!f.description.trim()) return act.setError('Describe the item');
      onChange(await api<PsJob>(`/psvc/jobs/${j.id}/lines`, { method: 'POST', body: { description: f.description.trim(), quantity: Number(f.quantity) || 1, unit: f.unit, rate: Number(f.rate) || 0 } }));
      setF({ description: '', quantity: '1', unit: 'job', rate: '' });
    });
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Quote</h2>
        {j.acceptedAt ? <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><ThumbsUp className="h-3.5 w-3.5" /> Accepted {fmtDateTime(j.acceptedAt)} · {j.acceptedBy}</span> : j.quotedAt ? <span className="text-xs text-slate-500">Sent {fmtDateTime(j.quotedAt)}</span> : null}
      </div>
      <table className="wrap-cells w-full">
        <thead><tr className="text-left text-[11px] uppercase tracking-wide text-slate-400"><th className="py-2 pl-4 font-medium">Item</th><th className="px-2 py-2 text-right font-medium">Qty</th><th className="px-2 py-2 text-right font-medium">Rate</th><th className="py-2 pl-2 pr-4 text-right font-medium">Amount</th>{editable && <th className="w-8 print:hidden" />}</tr></thead>
        <tbody>
          {!j.lines.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-400">No items yet. Add the work to build the quote.</td></tr>}
          {j.lines.map((l) => (
            <tr key={l.id} className="border-t border-slate-50">
              <td className="py-2 pl-4 text-sm text-slate-700">{l.description}</td>
              <td className="whitespace-nowrap px-2 py-2 text-right text-sm tabular-nums text-slate-500">{l.quantity.toLocaleString()} {l.unit}</td>
              <td className="whitespace-nowrap px-2 py-2 text-right text-sm tabular-nums text-slate-500">{money(l.rate)}</td>
              <td className="whitespace-nowrap py-2 pl-2 pr-4 text-right text-sm font-medium tabular-nums text-slate-800">{money(l.amount)}</td>
              {editable && <td className="pr-3 print:hidden"><button onClick={() => { if (confirm(`Remove “${l.description}”?`)) void call(`/lines/${l.id}`, undefined, 'DELETE'); }} className="text-slate-300 hover:text-red-600" aria-label="Remove"><Trash2 className="h-4 w-4" /></button></td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex flex-col items-end gap-1 border-t border-slate-100 px-4 py-3 text-sm">
        <div className="flex w-64 justify-between text-slate-500"><span>Subtotal</span><span className="tabular-nums">{money(j.subtotal)}</span></div>
        <div className="flex w-64 items-center justify-between text-slate-500">
          <span>Discount</span>
          {editable && discount !== null ? (
            <span className="flex items-center gap-1"><Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-7 w-24 text-right" autoFocus /><button className="text-violet-700" onClick={() => { void call('', { discount: Number(discount) || 0 }, 'PATCH'); setDiscount(null); }}><Check className="h-4 w-4" /></button></span>
          ) : (
            <button disabled={!editable} onClick={() => setDiscount(String(j.discount))} className={cn('tabular-nums', editable && 'text-violet-700 hover:underline')}>{j.discount ? `− ${money(j.discount)}` : editable ? 'Add' : money(0)}</button>
          )}
        </div>
        <div className="flex w-64 justify-between text-slate-500"><span>GST {j.taxRate}%</span><span className="tabular-nums">{money(j.taxAmount)}</span></div>
        <div className="flex w-64 justify-between border-t border-slate-100 pt-1 text-base font-bold text-slate-900"><span>Total</span><span className="tabular-nums">{money(j.total)}</span></div>
      </div>
      {editable && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 print:hidden">
          {['QUOTED', 'ACCEPTED'].includes(j.status) && <p className="mb-2 text-xs text-amber-700">Changing the quote now withdraws it; you’ll send the revised quote again.</p>}
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <Input list="ps-services" value={f.description} onChange={(e) => pick(e.target.value)} placeholder="Service or item" />
              <datalist id="ps-services">{settings?.services.map((s) => <option key={s.name} value={s.name} />)}</datalist>
            </div>
            <Input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} className="w-24" aria-label="Quantity" />
            <Select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} className="w-28">{[...new Set([f.unit, ...UNITS])].map((u) => <option key={u}>{u}</option>)}</Select>
            <Input type="number" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} placeholder="Rate" className="w-28" aria-label="Rate" />
            <Button onClick={add} disabled={act.busy}>Add</Button>
          </div>
          <div className="mt-2"><ErrorNote error={act.error} /></div>
        </div>
      )}
    </Card>
  );
}

function Schedule({ j, onChange }: { j: PsJob; onChange: (j: PsJob) => void }) {
  const people = usePsPeople();
  const settings = usePsSettings();
  const def = settings?.services.find((s) => s.name === j.service);
  const startLocal = j.scheduledStart ? new Date(j.scheduledStart) : null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const [f, setF] = useState({
    date: startLocal ? localDay(startLocal) : j.preferredDate?.slice(0, 10) ?? localDay(new Date(Date.now() + 86_400_000)),
    time: startLocal ? `${pad(startLocal.getHours())}:${pad(startLocal.getMinutes())}` : '10:00',
    hours: j.scheduledStart && j.scheduledEnd ? String(Math.round(((new Date(j.scheduledEnd).getTime() - new Date(j.scheduledStart).getTime()) / 3_600_000) * 2) / 2) : String(Math.max(1, Math.round((def?.minutes ?? 120) / 60))),
    lead: j.leadUserId ?? '',
    team: j.teamUserIds,
  });
  const act = useAction();
  const save = () =>
    act.run(async () => {
      if (!f.lead) return act.setError('Pick who leads the visit');
      const start = new Date(`${f.date}T${f.time}:00`);
      const end = new Date(start.getTime() + (Number(f.hours) || 1) * 3_600_000);
      onChange(await api<PsJob>(`/psvc/jobs/${j.id}/schedule`, { method: 'POST', body: { start: start.toISOString(), end: end.toISOString(), leadUserId: f.lead, teamUserIds: f.team.filter((t) => t !== f.lead) } }));
    });
  const toggle = (id: string) => setF({ ...f, team: f.team.includes(id) ? f.team.filter((x) => x !== id) : [...f.team, id] });
  return (
    <Card className="border-violet-200">
      <div className="border-b border-violet-100 bg-violet-50/60 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-violet-900"><CalendarCheck className="h-4 w-4" /> {j.status === 'SCHEDULED' ? 'Reschedule' : 'Schedule the visit'}</h2>
        <p className="text-xs text-violet-700">Nobody can be booked on two jobs at the same time.</p>
      </div>
      <div className="space-y-3 p-4">
        <div className="grid grid-cols-3 gap-3">
          <label className="text-xs text-slate-500">Date<Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="text-xs text-slate-500">Start<Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
          <label className="text-xs text-slate-500">Hours<Input type="number" step="0.5" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></label>
        </div>
        <label className="block text-xs text-slate-500">Lead
          <Select value={f.lead} onChange={(e) => setF({ ...f, lead: e.target.value })}>
            <option value="">Choose…</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
          </Select>
        </label>
        <div>
          <div className="mb-1 text-xs text-slate-500">More team members</div>
          <div className="flex flex-wrap gap-1.5">
            {people.filter((p) => p.id !== f.lead).map((p) => (
              <button key={p.id} type="button" onClick={() => toggle(p.id)} className={cn('rounded-full border px-2.5 py-1 text-xs', f.team.includes(p.id) ? 'border-violet-600 bg-violet-50 font-medium text-violet-800' : 'border-slate-200 text-slate-600')}>
                {f.team.includes(p.id) && <Check className="mr-1 inline h-3 w-3" />}{p.name}
              </button>
            ))}
          </div>
        </div>
        <Button onClick={save} disabled={act.busy}><CalendarCheck className="h-4 w-4" /> {j.status === 'SCHEDULED' ? 'Save new time' : 'Book the team'}</Button>
        <ErrorNote error={act.error} />
      </div>
    </Card>
  );
}

function Checklist({ j, canTick, onChange }: { j: PsJob; canTick: boolean; onChange: (j: PsJob) => void }) {
  const [list, setList] = useState(j.checklist ?? []);
  const [remarks, setRemarks] = useState(j.remarks ?? '');
  const act = useAction();
  const done = list.filter((c) => c.done).length;
  const tick = (i: number, v: boolean) =>
    act.run(async () => {
      const r = await api<{ checklist: { label: string; done: boolean }[] }>(`/psvc/jobs/${j.id}/checklist`, { method: 'PATCH', body: { index: i, done: v } });
      setList(r.checklist);
    });
  const complete = () => act.run(async () => onChange(await api<PsJob>(`/psvc/jobs/${j.id}/complete`, { method: 'POST', body: { remarks: remarks.trim() || undefined } })));
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Checklist</h2>
        <span className="text-xs text-slate-500">{done}/{list.length} done</span>
      </div>
      <div className="grid gap-2 p-4 sm:grid-cols-2">
        {list.map((c, i) => (
          <label key={c.label} className={cn('flex items-center gap-2.5 rounded-lg border px-3 py-2 text-sm', c.done ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-700', canTick && 'cursor-pointer')}>
            <input type="checkbox" checked={c.done} disabled={!canTick || act.busy} onChange={(e) => tick(i, e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-emerald-600" />
            {c.label}
          </label>
        ))}
      </div>
      {j.remarks && j.status === 'COMPLETED' && <p className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600"><b>Remarks:</b> {j.remarks}</p>}
      {canTick && (
        <div className="space-y-3 border-t border-slate-100 px-4 py-3 print:hidden">
          <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder={done < list.length ? 'Explain anything left unticked' : 'Remarks for the office (optional)'} />
          <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={act.busy} onClick={complete}><CheckCircle2 className="h-4 w-4" /> Mark complete</Button>
        </div>
      )}
      <div className="px-4 pb-3"><ErrorNote error={act.error} /></div>
    </Card>
  );
}

function Billing({ j, onChange }: { j: PsJob; onChange: (j: PsJob) => void }) {
  const { hasPermission } = useSession();
  const money = useMoney();
  const can = hasPermission('psvc.billing.manage');
  const [pay, setPay] = useState({ amount: '', method: 'UPI', reference: '' });
  const act = useAction();
  if (!j.invoice && (j.status !== 'COMPLETED' || !can)) return null;
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Receipt className="h-4 w-4 text-slate-400" /> Billing</h2>
        {j.invoice && <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', j.outstanding <= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>{j.outstanding <= 0 ? 'Paid in full' : `${money(j.outstanding)} due`}</span>}
      </div>
      {!j.invoice ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <p className="text-sm text-slate-600">Work is done. Raise the invoice for <b>{money(j.total)}</b>.</p>
          <Button disabled={act.busy} onClick={() => act.run(async () => onChange(await api<PsJob>(`/psvc/jobs/${j.id}/invoice`, { method: 'POST' })))}><Receipt className="h-4 w-4" /> Raise invoice</Button>
        </div>
      ) : (
        <div className="space-y-3 px-4 py-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 p-2"><div className="text-[11px] text-slate-500">Invoice {j.invoice.number}</div><div className="font-semibold text-slate-900">{money(j.invoice.total)}</div></div>
            <div className="rounded-lg bg-emerald-50 p-2"><div className="text-[11px] text-emerald-700">Paid</div><div className="font-semibold text-emerald-800">{money(j.invoice.amountPaid)}</div></div>
            <div className={cn('rounded-lg p-2', j.outstanding > 0 ? 'bg-amber-50' : 'bg-slate-50')}><div className="text-[11px] text-slate-500">Balance</div><div className="font-semibold text-slate-900">{money(j.outstanding)}</div></div>
          </div>
          {j.invoice.payments.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-600">{j.invoice.payments.map((p) => <li key={p.id} className="flex justify-between"><span>{fmtDate(p.date)} · {p.method}{p.reference ? ` · ${p.reference}` : ''}</span><span className="font-medium tabular-nums">{money(p.amount)}</span></li>)}</ul>
          )}
          {can && j.outstanding > 0 && j.invoice.status !== 'VOID' && (
            <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3 print:hidden">
              <Input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} placeholder={String(j.outstanding)} className="w-32" aria-label="Amount" />
              <Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} className="w-36">{['UPI', 'Cash', 'Card', 'Bank transfer', 'Cheque'].map((m) => <option key={m}>{m}</option>)}</Select>
              <Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="Reference / UTR" className="w-40" />
              <Button disabled={act.busy} onClick={() => act.run(async () => { onChange(await api<PsJob>(`/psvc/jobs/${j.id}/payments`, { method: 'POST', body: { amount: Number(pay.amount) || j.outstanding, method: pay.method, reference: pay.reference.trim() || undefined } })); setPay({ amount: '', method: pay.method, reference: '' }); })}>Record payment</Button>
            </div>
          )}
          {j.paymentInstructions && <p className="text-[11px] text-slate-400">{j.paymentInstructions}</p>}
        </div>
      )}
      <div className="px-4 pb-3"><ErrorNote error={act.error} /></div>
    </Card>
  );
}
