'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  Activity, AlertTriangle, ArrowLeft, BedDouble, CalendarPlus, FlaskConical, KeyRound, Lock, Pencil, ShieldCheck, Stethoscope,
} from 'lucide-react';
import { api } from '@/lib/api';
import { LabOrderModal } from '@/components/health-modals';
import { useSession } from '@/lib/session';
import {
  AuditEntry, BedBoardWard, Doctor, GENDER_LABEL, MedicalRecord, PatientDetail, ageLabel, fmtDateTime,
} from '@/lib/health-types';
import { Badge, Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, StatusBadge, Table, Td, clean, fmtDate, useAction, useApiData, useMoney } from '@/components/kit';
import { cn } from '@/lib/cn';

type Tab = 'overview' | 'record' | 'access';

export default function PatientPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data: p, loading, error, forbidden, reload } = useApiData<PatientDetail>(`/health/patients/${id}`);
  const [tab, setTab] = useState<Tab>('overview');
  const [modal, setModal] = useState<null | 'edit' | 'vitals' | 'lab' | 'admit' | 'portal' | 'consent'>(null);
  const { busy, error: actionError, run } = useAction();

  async function startConsult() {
    const enc = await run(() => api<{ id: string }>('/health/encounters', { method: 'POST', body: { patientId: id } }));
    if (enc) router.push(`/health/encounters/${enc.id}`);
  }
  async function anonymize() {
    if (!window.confirm('Permanently anonymise this patient? Identifiers will be erased. This cannot be undone.')) return;
    if (await run(() => api(`/health/patients/${id}/anonymize`, { method: 'POST' }))) void reload();
  }
  async function revokePortal() {
    if (await run(() => api(`/health/patients/${id}/portal`, { method: 'DELETE' }))) void reload();
  }

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'overview', label: 'Overview', show: true },
    { key: 'record', label: 'Medical record', show: hasPermission('health.emr.read') },
    { key: 'access', label: 'Access log', show: hasPermission('health.privacy.manage') },
  ];

  return (
    <div className="space-y-5">
      <Link href="/health/patients" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Patients
      </Link>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {p && (
          <>
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-teal-50 text-lg font-bold text-teal-700">
                    {p.name.split(' ').map((s) => s[0]).slice(0, 2).join('')}
                  </div>
                  <div>
                    <h1 className="text-xl font-bold text-slate-900">{p.name}</h1>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-slate-500">
                      <span className="font-mono">{p.uhid}</span>
                      <span>{ageLabel(p)} · {GENDER_LABEL[p.gender]}</span>
                      {p.bloodGroup && <span>Blood {p.bloodGroup}</span>}
                      {p.phone && <span>{p.phone}</span>}
                      {p.abhaNumber && <span>ABHA {p.abhaNumber}</span>}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {p.user && <Badge className="bg-teal-50 text-teal-700">Portal: {p.user.email}</Badge>}
                      {p.insurer && <Badge className="bg-sky-50 text-sky-700">{p.insurer}{p.policyNumber ? ` · ${p.policyNumber}` : ''}</Badge>}
                      {p.activeAdmission && (
                        <Badge className="bg-blue-50 text-blue-700">Admitted {p.activeAdmission.number} · {p.activeAdmission.bed?.ward.name} {p.activeAdmission.bed?.label}</Badge>
                      )}
                      {p.outstanding > 0 && <Badge className="bg-amber-50 text-amber-800">Due {money(p.outstanding)}</Badge>}
                      {p.anonymizedAt && <Badge className="bg-slate-200 text-slate-600">Anonymised</Badge>}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {hasPermission('health.appointment.manage') && (
                    <Link href={`/health/appointments?book=1&patient=${p.id}`}><Button size="sm" variant="secondary"><CalendarPlus className="h-4 w-4" /> Book</Button></Link>
                  )}
                  {hasPermission('health.vitals.write') && <Button size="sm" variant="secondary" onClick={() => setModal('vitals')}><Activity className="h-4 w-4" /> Vitals</Button>}
                  {hasPermission('health.lab.order') && <Button size="sm" variant="secondary" onClick={() => setModal('lab')}><FlaskConical className="h-4 w-4" /> Order lab</Button>}
                  {hasPermission('health.ipd.manage') && !p.activeAdmission && <Button size="sm" variant="secondary" onClick={() => setModal('admit')}><BedDouble className="h-4 w-4" /> Admit</Button>}
                  {hasPermission('health.emr.write') && <Button size="sm" onClick={startConsult} disabled={busy}><Stethoscope className="h-4 w-4" /> New consultation</Button>}
                </div>
              </div>
              {(p.allergies || p.chronicConditions) && (
                <div className="mt-4 flex flex-wrap gap-3">
                  {p.allergies && (
                    <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                      <AlertTriangle className="h-4 w-4" /> Allergies: {p.allergies}
                    </div>
                  )}
                  {p.chronicConditions && (
                    <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Chronic: {p.chronicConditions}</div>
                  )}
                </div>
              )}
              <div className="mt-3"><ErrorNote error={actionError} /></div>
            </Card>

            <nav className="flex gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-slate-200">
              {tabs.filter((t) => t.show).map((t) => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium', tab === t.key ? 'border-teal-600 text-teal-700' : 'border-transparent text-slate-500 hover:text-slate-800')}>
                  {t.key === 'record' && <Lock className="mr-1 inline h-3.5 w-3.5" />}{t.label}
                </button>
              ))}
            </nav>

            {tab === 'overview' && (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-3 lg:col-span-2">
                  <SectionTitle action={hasPermission('health.patient.manage') && !p.anonymizedAt && (
                    <button onClick={() => setModal('edit')} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600"><Pencil className="h-3.5 w-3.5" /> Edit</button>
                  )}>Profile</SectionTitle>
                  <Card className="grid gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-2">
                    {[
                      ['Date of birth', fmtDate(p.dob)], ['Email', p.email], ['Address', p.address],
                      ['Emergency contact', [p.emergencyName, p.emergencyPhone].filter(Boolean).join(' · ')],
                      ['Insurer / TPA', [p.insurer, p.tpa].filter(Boolean).join(' · ')], ['Policy number', p.policyNumber],
                      ['Registered', fmtDate(p.createdAt)], ['Last visit', fmtDate(p.lastVisitAt)],
                    ].map(([k, v]) => (
                      <div key={k as string}><div className="text-xs text-slate-400">{k}</div><div className="text-slate-800">{v || '—'}</div></div>
                    ))}
                  </Card>
                  <SectionTitle>Upcoming appointments</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {p.upcoming.length === 0 && <p className="p-5 text-center text-sm text-slate-400">None booked.</p>}
                    {p.upcoming.map((a) => (
                      <div key={a.id} className="flex items-center justify-between p-3 text-sm">
                        <span>{fmtDateTime(a.startAt)} · <span className="font-medium">{a.doctor.name}</span> <span className="text-slate-400">{a.reason}</span></span>
                        <StatusBadge status={a.status} />
                      </div>
                    ))}
                  </Card>
                </div>
                <div className="space-y-3">
                  <SectionTitle action={hasPermission('health.patient.manage') && (
                    <button onClick={() => setModal('consent')} className="text-xs font-medium text-brand-600">Record</button>
                  )}>Consent</SectionTitle>
                  <Card className="divide-y divide-slate-50">
                    {(['TREATMENT', 'DATA_PROCESSING', 'DATA_SHARING', 'COMMUNICATION'] as const).map((t) => {
                      const c = p.consentState[t];
                      return (
                        <div key={t} className="flex items-center justify-between p-3 text-sm">
                          <span className="text-slate-700">{t.replace('_', ' ').toLowerCase().replace(/^\w/, (x) => x.toUpperCase())}</span>
                          {c ? <Badge className={c.granted ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}>{c.granted ? 'Given' : 'Withdrawn'}</Badge>
                            : <span className="text-xs text-slate-400">Not recorded</span>}
                        </div>
                      );
                    })}
                  </Card>
                  <SectionTitle>Patient portal</SectionTitle>
                  <Card className="p-4 text-sm">
                    {p.user ? (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-700">{p.user.email}</span>
                        {hasPermission('platform.member.manage') && <button onClick={revokePortal} className="text-xs font-medium text-red-600">Revoke</button>}
                      </div>
                    ) : hasPermission('platform.member.manage') && hasPermission('health.patient.manage') ? (
                      <button onClick={() => setModal('portal')} className="inline-flex items-center gap-1 font-medium text-brand-600"><KeyRound className="h-4 w-4" /> Give portal access</button>
                    ) : (
                      <span className="text-slate-400">No portal access.</span>
                    )}
                  </Card>
                  {hasPermission('health.privacy.manage') && !p.anonymizedAt && (
                    <button onClick={anonymize} className="text-xs text-slate-400 hover:text-red-600">Anonymise patient (DPDP erasure)…</button>
                  )}
                </div>
              </div>
            )}
            {tab === 'record' && <MedicalRecordView patientId={p.id} />}
            {tab === 'access' && <AccessLog patientId={p.id} />}

            {modal === 'edit' && <EditPatient p={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
            {modal === 'vitals' && <VitalsModal patientId={p.id} admissionId={p.activeAdmission?.id} onClose={() => setModal(null)} />}
            {modal === 'lab' && <LabOrderModal patientId={p.id} onClose={() => setModal(null)} onSaved={() => setModal(null)} />}
            {modal === 'admit' && <AdmitModal patientId={p.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
            {modal === 'portal' && <PortalModal p={p} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
            {modal === 'consent' && <ConsentModal patientId={p.id} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
          </>
        )}
      </StateCard>
    </div>
  );
}

// ── Medical record (EMR), with break-the-glass ───────────────────────────────
function MedicalRecordView({ patientId }: { patientId: string }) {
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState('');
  const path = `/health/patients/${patientId}/record${submitted ? `?reason=${encodeURIComponent(submitted)}` : ''}`;
  const { data, loading, error } = useApiData<MedicalRecord>(path);
  const needsReason = !!error && /care team/i.test(error);

  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading record…</Card>;
  if (needsReason) {
    return (
      <Card className="mx-auto max-w-lg border-amber-200 p-6">
        <div className="flex items-center gap-2 font-semibold text-amber-800"><ShieldCheck className="h-5 w-5" /> Restricted record</div>
        <p className="mt-2 text-sm text-slate-600">
          You are not on this patient’s care team. You can still open the record in an emergency — your name, the time and your reason
          will be logged and reviewed (“break the glass”).
        </p>
        <form onSubmit={(e) => { e.preventDefault(); setSubmitted(reason); }} className="mt-4 flex gap-2">
          <Input required minLength={5} placeholder="Reason for access" value={reason} onChange={(e) => setReason(e.target.value)} />
          <Button variant="danger" disabled={reason.trim().length < 5}>Open record</Button>
        </form>
      </Card>
    );
  }
  if (error) return <Card className="p-8 text-center text-sm text-red-600">{error}</Card>;
  if (!data) return null;
  return (
    <div className="space-y-6">
      <p className="flex items-center gap-1 text-xs text-slate-400"><Lock className="h-3.5 w-3.5" /> Clinical notes are encrypted at rest. This view has been recorded in the access log.</p>
      <div>
        <SectionTitle>Consultations ({data.encounters.length})</SectionTitle>
        <div className="space-y-3">
          {data.encounters.length === 0 && <Card className="p-5 text-center text-sm text-slate-400">No consultations yet.</Card>}
          {data.encounters.map((e) => (
            <Link key={e.id} href={`/health/encounters/${e.id}`}>
              <Card className="p-4 transition-shadow hover:shadow-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-slate-800">{fmtDateTime(e.visitAt)} · {e.doctor?.name}</div>
                  <StatusBadge status={e.status} />
                </div>
                {e.chiefComplaint && <p className="mt-1 text-sm text-slate-600"><span className="text-slate-400">Complaint:</span> {e.chiefComplaint}</p>}
                {e.diagnosis && <p className="text-sm text-slate-800"><span className="text-slate-400">Diagnosis:</span> <b>{e.diagnosis}</b></p>}
                {e.plan && <p className="text-sm text-slate-600"><span className="text-slate-400">Plan:</span> {e.plan}</p>}
              </Card>
            </Link>
          ))}
        </div>
      </div>
      {data.vitals.length > 0 && (
        <div>
          <SectionTitle>Vitals</SectionTitle>
          <Table head={['When', 'BP', 'Pulse', 'Temp °F', 'SpO₂', 'Resp', 'Weight', 'Sugar']}>
            {data.vitals.slice(0, 10).map((v) => (
              <tr key={v.id}>
                <Td>{fmtDateTime(v.recordedAt)}</Td>
                <Td className={(v.systolic ?? 0) >= 140 ? 'font-semibold text-red-600' : ''}>{v.systolic ? `${v.systolic}/${v.diastolic}` : '—'}</Td>
                <Td>{v.pulse ?? '—'}</Td>
                <Td className={(v.temperature ?? 0) >= 100.4 ? 'font-semibold text-red-600' : ''}>{v.temperature ?? '—'}</Td>
                <Td className={v.spo2 != null && v.spo2 < 94 ? 'font-semibold text-red-600' : ''}>{v.spo2 ? `${v.spo2}%` : '—'}</Td>
                <Td>{v.respRate ?? '—'}</Td>
                <Td>{v.weightKg ? `${v.weightKg} kg` : '—'}</Td>
                <Td className={(v.bloodSugar ?? 0) > 180 ? 'font-semibold text-red-600' : ''}>{v.bloodSugar ?? '—'}</Td>
              </tr>
            ))}
          </Table>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-2">
        <div>
          <SectionTitle>Prescriptions</SectionTitle>
          <Card className="divide-y divide-slate-50">
            {data.prescriptions.length === 0 && <p className="p-5 text-center text-sm text-slate-400">None.</p>}
            {data.prescriptions.map((rx) => (
              <div key={rx.id} className="p-3 text-sm">
                <div className="flex justify-between"><span className="font-medium text-slate-800">{rx.number} · {fmtDate(rx.issuedAt)}</span><StatusBadge status={rx.status} /></div>
                <ul className="mt-1 list-inside list-disc text-slate-600">
                  {rx.items.map((i, k) => <li key={k}>{i.name} {i.dose ?? ''} — {i.frequency ?? ''} {i.durationDays ? `× ${i.durationDays}d` : ''}</li>)}
                </ul>
              </div>
            ))}
          </Card>
        </div>
        <div>
          <SectionTitle>Lab results</SectionTitle>
          <Card className="divide-y divide-slate-50">
            {data.labOrders.length === 0 && <p className="p-5 text-center text-sm text-slate-400">None.</p>}
            {data.labOrders.map((o) => (
              <div key={o.id} className="p-3 text-sm">
                <div className="flex justify-between"><span className="font-medium text-slate-800">{o.number} · {fmtDate(o.createdAt)}</span><StatusBadge status={o.status} /></div>
                {o.items.map((i) => (
                  <div key={i.id} className="mt-1 flex justify-between gap-2 text-slate-600">
                    <span>{i.name}</span>
                    <span className={cn(i.flag && i.flag !== 'NORMAL' ? 'font-semibold text-red-600' : '')}>
                      {i.result ? `${i.result} ${i.unit ?? ''}` : 'pending'} {i.flag && i.flag !== 'NORMAL' ? `(${i.flag})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </Card>
        </div>
      </div>
      {data.admissions.length > 0 && (
        <div>
          <SectionTitle>Admissions</SectionTitle>
          <Card className="divide-y divide-slate-50">
            {data.admissions.map((a) => (
              <div key={a.id} className="p-3 text-sm">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-800">{a.number} · {fmtDate(a.admittedAt)} → {a.dischargedAt ? fmtDate(a.dischargedAt) : 'present'}</span>
                  <StatusBadge status={a.status} />
                </div>
                {a.reason && <p className="text-slate-600">Reason: {a.reason}</p>}
                {a.dischargeSummary && <p className="text-slate-600">Discharge summary: {a.dischargeSummary}</p>}
              </div>
            ))}
          </Card>
        </div>
      )}
    </div>
  );
}

function AccessLog({ patientId }: { patientId: string }) {
  const { data, loading, error } = useApiData<AuditEntry[]>(`/health/patients/${patientId}/access-log`);
  return (
    <StateCard loading={loading} error={error} empty={data?.length === 0} emptyText="No access recorded yet.">
      <Table head={['When', 'Who', 'Action', 'Details']}>
        {data?.map((a) => (
          <tr key={a.id} className={a.action === 'emr.break_glass' ? 'bg-red-50/60' : ''}>
            <Td className="whitespace-nowrap">{fmtDateTime(a.createdAt)}</Td>
            <Td>{a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : 'System'}</Td>
            <Td><span className={a.action === 'emr.break_glass' ? 'font-semibold text-red-700' : 'text-slate-700'}>{a.action}</span></Td>
            <Td className="text-xs">{a.metadata ? Object.entries(a.metadata).filter(([k]) => k !== 'patientId').map(([k, v]) => `${k}: ${String(v)}`).join(' · ') : ''}</Td>
          </tr>
        ))}
      </Table>
    </StateCard>
  );
}

// ── Modals ───────────────────────────────────────────────────────────────────
function EditPatient({ p, onClose, onSaved }: { p: PatientDetail; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: p.name, phone: p.phone ?? '', email: p.email ?? '', address: p.address ?? '', allergies: p.allergies ?? '',
    chronicConditions: p.chronicConditions ?? '', emergencyName: p.emergencyName ?? '', emergencyPhone: p.emergencyPhone ?? '',
    abhaNumber: p.abhaNumber ?? '', insurer: p.insurer ?? '', policyNumber: p.policyNumber ?? '', tpa: p.tpa ?? '', bloodGroup: p.bloodGroup ?? '',
  });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} size="lg" title={`Edit ${p.uhid}`}>
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => api(`/health/patients/${p.id}`, { method: 'PATCH', body: form }))) onSaved(); }} className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
          <Field key={k} label={k.replace(/([A-Z])/g, ' $1').replace(/^\w/, (x) => x.toUpperCase())}>
            <Input value={form[k]} onChange={set(k)} required={k === 'name'} />
          </Field>
        ))}
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function VitalsModal({ patientId, admissionId, onClose }: { patientId: string; admissionId?: string; onClose: () => void }) {
  const [form, setForm] = useState({ systolic: '', diastolic: '', pulse: '', temperature: '', spo2: '', respRate: '', weightKg: '', heightCm: '', bloodSugar: '', note: '' });
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const nums = ['systolic', 'diastolic', 'pulse', 'temperature', 'spo2', 'respRate', 'weightKg', 'heightCm', 'bloodSugar'] as const;
  return (
    <Modal open onClose={onClose} title="Record vitals">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api('/health/vitals', { method: 'POST', body: { patientId, ...(admissionId ? { admissionId } : {}), ...clean(form, [...nums]) } }))) setSaved(true);
      }} className="grid gap-3 sm:grid-cols-3">
        {([['systolic', 'BP systolic'], ['diastolic', 'BP diastolic'], ['pulse', 'Pulse /min'], ['temperature', 'Temp °F'], ['spo2', 'SpO₂ %'], ['respRate', 'Resp /min'],
          ['weightKg', 'Weight kg'], ['heightCm', 'Height cm'], ['bloodSugar', 'Sugar mg/dL']] as const).map(([k, label]) => (
          <Field key={k} label={label}><Input type="number" step="any" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>
        ))}
        <Field label="Note" className="sm:col-span-3"><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} />{saved && <p className="text-sm font-medium text-emerald-700">Vitals saved ✓</p>}</div>
        <div className="flex justify-end gap-2 sm:col-span-3">
          <Button type="button" variant="secondary" onClick={onClose}>Close</Button>
          <Button disabled={busy || saved}>{busy ? 'Saving…' : 'Save vitals'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function AdmitModal({ patientId, onClose, onSaved }: { patientId: string; onClose: () => void; onSaved: () => void }) {
  const { data: board } = useApiData<BedBoardWard[]>('/health/ipd/board');
  const { data: doctors } = useApiData<Doctor[]>('/health/doctors');
  const [form, setForm] = useState({ bedId: '', doctorId: '', reason: '' });
  const { busy, error, run } = useAction();
  return (
    <Modal open onClose={onClose} title="Admit patient">
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/health/ipd/admissions', { method: 'POST', body: { patientId, ...clean(form) } }))) onSaved(); }} className="space-y-4">
        <Field label="Bed">
          <Select required value={form.bedId} onChange={(e) => setForm({ ...form, bedId: e.target.value })}>
            <option value="">Select an available bed…</option>
            {board?.map((w) => (
              <optgroup key={w.id} label={`${w.name} (${w.type})`}>
                {w.beds.filter((b) => b.status === 'AVAILABLE').map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Admitting doctor">
          <Select value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value })}>
            <option value="">—</option>{doctors?.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        </Field>
        <Field label="Reason for admission" hint="Stored encrypted"><Textarea rows={3} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>{busy ? 'Admitting…' : 'Admit'}</Button></div>
      </form>
    </Modal>
  );
}

function PortalModal({ p, onClose, onSaved }: { p: PatientDetail; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ email: p.email ?? '', password: '' });
  const { busy, error, run } = useAction();
  return (
    <Modal open onClose={onClose} title="Patient portal access">
      <form onSubmit={async (e) => { e.preventDefault(); if (await run(() => api(`/health/patients/${p.id}/portal`, { method: 'POST', body: form }))) onSaved(); }} className="space-y-4">
        <p className="text-sm text-slate-500">The patient will see only their own appointments, prescriptions, lab reports and bills — never staff notes.</p>
        <Field label="Sign-in email"><Input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Starting password" hint="8+ characters; share it with the patient"><Input required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>Give access</Button></div>
      </form>
    </Modal>
  );
}

function ConsentModal({ patientId, onClose, onSaved }: { patientId: string; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ type: 'DATA_SHARING', granted: 'true', purpose: '', method: 'In person (signed)' });
  const { busy, error, run } = useAction();
  return (
    <Modal open onClose={onClose} title="Record consent">
      <form onSubmit={async (e) => {
        e.preventDefault();
        if (await run(() => api(`/health/patients/${patientId}/consents`, { method: 'POST', body: { ...clean({ type: form.type, purpose: form.purpose, method: form.method }), granted: form.granted === 'true' } }))) onSaved();
      }} className="grid gap-4 sm:grid-cols-2">
        <Field label="Consent for">
          <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="TREATMENT">Treatment</option><option value="DATA_PROCESSING">Data processing</option>
            <option value="DATA_SHARING">Sharing with third parties (insurer, referral)</option><option value="COMMUNICATION">Reminders & messages</option>
          </Select>
        </Field>
        <Field label="Decision">
          <Select value={form.granted} onChange={(e) => setForm({ ...form, granted: e.target.value })}><option value="true">Given</option><option value="false">Withdrawn</option></Select>
        </Field>
        <Field label="Purpose" className="sm:col-span-2"><Input value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })} placeholder="e.g. Share reports with Star Health for claim" /></Field>
        <Field label="How recorded" className="sm:col-span-2"><Input value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy}>Save</Button></div>
      </form>
    </Modal>
  );
}
