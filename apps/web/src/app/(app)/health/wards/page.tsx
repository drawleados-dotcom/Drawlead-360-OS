'use client';

import { useState } from 'react';
import Link from 'next/link';
import { BedDouble, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { BedBoardWard, ageLabel, fmtDateTime } from '@/lib/health-types';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, clean, useAction, useApiData, useMoney } from '@/components/kit';
import { cn } from '@/lib/cn';

type Bed = BedBoardWard['beds'][number];
const BED_STYLE: Record<string, string> = {
  AVAILABLE: 'border-emerald-200 bg-emerald-50 hover:border-emerald-400',
  OCCUPIED: 'border-blue-200 bg-blue-50 hover:border-blue-400',
  CLEANING: 'border-amber-200 bg-amber-50 hover:border-amber-400',
  MAINTENANCE: 'border-slate-200 bg-slate-100 hover:border-slate-400',
};

export default function WardsPage() {
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data, loading, error, forbidden, reload } = useApiData<BedBoardWard[]>('/health/ipd/board');
  const [bed, setBed] = useState<{ ward: BedBoardWard; bed: Bed } | null>(null);
  const [addWard, setAddWard] = useState(false);
  const all = (data ?? []).flatMap((w) => w.beds);
  const count = (s: string) => all.filter((b) => b.status === s).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Wards &amp; Beds</h1>
          <p className="text-sm text-slate-500">Live bed board. Click a bed to admit, transfer or discharge. Admit new patients from their profile.</p>
        </div>
        {hasPermission('health.settings.manage') && <Button onClick={() => setAddWard(true)}><Plus className="h-4 w-4" /> Add ward</Button>}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <span className="text-emerald-700">● Available <b>{count('AVAILABLE')}</b></span>
        <span className="text-blue-700">● Occupied <b>{count('OCCUPIED')}</b></span>
        <span className="text-amber-700">● Cleaning <b>{count('CLEANING')}</b></span>
        <span className="text-slate-500">● Maintenance <b>{count('MAINTENANCE')}</b></span>
        <span className="text-slate-500">Occupancy <b>{all.length ? Math.round((count('OCCUPIED') / all.length) * 100) : 0}%</b></span>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No wards configured yet.">
        {data?.map((w) => (
          <Card key={w.id} className="p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <div className="font-semibold text-slate-800">{w.name} <span className="text-xs font-normal text-slate-400">{w.type}{w.floor ? ` · Floor ${w.floor}` : ''} · {money(w.dailyRate)}/day</span></div>
              <span className="text-xs text-slate-500">{w.occupied}/{w.beds.length} occupied</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {w.beds.map((b) => (
                <button key={b.id} onClick={() => setBed({ ward: w, bed: b })} className={cn('rounded-lg border p-2.5 text-left transition-colors', BED_STYLE[b.status])}>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700"><span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" />{b.label}</span></div>
                  {b.admission ? (
                    <div className="mt-1">
                      <div className="truncate text-sm font-medium text-slate-900">{b.admission.patient.name}</div>
                      <div className="truncate text-[11px] text-slate-500">{ageLabel(b.admission.patient)} · {b.admission.doctor?.name ?? ''}</div>
                    </div>
                  ) : (
                    <div className="mt-1 text-xs capitalize text-slate-500">{b.status.toLowerCase()}</div>
                  )}
                </button>
              ))}
            </div>
          </Card>
        ))}
      </StateCard>
      {bed && <BedModal ward={bed.ward} bed={bed.bed} board={data ?? []} onClose={() => setBed(null)} onChanged={() => { setBed(null); void reload(); }} />}
      {addWard && <AddWardModal onClose={() => setAddWard(false)} onDone={() => { setAddWard(false); void reload(); }} />}
    </div>
  );
}

function BedModal({ ward, bed, board, onClose, onChanged }: { ward: BedBoardWard; bed: Bed; board: BedBoardWard[]; onClose: () => void; onChanged: () => void }) {
  const { hasPermission } = useSession();
  const canManage = hasPermission('health.ipd.manage');
  const [mode, setMode] = useState<'view' | 'transfer' | 'discharge'>('view');
  const [target, setTarget] = useState('');
  const [summary, setSummary] = useState('');
  const [bill, setBill] = useState(true);
  const [result, setResult] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const a = bed.admission;
  const setStatus = async (status: string) => { if (await run(() => api(`/health/ipd/beds/${bed.id}`, { method: 'PATCH', body: { status } }))) onChanged(); };

  return (
    <Modal open onClose={onClose} title={`${ward.name} · Bed ${bed.label}`}>
      <div className="space-y-4">
        {a ? (
          <div className="rounded-lg bg-blue-50 p-3 text-sm">
            <Link href={`/health/patients/${a.patient.id}`} className="font-semibold text-blue-800 hover:underline">{a.patient.name}</Link>
            <div className="text-slate-600">{a.patient.uhid} · {ageLabel(a.patient)} · {a.number}</div>
            <div className="text-slate-600">Admitted {fmtDateTime(a.admittedAt)} · {a.doctor?.name ?? 'No doctor assigned'}</div>
          </div>
        ) : (
          <p className="text-sm text-slate-600">Bed is <b>{bed.status.toLowerCase()}</b>. To admit, open the patient’s profile → Admit.</p>
        )}
        {mode === 'transfer' && a && (
          <div className="flex gap-2">
            <Select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Move to…</option>
              {board.map((w) => (
                <optgroup key={w.id} label={w.name}>{w.beds.filter((b) => b.status === 'AVAILABLE').map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</optgroup>
              ))}
            </Select>
            <Button disabled={!target || busy} onClick={async () => { if (await run(() => api(`/health/ipd/admissions/${a.id}/transfer`, { method: 'POST', body: { bedId: target } }))) onChanged(); }}>Transfer</Button>
          </div>
        )}
        {mode === 'discharge' && a && (
          <div className="space-y-2">
            <Field label="Discharge summary" hint="Stored encrypted"><Textarea rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} /></Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bill} onChange={(e) => setBill(e.target.checked)} /> Raise bed-charges bill (days × ward rate)</label>
            <Button variant="danger" disabled={busy} onClick={async () => {
              const r = await run(() => api<{ days: number; invoiceNumber: string | null }>(`/health/ipd/admissions/${a.id}/discharge`, { method: 'POST', body: { ...clean({ dischargeSummary: summary }), bill } }));
              if (r) setResult(`Discharged after ${r.days} day(s)${r.invoiceNumber ? ` · bill ${r.invoiceNumber}` : ''}. Bed set to cleaning.`);
            }}>Confirm discharge</Button>
          </div>
        )}
        {result && <p className="text-sm font-medium text-emerald-700">{result}</p>}
        <ErrorNote error={error} />
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          {result ? <Button onClick={onChanged}>Done</Button> : canManage && (
            a ? (
              <>
                <Button variant="secondary" onClick={() => setMode('transfer')}>Transfer bed</Button>
                <Button onClick={() => setMode('discharge')}>Discharge</Button>
              </>
            ) : (
              <>
                {bed.status !== 'AVAILABLE' && <Button onClick={() => setStatus('AVAILABLE')} disabled={busy}>Mark available</Button>}
                {bed.status !== 'CLEANING' && <Button variant="secondary" onClick={() => setStatus('CLEANING')} disabled={busy}>Cleaning</Button>}
                {bed.status !== 'MAINTENANCE' && <Button variant="ghost" onClick={() => setStatus('MAINTENANCE')} disabled={busy}>Maintenance</Button>}
              </>
            )
          )}
        </div>
      </div>
    </Modal>
  );
}

function AddWardModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: '', type: 'General', floor: '', dailyRate: '', bedCount: '6', bedPrefix: '' });
  const { busy, error, run } = useAction();
  return (
    <Modal open onClose={onClose} title="Add ward">
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/health/ipd/wards', { method: 'POST', body: clean(form, ['dailyRate', 'bedCount']) }))) onDone(); }} className="grid gap-3 sm:grid-cols-2">
        <Field label="Ward name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{['General', 'Semi-private', 'Private', 'ICU', 'NICU', 'Maternity', 'Day care'].map((t) => <option key={t}>{t}</option>)}</Select></Field>
        <Field label="Floor"><Input value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} /></Field>
        <Field label="Daily rate"><Input type="number" min={0} value={form.dailyRate} onChange={(e) => setForm({ ...form, dailyRate: e.target.value })} /></Field>
        <Field label="Number of beds"><Input type="number" min={0} max={200} value={form.bedCount} onChange={(e) => setForm({ ...form, bedCount: e.target.value })} /></Field>
        <Field label="Bed label prefix" hint="e.g. M → M1, M2…"><Input value={form.bedPrefix} onChange={(e) => setForm({ ...form, bedPrefix: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>Create</Button></div>
      </form>
    </Modal>
  );
}
