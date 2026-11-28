'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Pencil, Plus, Undo2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import {
  ACTIVITY_LABEL,
  ACTIVITY_TINT,
  ActivityType,
  FieldRow,
  FieldStatus,
  LatLng,
  SEASON_LABEL,
  SeasonRow,
  acres,
  fmtDay,
  fmtDayYear,
  qty,
} from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, Table, Td, useAction, useApiData } from '@/components/kit';
import { FarmMap, polygonAcres } from '@/components/agri/farm-map';
import { FieldStatusChip, SeverityBadge } from '@/components/agri/shared';
import { ActivityModal, FieldModal, SeasonModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

interface FieldDetail extends Omit<FieldRow, 'current'> {
  farm: { id: string; code: string; name: string; latitude: number | null; longitude: number | null };
  seasons: SeasonRow[];
  activities: { id: string; type: ActivityType; title: string; status: string; scheduledDate: string; completedAt: string | null; cost: number; assignee: string | null; season: { crop: string } | null; observation: string | null; severity: 'LOW' | 'MEDIUM' | 'HIGH' | null }[];
  harvests: { id: string; date: string; quantity: number; unit: string; grade: string | null; storage: string | null; season: { crop: string } }[];
  siblings: { id: string; name: string; boundary: LatLng[] | null; status: FieldStatus }[];
}

export default function FieldPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: field, loading, error, forbidden, reload } = useApiData<FieldDetail>(`/farm/fields/${id}`);
  const [modal, setModal] = useState<'edit' | 'crop' | 'job' | null>(null);
  const [drawing, setDrawing] = useState<LatLng[] | null>(null);
  const save = useAction();
  const canManage = hasPermission('agri.farm.manage');

  const mapFields = useMemo(() => {
    if (!field) return [];
    const others = field.siblings.map((s) => ({ ...s, latitude: null, longitude: null }));
    const me = { id: field.id, name: field.name, status: field.status, boundary: drawing ? null : field.boundary, latitude: field.latitude, longitude: field.longitude, highlight: true };
    return [...others, me];
  }, [field, drawing]);
  const draw = useMemo(() => (drawing ? { points: drawing, onChange: setDrawing } : undefined), [drawing]);
  const farmPin = useMemo(() => (field && !field.boundary && field.siblings.every((s) => !s.boundary) ? [field.farm] : []), [field]);

  async function saveBoundary() {
    if (!drawing) return;
    const res = await save.run(() => api(`/farm/fields/${id}/boundary`, { method: 'PUT', body: { points: drawing } }));
    if (res) {
      setDrawing(null);
      void reload();
    }
  }

  return (
    <div className="space-y-5">
      <Link href={field ? `/farm/farms/${field.farm.id}` : '/farm/farms'} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft className="h-4 w-4" /> {field?.farm.name ?? 'Farms & fields'}
      </Link>
      <StateCard loading={loading && !field} error={error} forbidden={forbidden}>
        {field && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-bold text-slate-900">{field.name}</h1>
                  <FieldStatusChip status={field.status} />
                </div>
                <p className="mt-0.5 text-sm text-slate-500">{field.code} · {acres(field.area)}{field.soilType ? ` · ${field.soilType}` : ''}{field.irrigation ? ` · ${field.irrigation} irrigation` : ''}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canManage && <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>}
                {hasPermission('agri.activity.manage') && <Button variant="secondary" onClick={() => setModal('job')}><Plus className="h-4 w-4" /> Plan job</Button>}
                {hasPermission('agri.crop.manage') && <Button onClick={() => setModal('crop')}><Plus className="h-4 w-4" /> Plan crop</Button>}
              </div>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-2 xl:col-span-2">
                <FarmMap height={400} farms={farmPin} fields={mapFields} draw={draw} fallbackCenter={field.farm.latitude != null && field.farm.longitude != null ? [field.farm.latitude, field.farm.longitude] : undefined} />
                {canManage && (
                  <div className="flex flex-wrap items-center gap-2">
                    {drawing ? (
                      <>
                        <span className="text-sm text-slate-600">
                          Click each corner of the field on the map. {drawing.length} points{drawing.length >= 3 ? ` · ${polygonAcres(drawing)} acres` : ''}
                        </span>
                        <div className="ml-auto flex gap-2">
                          <Button size="sm" variant="ghost" onClick={() => setDrawing(drawing.slice(0, -1))} disabled={!drawing.length}><Undo2 className="h-4 w-4" /> Undo</Button>
                          <Button size="sm" variant="ghost" onClick={() => setDrawing(null)}><X className="h-4 w-4" /> Cancel</Button>
                          <Button size="sm" onClick={saveBoundary} disabled={drawing.length < 3 || save.busy}>{save.busy ? 'Saving…' : 'Save boundary'}</Button>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="text-xs text-slate-500">{field.boundary ? 'Boundary drawn · area is calculated from it.' : 'No boundary yet: draw it to put this field on the map and measure its area.'}</span>
                        <Button size="sm" variant="secondary" className="ml-auto" onClick={() => setDrawing([])}>{field.boundary ? 'Redraw boundary' : 'Draw boundary'}</Button>
                      </>
                    )}
                  </div>
                )}
                <ErrorNote error={save.error} />
              </div>

              <div className="space-y-6">
                <div>
                  <SectionTitle>Crop history</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {field.seasons.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No crops planned on this field yet.</p>}
                    {field.seasons.map((s) => (
                      <Link key={s.id} href={`/farm/crops/${s.id}`} className="block px-4 py-3 hover:bg-slate-50">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-slate-800">{s.crop}{s.variety ? ` · ${s.variety}` : ''}</span>
                          <StatusBadge status={s.status === 'GROWING' ? 'ACTIVE' : s.status === 'HARVESTING' ? 'IN_PROGRESS' : s.status} label={s.status.charAt(0) + s.status.slice(1).toLowerCase()} />
                        </div>
                        <div className="text-xs text-slate-500">{SEASON_LABEL[s.season]} {s.year} · sown {fmtDayYear(s.sowingDate)}{s.stage ? ` · ${s.stage}` : ''}</div>
                      </Link>
                    ))}
                  </Card>
                </div>
                <div>
                  <SectionTitle>Harvests</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {field.harvests.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No harvest recorded.</p>}
                    {field.harvests.slice(0, 8).map((h) => (
                      <div key={h.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                        <span className="text-slate-700">{h.season.crop}{h.grade ? ` · ${h.grade}` : ''}</span>
                        <span className="text-right"><span className="font-semibold text-slate-800">{qty(h.quantity, h.unit)}</span><span className="ml-2 text-xs text-slate-400">{fmtDay(h.date)}</span></span>
                      </div>
                    ))}
                  </Card>
                </div>
              </div>
            </div>

            <div>
              <SectionTitle>Field work</SectionTitle>
              <StateCard empty={!field.activities.length} emptyText="No field jobs yet.">
                <Table head={['Date', 'Job', 'Crop', 'Assigned', 'Status', 'Cost', 'Observation']}>
                  {field.activities.map((a) => (
                    <tr key={a.id}>
                      <Td className="whitespace-nowrap">{fmtDay(a.scheduledDate)}</Td>
                      <Td><span className={cn('mr-2 rounded px-1.5 py-0.5 text-[10px] font-semibold', ACTIVITY_TINT[a.type])}>{ACTIVITY_LABEL[a.type]}</span><span className="text-slate-800">{a.title}</span></Td>
                      <Td>{a.season?.crop ?? '—'}</Td>
                      <Td>{a.assignee ?? '—'}</Td>
                      <Td><StatusBadge status={a.status === 'PLANNED' ? 'PENDING' : a.status} label={a.status.charAt(0) + a.status.slice(1).toLowerCase()} /></Td>
                      <Td className="tabular-nums">{a.cost ? inrShort(a.cost) : '—'}</Td>
                      <Td className="max-w-[260px] text-xs">{a.observation ? <span className="inline-flex items-center gap-1.5"><SeverityBadge severity={a.severity} /> {a.observation}</span> : '—'}</Td>
                    </tr>
                  ))}
                </Table>
              </StateCard>
            </div>
          </>
        )}
      </StateCard>

      {modal === 'edit' && field && (
        <FieldModal field={{ ...field, current: null }} onClose={() => setModal(null)} onSaved={(fid) => (fid ? (setModal(null), void reload()) : router.push(`/farm/farms/${field.farm.id}`))} />
      )}
      {modal === 'crop' && <SeasonModal season={null} fieldId={id} onClose={() => setModal(null)} onSaved={(sid) => router.push(`/farm/crops/${sid}`)} />}
      {modal === 'job' && <ActivityModal activity={null} defaults={{ fieldId: id, seasonId: field?.seasons.find((s) => ['GROWING', 'HARVESTING', 'PLANNED'].includes(s.status))?.id }} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
    </div>
  );
}
