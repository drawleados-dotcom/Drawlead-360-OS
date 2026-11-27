'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Handshake, KeyRound, Plus, Search, Tag, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { DEAL_STATUS_LABEL, DealRow, DealType, inrShort } from '@/lib/real-estate-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { Progress, Stat, StateCard, StatusBadge, Table, Td, fmtDate, useApiData } from "@/components/kit";
import { DealModal } from '@/components/real-estate/modals';
import { cn } from '@/lib/cn';

export default function DealsPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const [type, setType] = useState<'' | DealType>('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [booking, setBooking] = useState(false);
  const qs = new URLSearchParams({ ...(type ? { type } : {}), ...(status ? { status } : {}) }).toString();
  const { data, loading, error, forbidden } = useApiData<DealRow[]>(`/real-estate/deals${qs ? `?${qs}` : ''}`);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((d) => !s || [d.number, d.customer.name, d.property.title, d.property.code].some((x) => x.toLowerCase().includes(s)));
  }, [data, q]);
  const live = rows.filter((d) => d.status !== 'CANCELLED');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales & rentals</h1>
          <p className="text-sm text-slate-500">Bookings, agreements, leases and their payment schedules.</p>
        </div>
        {hasPermission('realestate.deal.manage') && <Button onClick={() => setBooking(true)}><Plus className="h-4 w-4" /> New booking</Button>}
      </div>

      {data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Tag} label="Open sales" value={live.filter((d) => d.type === 'SALE' && d.status !== 'COMPLETED').length} hint={inrShort(live.filter((d) => d.type === 'SALE' && d.status !== 'COMPLETED').reduce((s, d) => s + d.price, 0)) + ' in pipeline'} tint="bg-indigo-50 text-indigo-600" />
          <Stat icon={KeyRound} label="Active leases" value={live.filter((d) => d.status === 'ACTIVE').length} hint={inrShort(live.filter((d) => d.status === 'ACTIVE').reduce((s, d) => s + d.price, 0)) + '/mo rent roll'} tint="bg-teal-50 text-teal-600" />
          <Stat icon={Wallet} label="Received" value={inrShort(live.reduce((s, d) => s + d.received, 0))} hint={`${inrShort(live.reduce((s, d) => s + d.outstanding, 0))} still to collect`} tint="bg-emerald-50 text-emerald-600" />
          <Stat icon={Handshake} label="Overdue" value={inrShort(live.reduce((s, d) => s + d.overdue, 0))} tint={live.some((d) => d.overdue) ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} />
        </div>
      )}

      <Card className="flex flex-wrap items-center gap-2 p-3">
        <div className="flex rounded-lg border border-slate-300 p-0.5">
          {([['', 'All'], ['SALE', 'Sales'], ['RENTAL', 'Rentals']] as const).map(([v, label]) => (
            <button key={v} onClick={() => setType(v)} className={cn('rounded-md px-3 py-1.5 text-sm', type === v ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>{label}</button>
          ))}
        </div>
        <Select className="h-9 w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          <option value="BOOKED">Booked</option>
          <option value="AGREEMENT">Agreement signed</option>
          <option value="ACTIVE">Lease active</option>
          <option value="COMPLETED">Registered / ended</option>
          <option value="CANCELLED">Cancelled</option>
        </Select>
        <div className="relative ml-auto min-w-[220px]">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="h-9 pl-9" placeholder="Search number, client, property…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </Card>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={rows.length === 0} emptyText="No deals yet. Book a property to start a sale or lease.">
        <Table head={['Deal', 'Property', 'Client', 'Agent', 'Value', 'Collected', 'Status']}>
          {rows.map((d) => {
            const pct = d.scheduled ? Math.round((d.received / d.scheduled) * 100) : 0;
            return (
              <tr key={d.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/real-estate/deals/${d.id}`)}>
                <Td>
                  <div className="font-semibold text-slate-800">{d.number}</div>
                  <div className="text-xs text-slate-400">{d.type === 'SALE' ? 'Sale' : 'Rental'} · {fmtDate(d.bookingDate)}</div>
                </Td>
                <Td><div className="max-w-[220px] truncate">{d.property.title}</div><div className="text-xs text-slate-400">{d.property.code}</div></Td>
                <Td>{d.customer.name}</Td>
                <Td>{d.agent?.name ?? '—'}</Td>
                <Td className="whitespace-nowrap font-medium text-slate-800">
                  {d.type === 'RENTAL' ? `${inrShort(d.price)}/mo` : inrShort(d.price)}
                  {d.type === 'RENTAL' && d.leaseEnd && <div className="text-xs font-normal text-slate-400">till {fmtDate(d.leaseEnd)}</div>}
                </Td>
                <Td className="min-w-[140px]">
                  <div className="mb-1 flex justify-between text-xs"><span>{inrShort(d.received)}</span><span className="text-slate-400">{pct}%</span></div>
                  <Progress value={pct} />
                  {d.overdue > 0 && <div className="mt-1 text-xs font-semibold text-red-600">{inrShort(d.overdue)} overdue</div>}
                </Td>
                <Td><StatusBadge status={d.status} label={DEAL_STATUS_LABEL[d.type][d.status]} /></Td>
              </tr>
            );
          })}
        </Table>
      </StateCard>

      {booking && <DealModal onClose={() => setBooking(false)} onSaved={(id) => router.push(`/real-estate/deals/${id}`)} />}
    </div>
  );
}
