'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AlertTriangle, ArrowLeft, FlaskConical, Lock, Plus, Printer, Save, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Encounter, Medicine, RxItem, ageLabel, fmtDateTime } from '@/lib/health-types';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, fmtDate, useAction, useApiData } from '@/components/kit';
import { LabOrderModal } from '@/components/health-modals';

const FREQUENCIES = ['1-0-0', '0-0-1', '1-0-1', '1-1-1', '0-1-0', 'SOS', 'Once a week'];

export default function EncounterPage() {
  const { id } = useParams<{ id: string }>();
  const { user, hasPermission } = useSession();
  const { data: enc, loading, error, forbidden, reload } = useApiData<Encounter>(`/health/encounters/${id}`);
  const { data: meds } = useApiData<Medicine[]>(hasPermission('health.pharmacy.read') ? '/health/pharmacy/medicines' : null);
  const [notes, setNotes] = useState({ chiefComplaint: '', history: '', examination: '', diagnosis: '', plan: '', followUpDate: '' });
  const [rx, setRx] = useState<(RxItem & { key: number })[]>([]);
  const [advice, setAdvice] = useState('');
  const [labOpen, setLabOpen] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const { busy, error: actionError, run } = useAction();

  useEffect(() => {
    if (!enc) return;
    setNotes({
      chiefComplaint: enc.chiefComplaint ?? '', history: enc.history ?? '', examination: enc.examination ?? '',
      diagnosis: enc.diagnosis ?? '', plan: enc.plan ?? '', followUpDate: enc.followUpDate?.slice(0, 10) ?? '',
    });
  }, [enc]);

  const signed = enc?.status === 'SIGNED';
  const isMine = !!enc && enc.doctor && user && hasPermission('health.emr.write');
  const editable = !signed && isMine;

  async function save() {
    if (await run(() => api(`/health/encounters/${id}`, { method: 'PATCH', body: { ...notes, followUpDate: notes.followUpDate || null } }))) {
      setSaved('Saved ✓');
      void reload();
    }
  }
  async function sign() {
    if (!window.confirm('Sign and lock this consultation note? It cannot be edited afterwards.')) return;
    const ok = await run(async () => {
      await api(`/health/encounters/${id}`, { method: 'PATCH', body: { ...notes, followUpDate: notes.followUpDate || null } });
      return api(`/health/encounters/${id}/sign`, { method: 'POST' });
    });
    if (ok) void reload();
  }
  async function prescribe() {
    const items = rx.filter((r) => r.name.trim()).map(({ key: _k, ...r }) => r);
    if (items.length === 0) return;
    const res = await run(() =>
      api<{ number: string }>('/health/prescriptions', { method: 'POST', body: { patientId: enc!.patientId, encounterId: id, items, ...(advice ? { advice } : {}) } }),
    );
    if (res) { setRx([]); setAdvice(''); setSaved(`Prescription ${res.number} issued ✓`); void reload(); }
  }
  function addMed(m?: Medicine) {
    setRx([...rx, { key: Date.now(), medicineId: m?.id, name: m ? `${m.name} ${m.strength ?? ''}`.trim() : '', dose: m?.strength ?? '', frequency: '1-0-1', durationDays: 5, quantity: 10 }]);
  }

  return (
    <div className="space-y-5">
      {enc && (
        <Link href={`/health/patients/${enc.patientId}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800 print:hidden">
          <ArrowLeft className="h-4 w-4" /> Patient record
        </Link>
      )}
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {enc && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-400">Consultation · {fmtDateTime(enc.visitAt)}</div>
                  <h1 className="text-lg font-bold text-slate-900">{enc.patient?.name} <span className="text-sm font-normal text-slate-500">{enc.patient?.uhid} · {enc.patient && ageLabel(enc.patient)}{enc.patient?.bloodGroup ? ` · ${enc.patient.bloodGroup}` : ''}</span></h1>
                  <div className="text-sm text-slate-500">{enc.doctor?.name}{enc.doctor?.registrationNo ? ` · Reg. ${enc.doctor.registrationNo}` : ''}</div>
                </div>
                <div className="flex items-center gap-2 print:hidden">
                  <StatusBadge status={enc.status} label={signed ? `Signed ${fmtDate(enc.signedAt)}` : 'Draft'} />
                  <Button size="sm" variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
                </div>
              </div>
              {enc.patient?.allergies && (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                  <AlertTriangle className="h-4 w-4" /> Allergies: {enc.patient.allergies}
                </div>
              )}
            </Card>

            <div className="grid gap-6 lg:grid-cols-5">
              <div className="space-y-4 lg:col-span-3">
                <SectionTitle>{signed ? <span className="inline-flex items-center gap-1"><Lock className="h-4 w-4" /> Clinical notes (locked)</span> : 'Clinical notes'}</SectionTitle>
                <Card className="space-y-4 p-5">
                  {([
                    ['chiefComplaint', 'Chief complaint', 2], ['history', 'History', 3], ['examination', 'Examination', 3],
                    ['diagnosis', 'Diagnosis', 2], ['plan', 'Plan / advice', 3],
                  ] as const).map(([k, label, rows]) => (
                    <Field key={k} label={label}>
                      {editable ? (
                        <Textarea rows={rows} value={notes[k]} onChange={(e) => { setSaved(null); setNotes({ ...notes, [k]: e.target.value }); }} />
                      ) : (
                        <p className="whitespace-pre-wrap rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-800">{notes[k] || '—'}</p>
                      )}
                    </Field>
                  ))}
                  <Field label="Follow-up date" className="max-w-xs">
                    {editable ? <Input type="date" value={notes.followUpDate} onChange={(e) => setNotes({ ...notes, followUpDate: e.target.value })} />
                      : <p className="text-sm text-slate-800">{fmtDate(notes.followUpDate || null)}</p>}
                  </Field>
                  <ErrorNote error={actionError} />
                  {saved && <p className="text-sm font-medium text-emerald-700">{saved}</p>}
                  {editable && (
                    <div className="flex justify-end gap-2 print:hidden">
                      <Button variant="secondary" onClick={save} disabled={busy}><Save className="h-4 w-4" /> Save draft</Button>
                      <Button onClick={sign} disabled={busy}><Lock className="h-4 w-4" /> Sign &amp; complete</Button>
                    </div>
                  )}
                  {!isMine && !signed && <p className="text-xs text-slate-400">Only the treating doctor can edit this note.</p>}
                </Card>
              </div>

              <div className="space-y-4 lg:col-span-2">
                <SectionTitle>Prescriptions</SectionTitle>
                {enc.prescriptions?.map((p) => (
                  <Card key={p.id} className="p-4 text-sm">
                    <div className="flex justify-between"><span className="font-semibold text-slate-800">℞ {p.number}</span><StatusBadge status={p.status} /></div>
                    <ol className="mt-2 list-inside list-decimal space-y-0.5 text-slate-700">
                      {p.items.map((i, k) => <li key={k}><b>{i.name}</b> {i.frequency ? `· ${i.frequency}` : ''} {i.durationDays ? `· ${i.durationDays} days` : ''} {i.quantity ? `(qty ${i.quantity})` : ''}{i.instructions ? ` — ${i.instructions}` : ''}</li>)}
                    </ol>
                    {p.advice && <p className="mt-2 text-slate-500">Advice: {p.advice}</p>}
                  </Card>
                ))}
                {hasPermission('health.prescription.write') && isMine && (
                  <Card className="space-y-3 p-4 print:hidden">
                    <div className="flex flex-wrap gap-2">
                      <select className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm" value="" onChange={(e) => { const m = meds?.find((x) => x.id === e.target.value); if (m) addMed(m); }}>
                        <option value="">+ Add from pharmacy stock…</option>
                        {meds?.filter((m) => m.isActive).map((m) => <option key={m.id} value={m.id}>{m.name} {m.strength} ({m.genericName}) · {m.stock} in stock</option>)}
                      </select>
                      <Button size="sm" variant="secondary" className="h-9" onClick={() => addMed()}><Plus className="h-4 w-4" /> Other</Button>
                    </div>
                    {rx.map((r, i) => (
                      <div key={r.key} className="space-y-1 rounded-lg border border-slate-200 p-2">
                        <div className="flex gap-1">
                          <Input className="h-8" placeholder="Medicine" value={r.name} onChange={(e) => setRx(rx.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                          <button onClick={() => setRx(rx.filter((_, j) => j !== i))} className="px-1 text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <select className="h-8 rounded-lg border border-slate-300 px-1 text-xs" value={r.frequency} onChange={(e) => setRx(rx.map((x, j) => (j === i ? { ...x, frequency: e.target.value } : x)))}>
                            {FREQUENCIES.map((f) => <option key={f}>{f}</option>)}
                          </select>
                          <Input className="h-8 text-xs" type="number" min={1} placeholder="Days" value={r.durationDays ?? ''} onChange={(e) => setRx(rx.map((x, j) => (j === i ? { ...x, durationDays: Number(e.target.value) || undefined } : x)))} />
                          <Input className="h-8 text-xs" type="number" min={1} placeholder="Qty" value={r.quantity ?? ''} onChange={(e) => setRx(rx.map((x, j) => (j === i ? { ...x, quantity: Number(e.target.value) || undefined } : x)))} />
                        </div>
                        <Input className="h-8 text-xs" placeholder="Instructions (e.g. after food)" value={r.instructions ?? ''} onChange={(e) => setRx(rx.map((x, j) => (j === i ? { ...x, instructions: e.target.value } : x)))} />
                      </div>
                    ))}
                    {rx.length > 0 && (
                      <>
                        <Input placeholder="General advice" value={advice} onChange={(e) => setAdvice(e.target.value)} />
                        <Button className="w-full" onClick={prescribe} disabled={busy}>Issue prescription</Button>
                      </>
                    )}
                  </Card>
                )}

                <SectionTitle action={hasPermission('health.lab.order') && <button onClick={() => setLabOpen(true)} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 print:hidden"><FlaskConical className="h-3.5 w-3.5" /> Order tests</button>}>
                  Investigations
                </SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {(enc.labOrders ?? []).length === 0 && <p className="p-4 text-center text-sm text-slate-400">No tests ordered.</p>}
                  {enc.labOrders?.map((o) => (
                    <div key={o.id} className="p-3 text-sm">
                      <div className="flex justify-between"><span className="font-medium">{o.number}</span><StatusBadge status={o.status} /></div>
                      {o.items.map((i) => <div key={i.id} className="flex justify-between text-slate-600"><span>{i.name}</span><span>{i.result ?? '…'}</span></div>)}
                    </div>
                  ))}
                </Card>
              </div>
            </div>
            {labOpen && <LabOrderModal patientId={enc.patientId} encounterId={enc.id} onClose={() => setLabOpen(false)} onSaved={() => { setLabOpen(false); void reload(); }} />}
          </>
        )}
      </StateCard>
    </div>
  );
}
