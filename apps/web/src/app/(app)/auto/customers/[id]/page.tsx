'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CalendarClock, Mail, MapPin, Pencil, Phone, Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, Table, Td, fmtDate, useApiData, useMoney } from '@/components/kit';
import { ApptStatus, JobStatus, Vehicle, fmtDateTime } from '@/lib/auto-types';
import { ApptBadge, JobBadge, Plate, VehicleTag } from '@/components/auto/shared';
import { CustomerModal, VehicleModal } from '@/components/auto/modals';

interface CustomerDetail {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  hasPortal: boolean;
  outstanding: number;
  spent: number;
  autoVehicles: Vehicle[];
  autoJobCards: { id: string; number: string; status: JobStatus; total: number; createdAt: string; deliveredAt: string | null; complaints: string; vehicle: { regNumber: string; make: string; model: string } }[];
  autoAppointments: { id: string; scheduledAt: string; service: string; status: ApptStatus; vehicle: { regNumber: string } }[];
  invoices: { id: string; number: string; issueDate: string; status: string; total: number; amountPaid: number }[];
}

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data: c, loading, error, forbidden, reload } = useApiData<CustomerDetail>(`/auto/customers/${id}`);
  const [editing, setEditing] = useState(false);
  const [addVehicle, setAddVehicle] = useState(false);
  const manage = hasPermission('auto.customer.manage');
  if (!c) return <StateCard loading={loading} error={error} forbidden={forbidden} />;

  return (
    <div className="space-y-5">
      <Link href="/auto/customers" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700"><ArrowLeft className="h-3.5 w-3.5" /> Customers</Link>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-indigo-100 text-lg font-bold text-indigo-800">{c.name.split(' ').map((x) => x[0]).join('').slice(0, 2)}</div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">{c.name}</h1>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                {c.phone && <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 hover:text-cyan-700"><Phone className="h-3.5 w-3.5" /> {c.phone}</a>}
                {c.email && <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" /> {c.email}</span>}
                {c.address && <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {c.address}</span>}
              </div>
              {c.notes && <p className="mt-1 text-xs italic text-slate-500">{c.notes}</p>}
            </div>
          </div>
          <div className="flex gap-6 text-right">
            <div><div className="text-xs text-slate-500">Visits</div><div className="text-lg font-bold text-slate-900">{c.autoJobCards.length}</div></div>
            <div><div className="text-xs text-slate-500">Paid so far</div><div className="text-lg font-bold text-slate-900">{money(c.spent)}</div></div>
            <div><div className="text-xs text-slate-500">Balance due</div><div className={c.outstanding ? 'text-lg font-bold text-amber-700' : 'text-lg font-bold text-slate-400'}>{money(c.outstanding)}</div></div>
            {manage && <Button variant="secondary" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5" /> Edit</Button>}
          </div>
        </div>
      </Card>

      <div>
        <SectionTitle action={manage && <Button size="sm" variant="secondary" onClick={() => setAddVehicle(true)}><Plus className="h-3.5 w-3.5" /> Add vehicle</Button>}>Vehicles</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {c.autoVehicles.map((v) => (
            <Link key={v.id} href={`/auto/vehicles/${v.id}`}>
              <Card className="h-full p-4 transition-shadow hover:shadow-md">
                <VehicleTag v={v} sub={[v.variant, v.year, v.fuel].filter(Boolean).join(' · ')} />
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <div>Odometer <div className="font-semibold text-slate-800">{v.odometer.toLocaleString()} km</div></div>
                  <div>Next service <div className="font-semibold text-slate-800">{v.nextServiceDate ? fmtDate(v.nextServiceDate) : '—'}</div></div>
                </div>
              </Card>
            </Link>
          ))}
          {!c.autoVehicles.length && <Card className="p-6 text-center text-sm text-slate-400">No vehicles yet.</Card>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionTitle>Service history</SectionTitle>
          <StateCard empty={!c.autoJobCards.length} emptyText="No visits yet.">
            <Table head={['Job card', 'Vehicle', 'Work', 'Status', 'Amount']}>
              {c.autoJobCards.map((j) => (
                <tr key={j.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/auto/job-cards/${j.id}`)}>
                  <Td><div className="font-semibold text-slate-800">{j.number}</div><div className="text-xs text-slate-400">{fmtDate(j.createdAt)}</div></Td>
                  <Td><Plate reg={j.vehicle.regNumber} /></Td>
                  <Td className="max-w-xs truncate text-xs">{j.complaints}</Td>
                  <Td><JobBadge status={j.status} /></Td>
                  <Td className="tabular-nums">{money(j.total)}</Td>
                </tr>
              ))}
            </Table>
          </StateCard>
        </div>
        <div className="space-y-5">
          <div>
            <SectionTitle>Bookings</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!c.autoAppointments.length && <p className="p-4 text-center text-sm text-slate-400">No bookings.</p>}
              {c.autoAppointments.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <CalendarClock className="h-4 w-4 text-slate-400" />
                  <div className="min-w-0 flex-1"><div className="truncate text-slate-800">{a.service}</div><div className="text-xs text-slate-400">{fmtDateTime(a.scheduledAt)} · {a.vehicle.regNumber}</div></div>
                  <ApptBadge status={a.status} />
                </div>
              ))}
            </Card>
          </div>
          {hasPermission('auto.billing.read') && (
            <div>
              <SectionTitle>Invoices</SectionTitle>
              <Card className="divide-y divide-slate-50">
                {!c.invoices.length && <p className="p-4 text-center text-sm text-slate-400">No invoices.</p>}
                {c.invoices.slice(0, 8).map((i) => (
                  <div key={i.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                    <div className="flex-1"><div className="font-medium text-slate-800">{i.number}</div><div className="text-xs text-slate-400">{fmtDate(i.issueDate)}</div></div>
                    <span className="tabular-nums text-slate-700">{money(i.total)}</span>
                    <StatusBadge status={i.status} />
                  </div>
                ))}
              </Card>
            </div>
          )}
        </div>
      </div>

      {editing && <CustomerModal customer={c} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void reload(); }} />}
      {addVehicle && <VehicleModal customerId={c.id} vehicle={null} onClose={() => setAddVehicle(false)} onSaved={() => { setAddVehicle(false); void reload(); }} />}
    </div>
  );
}
