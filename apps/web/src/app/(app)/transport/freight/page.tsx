'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Anchor, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { FreightStatus, MODE_LABEL, Mode, fmtDateTime, fmtDay, kg } from '@/lib/transport-types';
import { Button, Card, Input } from '@/components/ui';
import { Progress, SectionTitle, StateCard, Table, Td, useApiData } from '@/components/kit';
import { FreightBadge, ModeIcon, PageTitle, Pills } from '@/components/transport/shared';
import { FreightModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface Row {
  id: string; number: string; mode: Mode; direction: string; status: FreightStatus; originPort: string; destinationPort: string; carrier: string | null; vesselFlight: string | null; blAwbNo: string | null;
  etd: string | null; eta: string | null; atd: string | null; ata: string | null; grossWeightKg: number; volumeCbm: number; revenue: number; margin: number; late: boolean;
  customer: { id: string; name: string } | null; invoice: { number: string; status: string } | null; containers: { number: string; type: string; status: string }[];
  milestonesDone: number; milestonesTotal: number; nextMilestone: { title: string; plannedAt: string | null } | null;
}
interface Ev { date: string; kind: 'CUTOFF' | 'DEPARTURE' | 'ARRIVAL'; booking: { id: string; number: string; mode: Mode; carrier: string | null; vesselFlight: string | null; originPort: string; destinationPort: string; customer: { name: string } | null } }

export default function FreightPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const [view, setView] = useState<'active' | 'upcoming' | 'completed' | 'all'>('active');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSearch(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, loading, error, forbidden } = useApiData<Row[]>(`/transport/freight?view=${view}${search ? `&q=${encodeURIComponent(search)}` : ''}`);
  const schedule = useApiData<Ev[]>('/transport/freight/schedule');

  return (
    <div className="space-y-5">
      <PageTitle title="Freight forwarding" sub="Sea, air, rail and road bookings with containers, documents and milestones">
        {hasPermission('transport.freight.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> New booking</Button>}
      </PageTitle>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Pills value={view} onChange={setView} options={[{ value: 'active', label: 'Active' }, { value: 'upcoming', label: 'Departing soon' }, { value: 'completed', label: 'Completed' }, { value: 'all', label: 'All' }]} />
            <div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Booking, BL / AWB, container, port…" className="pl-9" /></div>
          </div>
          <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText="No freight bookings here.">
            <Table head={['Booking', 'Lane', 'Carrier', 'Schedule', 'Cargo', 'Progress', 'Money']}>
              {(data ?? []).map((b) => (
                <tr key={b.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/transport/freight/${b.id}`)}>
                  <Td className="whitespace-nowrap"><div className="flex items-center gap-1.5 font-medium text-slate-800"><ModeIcon mode={b.mode} className="h-4 w-4 text-indigo-500" />{b.number}</div><FreightBadge status={b.status} />{b.late && <div className="text-[11px] font-semibold text-red-600">Late</div>}</Td>
                  <Td className="min-w-[200px]"><div className="text-slate-700">{b.originPort} → {b.destinationPort}</div><div className="text-xs text-slate-400">{b.customer?.name ?? '—'} · {b.direction.toLowerCase()}</div></Td>
                  <Td className="min-w-[130px] text-xs">{b.carrier ?? '—'}{b.vesselFlight ? <div className="text-slate-500">{b.vesselFlight}</div> : null}{b.blAwbNo && <div className="font-mono text-slate-400">{b.blAwbNo}</div>}</Td>
                  <Td className="whitespace-nowrap text-xs">ETD {fmtDay(b.atd ?? b.etd)}{b.atd ? ' ✓' : ''}<br />ETA {fmtDay(b.ata ?? b.eta)}{b.ata ? ' ✓' : ''}</Td>
                  <Td className="whitespace-nowrap text-xs">{kg(b.grossWeightKg)} · {b.volumeCbm} m³{b.containers.length > 0 && <div className="text-slate-500">{b.containers.length} × {b.containers[0].type}</div>}</Td>
                  <Td className="w-36"><Progress value={b.milestonesTotal ? (b.milestonesDone / b.milestonesTotal) * 100 : 0} /><div className="mt-1 truncate text-[11px] text-slate-500">{b.nextMilestone ? `Next: ${b.nextMilestone.title}` : 'All done'}</div></Td>
                  <Td className="whitespace-nowrap text-xs tabular-nums">{inrShort(b.revenue)}<div className={cn(b.margin >= 0 ? 'text-emerald-600' : 'text-red-600')}>margin {inrShort(b.margin)}</div>{b.invoice && <div className="text-slate-400">{b.invoice.number}</div>}</Td>
                </tr>
              ))}
            </Table>
          </StateCard>
        </div>
        <Card className="h-fit min-w-0 overflow-hidden p-5">
          <SectionTitle>Shipping schedule · 45 days</SectionTitle>
          {(schedule.data ?? []).length === 0 ? <p className="text-sm text-slate-400">Nothing scheduled.</p> : (
            <ul className="space-y-3">
              {(schedule.data ?? []).map((e, i) => (
                <li key={i} className="flex min-w-0 gap-3">
                  <div className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', e.kind === 'CUTOFF' ? 'bg-amber-50 text-amber-600' : e.kind === 'DEPARTURE' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600')}>{e.kind === 'ARRIVAL' ? <Anchor className="h-4 w-4" /> : <ModeIcon mode={e.booking.mode} className="h-4 w-4" />}</div>
                  <div className="min-w-0 flex-1 text-sm">
                    <div className="font-medium text-slate-800">{e.kind === 'CUTOFF' ? 'Cut-off' : e.kind === 'DEPARTURE' ? 'Departs' : 'Arrives'} · {fmtDateTime(e.date)}</div>
                    <button onClick={() => router.push(`/transport/freight/${e.booking.id}`)} className="block w-full break-words text-left text-xs leading-snug text-slate-500 hover:underline">
                      <span className="font-medium text-slate-600">{e.booking.number}</span> · {e.booking.originPort} → {e.booking.destinationPort}
                      {(e.booking.carrier || e.booking.vesselFlight) && <span className="block text-slate-400">{[e.booking.carrier, e.booking.vesselFlight].filter(Boolean).join(' · ')}</span>}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-[11px] text-slate-400">Modes: {Object.values(MODE_LABEL).join(', ')}</p>
        </Card>
      </div>
      {adding && <FreightModal booking={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/transport/freight/${id}`)} />}
    </div>
  );
}
