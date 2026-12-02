'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Check, CheckCircle2, ClipboardCheck, Fuel, Gauge, Hourglass, PackageCheck, Pause, Play, Printer, Receipt, Send, ThumbsDown, ThumbsUp, Trash2, Truck, User, Wrench, X } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { FLOW, JobCard, flowIndex, fmtDateTime } from '@/lib/auto-types';
import { JobBadge, VehicleTag, useAutoSettings, useParts, usePeople } from '@/components/auto/shared';

type Action = 'inspect' | 'send_estimate' | 'approve' | 'reject' | 'start' | 'wait_parts' | 'resume' | 'to_qc' | 'cancel';

export default function JobCardPage() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data: j, loading, error, forbidden, setData } = useApiData<JobCard>(`/auto/job-cards/${id}`);
  const act = useAction();
  const manage = hasPermission('auto.jobcard.manage');
  const work = hasPermission('auto.jobcard.work') || manage;

  const call = (path: string, body?: unknown, method = 'POST') =>
    act.run(async () => {
      const r = await api<JobCard>(`/auto/job-cards/${id}${path}`, { method, body });
      if (r && typeof r === 'object' && 'number' in r) setData(r);
    });
  const doAction = (action: Action, note?: string) => call('/action', { action, note });

  if (!j) return <StateCard loading={loading} error={error} forbidden={forbidden} />;

  const step = flowIndex(j.status);
  const editable = ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'WAITING_PARTS'].includes(j.status) && manage;
  const closed = j.status === 'DELIVERED' || j.status === 'CANCELLED';

  // Next-step buttons for the current stage.
  const actions: { a: Action; label: string; icon: React.ElementType; variant?: 'primary' | 'secondary' | 'danger'; show: boolean }[] = [
    { a: 'inspect', label: 'Start inspection', icon: ClipboardCheck, variant: 'secondary', show: manage && j.status === 'RECEIVED' },
    { a: 'send_estimate', label: j.status === 'REJECTED' ? 'Send revised estimate' : 'Send estimate for approval', icon: Send, show: manage && ['RECEIVED', 'INSPECTION', 'REJECTED'].includes(j.status) },
    { a: 'approve', label: 'Customer approved', icon: ThumbsUp, show: manage && j.status === 'ESTIMATE_SENT' },
    { a: 'reject', label: 'Customer rejected', icon: ThumbsDown, variant: 'secondary', show: manage && j.status === 'ESTIMATE_SENT' },
    { a: 'start', label: 'Start work', icon: Play, show: work && (j.status === 'APPROVED' || (!j.requireApproval && ['RECEIVED', 'INSPECTION', 'ESTIMATE_SENT'].includes(j.status))) },
    { a: 'wait_parts', label: 'Waiting for parts', icon: Pause, variant: 'secondary', show: work && j.status === 'IN_PROGRESS' },
    { a: 'resume', label: 'Parts arrived, resume', icon: Play, show: work && j.status === 'WAITING_PARTS' },
    { a: 'to_qc', label: 'Work done, send to QC', icon: CheckCircle2, show: work && j.status === 'IN_PROGRESS' },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/auto/job-cards" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700 print:hidden"><ArrowLeft className="h-3.5 w-3.5" /> Job cards</Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-slate-900">{j.number}</h1>
            <JobBadge status={j.status} />
            {j.estimateRevision > 1 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Estimate rev. {j.estimateRevision}</span>}
          </div>
          <p className="mt-0.5 text-sm text-slate-500">Opened {fmtDateTime(j.createdAt)}{j.advisor ? ` by ${j.advisor}` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {actions.filter((x) => x.show).map((x) => (
            <Button key={x.a} variant={x.variant ?? 'primary'} disabled={act.busy} onClick={() => doAction(x.a)}>
              <x.icon className="h-4 w-4" /> {x.label}
            </Button>
          ))}
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
          {manage && !closed && (
            <Button variant="ghost" disabled={act.busy} onClick={() => { if (confirm(`Cancel job card ${j.number}? Parts taken from stock go back.`)) void doAction('cancel'); }}>
              <X className="h-4 w-4" /> Cancel
            </Button>
          )}
        </div>
      </div>
      <ErrorNote error={act.error} />

      {/* Workflow stepper */}
      {j.status !== 'CANCELLED' && (
        <Card className="px-4 py-3">
          <ol className="flex items-center gap-1 overflow-x-auto">
            {FLOW.map((f, i) => {
              const done = i < step || j.status === 'DELIVERED';
              const current = i === step && j.status !== 'DELIVERED';
              const bad = current && j.status === 'REJECTED';
              return (
                <li key={f.key} className="flex flex-1 items-center gap-1">
                  <div className={cn('flex min-w-max items-center gap-2 rounded-full px-2.5 py-1 text-xs font-medium', done ? 'text-emerald-700' : current ? (bad ? 'bg-red-50 text-red-700' : 'bg-cyan-50 text-cyan-800') : 'text-slate-400')}>
                    <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold', done ? 'bg-emerald-500 text-white' : current ? (bad ? 'bg-red-500 text-white' : 'bg-cyan-600 text-white') : 'bg-slate-100 text-slate-500')}>
                      {done ? <Check className="h-3 w-3" /> : i + 1}
                    </span>
                    {bad ? 'Rejected' : f.label}
                  </div>
                  {i < FLOW.length - 1 && <div className={cn('h-px min-w-[12px] flex-1', done ? 'bg-emerald-300' : 'bg-slate-200')} />}
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      {j.status === 'ESTIMATE_SENT' && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <b>Waiting for the customer’s approval.</b> They can approve it in their customer portal, or record their answer here after a call.
            {j.requireApproval && ' Work can’t start until the estimate is approved.'}
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Estimate j={j} editable={editable} canTick={work && ['IN_PROGRESS', 'WAITING_PARTS'].includes(j.status)} onChange={setData} />
          {j.status === 'QUALITY_CHECK' && hasPermission('auto.qc.perform') && <QcPanel j={j} onChange={setData} />}
          {j.qc && <QcResult j={j} />}
          {hasPermission('auto.billing.read') && <Billing j={j} onChange={setData} />}
          {j.status === 'READY' && hasPermission('auto.delivery.manage') && <Deliver j={j} onChange={setData} />}
        </div>

        <div className="space-y-5">
          <Card className="p-4">
            <VehicleTag v={j.vehicle} sub={[j.vehicle.variant, j.vehicle.year, j.vehicle.fuel, j.vehicle.color].filter(Boolean).join(' · ')} />
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 px-2.5 py-2"><div className="flex items-center gap-1 text-slate-500"><Gauge className="h-3.5 w-3.5" /> Odometer in</div><div className="font-semibold text-slate-800">{j.odometerIn.toLocaleString()} km</div></div>
              <div className="rounded-lg bg-slate-50 px-2.5 py-2"><div className="flex items-center gap-1 text-slate-500"><Fuel className="h-3.5 w-3.5" /> Fuel</div><div className="font-semibold text-slate-800">{j.fuelLevel ?? '—'}</div></div>
            </div>
            <div className="mt-3 border-t border-slate-100 pt-3 text-sm">
              <Link href={`/auto/customers/${j.customer.id}`} className="flex items-center gap-2 font-medium text-slate-800 hover:text-cyan-700"><User className="h-4 w-4 text-slate-400" /> {j.customer.name}</Link>
              {j.customer.phone && <a href={`tel:${j.customer.phone}`} className="ml-6 text-xs text-cyan-700">{j.customer.phone}</a>}
            </div>
            <Link href={`/auto/vehicles/${j.vehicle.id}`} className="mt-2 block text-xs font-medium text-cyan-700 hover:underline print:hidden">Service history →</Link>
          </Card>
          <Details j={j} manage={manage && !closed} onChange={setData} />
          <Timeline j={j} />
        </div>
      </div>
    </div>
  );
}

// ── Estimate / work lines ─────────────────────────────────────────────────────
function Estimate({ j, editable, canTick, onChange }: { j: JobCard; editable: boolean; canTick: boolean; onChange: (j: JobCard) => void }) {
  const money = useMoney();
  const settings = useAutoSettings();
  const parts = useParts(editable);
  const [kind, setKind] = useState<'LABOUR' | 'PART'>('LABOUR');
  const [f, setF] = useState({ description: '', itemId: '', quantity: '1', rate: '' });
  const [discount, setDiscount] = useState<string | null>(null);
  const act = useAction();
  const save = (path: string, body?: unknown, method = 'POST') =>
    act.run(async () => {
      const r = await api<JobCard | { ok: boolean }>(`/auto/job-cards/${j.id}${path}`, { method, body });
      if ('number' in r) onChange(r);
      else onChange(await api<JobCard>(`/auto/job-cards/${j.id}`));
    });
  const pickService = (name: string) => {
    const s = settings?.services.find((x) => x.name === name);
    setF({ ...f, description: name, rate: s ? String(s.labour) : f.rate });
  };
  const pickPart = (itemId: string) => {
    const p = parts.find((x) => x.id === itemId);
    // Suggest a 40% margin over cost as the selling price.
    setF({ ...f, itemId, description: p?.name ?? '', rate: p ? String(Math.round((p.unitCost * 1.4) / 10) * 10) : '' });
  };
  const add = () =>
    act.run(async () => {
      if (!f.description.trim()) return act.setError(kind === 'PART' ? 'Pick a part or type its name' : 'Describe the work');
      const r = await api<JobCard>(`/auto/job-cards/${j.id}/lines`, { method: 'POST', body: { kind, description: f.description.trim(), itemId: kind === 'PART' && f.itemId ? f.itemId : null, quantity: Number(f.quantity) || 1, rate: Number(f.rate) || 0 } });
      onChange(r);
      setF({ description: '', itemId: '', quantity: '1', rate: '' });
    });
  const labour = j.lines.filter((l) => l.kind === 'LABOUR');
  const partLines = j.lines.filter((l) => l.kind === 'PART');
  const afterApproval = ['APPROVED', 'IN_PROGRESS', 'WAITING_PARTS'].includes(j.status) && j.requireApproval;

  const Row = ({ l }: { l: JobCard['lines'][number] }) => (
    <tr className="border-b border-slate-50 last:border-0">
      {canTick && (
        <td className="w-8 py-2 pl-4">
          {l.kind === 'LABOUR' && (
            <input type="checkbox" checked={l.done} onChange={(e) => save(`/lines/${l.id}`, { done: e.target.checked }, 'PATCH')} className="h-4 w-4 rounded border-slate-300 text-cyan-600" aria-label="Done" />
          )}
        </td>
      )}
      <td className={cn('py-2 text-sm text-slate-700', canTick ? 'pl-2' : 'pl-4', l.done && 'text-slate-400 line-through')}>
        {l.description}
        {l.kind === 'PART' && l.item && (
          <div className="text-[11px] text-slate-400">
            {l.item.sku} · {l.issuedQty > 0 ? <span className="text-emerald-600">taken from stock</span> : <span>{l.item.quantity} {l.item.unit} in stock</span>}
          </div>
        )}
      </td>
      <td className="py-2 text-right text-sm tabular-nums text-slate-500">{l.quantity}</td>
      <td className="py-2 text-right text-sm tabular-nums text-slate-500">{money(l.rate)}</td>
      <td className="py-2 pr-4 text-right text-sm font-medium tabular-nums text-slate-800">{money(l.amount)}</td>
      {editable && (
        <td className="w-8 py-2 pr-3 print:hidden">
          <button onClick={() => { if (confirm(`Remove “${l.description}”?`)) void save(`/lines/${l.id}`, undefined, 'DELETE'); }} className="text-slate-300 hover:text-red-600" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
        </td>
      )}
    </tr>
  );
  const head = (label: string) => (
    <tr><td colSpan={6} className="bg-slate-50/70 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</td></tr>
  );

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <h2 className="text-sm font-semibold text-slate-900">Estimate &amp; work</h2>
        {j.approvedAt ? (
          <span className="inline-flex items-center gap-1 text-xs text-emerald-700"><ThumbsUp className="h-3.5 w-3.5" /> Approved {fmtDateTime(j.approvedAt)} · {j.approvedBy}</span>
        ) : (
          j.status === 'REJECTED' && <span className="text-xs font-medium text-red-600">Rejected by the customer</span>
        )}
      </div>
      <table className="wrap-cells w-full">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-slate-400">
            {canTick && <th className="w-8 py-2 pl-4" />}
            <th className={cn('py-2 font-medium', canTick ? 'pl-2' : 'pl-4')}>Item</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Rate</th>
            <th className="py-2 pr-4 text-right font-medium">Amount</th>
            {editable && <th className="w-8 print:hidden" />}
          </tr>
        </thead>
        <tbody>
          {!j.lines.length && <tr><td colSpan={6} className="px-4 py-6 text-center text-sm text-slate-400">No work added yet. Add labour and parts to build the estimate.</td></tr>}
          {labour.length > 0 && head('Labour')}
          {labour.map((l) => <Row key={l.id} l={l} />)}
          {partLines.length > 0 && head('Spare parts')}
          {partLines.map((l) => <Row key={l.id} l={l} />)}
        </tbody>
      </table>

      <div className="flex flex-col items-end gap-1 border-t border-slate-100 px-4 py-3 text-sm">
        <div className="flex w-64 justify-between text-slate-500"><span>Subtotal</span><span className="tabular-nums">{money(j.subtotal)}</span></div>
        <div className="flex w-64 items-center justify-between text-slate-500">
          <span>Discount</span>
          {editable && discount !== null ? (
            <span className="flex items-center gap-1">
              <Input type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} className="h-7 w-24 text-right" autoFocus />
              <button className="text-cyan-700" onClick={() => { void save('', { discount: Number(discount) || 0 }, 'PATCH'); setDiscount(null); }}><Check className="h-4 w-4" /></button>
            </span>
          ) : (
            <button disabled={!editable} onClick={() => setDiscount(String(j.discount))} className={cn('tabular-nums', editable && 'text-cyan-700 hover:underline')}>{j.discount ? `− ${money(j.discount)}` : editable ? 'Add' : money(0)}</button>
          )}
        </div>
        <div className="flex w-64 justify-between text-slate-500"><span>GST {j.taxRate}%</span><span className="tabular-nums">{money(j.taxAmount)}</span></div>
        <div className="flex w-64 justify-between border-t border-slate-100 pt-1 text-base font-bold text-slate-900"><span>Total</span><span className="tabular-nums">{money(j.total)}</span></div>
      </div>

      {editable && (
        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-3 print:hidden">
          {afterApproval && <p className="mb-2 text-xs text-amber-700">Adding work now sends a revised estimate to the customer for approval.</p>}
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
              {(['LABOUR', 'PART'] as const).map((k) => (
                <button key={k} onClick={() => { setKind(k); setF({ description: '', itemId: '', quantity: '1', rate: '' }); }} className={cn('rounded-md px-2.5 py-1.5 text-xs font-medium', kind === k ? 'bg-slate-900 text-white' : 'text-slate-600')}>
                  {k === 'LABOUR' ? 'Labour' : 'Part'}
                </button>
              ))}
            </div>
            {kind === 'LABOUR' ? (
              <div className="min-w-[200px] flex-1">
                <Input list="auto-services" value={f.description} onChange={(e) => pickService(e.target.value)} placeholder="Work to do, e.g. Brake service" />
                <datalist id="auto-services">{settings?.services.map((s) => <option key={s.name} value={s.name} />)}</datalist>
              </div>
            ) : (
              <Select value={f.itemId} onChange={(e) => pickPart(e.target.value)} className="min-w-[200px] flex-1">
                <option value="">Pick a spare part…</option>
                {parts.map((p) => <option key={p.id} value={p.id} disabled={p.quantity <= 0}>{p.name}{p.sku ? ` · ${p.sku}` : ''} ({p.quantity} {p.unit})</option>)}
              </Select>
            )}
            <Input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} className="w-20" aria-label="Quantity" />
            <Input type="number" value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value })} placeholder="Rate" className="w-28" aria-label="Rate" />
            <Button onClick={add} disabled={act.busy}>Add</Button>
          </div>
          <div className="mt-2"><ErrorNote error={act.error} /></div>
        </div>
      )}
    </Card>
  );
}

// ── Quality check ─────────────────────────────────────────────────────────────
function QcPanel({ j, onChange }: { j: JobCard; onChange: (j: JobCard) => void }) {
  const [items, setItems] = useState(j.qcChecklist.map((label) => ({ label, ok: false })));
  const [remarks, setRemarks] = useState('');
  const act = useAction();
  const allOk = items.every((i) => i.ok);
  const submit = () => act.run(async () => onChange(await api<JobCard>(`/auto/job-cards/${j.id}/qc`, { method: 'POST', body: { items, remarks: remarks.trim() || undefined } })));
  return (
    <Card className="border-violet-200">
      <div className="border-b border-violet-100 bg-violet-50/60 px-4 py-3">
        <h2 className="text-sm font-semibold text-violet-900">Quality check</h2>
        <p className="text-xs text-violet-700">Tick every check that passed. Anything left unticked sends the vehicle back for rework.</p>
      </div>
      <div className="grid gap-2 p-4 sm:grid-cols-2">
        {items.map((it, i) => (
          <label key={it.label} className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm', it.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-700')}>
            <input type="checkbox" checked={it.ok} onChange={(e) => setItems(items.map((x, k) => (k === i ? { ...x, ok: e.target.checked } : x)))} className="h-4 w-4 rounded border-slate-300 text-emerald-600" />
            {it.label}
          </label>
        ))}
      </div>
      <div className="space-y-3 border-t border-slate-100 px-4 py-3">
        <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks (what failed, test-drive notes)" />
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={submit} disabled={act.busy} className={allOk ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'}>
            {allOk ? <><CheckCircle2 className="h-4 w-4" /> Pass: ready for delivery</> : <><Wrench className="h-4 w-4" /> Send back for rework</>}
          </Button>
          <button className="text-xs font-medium text-slate-500 hover:text-slate-700" onClick={() => setItems(items.map((x) => ({ ...x, ok: true })))}>Tick all</button>
        </div>
        <ErrorNote error={act.error} />
      </div>
    </Card>
  );
}

function QcResult({ j }: { j: JobCard }) {
  if (!j.qc) return null;
  return (
    <Card className="p-4">
      <SectionTitle>Last quality check</SectionTitle>
      <p className={cn('mb-2 text-sm font-medium', j.qc.passed ? 'text-emerald-700' : 'text-amber-700')}>
        {j.qc.passed ? 'Passed' : 'Sent back for rework'}{j.qcBy ? ` · ${j.qcBy}` : ''} · {fmtDateTime(j.qcAt)}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {j.qc.items.map((i) => (
          <span key={i.label} className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs', i.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>
            {i.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />} {i.label}
          </span>
        ))}
      </div>
      {j.qc.remarks && <p className="mt-2 text-xs text-slate-500">{j.qc.remarks}</p>}
    </Card>
  );
}

// ── Billing ───────────────────────────────────────────────────────────────────
function Billing({ j, onChange }: { j: JobCard; onChange: (j: JobCard) => void }) {
  const { hasPermission } = useSession();
  const money = useMoney();
  const can = hasPermission('auto.billing.manage');
  const [pay, setPay] = useState({ amount: '', method: 'UPI', reference: '' });
  const act = useAction();
  const canInvoice = ['QUALITY_CHECK', 'READY', 'DELIVERED'].includes(j.status);
  if (!j.invoice && (!canInvoice || !can)) return null;
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Receipt className="h-4 w-4 text-slate-400" /> Billing</h2>
        {j.invoice && <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', j.outstanding <= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}>{j.outstanding <= 0 ? 'Paid in full' : `${money(j.outstanding)} due`}</span>}
      </div>
      {!j.invoice ? (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
          <p className="text-sm text-slate-600">Work is finished. Raise the invoice for <b>{money(j.total)}</b>.</p>
          <Button disabled={act.busy} onClick={() => act.run(async () => onChange(await api<JobCard>(`/auto/job-cards/${j.id}/invoice`, { method: 'POST' })))}><Receipt className="h-4 w-4" /> Raise invoice</Button>
        </div>
      ) : (
        <div className="space-y-3 px-4 py-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-50 p-2"><div className="text-[11px] text-slate-500">Invoice {j.invoice.number}</div><div className="font-semibold text-slate-900">{money(j.invoice.total)}</div></div>
            <div className="rounded-lg bg-emerald-50 p-2"><div className="text-[11px] text-emerald-700">Paid</div><div className="font-semibold text-emerald-800">{money(j.invoice.amountPaid)}</div></div>
            <div className={cn('rounded-lg p-2', j.outstanding > 0 ? 'bg-amber-50' : 'bg-slate-50')}><div className="text-[11px] text-slate-500">Balance</div><div className="font-semibold text-slate-900">{money(j.outstanding)}</div></div>
          </div>
          {j.invoice.payments.length > 0 && (
            <ul className="space-y-1 text-xs text-slate-600">
              {j.invoice.payments.map((p) => <li key={p.id} className="flex justify-between"><span>{fmtDate(p.date)} · {p.method}{p.reference ? ` · ${p.reference}` : ''}</span><span className="font-medium tabular-nums">{money(p.amount)}</span></li>)}
            </ul>
          )}
          {can && j.outstanding > 0 && j.invoice.status !== 'VOID' && (
            <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3 print:hidden">
              <Input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} placeholder={String(j.outstanding)} className="w-32" aria-label="Amount" />
              <Select value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} className="w-36">
                {['UPI', 'Cash', 'Card', 'Bank transfer', 'Cheque'].map((m) => <option key={m}>{m}</option>)}
              </Select>
              <Input value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} placeholder="Reference / UTR" className="w-40" />
              <Button
                disabled={act.busy}
                onClick={() => act.run(async () => {
                  onChange(await api<JobCard>(`/auto/job-cards/${j.id}/payments`, { method: 'POST', body: { amount: Number(pay.amount) || j.outstanding, method: pay.method, reference: pay.reference.trim() || undefined } }));
                  setPay({ amount: '', method: pay.method, reference: '' });
                })}
              >
                Record payment
              </Button>
            </div>
          )}
          {j.workshop.paymentInstructions && <p className="text-[11px] text-slate-400">{j.workshop.paymentInstructions}</p>}
        </div>
      )}
      <div className="px-4 pb-3"><ErrorNote error={act.error} /></div>
    </Card>
  );
}

function Deliver({ j, onChange }: { j: JobCard; onChange: (j: JobCard) => void }) {
  const money = useMoney();
  const [note, setNote] = useState('');
  const act = useAction();
  return (
    <Card className="border-emerald-200 bg-emerald-50/40 p-4 print:hidden">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-900"><PackageCheck className="h-4 w-4" /> Hand over to the customer</h2>
      {!j.invoice ? (
        <p className="mt-1 text-sm text-emerald-800">Raise the invoice first, then deliver the vehicle.</p>
      ) : (
        <>
          {j.outstanding > 0 && <p className="mt-1 text-sm text-amber-800">{money(j.outstanding)} is still unpaid. You can still deliver; the balance stays on the customer’s account.</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Handover note (optional)" className="min-w-[200px] flex-1" />
            <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={act.busy} onClick={() => act.run(async () => onChange(await api<JobCard>(`/auto/job-cards/${j.id}/deliver`, { method: 'POST', body: { note: note.trim() || undefined } })))}>
              <Truck className="h-4 w-4" /> Mark delivered
            </Button>
          </div>
        </>
      )}
      <div className="mt-2"><ErrorNote error={act.error} /></div>
    </Card>
  );
}

// ── Side panels ───────────────────────────────────────────────────────────────
function Details({ j, manage, onChange }: { j: JobCard; manage: boolean; onChange: (j: JobCard) => void }) {
  const people = usePeople();
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState({ complaints: j.complaints, inspectionNotes: j.inspectionNotes ?? '', mechanicUserId: j.mechanicUserId ?? '', promisedAt: j.promisedAt ? toLocalInput(j.promisedAt) : '' });
  const act = useAction();
  const save = () =>
    act.run(async () => {
      onChange(await api<JobCard>(`/auto/job-cards/${j.id}`, { method: 'PATCH', body: { complaints: f.complaints.trim() || j.complaints, inspectionNotes: f.inspectionNotes.trim() || null, mechanicUserId: f.mechanicUserId || null, promisedAt: f.promisedAt ? new Date(f.promisedAt).toISOString() : null } }));
      setEditing(false);
    });
  return (
    <Card className="p-4">
      <SectionTitle action={manage && !editing ? <button className="text-xs font-medium text-cyan-700 hover:underline print:hidden" onClick={() => setEditing(true)}>Edit</button> : undefined}>Job details</SectionTitle>
      {editing ? (
        <div className="space-y-2.5">
          <label className="block text-xs text-slate-500">Customer-reported problems<Textarea rows={3} value={f.complaints} onChange={(e) => setF({ ...f, complaints: e.target.value })} /></label>
          <label className="block text-xs text-slate-500">Inspection findings<Textarea rows={3} value={f.inspectionNotes} onChange={(e) => setF({ ...f, inspectionNotes: e.target.value })} /></label>
          <label className="block text-xs text-slate-500">Mechanic
            <Select value={f.mechanicUserId} onChange={(e) => setF({ ...f, mechanicUserId: e.target.value })}>
              <option value="">Unassigned</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role} ({p.openJobs} open)</option>)}
            </Select>
          </label>
          <label className="block text-xs text-slate-500">Promised by<Input type="datetime-local" value={f.promisedAt} onChange={(e) => setF({ ...f, promisedAt: e.target.value })} /></label>
          <div className="flex gap-2"><Button size="sm" onClick={save} disabled={act.busy}>Save</Button><Button size="sm" variant="secondary" onClick={() => setEditing(false)}>Cancel</Button></div>
          <ErrorNote error={act.error} />
        </div>
      ) : (
        <dl className="space-y-2.5 text-sm">
          <div><dt className="text-xs text-slate-500">Reported problems</dt><dd className="whitespace-pre-line text-slate-800">{j.complaints}</dd></div>
          <div><dt className="text-xs text-slate-500">Inspection findings</dt><dd className="whitespace-pre-line text-slate-800">{j.inspectionNotes || <span className="text-slate-400">—</span>}</dd></div>
          <div className="grid grid-cols-2 gap-2">
            <div><dt className="text-xs text-slate-500">Mechanic</dt><dd className="font-medium text-slate-800">{j.mechanic ?? <span className="font-normal text-slate-400">Unassigned</span>}</dd></div>
            <div><dt className="text-xs text-slate-500">Advisor</dt><dd className="text-slate-800">{j.advisor ?? '—'}</dd></div>
            <div><dt className="text-xs text-slate-500">Promised</dt><dd className="text-slate-800">{fmtDateTime(j.promisedAt)}</dd></div>
            <div><dt className="text-xs text-slate-500">{j.deliveredAt ? 'Delivered' : 'Completed'}</dt><dd className="text-slate-800">{fmtDateTime(j.deliveredAt ?? j.completedAt)}</dd></div>
          </div>
          {j.appointment && <div><dt className="text-xs text-slate-500">Booking</dt><dd className="text-slate-800">{j.appointment.service} · {fmtDateTime(j.appointment.scheduledAt)}</dd></div>}
        </dl>
      )}
    </Card>
  );
}

function Timeline({ j }: { j: JobCard }) {
  return (
    <Card className="p-4">
      <SectionTitle>History</SectionTitle>
      <ol className="relative space-y-3 border-l border-slate-200 pl-4">
        {[...j.events].reverse().map((e) => (
          <li key={e.id} className="relative">
            <span className={cn('absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-2 ring-white', e.action === 'rejected' || e.action === 'qc_failed' ? 'bg-red-500' : e.action === 'approved' || e.action === 'qc_passed' || e.action === 'delivered' ? 'bg-emerald-500' : e.action === 'payment' || e.action === 'invoiced' ? 'bg-cyan-500' : 'bg-slate-400')} />
            <div className="text-sm text-slate-800">{e.note ?? e.status}</div>
            <div className="text-[11px] text-slate-400">{fmtDateTime(e.createdAt)}{e.actorName ? ` · ${e.actorName}` : ''}</div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
