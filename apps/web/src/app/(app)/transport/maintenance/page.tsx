'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { inrShort } from '@/lib/real-estate-types';
import { MAINT_LABEL, MaintenanceStatus, VehicleStatus, fmtDay, fmtDayYear } from '@/lib/transport-types';
import { Button } from '@/components/ui';
import { StateCard, StatusBadge, Table, Td, useApiData } from '@/components/kit';
import { PageTitle, Pills } from '@/components/transport/shared';
import { CompleteMaintenanceModal, MaintenanceInput, MaintenanceModal } from '@/components/transport/modals';
import { cn } from '@/lib/cn';

interface Row extends MaintenanceInput {
  status: MaintenanceStatus; completedDate: string | null; odometerKm: number | null; kmLeft: number | null; daysLeft: number | null; overdue: boolean;
  vehicle: { id: string; registrationNo: string; type: string; odometerKm: number; status: VehicleStatus };
}

export default function MaintenancePage() {
  const { hasPermission } = useSession();
  const [view, setView] = useState<'open' | 'done' | 'all'>('open');
  const { data, loading, error, forbidden, reload } = useApiData<Row[]>(`/transport/maintenance?view=${view}`);
  const [edit, setEdit] = useState<Row | 'new' | null>(null);
  const [complete, setComplete] = useState<Row | null>(null);
  const manage = hasPermission('transport.fleet.manage');
  const done = () => { setEdit(null); setComplete(null); void reload(); };
  async function remove(m: Row) {
    if (!confirm(`Delete "${m.title}"?`)) return;
    await api(`/transport/maintenance/${m.id}`, { method: 'DELETE' }).catch((e) => alert(e.message));
    void reload();
  }
  const due = (m: Row) => {
    const parts: string[] = [];
    if (m.daysLeft != null) parts.push(m.daysLeft < 0 ? `${-m.daysLeft} d overdue` : m.daysLeft === 0 ? 'today' : `in ${m.daysLeft} d`);
    if (m.kmLeft != null) parts.push(m.kmLeft < 0 ? `${(-m.kmLeft).toLocaleString('en-IN')} km over` : `${m.kmLeft.toLocaleString('en-IN')} km left`);
    return parts.join(' · ');
  };
  return (
    <div className="space-y-5">
      <PageTitle title="Maintenance" sub="Service schedule by date and odometer, repairs, tyres and workshop costs">
        {manage && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4" /> Schedule</Button>}
      </PageTitle>
      <Pills value={view} onChange={setView} options={[{ value: 'open', label: 'Scheduled & in workshop' }, { value: 'done', label: 'History' }, { value: 'all', label: 'All' }]} />
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText={view === 'open' ? 'Nothing due. 🎉' : 'No maintenance records.'}>
        <Table head={['Vehicle', 'Job', 'Status', view === 'done' ? 'Done on' : 'Due', 'Workshop', 'Cost', '']}>
          {(data ?? []).map((m) => (
            <tr key={m.id} className={cn(m.overdue && 'bg-red-50/40')}>
              <Td><Link href={`/transport/fleet/${m.vehicle.id}`} className="font-medium text-blue-600">{m.vehicle.registrationNo}</Link><div className="text-xs text-slate-400">{m.vehicle.type} · {m.vehicle.odometerKm.toLocaleString('en-IN')} km</div></Td>
              <Td><div className="font-medium text-slate-800">{m.title}</div><div className="text-xs text-slate-400">{MAINT_LABEL[m.type] ?? m.type}</div></Td>
              <Td><StatusBadge status={m.overdue ? 'OVERDUE' : m.status} label={m.overdue ? 'Overdue' : m.status === 'IN_PROGRESS' ? 'In workshop' : undefined} /></Td>
              <Td className="text-xs">{m.completedDate ? fmtDayYear(m.completedDate) : <>{fmtDay(m.dueDate)}{m.dueOdometerKm ? ` · ${m.dueOdometerKm.toLocaleString('en-IN')} km` : ''}<div className={m.overdue ? 'font-semibold text-red-600' : 'text-slate-400'}>{due(m)}</div></>}</Td>
              <Td className="text-xs">{m.vendor ?? '—'}</Td>
              <Td className="tabular-nums">{m.cost ? inrShort(m.cost) : '—'}</Td>
              <Td>
                {manage && (m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS') && (
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setComplete(m)}><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Done</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEdit(m)}><Pencil className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" onClick={() => remove(m)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                )}
              </Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      {edit && <MaintenanceModal job={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={done} />}
      {complete && <CompleteMaintenanceModal job={complete} onClose={() => setComplete(null)} onSaved={done} />}
    </div>
  );
}
