'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { BLOOD_GROUPS, Paged, PatientRow, ageLabel } from '@/lib/health-types';
import { Badge, Button, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, Pagination, StateCard, Table, Td, clean, fmtDate, useAction, useApiData } from '@/components/kit';
import { healthProductName } from '@/lib/health-products';

const EMPTY = {
  name: '', phone: '', email: '', gender: 'UNKNOWN', dob: '', bloodGroup: '', address: '', allergies: '', chronicConditions: '',
  emergencyName: '', emergencyPhone: '', abhaNumber: '', insurer: '', policyNumber: '', tpa: '',
};

function PatientsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission, activeBusiness } = useSession();
  const wellness = !!healthProductName(activeBusiness?.industryKey);
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => { setDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const qs = new URLSearchParams({ page: String(page), pageSize: '20', ...(debounced ? { q: debounced } : {}) }).toString();
  const { data, loading, error, forbidden } = useApiData<Paged<PatientRow>>(`/health/patients?${qs}`);
  const [open, setOpen] = useState(params.get('new') === '1');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{wellness ? 'Clients' : 'Patients'}</h1>
          <p className="text-sm text-slate-500">{wellness ? 'Client profiles, contact details and session history.' : 'Registration, demographics and medical records.'}</p>
        </div>
        {hasPermission('health.patient.manage') && (
          <Button onClick={() => setOpen(true)}><UserPlus className="h-4 w-4" /> {wellness ? 'Add client' : 'Register patient'}</Button>
        )}
      </div>
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input className="pl-9" placeholder={wellness ? 'Search name or phone…' : 'Search name, UHID, phone or ABHA…'} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={data?.items.length === 0}
        emptyText={debounced ? `No ${wellness ? 'clients' : 'patients'} match your search.` : `No ${wellness ? 'clients' : 'patients'} registered yet.`}>
        <Table head={wellness ? ['Client', 'Client ID', 'Phone', 'Last session', ''] : ['Patient', 'UHID', 'Age / Sex', 'Phone', 'Blood', 'Last visit', '']}>
          {data?.items.map((p) => (
            <tr key={p.id} onClick={() => router.push(`/health/patients/${p.id}`)} className="cursor-pointer hover:bg-slate-50">
              <Td className="font-medium text-slate-800">{p.name}</Td>
              <Td className="font-mono text-xs">{p.uhid}</Td>
              {!wellness && <Td>{ageLabel(p)}</Td>}
              <Td>{p.phone ?? '—'}</Td>
              {!wellness && <Td>{p.bloodGroup ?? '—'}</Td>}
              <Td>{fmtDate(p.lastVisitAt)}</Td>
              <Td>{p.hasPortal && <Badge className="bg-teal-50 text-teal-700">Portal</Badge>}</Td>
            </tr>
          ))}
        </Table>
        {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </StateCard>
      {open && <RegisterPatient wellness={wellness} onClose={() => setOpen(false)} onSaved={(id) => router.push(`/health/patients/${id}`)} />}
    </div>
  );
}

function RegisterPatient({ wellness = false, onClose, onSaved }: { wellness?: boolean; onClose: () => void; onSaved: (id: string) => void }) {
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState({ consentTreatment: true, consentDataProcessing: true, consentCommunication: true });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const p = await run(() => api<{ id: string }>('/health/patients', { method: 'POST', body: { ...clean(form), ...consent } }));
    if (p) onSaved(p.id);
  }

  return (
    <Modal open onClose={onClose} size="lg" title={wellness ? 'Add client' : 'Register patient'}>
      <form onSubmit={save} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Full name" className="sm:col-span-2"><Input required value={form.name} onChange={set('name')} /></Field>
          <Field label="Mobile"><Input value={form.phone} onChange={set('phone')} placeholder="+91" /></Field>
          {!wellness && <Field label="Date of birth"><Input type="date" max={new Date().toISOString().slice(0, 10)} value={form.dob} onChange={set('dob')} /></Field>}
          {!wellness && <>
          <Field label="Sex">
            <Select value={form.gender} onChange={set('gender')}>
              <option value="UNKNOWN">—</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option>
            </Select>
          </Field>
          <Field label="Blood group">
            <Select value={form.bloodGroup} onChange={set('bloodGroup')}>
              <option value="">—</option>{BLOOD_GROUPS.map((b) => <option key={b}>{b}</option>)}
            </Select>
          </Field>
          <Field label="ABHA number" hint="Ayushman Bharat Health Account"><Input value={form.abhaNumber} onChange={set('abhaNumber')} placeholder="91-xxxx-xxxx-xxxx" /></Field>
          </>}
          <Field label="Address"><Input value={form.address} onChange={set('address')} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={set('email')} /></Field>
        </div>
        {!wellness && <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Known allergies"><Input value={form.allergies} onChange={set('allergies')} placeholder="e.g. Penicillin" /></Field>
          <Field label="Chronic conditions"><Input value={form.chronicConditions} onChange={set('chronicConditions')} placeholder="e.g. Diabetes, Hypertension" /></Field>
          <Field label="Emergency contact"><Input value={form.emergencyName} onChange={set('emergencyName')} /></Field>
          <Field label="Emergency phone"><Input value={form.emergencyPhone} onChange={set('emergencyPhone')} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Insurer"><Input value={form.insurer} onChange={set('insurer')} placeholder="e.g. Star Health" /></Field>
          <Field label="Policy number"><Input value={form.policyNumber} onChange={set('policyNumber')} /></Field>
          <Field label="TPA"><Input value={form.tpa} onChange={set('tpa')} /></Field>
        </div>
        </>}
        <fieldset className="rounded-lg border border-slate-200 p-3">
          <legend className="px-1 text-xs font-semibold uppercase text-slate-500">{wellness ? 'Client consent' : 'Consent (DPDP Act)'}</legend>
          {([
            ['consentTreatment', wellness ? 'Consent to the requested wellness service' : 'Consent to examination and treatment'],
            ['consentDataProcessing', wellness ? 'Consent to store information for service and billing' : 'Consent to store & process health data for care and billing'],
            ['consentCommunication', wellness ? 'Consent to session reminders and messages' : 'Consent to appointment reminders and messages'],
          ] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 py-1 text-sm text-slate-700">
              <input type="checkbox" checked={consent[k]} onChange={(e) => setConsent({ ...consent, [k]: e.target.checked })} /> {label}
            </label>
          ))}
        </fieldset>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? (wellness ? 'Saving…' : 'Registering…') : (wellness ? 'Save client' : 'Register')}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function PatientsPage() {
  return (
    <Suspense fallback={null}>
      <PatientsInner />
    </Suspense>
  );
}
