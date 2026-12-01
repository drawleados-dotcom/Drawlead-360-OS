'use client';

import { useState } from 'react';
import { Pencil, Plus, Stethoscope, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Doctor, WEEKDAYS } from '@/lib/health-types';
import { healthProductName } from '@/lib/health-products';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { ErrorNote, Field, StateCard, useAction, useApiData, useMoney } from '@/components/kit';

type Slot = { day: number; start: string; end: string };
const COLORS = ['#4f46e5', '#0d9488', '#db2777', '#ea580c', '#0284c7', '#65a30d', '#7c3aed'];

export default function DoctorsPage() {
  const { hasPermission, activeBusiness } = useSession();
  const money = useMoney();
  const canManage = hasPermission('health.doctor.manage');
  const wellness = !!healthProductName(activeBusiness?.industryKey);
  const { data, loading, error, forbidden, reload } = useApiData<Doctor[]>(`/health/doctors${canManage ? '?all=true' : ''}`);
  const [editing, setEditing] = useState<Doctor | 'new' | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{wellness ? 'Practitioners' : 'Doctors'}</h1>
          <p className="text-sm text-slate-500">{wellness ? 'Practitioner profiles, session fees and weekly availability.' : 'Profiles, consultation fees and weekly OPD schedules.'}</p>
        </div>
        {canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> {wellness ? 'Add practitioner' : 'Add doctor'}</Button>}
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText={wellness ? 'No practitioners yet.' : 'No doctors yet.'}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.map((d) => (
            <Card key={d.id} className={`p-5 ${d.isActive ? '' : 'opacity-60'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full text-white" style={{ background: d.color }}><Stethoscope className="h-5 w-5" /></div>
                  <div>
                    <div className="font-semibold text-slate-900">{d.name}</div>
                    <div className="text-sm text-slate-500">{d.specialization ?? 'General'}</div>
                    <div className="text-xs text-slate-400">{d.qualification}{d.registrationNo ? ` · Reg ${d.registrationNo}` : ''}</div>
                  </div>
                </div>
                {canManage && <button onClick={() => setEditing(d)} className="text-slate-400 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>}
              </div>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <Badge>Consult {money(d.consultationFee)}</Badge>
                {d.followUpFee > 0 && <Badge>Follow-up {money(d.followUpFee)}</Badge>}
                <Badge>{d.slotMinutes} min slots</Badge>
                {d.user ? <Badge className="bg-emerald-50 text-emerald-700">Login: {d.user.email}</Badge> : <Badge className="bg-amber-50 text-amber-700">No login</Badge>}
                {!d.isActive && <Badge className="bg-slate-200">Inactive</Badge>}
              </div>
              <div className="mt-3 space-y-0.5 text-xs text-slate-600">
                {WEEKDAYS.map((name, day) => {
                  const w = d.availability.filter((s) => s.day === day);
                  return (
                    <div key={day} className="flex gap-2">
                      <span className="w-8 font-medium text-slate-400">{name}</span>
                      <span>{w.length ? w.map((s) => `${s.start}–${s.end}`).join(', ') : <span className="text-slate-300">off</span>}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      </StateCard>
      {editing && <DoctorModal wellness={wellness} doctor={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />}
    </div>
  );
}

function DoctorModal({ wellness = false, doctor, onClose, onSaved }: { wellness?: boolean; doctor: Doctor | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    name: doctor?.name ?? (wellness ? '' : 'Dr. '), specialization: doctor?.specialization ?? '', qualification: doctor?.qualification ?? '',
    registrationNo: doctor?.registrationNo ?? '', phone: doctor?.phone ?? '', email: doctor?.email ?? '',
    consultationFee: String(doctor?.consultationFee ?? 500), followUpFee: String(doctor?.followUpFee ?? 250),
    slotMinutes: String(doctor?.slotMinutes ?? 15), color: doctor?.color ?? COLORS[0], isActive: doctor?.isActive ?? true,
    loginEmail: '', loginPassword: '',
  });
  const [slots, setSlots] = useState<Slot[]>(doctor?.availability ?? [1, 2, 3, 4, 5, 6].map((day) => ({ day, start: '09:00', end: '13:00' })));
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { loginEmail, loginPassword, ...f } = form;
    const body = {
      ...f,
      email: f.email || undefined,
      consultationFee: Number(f.consultationFee) || 0,
      followUpFee: Number(f.followUpFee) || 0,
      slotMinutes: Number(f.slotMinutes) || 15,
      availability: slots.filter((s) => s.start < s.end),
      ...(!doctor && loginEmail ? { loginEmail, loginPassword } : {}),
    };
    if (await run(() => api(doctor ? `/health/doctors/${doctor.id}` : '/health/doctors', { method: doctor ? 'PATCH' : 'POST', body }))) onSaved();
  }

  return (
    <Modal open onClose={onClose} size="lg" title={doctor ? `Edit ${doctor.name}` : wellness ? 'Add practitioner' : 'Add doctor'}>
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" className="sm:col-span-2"><Input required value={form.name} onChange={set('name')} /></Field>
          <Field label={wellness ? 'Practice area' : 'Specialization'}><Input value={form.specialization} onChange={set('specialization')} placeholder={wellness ? 'e.g. Nutrition, Yoga, Massage' : 'General Medicine'} /></Field>
          <Field label={wellness ? 'Training / certification' : 'Qualification'}><Input value={form.qualification} onChange={set('qualification')} placeholder={wellness ? 'Optional' : 'MBBS, MD'} /></Field>
          {!wellness && <Field label="Council reg. no."><Input value={form.registrationNo} onChange={set('registrationNo')} /></Field>}
          <Field label="Phone"><Input value={form.phone} onChange={set('phone')} /></Field>
          <Field label={wellness ? 'Session fee' : 'Consultation fee'}><Input type="number" min={0} value={form.consultationFee} onChange={set('consultationFee')} /></Field>
          <Field label={wellness ? 'Follow-up session fee' : 'Follow-up fee'}><Input type="number" min={0} value={form.followUpFee} onChange={set('followUpFee')} /></Field>
          <Field label="Slot length (min)"><Input type="number" min={5} max={120} value={form.slotMinutes} onChange={set('slotMinutes')} /></Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-slate-600">Calendar colour</span>
          {COLORS.map((c) => (
            <button type="button" key={c} onClick={() => setForm({ ...form, color: c })} style={{ background: c }}
              className={`h-6 w-6 rounded-full ${form.color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`} />
          ))}
          {doctor && (
            <label className="ml-auto flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Taking appointments
            </label>
          )}
        </div>
        <fieldset className="rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold uppercase text-slate-500">{wellness ? 'Weekly availability' : 'Weekly OPD schedule'}</legend>
          <div className="space-y-1.5">
            {slots.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <select className="h-8 w-20 rounded-lg border border-slate-300 px-1 text-sm" value={s.day} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, day: Number(e.target.value) } : x)))}>
                  {WEEKDAYS.map((n, d) => <option key={d} value={d}>{n}</option>)}
                </select>
                <Input type="time" className="h-8 w-28" value={s.start} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)))} />
                <span className="text-slate-400">–</span>
                <Input type="time" className="h-8 w-28" value={s.end} onChange={(e) => setSlots(slots.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)))} />
                <button type="button" onClick={() => setSlots(slots.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setSlots([...slots, { day: 1, start: '17:00', end: '20:00' }])} className="mt-2 text-sm font-medium text-brand-600">+ Add session</button>
        </fieldset>
        {!doctor && (
          <fieldset className="rounded-lg border border-slate-200 p-3">
            <legend className="px-1 text-xs font-semibold uppercase text-slate-500">{wellness ? 'Practitioner login (for session notes)' : 'Doctor login (needed to write notes & prescriptions)'}</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email"><Input type="email" value={form.loginEmail} onChange={set('loginEmail')} /></Field>
              <Field label="Starting password"><Input minLength={8} value={form.loginPassword} onChange={set('loginPassword')} /></Field>
            </div>
          </fieldset>
        )}
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}
