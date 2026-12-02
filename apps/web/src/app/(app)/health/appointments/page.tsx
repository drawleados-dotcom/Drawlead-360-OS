'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarPlus, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Appointment, ApptStatus, Doctor, Paged, PatientRow, ageLabel, fmtTime } from '@/lib/health-types';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, humanize, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { cn } from '@/lib/cn';
import { healthProductName } from '@/lib/health-products';

const START_HOUR = 8;
const END_HOUR = 21;
const PX_PER_MIN = 1.4;

function shiftDay(day: string, n: number) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return localDay(d);
}
const minutesOfDay = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };

function AppointmentsInner() {
  const params = useSearchParams();
  const { hasPermission, activeBusiness } = useSession();
  const wellness = !!healthProductName(activeBusiness?.industryKey);
  const [day, setDay] = useState(localDay());
  const [view, setView] = useState<'calendar' | 'list'>('calendar');
  const [mine, setMine] = useState(false);
  const { data: doctors } = useApiData<Doctor[]>('/health/doctors');
  const { data, loading, error, forbidden, reload } = useApiData<Paged<Appointment>>(
    `/health/appointments?from=${day}&to=${day}&pageSize=500${mine ? '&mine=true' : ''}`,
  );
  const [booking, setBooking] = useState(params.get('book') === '1');
  const [selected, setSelected] = useState<Appointment | null>(null);

  const appts = (data?.items ?? []).filter((a) => a.status !== 'CANCELLED');
  const cols = useMemo(() => {
    const ids = new Set(appts.map((a) => a.doctor.id));
    return (doctors ?? []).filter((d) => !mine || ids.has(d.id));
  }, [doctors, appts, mine]);
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
  const isToday = day === localDay();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{wellness ? 'Sessions & Appointments' : 'Appointments'}</h1>
          <p className="text-sm text-slate-500">{new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
        {hasPermission('health.appointment.manage') && <Button onClick={() => setBooking(true)}><CalendarPlus className="h-4 w-4" /> {wellness ? 'Book session' : 'Book appointment'}</Button>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" className="h-9" onClick={() => setDay(shiftDay(day, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="date" className="h-9 w-40" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <Button variant="secondary" size="sm" className="h-9" onClick={() => setDay(shiftDay(day, 1))}><ChevronRight className="h-4 w-4" /></Button>
        {!isToday && <Button variant="ghost" size="sm" onClick={() => setDay(localDay())}>Today</Button>}
        <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['calendar', 'list'] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={cn('rounded-md px-3 py-1 text-sm font-medium capitalize', view === v ? 'bg-teal-600 text-white' : 'text-slate-600')}>{v}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only mine</label>
        <span className="ml-auto text-sm text-slate-500">{appts.length} {wellness ? 'sessions' : 'appointments'} · {appts.filter((a) => a.status === 'CHECKED_IN').length} waiting</span>
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {view === 'calendar' ? (
          <Card className="overflow-x-auto">
            <div className="flex min-w-[640px]">
              <div className="w-14 shrink-0 border-r border-slate-100 pt-10">
                {Array.from({ length: END_HOUR - START_HOUR }, (_, i) => (
                  <div key={i} style={{ height: 60 * PX_PER_MIN }} className="pr-2 text-right text-[11px] text-slate-400">{String(START_HOUR + i).padStart(2, '0')}:00</div>
                ))}
              </div>
              {cols.map((d) => (
                <div key={d.id} className="min-w-[180px] flex-1 border-r border-slate-100 last:border-0">
                  <div className="sticky top-0 flex h-10 items-center gap-2 border-b border-slate-100 bg-white px-2 text-sm font-medium text-slate-700">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: d.color }} />
                    <span className="truncate">{d.name}</span>
                  </div>
                  <div className="relative" style={{ height: (END_HOUR - START_HOUR) * 60 * PX_PER_MIN }}>
                    {Array.from({ length: END_HOUR - START_HOUR }, (_, i) => (
                      <div key={i} className="absolute inset-x-0 border-t border-dashed border-slate-100" style={{ top: i * 60 * PX_PER_MIN }} />
                    ))}
                    {/* doctor availability shading */}
                    {d.availability.filter((w) => w.day === new Date(`${day}T12:00:00`).getDay()).map((w, i) => {
                      const s = Number(w.start.slice(0, 2)) * 60 + Number(w.start.slice(3)) - START_HOUR * 60;
                      const e = Number(w.end.slice(0, 2)) * 60 + Number(w.end.slice(3)) - START_HOUR * 60;
                      return <div key={i} className="absolute inset-x-0 bg-teal-50/50" style={{ top: s * PX_PER_MIN, height: (e - s) * PX_PER_MIN }} />;
                    })}
                    {isToday && nowMin > START_HOUR * 60 && nowMin < END_HOUR * 60 && (
                      <div className="absolute inset-x-0 z-10 border-t-2 border-red-400" style={{ top: (nowMin - START_HOUR * 60) * PX_PER_MIN }} />
                    )}
                    {appts.filter((a) => a.doctor.id === d.id).map((a) => {
                      const top = (minutesOfDay(a.startAt) - START_HOUR * 60) * PX_PER_MIN;
                      const h = Math.max(((new Date(a.endAt).getTime() - new Date(a.startAt).getTime()) / 60000) * PX_PER_MIN, 20);
                      return (
                        <button key={a.id} onClick={() => setSelected(a)} style={{ top, height: h, borderLeftColor: d.color }}
                          className={cn('absolute inset-x-1 z-20 overflow-hidden rounded-md border border-l-4 bg-white px-1.5 py-0.5 text-left text-[11px] shadow-sm hover:shadow',
                            a.status === 'COMPLETED' && 'opacity-60', a.status === 'NO_SHOW' && 'opacity-40 line-through')}>
                          <span className="font-semibold text-slate-800">{fmtTime(a.startAt)} {a.patient.name}</span>
                          {h > 30 && <span className="block truncate text-slate-500">{a.token ? `#${a.token} · ` : ''}{humanize(a.status)}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {cols.length === 0 && <p className="p-10 text-sm text-slate-400">No {wellness ? 'practitioners' : 'doctors'} yet — add one under {wellness ? 'Practitioners' : 'Doctors'}.</p>}
            </div>
          </Card>
        ) : (
          <Card className="divide-y divide-slate-50">
            {appts.length === 0 && <p className="p-8 text-center text-sm text-slate-400">No {wellness ? 'sessions' : 'appointments'} this day.</p>}
            {appts.map((a) => (
              <button key={a.id} onClick={() => setSelected(a)} className="flex w-full items-center gap-4 p-3 text-left hover:bg-slate-50">
                <span className="w-14 text-sm font-semibold text-slate-700">{fmtTime(a.startAt)}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{a.token ?? '–'}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-800">{a.patient.name} {!wellness && <span className="text-xs font-normal text-slate-400">{a.patient.uhid} · {ageLabel(a.patient)}</span>}</span>
                  <span className="block truncate text-xs text-slate-500">{a.doctor.name} · {a.reason ?? humanize(a.type)}</span>
                </span>
                <StatusBadge status={a.status} />
              </button>
            ))}
          </Card>
        )}
      </StateCard>

      {booking && <BookModal wellness={wellness} initialPatientId={params.get('patient')} day={day} doctors={doctors ?? []} onClose={() => setBooking(false)} onSaved={() => { setBooking(false); void reload(); }} />}
      {selected && <ApptModal wellness={wellness} appt={selected} doctors={doctors ?? []} onClose={() => setSelected(null)} onChanged={() => { setSelected(null); void reload(); }} />}
    </div>
  );
}

function SlotPicker({ doctorId, day, value, onChange, wellness = false }: { doctorId: string; day: string; value: string; onChange: (v: string) => void; wellness?: boolean }) {
  const { data, loading } = useApiData<{ slots: { startAt: string; available: boolean }[] }>(doctorId ? `/health/doctors/${doctorId}/slots?date=${day}` : null);
  if (!doctorId) return <p className="text-xs text-slate-400">Pick a {wellness ? 'practitioner' : 'doctor'} to see open slots.</p>;
  if (loading) return <p className="text-xs text-slate-400">Loading slots…</p>;
  if (!data?.slots.length) return <p className="text-xs text-amber-700">This {wellness ? 'practitioner' : 'doctor'} has no hours on this day.</p>;
  return (
    <div className="grid max-h-44 grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-6">
      {data.slots.map((s) => (
        <button type="button" key={s.startAt} disabled={!s.available} onClick={() => onChange(s.startAt)}
          className={cn('rounded-md border px-1 py-1.5 text-xs font-medium',
            value === s.startAt ? 'border-teal-600 bg-teal-600 text-white' : s.available ? 'border-slate-200 bg-white text-slate-700 hover:border-teal-400' : 'border-slate-100 bg-slate-50 text-slate-300 line-through')}>
          {fmtTime(s.startAt)}
        </button>
      ))}
    </div>
  );
}

function BookModal({ wellness = false, initialPatientId, day: initialDay, doctors, onClose, onSaved }: { wellness?: boolean; initialPatientId: string | null; day: string; doctors: Doctor[]; onClose: () => void; onSaved: () => void }) {
  const [q, setQ] = useState('');
  const { data: search } = useApiData<Paged<PatientRow>>(q.length >= 2 ? `/health/patients?q=${encodeURIComponent(q)}&pageSize=8` : null);
  const { data: initial } = useApiData<PatientRow>(initialPatientId ? `/health/patients/${initialPatientId}` : null);
  const [patient, setPatient] = useState<PatientRow | null>(null);
  useEffect(() => { if (initial && !patient) setPatient(initial); }, [initial, patient]);
  const [form, setForm] = useState({ doctorId: doctors[0]?.id ?? '', day: initialDay < localDay() ? localDay() : initialDay, startAt: '', type: 'CONSULTATION', reason: '' });
  const [walkIn, setWalkIn] = useState(false);
  const [walkTime, setWalkTime] = useState('');
  const { busy, error, run } = useAction();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const startAt = walkIn ? new Date(`${form.day}T${walkTime}:00`).toISOString() : form.startAt;
    if (await run(() => api('/health/appointments', { method: 'POST', body: { patientId: patient!.id, doctorId: form.doctorId, startAt, type: form.type, ...(form.reason ? { reason: form.reason } : {}), ...(walkIn ? { override: true } : {}) } }))) onSaved();
  }

  return (
    <Modal open onClose={onClose} size="lg" title={wellness ? 'Book session' : 'Book appointment'}>
      <form onSubmit={save} className="space-y-4">
        <Field label={wellness ? 'Client' : 'Patient'}>
          {patient ? (
            <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-sm">
              <span><b>{patient.name}</b>{!wellness && ` · ${patient.uhid} · ${ageLabel(patient)}`}</span>
              <button type="button" onClick={() => setPatient(null)} className="text-xs text-brand-600">Change</button>
            </div>
          ) : (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input autoFocus className="pl-9" placeholder={wellness ? 'Search by name or phone…' : 'Search by name, UHID or phone…'} value={q} onChange={(e) => setQ(e.target.value)} />
              {search && q.length >= 2 && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  {search.items.length === 0 && <p className="p-3 text-sm text-slate-400">No match — {wellness ? 'add the client' : 'register the patient'} first.</p>}
                  {search.items.map((p) => (
                    <button type="button" key={p.id} onClick={() => setPatient(p)} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                      <b>{p.name}</b> {!wellness && <span className="text-slate-400">{p.uhid} · {ageLabel(p)}</span>} <span className="text-slate-400">{p.phone ?? ''}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={wellness ? 'Practitioner' : 'Doctor'}>
            <Select required value={form.doctorId} onChange={(e) => setForm({ ...form, doctorId: e.target.value, startAt: '' })}>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}{d.specialization ? ` · ${d.specialization}` : ''}</option>)}
            </Select>
          </Field>
          <Field label="Date"><Input type="date" min={localDay()} value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value, startAt: '' })} /></Field>
          <Field label={wellness ? 'Session type' : 'Type'}>
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="CONSULTATION">{wellness ? 'Session' : 'Consultation'}</option><option value="FOLLOW_UP">Follow-up</option><option value="PROCEDURE">{wellness ? 'Treatment session' : 'Procedure'}</option><option value="TELECONSULT">{wellness ? 'Online session' : 'Teleconsult'}</option>
            </Select>
          </Field>
        </div>
        <Field label="Time">
          {walkIn ? <Input type="time" required value={walkTime} onChange={(e) => setWalkTime(e.target.value)} className="w-40" />
            : <SlotPicker wellness={wellness} doctorId={form.doctorId} day={form.day} value={form.startAt} onChange={(v) => setForm({ ...form, startAt: v })} />}
          <label className="mt-2 flex items-center gap-2 text-xs text-slate-500"><input type="checkbox" checked={walkIn} onChange={(e) => setWalkIn(e.target.checked)} /> Walk-in / emergency (book outside listed hours)</label>
        </Field>
        <Field label={wellness ? 'Session focus' : 'Reason for visit'}><Input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy || !patient || (!walkIn && !form.startAt) || (walkIn && !walkTime)}>{busy ? 'Booking…' : 'Book'}</Button>
        </div>
      </form>
    </Modal>
  );
}

const ACTIONS: Partial<Record<ApptStatus, { to: ApptStatus; label: string; variant?: 'secondary' | 'danger' | 'ghost' }[]>> = {
  SCHEDULED: [{ to: 'CONFIRMED', label: 'Confirm', variant: 'secondary' }, { to: 'CHECKED_IN', label: 'Check in' }, { to: 'NO_SHOW', label: 'No-show', variant: 'ghost' }],
  CONFIRMED: [{ to: 'CHECKED_IN', label: 'Check in' }, { to: 'NO_SHOW', label: 'No-show', variant: 'ghost' }],
  CHECKED_IN: [{ to: 'COMPLETED', label: 'Mark completed', variant: 'secondary' }],
  IN_CONSULTATION: [{ to: 'COMPLETED', label: 'Mark completed', variant: 'secondary' }],
};

function ApptModal({ wellness = false, appt, doctors, onClose, onChanged }: { wellness?: boolean; appt: Appointment; doctors: Doctor[]; onClose: () => void; onChanged: () => void }) {
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { busy, error, run } = useAction();
  const [mode, setMode] = useState<'view' | 'cancel' | 'reschedule'>('view');
  const [reason, setReason] = useState('');
  const [re, setRe] = useState({ day: localDay(new Date(appt.startAt)), startAt: '', doctorId: appt.doctor.id });
  const [billed, setBilled] = useState<string | null>(null);
  const canManage = hasPermission('health.appointment.manage');
  const doctor = doctors.find((d) => d.id === appt.doctor.id);

  const setStatus = async (status: ApptStatus, extra: Record<string, unknown> = {}) => {
    if (await run(() => api(`/health/appointments/${appt.id}/status`, { method: 'PATCH', body: { status, ...extra } }))) onChanged();
  };
  const consult = async () => {
    const enc = await run(() => api<{ id: string }>('/health/encounters', { method: 'POST', body: { patientId: appt.patient.id, appointmentId: appt.id } }));
    if (enc) router.push(`/health/encounters/${enc.id}`);
  };
  const bill = async () => {
    const inv = await run(() => api<{ number: string }>(`/health/appointments/${appt.id}/bill`, { method: 'POST' }));
    if (inv) setBilled(inv.number);
  };

  return (
    <Modal open onClose={onClose} title={wellness ? 'Session' : 'Appointment'}>
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-lg font-semibold text-slate-900">{appt.patient.name}</div>
            <div className="text-sm text-slate-500">{wellness ? appt.patient.phone ?? '' : `${appt.patient.uhid} · ${ageLabel(appt.patient)} · ${appt.patient.phone ?? ''}`}</div>
            <div className="mt-2 text-sm text-slate-700">{new Date(appt.startAt).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {appt.doctor.name}</div>
            <div className="text-sm text-slate-500">{humanize(appt.type)}{appt.reason ? ` · ${appt.reason}` : ''}{appt.token ? ` · Token #${appt.token}` : ''}</div>
          </div>
          <StatusBadge status={appt.status} />
        </div>
        {mode === 'cancel' && (
          <div className="flex gap-2">
            <Input placeholder="Reason for cancelling" value={reason} onChange={(e) => setReason(e.target.value)} />
            <Button variant="danger" disabled={busy} onClick={() => setStatus('CANCELLED', reason ? { cancelReason: reason } : {})}>Cancel it</Button>
          </div>
        )}
        {mode === 'reschedule' && (
          <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            <div className="grid grid-cols-2 gap-2">
              <Select value={re.doctorId} onChange={(e) => setRe({ ...re, doctorId: e.target.value, startAt: '' })}>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
              <Input type="date" min={localDay()} value={re.day} onChange={(e) => setRe({ ...re, day: e.target.value, startAt: '' })} />
            </div>
            <SlotPicker wellness={wellness} doctorId={re.doctorId} day={re.day} value={re.startAt} onChange={(v) => setRe({ ...re, startAt: v })} />
            <Button disabled={!re.startAt || busy} onClick={async () => {
              if (await run(() => api(`/health/appointments/${appt.id}/reschedule`, { method: 'PATCH', body: { startAt: re.startAt, doctorId: re.doctorId } }))) onChanged();
            }}>{wellness ? 'Move session' : 'Move appointment'}</Button>
          </div>
        )}
        <ErrorNote error={error} />
        {billed && <p className="text-sm font-medium text-emerald-700">Bill {billed} raised ✓ — collect payment under Finance → Invoices.</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
          {hasPermission('health.emr.write') && ['CHECKED_IN', 'IN_CONSULTATION', 'CONFIRMED', 'SCHEDULED'].includes(appt.status) && (
            <Button onClick={consult} disabled={busy}>{wellness ? 'Start session' : 'Start consultation'}</Button>
          )}
          {canManage && ACTIONS[appt.status]?.map((a) => (
            <Button key={a.to} variant={a.variant ?? 'primary'} disabled={busy} onClick={() => setStatus(a.to)}>{a.label}</Button>
          ))}
          {canManage && ['SCHEDULED', 'CONFIRMED'].includes(appt.status) && mode === 'view' && (
            <>
              <Button variant="secondary" onClick={() => setMode('reschedule')}>Reschedule</Button>
              <Button variant="ghost" className="text-red-600" onClick={() => setMode('cancel')}>Cancel…</Button>
            </>
          )}
          {hasPermission('finance.invoice.manage') && ['CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED'].includes(appt.status) && !billed && (
            <Button variant="secondary" disabled={busy} onClick={bill}>Bill {doctor ? money(appt.type === 'FOLLOW_UP' && doctor.followUpFee ? doctor.followUpFee : doctor.consultationFee) : ''}</Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default function AppointmentsPage() {
  return (
    <Suspense fallback={null}>
      <AppointmentsInner />
    </Suspense>
  );
}
