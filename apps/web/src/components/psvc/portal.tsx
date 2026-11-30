'use client';

import { useState } from 'react';
import { CalendarCheck, Check, ChevronDown, Hourglass, MapPin, Phone, ThumbsDown, ThumbsUp } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { PS_FLOW, PsStatus, SITE_TYPES, fmtDateTime, psFlowIndex } from '@/lib/ps-types';
import { PsBadge, Stars } from './shared';

interface PJob {
  id: string; number: string; service: string; description: string; siteAddress: string; status: PsStatus; createdAt: string; scheduledStart: string | null; scheduledEnd: string | null;
  subtotal: number; discount: number; taxRate: number; taxAmount: number; total: number; quoteRevision: number; quoteValidUntil: string | null; acceptedAt: string | null; completedAt: string | null;
  checklist: { label: string; done: boolean }[] | null; remarks: string | null; rating: number | null; feedback: string | null; lead: string | null;
  lines: { id: string; description: string; quantity: number; unit: string; rate: number; amount: number }[];
  events: { id: string; action: string; status: string | null; note: string | null; createdAt: string }[];
}
interface View {
  business: { name: string; phone: string | null; paymentInstructions: string };
  jobLabel: string;
  services: string[];
  customers: { id: string; name: string; address: string | null }[];
  summary: { active: number; awaiting: number; completed: number; outstanding: number };
  jobs: PJob[];
  invoices: { id: string; number: string; issueDate: string; status: string; total: number; amountPaid: number; outstanding: number }[];
}

export function PsPortal() {
  const { data, loading, error, forbidden, reload } = useApiData<View>('/psvc/portal');
  const money = useMoney();
  if (!data) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  if (!data.customers.length) return <Card className="mx-auto max-w-md p-8 text-center text-sm text-slate-500">Your login isn’t linked to a customer account yet. Please ask {data.business.name} to link it.</Card>;
  const quotes = data.jobs.filter((j) => j.status === 'QUOTED');
  const active = data.jobs.filter((j) => ['REQUESTED', 'ACCEPTED', 'SCHEDULED', 'IN_PROGRESS'].includes(j.status));
  const past = data.jobs.filter((j) => ['COMPLETED', 'DECLINED', 'CANCELLED'].includes(j.status));
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-violet-900 p-6 text-white">
        <p className="text-sm text-violet-200">{data.business.name}</p>
        <h1 className="mt-1 text-2xl font-bold">Hello, {data.customers[0].name.split(' ')[0]}</h1>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[['Open requests', data.summary.active], ['Quotes to review', data.summary.awaiting], ['Completed', data.summary.completed], ['Balance due', money(data.summary.outstanding)]].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-white/10 px-3 py-2.5"><div className="text-xl font-bold">{v}</div><div className="text-xs text-violet-100">{k}</div></div>
          ))}
        </div>
        {data.business.phone && <a href={`tel:${data.business.phone}`} className="mt-4 inline-flex items-center gap-1.5 text-xs text-violet-100 hover:text-white"><Phone className="h-3.5 w-3.5" /> {data.business.phone}</a>}
      </div>

      {quotes.map((j) => <QuoteCard key={j.id} j={j} onDone={reload} />)}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <div>
            <SectionTitle>In progress</SectionTitle>
            <div className="space-y-3">
              {!active.length && <Card className="p-6 text-center text-sm text-slate-400">Nothing in progress. Request a service on the right.</Card>}
              {active.map((j) => <TrackCard key={j.id} j={j} />)}
            </div>
          </div>
          <div>
            <SectionTitle>History</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!past.length && <p className="p-6 text-center text-sm text-slate-400">No past jobs yet.</p>}
              {past.map((j) => <HistoryRow key={j.id} j={j} onRated={reload} />)}
            </Card>
          </div>
        </div>
        <div className="space-y-6 lg:col-span-2">
          <RequestCard data={data} onDone={reload} />
          <div>
            <SectionTitle>Invoices</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!data.invoices.length && <p className="p-4 text-center text-sm text-slate-400">No invoices yet.</p>}
              {data.invoices.map((i) => (
                <div key={i.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <div className="flex-1"><div className="font-medium text-slate-800">{i.number}</div><div className="text-xs text-slate-400">{fmtDate(i.issueDate)}</div></div>
                  <div className="text-right"><div className="tabular-nums text-slate-800">{money(i.total)}</div>{i.outstanding > 0 && <div className="text-[11px] font-medium text-amber-700">{money(i.outstanding)} due</div>}</div>
                  <StatusBadge status={i.status} />
                </div>
              ))}
            </Card>
            {data.business.paymentInstructions && data.summary.outstanding > 0 && <p className="mt-2 text-xs text-slate-500">Pay by: {data.business.paymentInstructions}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Lines({ j }: { j: PJob }) {
  const money = useMoney();
  return (
    <div className="text-sm">
      {j.lines.map((l) => <div key={l.id} className="flex justify-between gap-3 border-b border-slate-50 py-1.5 last:border-0"><span className="text-slate-700">{l.description} <span className="text-xs text-slate-400">{l.quantity.toLocaleString()} {l.unit} × {money(l.rate)}</span></span><span className="tabular-nums text-slate-600">{money(l.amount)}</span></div>)}
      <div className="mt-2 space-y-0.5 text-right text-xs text-slate-500">
        {j.discount > 0 && <div>Discount − {money(j.discount)}</div>}
        <div>GST {j.taxRate}%: {money(j.taxAmount)}</div>
        <div className="text-base font-bold text-slate-900">Total {money(j.total)}</div>
      </div>
    </div>
  );
}

function QuoteCard({ j, onDone }: { j: PJob; onDone: () => void }) {
  const [note, setNote] = useState('');
  const act = useAction();
  const decide = (yes: boolean) => act.run(async () => { await api(`/psvc/portal/jobs/${j.id}/${yes ? 'accept' : 'decline'}`, { method: 'POST', body: { note: note.trim() || undefined } }); onDone(); });
  return (
    <Card className="overflow-hidden border-amber-300 shadow-md">
      <div className="flex items-center gap-2 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900"><Hourglass className="h-4 w-4" /> Quote for you{j.quoteRevision > 1 ? ' (revised)' : ''}{j.quoteValidUntil ? ` · valid till ${fmtDate(j.quoteValidUntil)}` : ''}</div>
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <div className="font-semibold text-slate-900">{j.service}</div>
          <div className="mt-1 flex items-start gap-1 text-xs text-slate-500"><MapPin className="mt-0.5 h-3 w-3 shrink-0" /> {j.siteAddress}</div>
          <p className="mt-2 text-sm text-slate-600">{j.description}</p>
        </div>
        <Lines j={j} />
      </div>
      <div className="space-y-3 border-t border-slate-100 px-4 py-3">
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Message (best days, access, questions)" />
        <div className="flex flex-wrap gap-2">
          <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={act.busy} onClick={() => decide(true)}><ThumbsUp className="h-4 w-4" /> Accept quote</Button>
          <Button variant="secondary" disabled={act.busy} onClick={() => decide(false)}><ThumbsDown className="h-4 w-4" /> Decline</Button>
        </div>
        <ErrorNote error={act.error} />
      </div>
    </Card>
  );
}

function TrackCard({ j }: { j: PJob }) {
  const step = psFlowIndex(j.status);
  const done = j.checklist?.filter((c) => c.done).length ?? 0;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><div className="font-semibold text-slate-900">{j.service}</div><div className="text-xs text-slate-500">{j.number} · {j.siteAddress}</div></div>
        <PsBadge status={j.status} />
      </div>
      <div className="mt-4 flex items-center gap-1">
        {PS_FLOW.map((f, i) => (
          <div key={f.label} className="flex-1">
            <div className={cn('h-1.5 rounded-full', i < step ? 'bg-emerald-500' : i === step ? 'bg-violet-500' : 'bg-slate-100')} />
            <div className={cn('mt-1 hidden text-[10px] sm:block', i <= step ? 'font-medium text-slate-700' : 'text-slate-400')}>{f.label}</div>
          </div>
        ))}
      </div>
      {j.scheduledStart && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-2 text-sm text-violet-900">
          <CalendarCheck className="h-4 w-4" /> {fmtDateTime(j.scheduledStart)}{j.lead ? ` · ${j.lead} and team` : ''}
          {j.status === 'IN_PROGRESS' && j.checklist && <span className="ml-auto text-xs">{done}/{j.checklist.length} checks done</span>}
        </div>
      )}
      {j.status === 'REQUESTED' && <p className="mt-3 text-xs text-slate-500">We’re preparing your quote.</p>}
      {j.status === 'ACCEPTED' && <p className="mt-3 text-xs text-slate-500">Quote accepted, thank you. We’ll confirm the date and team shortly.</p>}
    </Card>
  );
}

function HistoryRow({ j, onRated }: { j: PJob; onRated: () => void }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const money = useMoney();
  const act = useAction();
  return (
    <div className="px-4 py-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <div className="min-w-0 flex-1"><div className="text-sm font-medium text-slate-800">{j.service}</div><div className="truncate text-xs text-slate-500">{fmtDate(j.completedAt ?? j.createdAt)} · {j.siteAddress}</div></div>
        {j.rating ? <Stars value={j.rating} /> : j.status === 'COMPLETED' ? <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">Rate us</span> : <PsBadge status={j.status} />}
        <span className="text-sm tabular-nums text-slate-700">{money(j.total)}</span>
        <ChevronDown className={cn('h-4 w-4 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-2 space-y-3 rounded-lg bg-slate-50 p-3">
          <Lines j={j} />
          {j.checklist && j.status === 'COMPLETED' && (
            <div className="flex flex-wrap gap-1.5">{j.checklist.map((c) => <span key={c.label} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px]', c.done ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{c.done && <Check className="h-3 w-3" />}{c.label}</span>)}</div>
          )}
          {j.status === 'COMPLETED' && !j.rating && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <div className="text-sm font-medium text-slate-700">How did we do?</div>
              <Stars value={rating} onChange={setRating} size="lg" />
              <Input value={feedback} onChange={(e) => setFeedback(e.target.value)} placeholder="Tell us more (optional)" />
              <Button size="sm" disabled={!rating || act.busy} onClick={() => act.run(async () => { await api(`/psvc/portal/jobs/${j.id}/rate`, { method: 'POST', body: { rating, feedback: feedback.trim() || undefined } }); onRated(); })}>Send rating</Button>
              <ErrorNote error={act.error} />
            </div>
          )}
          {j.feedback && <p className="text-xs italic text-slate-500">“{j.feedback}”</p>}
        </div>
      )}
    </div>
  );
}

function RequestCard({ data, onDone }: { data: View; onDone: () => void }) {
  const [f, setF] = useState({ service: '', description: '', siteAddress: data.customers[0].address ?? '', siteType: 'Apartment', siteArea: '', preferredDate: '' });
  const [sent, setSent] = useState(false);
  const act = useAction();
  const send = () =>
    act.run(async () => {
      if (!f.service || !f.siteAddress.trim()) return act.setError('Choose a service and enter the address');
      await api('/psvc/portal/requests', { method: 'POST', body: { service: f.service, description: f.description.trim() || f.service, siteAddress: f.siteAddress.trim(), siteType: f.siteType, siteArea: f.siteArea ? Number(f.siteArea) : undefined, preferredDate: f.preferredDate || undefined } });
      setSent(true);
      onDone();
    });
  return (
    <Card className="p-4">
      <h2 className="text-sm font-semibold text-slate-900">Request a service</h2>
      {sent ? (
        <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><Check className="mr-1 inline h-4 w-4" /> Request sent. We’ll send you a quote soon. <button className="ml-1 font-medium underline" onClick={() => setSent(false)}>New request</button></div>
      ) : (
        <div className="mt-3 space-y-3">
          <Select value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}><option value="">What do you need?</option>{data.services.map((s) => <option key={s}>{s}</option>)}</Select>
          <Input value={f.siteAddress} onChange={(e) => setF({ ...f, siteAddress: e.target.value })} placeholder="Address" />
          <div className="grid grid-cols-2 gap-2">
            <Select value={f.siteType} onChange={(e) => setF({ ...f, siteType: e.target.value })}>{SITE_TYPES.map((t) => <option key={t}>{t}</option>)}</Select>
            <Input type="number" value={f.siteArea} onChange={(e) => setF({ ...f, siteArea: e.target.value })} placeholder="Area (sq ft)" />
          </div>
          <label className="block text-xs text-slate-500">Preferred date<Input type="date" value={f.preferredDate} onChange={(e) => setF({ ...f, preferredDate: e.target.value })} /></label>
          <Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Anything we should know?" />
          <Button className="w-full" onClick={send} disabled={act.busy}>{act.busy ? 'Sending…' : 'Send request'}</Button>
          <ErrorNote error={act.error} />
        </div>
      )}
    </Card>
  );
}
