'use client';

import { useState } from 'react';
import { Check, ChevronDown, Hourglass, Phone, ThumbsDown, ThumbsUp, Wrench } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Card, Select, Textarea } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, fmtDate, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { ApptStatus, FLOW, JobStatus, VehicleType, flowIndex, fmtDateTime } from '@/lib/auto-types';
import { ApptBadge, JobBadge, VehicleTag } from './shared';
import { SlotPicker } from './modals';

interface PortalJob {
  id: string;
  number: string;
  status: JobStatus;
  createdAt: string;
  promisedAt: string | null;
  deliveredAt: string | null;
  complaints: string;
  odometerIn: number;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  estimateRevision: number;
  approvedAt: string | null;
  approvedBy: string | null;
  vehicle: { id: string; regNumber: string; make: string; model: string; type: VehicleType };
  lines: { id: string; kind: 'LABOUR' | 'PART'; description: string; quantity: number; rate: number; amount: number; done: boolean }[];
  events: { id: string; action: string; status: string | null; note: string | null; createdAt: string }[];
}

interface PortalView {
  business: { name: string; phone: string | null; address: string | null; paymentInstructions: string };
  services: string[];
  customers: { id: string; name: string }[];
  summary: { vehicles: number; active: number; awaitingApproval: number; outstanding: number };
  vehicles: { id: string; type: VehicleType; regNumber: string; make: string; model: string; variant: string | null; year: number | null; fuel: string | null; odometer: number; insuranceExpiry: string | null; lastServiceAt: string | null; nextServiceDate: string | null }[];
  appointments: { id: string; scheduledAt: string; service: string; status: ApptStatus; vehicle: { regNumber: string; make: string; model: string } }[];
  jobCards: PortalJob[];
  invoices: { id: string; number: string; issueDate: string; status: string; total: number; amountPaid: number; outstanding: number; items: { description: string; quantity: number; rate: number }[]; notes: string | null }[];
}

export function AutoPortal() {
  const { data, loading, error, forbidden, reload } = useApiData<PortalView>('/auto/portal');
  const money = useMoney();
  if (!data) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  if (!data.customers.length)
    return <Card className="mx-auto max-w-md p-8 text-center text-sm text-slate-500">Your login isn’t linked to a customer account yet. Please ask {data.business.name} to link it.</Card>;
  const waiting = data.jobCards.filter((j) => j.status === 'ESTIMATE_SENT');
  const active = data.jobCards.filter((j) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'ESTIMATE_SENT'].includes(j.status));
  const past = data.jobCards.filter((j) => ['DELIVERED', 'CANCELLED', 'REJECTED'].includes(j.status));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-900 p-6 text-white">
        <p className="text-sm text-cyan-200">{data.business.name}</p>
        <h1 className="mt-1 text-2xl font-bold">Hello, {data.customers[0].name.split(' ')[0]}</h1>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            ['My vehicles', data.summary.vehicles],
            ['In the workshop', data.summary.active],
            ['Awaiting your approval', data.summary.awaitingApproval],
            ['Balance due', money(data.summary.outstanding)],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur">
              <div className="text-xl font-bold">{v}</div>
              <div className="text-xs text-cyan-100">{k}</div>
            </div>
          ))}
        </div>
        {data.business.phone && <a href={`tel:${data.business.phone}`} className="mt-4 inline-flex items-center gap-1.5 text-xs text-cyan-100 hover:text-white"><Phone className="h-3.5 w-3.5" /> Call the workshop: {data.business.phone}</a>}
      </div>

      {waiting.map((j) => <ApprovalCard key={j.id} j={j} onDone={reload} />)}

      {active.length > 0 && (
        <div>
          <SectionTitle>In the workshop now</SectionTitle>
          <div className="space-y-3">{active.map((j) => <TrackCard key={j.id} j={j} />)}</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-6 lg:col-span-3">
          <div>
            <SectionTitle>My vehicles</SectionTitle>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.vehicles.map((v) => (
                <Card key={v.id} className="p-4">
                  <VehicleTag v={v} sub={[v.variant, v.year, v.fuel].filter(Boolean).join(' · ')} />
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div><dt className="text-slate-500">Last service</dt><dd className="font-medium text-slate-800">{v.lastServiceAt ? fmtDate(v.lastServiceAt) : '—'}</dd></div>
                    <div><dt className="text-slate-500">Next service due</dt><dd className="font-medium text-slate-800">{v.nextServiceDate ? fmtDate(v.nextServiceDate) : '—'}</dd></div>
                    <div><dt className="text-slate-500">Odometer</dt><dd className="font-medium text-slate-800">{v.odometer.toLocaleString()} km</dd></div>
                    <div><dt className="text-slate-500">Insurance till</dt><dd className={cn('font-medium', v.insuranceExpiry && new Date(v.insuranceExpiry).getTime() - Date.now() < 30 * 86_400_000 ? 'text-red-600' : 'text-slate-800')}>{v.insuranceExpiry ? fmtDate(v.insuranceExpiry) : '—'}</dd></div>
                  </dl>
                </Card>
              ))}
            </div>
          </div>

          <div>
            <SectionTitle>Service history</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!past.length && <p className="p-6 text-center text-sm text-slate-400">No past visits yet.</p>}
              {past.map((j) => <HistoryRow key={j.id} j={j} />)}
            </Card>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <BookCard data={data} onBooked={reload} />
          <div>
            <SectionTitle>My bookings</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!data.appointments.length && <p className="p-4 text-center text-sm text-slate-400">No bookings.</p>}
              {data.appointments.slice(0, 8).map((a) => <BookingRow key={a.id} a={a} onDone={reload} />)}
            </Card>
          </div>
          <div>
            <SectionTitle>Invoices</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {!data.invoices.length && <p className="p-4 text-center text-sm text-slate-400">No invoices yet.</p>}
              {data.invoices.map((i) => (
                <div key={i.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
                  <div className="flex-1"><div className="font-medium text-slate-800">{i.number}</div><div className="text-xs text-slate-400">{fmtDate(i.issueDate)}</div></div>
                  <div className="text-right"><div className="tabular-nums text-slate-800">{money(i.total)}</div>{i.outstanding > 0 && <div className="text-[11px] font-medium text-amber-700">{money(i.outstanding)} due</div>}</div>
                  <StatusBadge status={i.status} />
                </div>
              ))}
            </Card>
            {data.business.paymentInstructions && data.summary.outstanding > 0 && <p className="mt-2 text-xs text-slate-500">Pay by: {data.business.paymentInstructions}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Lines({ j }: { j: PortalJob }) {
  const money = useMoney();
  return (
    <div className="text-sm">
      {j.lines.map((l) => (
        <div key={l.id} className="flex justify-between gap-3 border-b border-slate-50 py-1.5 last:border-0">
          <span className="text-slate-700">{l.kind === 'PART' ? 'Part: ' : ''}{l.description}{l.quantity !== 1 ? ` × ${l.quantity}` : ''}</span>
          <span className="tabular-nums text-slate-600">{money(l.amount)}</span>
        </div>
      ))}
      <div className="mt-2 space-y-0.5 text-right text-xs text-slate-500">
        {j.discount > 0 && <div>Discount − {money(j.discount)}</div>}
        <div>GST {j.taxRate}%: {money(j.taxAmount)}</div>
        <div className="text-base font-bold text-slate-900">Total {money(j.total)}</div>
      </div>
    </div>
  );
}

function ApprovalCard({ j, onDone }: { j: PortalJob; onDone: () => void }) {
  const [note, setNote] = useState('');
  const act = useAction();
  const decide = (approve: boolean) =>
    act.run(async () => {
      await api(`/auto/portal/job-cards/${j.id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', body: { note: note.trim() || undefined } });
      onDone();
    });
  return (
    <Card className="overflow-hidden border-amber-300 shadow-md">
      <div className="flex items-center gap-2 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
        <Hourglass className="h-4 w-4" /> Your approval is needed{j.estimateRevision > 1 ? ' for a revised estimate' : ''}
      </div>
      <div className="grid gap-4 p-4 sm:grid-cols-2">
        <div>
          <VehicleTag v={j.vehicle} sub={`${j.number} · checked in ${fmtDateTime(j.createdAt)}`} />
          <p className="mt-3 text-xs text-slate-500">You reported</p>
          <p className="text-sm text-slate-800">{j.complaints}</p>
        </div>
        <Lines j={j} />
      </div>
      <div className="space-y-3 border-t border-slate-100 px-4 py-3">
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Message to the workshop (optional)" />
        <div className="flex flex-wrap gap-2">
          <Button className="bg-emerald-600 hover:bg-emerald-700" disabled={act.busy} onClick={() => decide(true)}><ThumbsUp className="h-4 w-4" /> Approve &amp; start work</Button>
          <Button variant="secondary" disabled={act.busy} onClick={() => decide(false)}><ThumbsDown className="h-4 w-4" /> Not now</Button>
        </div>
        <ErrorNote error={act.error} />
      </div>
    </Card>
  );
}

function TrackCard({ j }: { j: PortalJob }) {
  const step = flowIndex(j.status);
  const last = j.events[j.events.length - 1];
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <VehicleTag v={j.vehicle} sub={j.number} />
        <JobBadge status={j.status} />
      </div>
      <div className="mt-4 flex items-center gap-1">
        {FLOW.map((f, i) => (
          <div key={f.key} className="flex-1">
            <div className={cn('h-1.5 rounded-full', i < step ? 'bg-emerald-500' : i === step ? 'bg-cyan-500' : 'bg-slate-100')} />
            <div className={cn('mt-1 hidden text-[10px] sm:block', i <= step ? 'font-medium text-slate-700' : 'text-slate-400')}>{f.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
        {last && <span><Wrench className="mr-1 inline h-3.5 w-3.5" />{last.note ?? last.status} · {fmtDateTime(last.createdAt)}</span>}
        {j.promisedAt && <span>Expected ready: <b className="text-slate-700">{fmtDateTime(j.promisedAt)}</b></span>}
      </div>
    </Card>
  );
}

function HistoryRow({ j }: { j: PortalJob }) {
  const [open, setOpen] = useState(false);
  const money = useMoney();
  return (
    <div className="px-4 py-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 text-left">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800">{j.vehicle.make} {j.vehicle.model} <span className="text-xs font-normal text-slate-400">{j.number}</span></div>
          <div className="truncate text-xs text-slate-500">{fmtDate(j.deliveredAt ?? j.createdAt)} · {j.complaints}</div>
        </div>
        <span className="text-sm tabular-nums text-slate-700">{money(j.total)}</span>
        <ChevronDown className={cn('h-4 w-4 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className="mt-2 rounded-lg bg-slate-50 p-3"><Lines j={j} /></div>}
    </div>
  );
}

function BookCard({ data, onBooked }: { data: PortalView; onBooked: () => void }) {
  const [vehicleId, setVehicleId] = useState(data.vehicles[0]?.id ?? '');
  const [service, setService] = useState('');
  const [date, setDate] = useState(localDay());
  const [slot, setSlot] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const act = useAction();
  const book = () =>
    act.run(async () => {
      if (!vehicleId || !service || !slot) return act.setError('Choose the vehicle, the service and a time');
      await api('/auto/portal/appointments', { method: 'POST', body: { vehicleId, service, scheduledAt: slot } });
      setDone(true);
      setSlot(null);
      onBooked();
    });
  return (
    <Card className="p-4">
      <h2 className="text-sm font-semibold text-slate-900">Book a service</h2>
      {done ? (
        <div className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"><Check className="mr-1 inline h-4 w-4" /> Booked. The workshop will confirm your slot. <button className="ml-1 font-medium underline" onClick={() => setDone(false)}>Book another</button></div>
      ) : (
        <div className="mt-3 space-y-3">
          <Select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            {data.vehicles.map((v) => <option key={v.id} value={v.id}>{v.regNumber} · {v.make} {v.model}</option>)}
          </Select>
          <Select value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">What do you need?</option>
            {data.services.map((s) => <option key={s}>{s}</option>)}
          </Select>
          <SlotPicker path="/auto/portal/slots" date={date} setDate={(d) => { setDate(d); setSlot(null); }} value={slot} onChange={setSlot} />
          <Button className="w-full" onClick={book} disabled={act.busy}>{act.busy ? 'Booking…' : 'Book this slot'}</Button>
          <ErrorNote error={act.error} />
        </div>
      )}
    </Card>
  );
}

function BookingRow({ a, onDone }: { a: PortalView['appointments'][number]; onDone: () => void }) {
  const act = useAction();
  const canCancel = ['BOOKED', 'CONFIRMED'].includes(a.status) && new Date(a.scheduledAt).getTime() > Date.now();
  return (
    <div className="flex items-center gap-2 px-4 py-2.5 text-sm">
      <div className="min-w-0 flex-1"><div className="truncate text-slate-800">{a.service}</div><div className="text-xs text-slate-400">{fmtDateTime(a.scheduledAt)} · {a.vehicle.regNumber}</div></div>
      <ApptBadge status={a.status} />
      {canCancel && (
        <button disabled={act.busy} className="text-xs text-slate-400 hover:text-red-600" onClick={() => { if (confirm('Cancel this booking?')) void act.run(async () => { await api(`/auto/portal/appointments/${a.id}/cancel`, { method: 'POST' }); onDone(); }); }}>Cancel</button>
      )}
    </div>
  );
}
