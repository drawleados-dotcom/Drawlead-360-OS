'use client';

import { useState } from 'react';
import { AlertTriangle, PackagePlus, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Medicine, Prescription, fmtDateTime } from '@/lib/health-types';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, clean, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { cn } from '@/lib/cn';

type Tab = 'queue' | 'stock' | 'history';

export default function PharmacyPage() {
  const { hasPermission } = useSession();
  const [tab, setTab] = useState<Tab>(hasPermission('health.prescription.read') ? 'queue' : 'stock');
  const [q, setQ] = useState('');
  const meds = useApiData<Medicine[]>(`/health/pharmacy/medicines${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const rxs = useApiData<(Prescription & { patient: { id: string; uhid: string; name: string; allergies: string | null } })[]>(
    tab === 'queue' && hasPermission('health.prescription.read') ? '/health/prescriptions' : null,
  );
  const history = useApiData<{ id: string; dispensedAt: string; total: number; items: { name: string; batchNo: string; quantity: number }[]; patient: { uhid: string; name: string } | null }[]>(
    tab === 'history' ? '/health/pharmacy/dispenses' : null,
  );
  const [dispenseRx, setDispenseRx] = useState<Prescription & { patient: { id: string; name: string; allergies: string | null } } | null>(null);
  const [receive, setReceive] = useState<string | null>(null);
  const [addMed, setAddMed] = useState(false);
  const money = useMoney();
  const pending = (rxs.data ?? []).filter((r) => r.status === 'ACTIVE' || r.status === 'PARTIALLY_DISPENSED');
  const low = (meds.data ?? []).filter((m) => m.lowStock).length;
  const expiring = (meds.data ?? []).filter((m) => m.expiringSoon).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Pharmacy</h1>
          <p className="text-sm text-slate-500">Dispensing uses first-expiry-first-out; expired batches are never sold.</p>
        </div>
        <div className="flex gap-2">
          {low > 0 && <Badge className="bg-red-50 text-red-700">{low} low stock</Badge>}
          {expiring > 0 && <Badge className="bg-amber-50 text-amber-800">{expiring} expiring ≤60 days</Badge>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {([['queue', `To dispense (${pending.length})`], ['stock', 'Stock'], ['history', 'Dispensed']] as const)
            .filter(([k]) => k !== 'queue' || hasPermission('health.prescription.read'))
            .map(([k, label]) => (
              <button key={k} onClick={() => setTab(k)} className={cn('rounded-md px-3 py-1.5 text-sm font-medium', tab === k ? 'bg-teal-600 text-white' : 'text-slate-600')}>{label}</button>
            ))}
        </div>
        {tab === 'stock' && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input className="h-9 w-56 pl-9" placeholder="Brand or generic…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            {hasPermission('health.pharmacy.manage') && (
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" onClick={() => setReceive('')}><PackagePlus className="h-4 w-4" /> Receive stock</Button>
                <Button onClick={() => setAddMed(true)}><Plus className="h-4 w-4" /> New medicine</Button>
              </div>
            )}
          </>
        )}
      </div>

      {tab === 'queue' && (
        <StateCard loading={rxs.loading} error={rxs.error} forbidden={rxs.forbidden} empty={pending.length === 0} emptyText="No prescriptions waiting.">
          <div className="grid gap-3 md:grid-cols-2">
            {pending.map((rx) => (
              <Card key={rx.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800">{rx.patient.name} <span className="text-xs font-normal text-slate-400">{rx.patient.uhid}</span></div>
                    <div className="text-xs text-slate-500">{rx.number} · {rx.doctor?.name} · {fmtDateTime(rx.issuedAt)}</div>
                  </div>
                  <StatusBadge status={rx.status} />
                </div>
                {rx.patient.allergies && <p className="mt-2 flex items-center gap-1 text-xs font-medium text-red-700"><AlertTriangle className="h-3.5 w-3.5" /> Allergy: {rx.patient.allergies}</p>}
                <ul className="mt-2 space-y-0.5 text-sm text-slate-700">
                  {rx.items.map((i, k) => <li key={k}>• {i.name} — {i.frequency ?? ''} {i.durationDays ? `× ${i.durationDays}d` : ''} <span className="text-slate-400">qty {i.quantity ?? '—'}</span></li>)}
                </ul>
                {hasPermission('health.pharmacy.dispense') && <Button size="sm" className="mt-3" onClick={() => setDispenseRx(rx)}>Dispense</Button>}
              </Card>
            ))}
          </div>
        </StateCard>
      )}

      {tab === 'stock' && (
        <StateCard loading={meds.loading} error={meds.error} forbidden={meds.forbidden} empty={meds.data?.length === 0} emptyText="No medicines yet.">
          <Table head={['Medicine', 'Form', 'In stock', 'Reorder at', 'Next expiry', 'MRP', '']}>
            {meds.data?.map((m) => (
              <tr key={m.id} className={m.isActive ? '' : 'opacity-50'}>
                <Td><div className="font-medium text-slate-800">{m.name} {m.strength}</div><div className="text-xs text-slate-400">{m.genericName}</div></Td>
                <Td>{m.form ?? '—'}</Td>
                <Td className={cn('font-semibold', m.lowStock ? 'text-red-600' : 'text-slate-800')}>
                  {m.stock} {m.unit}{m.stock === 1 ? '' : 's'} {m.lowStock && <AlertTriangle className="ml-1 inline h-3.5 w-3.5" />}
                  {m.expiredQty > 0 && <div className="text-xs font-normal text-red-500">{m.expiredQty} expired (quarantine)</div>}
                </Td>
                <Td>{m.reorderLevel || '—'}</Td>
                <Td className={m.expiringSoon ? 'font-semibold text-amber-700' : ''}>{fmtDate(m.nextExpiry)}</Td>
                <Td>{money(m.mrp)}</Td>
                <Td>{hasPermission('health.pharmacy.manage') && <button onClick={() => setReceive(m.id)} className="text-xs font-medium text-brand-600">+ Batch</button>}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      {tab === 'history' && (
        <StateCard loading={history.loading} error={history.error} empty={history.data?.length === 0} emptyText="Nothing dispensed yet.">
          <Table head={['When', 'Patient', 'Items', 'Total']}>
            {history.data?.map((d) => (
              <tr key={d.id}>
                <Td className="whitespace-nowrap">{fmtDateTime(d.dispensedAt)}</Td>
                <Td>{d.patient ? `${d.patient.name} (${d.patient.uhid})` : 'Counter sale'}</Td>
                <Td className="text-xs">{d.items.map((i) => `${i.name} ×${i.quantity} [${i.batchNo}]`).join(', ')}</Td>
                <Td className="font-semibold text-slate-800">{money(d.total)}</Td>
              </tr>
            ))}
          </Table>
        </StateCard>
      )}

      {dispenseRx && <DispenseModal rx={dispenseRx} meds={meds.data ?? []} onClose={() => setDispenseRx(null)} onDone={() => { setDispenseRx(null); void rxs.reload(); void meds.reload(); }} />}
      {receive !== null && <ReceiveModal medicineId={receive} meds={meds.data ?? []} onClose={() => setReceive(null)} onDone={() => { setReceive(null); void meds.reload(); }} />}
      {addMed && <AddMedicineModal onClose={() => setAddMed(false)} onDone={() => { setAddMed(false); void meds.reload(); }} />}
    </div>
  );
}

function DispenseModal({ rx, meds, onClose, onDone }: { rx: Prescription & { patient: { id: string; name: string; allergies: string | null } }; meds: Medicine[]; onClose: () => void; onDone: () => void }) {
  const money = useMoney();
  const [lines, setLines] = useState(rx.items.filter((i) => i.medicineId).map((i) => ({ medicineId: i.medicineId!, quantity: String(i.quantity ?? 1) })));
  const [bill, setBill] = useState(true);
  const { busy, error, run } = useAction();
  const total = lines.reduce((s, l) => s + (meds.find((m) => m.id === l.medicineId)?.mrp ?? 0) * (Number(l.quantity) || 0), 0);
  const unmatched = rx.items.filter((i) => !i.medicineId);
  return (
    <Modal open onClose={onClose} title={`Dispense ${rx.number} · ${rx.patient.name}`}>
      <div className="space-y-3">
        {rx.patient.allergies && <p className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700"><AlertTriangle className="h-4 w-4" /> Allergy: {rx.patient.allergies}</p>}
        {lines.map((l, i) => {
          const m = meds.find((x) => x.id === l.medicineId);
          return (
            <div key={i} className="flex items-center gap-2 text-sm">
              <span className="flex-1">{m ? `${m.name} ${m.strength ?? ''}` : 'Unknown'} <span className="text-xs text-slate-400">({m?.stock ?? 0} in stock)</span></span>
              <Input type="number" min={0} className="h-8 w-20" value={l.quantity} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
            </div>
          );
        })}
        {unmatched.length > 0 && <p className="text-xs text-amber-700">Not in pharmacy stock (dispense elsewhere): {unmatched.map((u) => u.name).join(', ')}</p>}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bill} onChange={(e) => setBill(e.target.checked)} /> Raise pharmacy bill · <b>{money(total)}</b></label>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || lines.every((l) => !Number(l.quantity))} onClick={async () => {
            const items = lines.filter((l) => Number(l.quantity) > 0).map((l) => ({ medicineId: l.medicineId, quantity: Number(l.quantity) }));
            if (await run(() => api('/health/pharmacy/dispense', { method: 'POST', body: { prescriptionId: rx.id, items, bill } }))) onDone();
          }}>{busy ? 'Dispensing…' : 'Dispense'}</Button>
        </div>
      </div>
    </Modal>
  );
}

function ReceiveModal({ medicineId, meds, onClose, onDone }: { medicineId: string; meds: Medicine[]; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ medicineId, batchNo: '', expiryDate: '', quantity: '', costPrice: '', supplier: '' });
  const { busy, error, run } = useAction();
  return (
    <Modal open onClose={onClose} title="Receive stock (new batch)">
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/health/pharmacy/batches', { method: 'POST', body: clean(form, ['quantity', 'costPrice']) }))) onDone(); }} className="grid gap-3 sm:grid-cols-2">
        <Field label="Medicine" className="sm:col-span-2">
          <Select required value={form.medicineId} onChange={(e) => setForm({ ...form, medicineId: e.target.value })}>
            <option value="">Select…</option>{meds.map((m) => <option key={m.id} value={m.id}>{m.name} {m.strength}</option>)}
          </Select>
        </Field>
        <Field label="Batch no."><Input required value={form.batchNo} onChange={(e) => setForm({ ...form, batchNo: e.target.value })} /></Field>
        <Field label="Expiry date"><Input required type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></Field>
        <Field label="Quantity"><Input required type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></Field>
        <Field label="Cost price / unit"><Input type="number" min={0} value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} /></Field>
        <Field label="Supplier" className="sm:col-span-2"><Input value={form.supplier} onChange={(e) => setForm({ ...form, supplier: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>Receive</Button></div>
      </form>
    </Modal>
  );
}

function AddMedicineModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: '', genericName: '', form: 'Tablet', strength: '', unit: 'tablet', mrp: '', reorderLevel: '' });
  const { busy, error, run } = useAction();
  return (
    <Modal open onClose={onClose} title="New medicine">
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/health/pharmacy/medicines', { method: 'POST', body: clean(form, ['mrp', 'reorderLevel']) }))) onDone(); }} className="grid gap-3 sm:grid-cols-2">
        <Field label="Brand name"><Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Generic name"><Input value={form.genericName} onChange={(e) => setForm({ ...form, genericName: e.target.value })} /></Field>
        <Field label="Form"><Select value={form.form} onChange={(e) => setForm({ ...form, form: e.target.value })}>{['Tablet', 'Capsule', 'Syrup', 'Injection', 'Ointment', 'Drops', 'Inhaler', 'Sachet'].map((f) => <option key={f}>{f}</option>)}</Select></Field>
        <Field label="Strength"><Input value={form.strength} onChange={(e) => setForm({ ...form, strength: e.target.value })} placeholder="500 mg" /></Field>
        <Field label="Selling unit"><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
        <Field label="MRP per unit"><Input type="number" min={0} value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} /></Field>
        <Field label="Reorder level"><Input type="number" min={0} value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>Save</Button></div>
      </form>
    </Modal>
  );
}
