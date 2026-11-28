'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Receipt, Route, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { SHIPMENT_LABEL, SHIPMENT_STATUSES, ShipmentRow, ShipmentStatus, fmtDay, kg } from '@/lib/transport-types';
import { Button, Input, Select } from '@/components/ui';
import { Pagination, StateCard, Table, Td, useApiData } from '@/components/kit';
import { PageTitle, Pills, ShipmentBadge, useOptions } from '@/components/transport/shared';
import { TripModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

type View = 'active' | 'pending' | 'delivered' | 'exceptions' | 'uninvoiced' | 'all';

export default function ShipmentsPage() {
  return <Suspense><Shipments /></Suspense>;
}

function Shipments() {
  const router = useRouter();
  const params = useSearchParams();
  const { hasPermission } = useSession();
  const driverOnly = !hasPermission('transport.data.all');
  const opts = useOptions().data;
  const [view, setView] = useState<View>((params.get('view') as View) || (driverOnly ? 'active' : 'all'));
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | ShipmentStatus>('');
  const [customerId, setCustomerId] = useState('');
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [planTrip, setPlanTrip] = useState(false);
  useEffect(() => { const t = setTimeout(() => { setSearch(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { setPicked(new Set()); }, [view, status, customerId, search, page]);

  const qs = new URLSearchParams({ view, page: String(page), ...(search ? { q: search } : {}), ...(status ? { status } : {}), ...(customerId ? { customerId } : {}) });
  const { data, loading, error, forbidden, reload } = useApiData<{ rows: ShipmentRow[]; total: number; page: number; pages: number }>(`/transport/shipments?${qs}`);
  const rows = data?.rows ?? [];
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const selected = rows.filter((r) => picked.has(r.id));
  const oneCustomer = selected.length > 0 && selected.every((r) => r.customer && r.customer.id === selected[0].customer?.id) && selected.every((r) => !r.invoice);
  const plannable = selected.length > 0 && selected.every((r) => !['DELIVERED', 'CANCELLED', 'RETURNED'].includes(r.status));

  async function invoice() {
    if (!confirm(`Raise one invoice to ${selected[0].customer?.name} for ${selected.length} shipment(s)?`)) return;
    try {
      const inv = await api<{ number: string }>('/transport/shipments/invoice', { method: 'POST', body: { shipmentIds: selected.map((s) => s.id) } });
      alert(`Invoice ${inv.number} raised. It is in Finance → Invoices.`);
      void reload();
    } catch (e) { alert((e as Error).message); }
  }

  return (
    <div className="space-y-5">
      <PageTitle title={driverOnly ? 'My shipments' : 'Shipments'} sub={driverOnly ? 'Pickups and deliveries assigned to you' : 'Every consignment: booking, tracking, proof of delivery and billing'}>
        {hasPermission('transport.shipment.manage') && <Link href="/transport/shipments/new"><Button><Plus className="h-4 w-4" /> Book shipment</Button></Link>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <Pills value={view} onChange={(v) => { setView(v); setPage(1); }} options={[
          { value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'pending', label: 'To pick up' }, { value: 'delivered', label: 'Delivered' },
          { value: 'exceptions', label: 'Delayed & failed' }, ...(hasPermission('transport.billing.read') ? [{ value: 'uninvoiced' as View, label: 'Not invoiced' }] : []),
        ]} />
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Number, tracking code, receiver, city…" className="pl-9" />
        </div>
        <Select value={status} onChange={(e) => { setStatus(e.target.value as ShipmentStatus | ''); setPage(1); }} className="w-full sm:w-44">
          <option value="">Any status</option>{SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_LABEL[s]}</option>)}
        </Select>
        {!driverOnly && (
          <Select value={customerId} onChange={(e) => { setCustomerId(e.target.value); setPage(1); }} className="w-full sm:w-52">
            <option value="">All customers</option>{(opts?.customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
      </div>

      {selected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          <b>{selected.length} selected</b> · {kg(selected.reduce((n, s) => n + Math.max(s.weightKg, s.chargeableKg), 0))} · {inrShort(selected.reduce((n, s) => n + s.totalCharge, 0))}
          <div className="ml-auto flex gap-2">
            {hasPermission('transport.trip.manage') && <Button size="sm" variant="secondary" disabled={!plannable} onClick={() => setPlanTrip(true)}><Route className="h-4 w-4" /> Plan a trip</Button>}
            {hasPermission('transport.billing.manage') && <Button size="sm" disabled={!oneCustomer} onClick={invoice} title={oneCustomer ? '' : 'Pick un-invoiced shipments of one customer'}><Receipt className="h-4 w-4" /> Raise invoice</Button>}
          </div>
        </div>
      )}

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No shipments here.">
        <Table head={[
          ...(driverOnly ? [] : [<input key="all" type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={rows.length > 0 && rows.every((r) => picked.has(r.id))} onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />]),
          'Shipment', 'Route', 'Customer', 'Load', 'Status', 'Due', 'Driver / trip', 'Charges',
        ]}>
          {rows.map((s) => (
            <tr key={s.id} className={cn('cursor-pointer hover:bg-slate-50', picked.has(s.id) && 'bg-blue-50/50')} onClick={() => router.push(`/transport/shipments/${s.id}`)}>
              {!driverOnly && <Td onClick={(e) => e.stopPropagation()}><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={picked.has(s.id)} onChange={() => toggle(s.id)} /></Td>}
              <Td><div className="font-medium text-slate-800">{s.number}</div><div className="text-xs text-slate-400">{s.type} · {s.service}</div></Td>
              <Td><div className="text-slate-700">{s.senderCity ?? '—'} → {s.receiverCity ?? '—'}</div><div className="max-w-[200px] truncate text-xs text-slate-400">{s.receiverName}</div></Td>
              <Td>{s.customer?.name ?? '—'}</Td>
              <Td className="whitespace-nowrap tabular-nums">{s.packages} pk · {kg(Math.max(s.weightKg, s.chargeableKg))}{s.codAmount > 0 && <div className="text-xs font-medium text-amber-700">COD ₹{s.codAmount.toLocaleString('en-IN')}</div>}</Td>
              <Td><ShipmentBadge status={s.status} />{s.delayed && <div className="mt-1 text-[11px] font-semibold text-red-600">Delayed</div>}{s.currentHub && s.status === 'AT_HUB' && <div className="mt-0.5 text-[11px] text-slate-500">{s.currentHub.name}</div>}</Td>
              <Td className="whitespace-nowrap">{s.status === 'DELIVERED' ? <span className="text-emerald-700">{fmtDay(s.deliveredAt)}</span> : fmtDay(s.expectedDelivery)}</Td>
              <Td className="text-xs">{s.trip ? <span className="font-medium text-slate-700">{s.trip.number}{s.trip.vehicle ? ` · ${s.trip.vehicle.registrationNo}` : ''}</span> : null}{s.driver && <div className="text-slate-500">{s.driver.name}</div>}{!s.trip && !s.driver && <span className="text-slate-400">Unassigned</span>}</Td>
              <Td className="whitespace-nowrap tabular-nums">{inrShort(s.totalCharge)}{s.invoice && <div className="text-[11px] text-slate-400">{s.invoice.number}</div>}</Td>
            </tr>
          ))}
        </Table>
        {data && data.pages > 1 && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </StateCard>

      {planTrip && <TripModal trip={null} shipmentIds={selected.map((s) => s.id)} onClose={() => setPlanTrip(false)} onSaved={(id) => router.push(`/transport/trips/${id}`)} />}
    </div>
  );
}
