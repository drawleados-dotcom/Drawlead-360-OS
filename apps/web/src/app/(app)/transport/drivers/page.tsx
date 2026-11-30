'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { DriverStatus } from '@/lib/transport-types';
import { Button, Card, Input } from '@/components/ui';
import { ErrorNote, StateCard, StatusBadge, Table, Td, localDay, useAction, useApiData } from '@/components/kit';
import { DriverBadge, ExpiryChip, PageTitle, Pills } from '@/components/transport/shared';
import { DriverInput, DriverModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface Perf { trips: number; km: number; delivered: number; failed: number; successPct: number | null; onTimePct: number | null; score: number | null }
interface DriverRow extends DriverInput {
  code: string; status: DriverStatus; vehicle: { id: string; registrationNo: string; type: string } | null; hub: { name: string } | null;
  trip: { id: string; number: string; vehicle: { registrationNo: string } | null } | null; today: string | null; licenceDaysLeft: number | null; hasLogin: boolean; performance: Perf | null;
}
type Mark = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';
interface AttRow { id: string; code: string; name: string; phone: string; status: DriverStatus; vehicle: { registrationNo: string } | null; mark: { status: Mark; note: string | null } | null; trips: number }

export default function DriversPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const [tab, setTab] = useState<'drivers' | 'attendance'>('drivers');
  const [view, setView] = useState<'all' | DriverStatus>('all');
  const [adding, setAdding] = useState(false);
  const { data, loading, error, forbidden } = useApiData<DriverRow[]>('/transport/drivers');
  const rows = useMemo(() => (data ?? []).filter((d) => view === 'all' || d.status === view), [data, view]);
  const count = (s: DriverStatus) => (data ?? []).filter((d) => d.status === s).length;

  return (
    <div className="space-y-5">
      <PageTitle title="Drivers" sub="Profiles, licences, vehicle assignment, attendance and performance">
        {hasPermission('transport.driver.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add driver</Button>}
      </PageTitle>
      <div className="flex gap-4 overflow-x-auto overflow-y-hidden whitespace-nowrap border-b border-slate-200">
        {(['drivers', 'attendance'] as const).map((t) => <button key={t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-1 pb-2 text-sm font-medium', tab === t ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500')}>{t === 'drivers' ? 'Drivers' : 'Attendance'}</button>)}
      </div>
      {tab === 'drivers' ? (
        <>
          <Pills value={view} onChange={setView} options={[{ value: 'all', label: 'All', count: data?.length }, { value: 'AVAILABLE', label: 'Available', count: count('AVAILABLE') }, { value: 'ON_TRIP', label: 'On trip', count: count('ON_TRIP') }, { value: 'ON_LEAVE', label: 'On leave', count: count('ON_LEAVE') }, { value: 'OFF_DUTY', label: 'Off duty', count: count('OFF_DUTY') }]} />
          <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!rows.length} emptyText="No drivers here.">
            <Table head={['Driver', 'Status', 'Vehicle', 'Licence', 'Today', '90-day performance', 'Score']}>
              {rows.map((d) => (
                <tr key={d.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/transport/drivers/${d.id}`)}>
                  <Td><div className="font-medium text-slate-800">{d.name}</div><div className="text-xs text-slate-400">{d.code} · {d.phone}{d.hasLogin ? ' · app login' : ''}</div></Td>
                  <Td><DriverBadge status={d.status} />{d.trip && <div className="mt-1 text-xs text-slate-500">{d.trip.number}</div>}</Td>
                  <Td>{d.trip?.vehicle?.registrationNo ?? d.vehicle?.registrationNo ?? <span className="text-slate-400">—</span>}</Td>
                  <Td><div className="text-xs text-slate-600">{d.licenceType ?? '—'}</div><ExpiryChip daysLeft={d.licenceDaysLeft} /></Td>
                  <Td>{d.today ? <StatusBadge status={d.today} /> : <span className="text-xs text-slate-400">Not marked</span>}</Td>
                  <Td className="text-xs text-slate-600">{d.performance ? <>{d.performance.trips} trips · {d.performance.km.toLocaleString('en-IN')} km<br />{d.performance.delivered} delivered{d.performance.failed ? ` · ${d.performance.failed} failed` : ''}{d.performance.onTimePct != null ? ` · ${d.performance.onTimePct}% on time` : ''}</> : '—'}</Td>
                  <Td>{d.performance?.score != null ? <span className="inline-flex items-center gap-1 font-semibold text-amber-600"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{d.performance.score}</span> : '—'}</Td>
                </tr>
              ))}
            </Table>
          </StateCard>
        </>
      ) : <Attendance canMark={hasPermission('transport.driver.manage')} />}
      {adding && <DriverModal driver={null} onClose={() => setAdding(false)} onSaved={(id) => router.push(`/transport/drivers/${id}`)} />}
    </div>
  );
}

function Attendance({ canMark }: { canMark: boolean }) {
  const [date, setDate] = useState(localDay());
  const { data, loading, error, reload } = useApiData<AttRow[]>(`/transport/drivers/attendance?date=${date}`);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const { busy, error: saveError, run } = useAction();
  useEffect(() => {
    setMarks(Object.fromEntries((data ?? []).map((d) => [d.id, d.mark?.status ?? (d.status === 'ON_LEAVE' ? 'LEAVE' : 'PRESENT')])));
  }, [data]);
  async function save() {
    const r = await run(() => api('/transport/drivers/attendance', { method: 'PUT', body: { date, entries: Object.entries(marks).map(([driverId, status]) => ({ driverId, status })) } }));
    if (r) void reload();
  }
  const opts: [Mark, string, string][] = [['PRESENT', 'Present', 'bg-emerald-600'], ['HALF_DAY', 'Half day', 'bg-amber-500'], ['ABSENT', 'Absent', 'bg-red-600'], ['LEAVE', 'Leave', 'bg-slate-500']];
  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input type="date" value={date} max={localDay()} onChange={(e) => setDate(e.target.value)} className="w-44" />
        <span className="text-xs text-slate-500">Saved to HR attendance. Today’s absentees are taken off dispatch.</span>
        {canMark && <Button className="ml-auto" onClick={save} disabled={busy || !data?.length}>{busy ? 'Saving…' : 'Save attendance'}</Button>}
      </div>
      <StateCard loading={loading && !data} error={error} empty={!data?.length} emptyText="No active drivers.">
        <div className="divide-y divide-slate-100">
          {(data ?? []).map((d) => (
            <div key={d.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-slate-800">{d.name}</div>
                <div className="text-xs text-slate-400">{d.code}{d.vehicle ? ` · ${d.vehicle.registrationNo}` : ''}{d.trips ? ` · ${d.trips} trip(s) that day` : ''}{d.mark ? '' : ' · not marked yet'}</div>
              </div>
              <div className="flex gap-1">
                {opts.map(([k, label, color]) => (
                  <button key={k} disabled={!canMark} onClick={() => setMarks({ ...marks, [d.id]: k })} className={cn('rounded-md px-2.5 py-1 text-xs font-medium', marks[d.id] === k ? `${color} text-white` : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>{label}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </StateCard>
      <ErrorNote error={saveError} />
    </Card>
  );
}
