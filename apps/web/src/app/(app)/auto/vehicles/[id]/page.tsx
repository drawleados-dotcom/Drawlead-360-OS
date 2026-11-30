'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Gauge, Pencil, Plus, ShieldCheck, Wrench } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, fmtDate, useApiData, useMoney } from '@/components/kit';
import { ApptStatus, JobStatus, Vehicle, VehicleRow, fmtDateTime } from '@/lib/auto-types';
import { ApptBadge, JobBadge, VehicleTag } from '@/components/auto/shared';
import { JobCardModal, VehicleModal } from '@/components/auto/modals';

interface VehicleDetail extends Vehicle {
  customer: { id: string; name: string; phone: string | null; email: string | null };
  appointments: { id: string; scheduledAt: string; service: string; status: ApptStatus }[];
  jobCards: { id: string; number: string; status: JobStatus; createdAt: string; deliveredAt: string | null; odometerIn: number; complaints: string; total: number; lines: { kind: string; description: string; quantity: number }[] }[];
}

export default function VehiclePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data: v, loading, error, forbidden, reload } = useApiData<VehicleDetail>(`/auto/vehicles/${id}`);
  const [editing, setEditing] = useState(false);
  const [checkIn, setCheckIn] = useState(false);
  if (!v) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  const open = v.jobCards.find((j) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(j.status));
  const row: VehicleRow = { ...v, customer: { id: v.customer.id, name: v.customer.name, phone: v.customer.phone }, openJob: open ? { id: open.id, number: open.number, status: open.status } : null, visits: v.jobCards.length };
  const facts: [string, React.ReactNode][] = [
    ['Variant', v.variant], ['Year', v.year], ['Fuel', v.fuel], ['Transmission', v.transmission], ['Colour', v.color],
    ['VIN / chassis', v.vin], ['Engine no.', v.engineNumber], ['Last service', v.lastServiceAt ? fmtDate(v.lastServiceAt) : null],
  ];
  const insSoon = v.insuranceExpiry && new Date(v.insuranceExpiry).getTime() - Date.now() < 30 * 86_400_000;

  return (
    <div className="space-y-5">
      <Link href="/auto/vehicles" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"><ArrowLeft className="h-3.5 w-3.5" /> Vehicles</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <VehicleTag v={v} sub={<>Owner: <Link href={`/auto/customers/${v.customer.id}`} className="font-medium text-cyan-700 hover:underline">{v.customer.name}</Link>{v.customer.phone ? ` · ${v.customer.phone}` : ''}</>} />
          </div>
          <div className="flex gap-2">
            {hasPermission('auto.customer.manage') && <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit / transfer</Button>}
            {open ? (
              <Button size="sm" onClick={() => router.push(`/auto/job-cards/${open.id}`)}><Wrench className="h-3.5 w-3.5" /> {open.number} in workshop</Button>
            ) : (
              hasPermission('auto.jobcard.manage') && <Button size="sm" onClick={() => setCheckIn(true)}><Plus className="h-3.5 w-3.5" /> Check in</Button>
            )}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3"><div className="flex items-center gap-1 text-xs text-slate-500"><Gauge className="h-3.5 w-3.5" /> Odometer</div><div className="text-lg font-bold text-slate-900">{v.odometer.toLocaleString()} km</div></div>
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Visits</div><div className="text-lg font-bold text-slate-900">{v.jobCards.length}</div></div>
          <div className="rounded-xl bg-slate-50 p-3"><div className="text-xs text-slate-500">Next service due</div><div className="text-lg font-bold text-slate-900">{v.nextServiceDate ? fmtDate(v.nextServiceDate) : '—'}</div></div>
          <div className={cn('rounded-xl p-3', insSoon ? 'bg-red-50' : 'bg-slate-50')}><div className="flex items-center gap-1 text-xs text-slate-500"><ShieldCheck className="h-3.5 w-3.5" /> Insurance till</div><div className={cn('text-lg font-bold', insSoon ? 'text-red-700' : 'text-slate-900')}>{v.insuranceExpiry ? fmtDate(v.insuranceExpiry) : '—'}</div></div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          {facts.map(([k, val]) => (
            <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="text-slate-800">{val || '—'}</dd></div>
          ))}
        </dl>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionTitle>Service & repair history</SectionTitle>
          {!v.jobCards.length && <Card className="p-6 text-center text-sm text-slate-400">No visits yet.</Card>}
          <ol className="relative space-y-3 border-l-2 border-slate-100 pl-5">
            {v.jobCards.map((j) => (
              <li key={j.id} className="relative">
                <span className={cn('absolute -left-[27px] top-4 h-3 w-3 rounded-full ring-4 ring-white', j.status === 'DELIVERED' ? 'bg-emerald-500' : j.status === 'CANCELLED' || j.status === 'REJECTED' ? 'bg-slate-300' : 'bg-cyan-500')} />
                <Link href={`/auto/job-cards/${j.id}`}>
                  <Card className="p-4 transition-shadow hover:shadow-md">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2"><span className="font-semibold text-slate-900">{j.number}</span><JobBadge status={j.status} /></div>
                      <span className="text-xs text-slate-500">{fmtDate(j.createdAt)} · {j.odometerIn.toLocaleString()} km · <b className="text-slate-700">{money(j.total)}</b></span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{j.complaints}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {j.lines.map((l, i) => (
                        <span key={i} className={cn('rounded-full px-2 py-0.5 text-[11px]', l.kind === 'PART' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>{l.kind === 'PART' ? `${l.quantity} × ` : ''}{l.description}</span>
                      ))}
                    </div>
                  </Card>
                </Link>
              </li>
            ))}
          </ol>
        </div>
        <div>
          <SectionTitle>Bookings</SectionTitle>
          <Card className="divide-y divide-slate-50">
            {!v.appointments.length && <p className="p-4 text-center text-sm text-slate-400">No bookings.</p>}
            {v.appointments.map((a) => (
              <div key={a.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                <div className="min-w-0 flex-1"><div className="truncate text-slate-800">{a.service}</div><div className="text-xs text-slate-400">{fmtDateTime(a.scheduledAt)}</div></div>
                <ApptBadge status={a.status} />
              </div>
            ))}
          </Card>
        </div>
      </div>

      {editing && <VehicleModal customerId={v.customerId} vehicle={v} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />}
      {checkIn && <JobCardModal preset={{ vehicle: row }} onClose={() => setCheckIn(false)} onSaved={(jid) => router.push(`/auto/job-cards/${jid}`)} />}
    </div>
  );
}
