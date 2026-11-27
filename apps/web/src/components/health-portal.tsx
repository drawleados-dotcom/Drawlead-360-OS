'use client';

import { CalendarDays, FileText, FlaskConical, HeartPulse, Receipt } from 'lucide-react';
import { useSession } from '@/lib/session';
import { HealthPortalView, fmtDateTime } from '@/lib/health-types';
import { Card } from './ui';
import { SectionTitle, StateCard, StatusBadge, fmtDate, useApiData, useMoney } from './kit';
import { cn } from '@/lib/cn';

/** Health OS patient portal: the signed-in patient's own records only. */
export function HealthPortal() {
  const { user } = useSession();
  const money = useMoney();
  const { data, loading, error, forbidden } = useApiData<HealthPortalView>('/health/portal');
  const upcoming = (data?.appointments ?? []).filter((a) => new Date(a.startAt) >= new Date() && ['SCHEDULED', 'CONFIRMED'].includes(a.status));
  const past = (data?.appointments ?? []).filter((a) => !upcoming.includes(a));

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-gradient-to-r from-teal-600 to-cyan-700 p-5 text-white">
        <div className="flex items-center gap-3">
          <HeartPulse className="h-7 w-7" />
          <div>
            <h1 className="text-xl font-bold">Hello, {user?.firstName}</h1>
            <p className="text-sm text-teal-50">Your health records at {data?.business.name ?? 'your clinic'}</p>
          </div>
        </div>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && !data.patient && <Card className="p-8 text-center text-sm text-slate-500">Your login isn’t linked to a patient record yet. Please contact the front desk.</Card>}
        {data?.patient && (
          <>
            <Card className="grid gap-4 p-5 text-sm sm:grid-cols-4">
              {[['Patient ID', data.patient.uhid], ['Blood group', data.patient.bloodGroup], ['ABHA', data.patient.abhaNumber], ['Allergies', data.patient.allergies]].map(([k, v]) => (
                <div key={k as string}><div className="text-xs text-slate-400">{k}</div><div className={cn('font-medium', k === 'Allergies' && v ? 'text-red-700' : 'text-slate-800')}>{v || '—'}</div></div>
              ))}
            </Card>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle><span className="inline-flex items-center gap-1"><CalendarDays className="h-4 w-4" /> Upcoming appointments</span></SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {upcoming.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No upcoming appointments. Call the front desk to book.</p>}
                  {upcoming.map((a) => (
                    <div key={a.id} className="flex items-center justify-between p-3 text-sm">
                      <div><div className="font-medium text-slate-800">{fmtDateTime(a.startAt)}</div><div className="text-slate-500">{a.doctor.name} · {a.doctor.specialization}</div></div>
                      <StatusBadge status={a.status} />
                    </div>
                  ))}
                </Card>
                {past.length > 0 && (
                  <details className="mt-2 text-sm text-slate-500">
                    <summary className="cursor-pointer">Past visits ({past.length})</summary>
                    <div className="mt-2 space-y-1">{past.map((a) => <div key={a.id}>{fmtDate(a.startAt)} · {a.doctor.name} · {a.status.toLowerCase().replace('_', ' ')}</div>)}</div>
                  </details>
                )}
              </div>
              <div>
                <SectionTitle><span className="inline-flex items-center gap-1"><Receipt className="h-4 w-4" /> Bills</span></SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {(data.invoices ?? []).length === 0 && <p className="p-5 text-center text-sm text-slate-400">No bills.</p>}
                  {data.invoices?.map((i) => (
                    <div key={i.id} className="flex items-center justify-between p-3 text-sm">
                      <div><div className="font-medium text-slate-800">{i.number} · {i.category}</div><div className="text-xs text-slate-500">{fmtDate(i.issueDate)} · {i.items.map((x) => x.description).join(', ')}</div></div>
                      <div className="text-right"><div className="font-semibold">{money(i.total)}</div><StatusBadge status={i.status} /></div>
                    </div>
                  ))}
                  {(data.balance ?? 0) > 0 && <div className="bg-amber-50 p-3 text-right text-sm font-semibold text-amber-800">Balance due {money(data.balance)}</div>}
                </Card>
              </div>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle><span className="inline-flex items-center gap-1"><FileText className="h-4 w-4" /> Prescriptions</span></SectionTitle>
                <div className="space-y-3">
                  {(data.prescriptions ?? []).length === 0 && <Card className="p-5 text-center text-sm text-slate-400">No prescriptions.</Card>}
                  {data.prescriptions?.map((rx) => (
                    <Card key={rx.id} className="p-4 text-sm">
                      <div className="flex justify-between"><span className="font-semibold">℞ {rx.number} · {fmtDate(rx.issuedAt)}</span><span className="text-slate-500">{rx.doctor?.name}</span></div>
                      <ul className="mt-2 space-y-0.5 text-slate-700">{rx.items.map((i, k) => <li key={k}>• <b>{i.name}</b> — {i.frequency} {i.durationDays ? `for ${i.durationDays} days` : ''}{i.instructions ? ` (${i.instructions})` : ''}</li>)}</ul>
                      {rx.advice && <p className="mt-2 text-slate-500">Advice: {rx.advice}</p>}
                    </Card>
                  ))}
                </div>
              </div>
              <div>
                <SectionTitle><span className="inline-flex items-center gap-1"><FlaskConical className="h-4 w-4" /> Lab reports</span></SectionTitle>
                <div className="space-y-3">
                  {(data.labReports ?? []).length === 0 && <Card className="p-5 text-center text-sm text-slate-400">No reports yet.</Card>}
                  {data.labReports?.map((r) => (
                    <Card key={r.id} className="p-4 text-sm">
                      <div className="font-semibold">{r.number} · {fmtDate(r.reportedAt)}</div>
                      {r.items.map((i, k) => (
                        <div key={k} className="mt-1 flex justify-between gap-2">
                          <span className="text-slate-600">{i.name}</span>
                          <span className={cn(i.flag && i.flag !== 'NORMAL' ? 'font-semibold text-red-600' : 'text-slate-800')}>{i.result} {i.unit} <span className="text-xs font-normal text-slate-400">({i.normalRange})</span></span>
                        </div>
                      ))}
                    </Card>
                  ))}
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-400">Your data is handled under India’s DPDP Act. To change consent or request a copy of your records, contact the clinic.</p>
          </>
        )}
      </StateCard>
    </div>
  );
}
