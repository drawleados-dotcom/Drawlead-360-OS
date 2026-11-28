'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Droplets, MapPin, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { ACTIVITY_LABEL, ACTIVITY_TINT, FarmDetail, FarmRow, SEASON_STATUS_LABEL, acres, fmtDayYear, qty, relDay } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card } from '@/components/ui';
import { SectionTitle, StateCard, StatusBadge, useApiData } from '@/components/kit';
import { FarmMap } from '@/components/agri/farm-map';
import { FieldStatusChip, MapLegend } from '@/components/agri/shared';
import { FarmModal, FieldModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

export default function FarmDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: farm, loading, error, forbidden, reload } = useApiData<FarmDetail>(`/farm/farms/${id}`);
  const [modal, setModal] = useState<'edit' | 'field' | null>(null);
  const canManage = hasPermission('agri.farm.manage');

  async function remove() {
    if (!farm || !confirm(`Delete ${farm.name} and all its fields, crop plans and field jobs?`)) return;
    try {
      await api(`/farm/farms/${farm.id}`, { method: 'DELETE' });
      router.push('/farm/farms');
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Could not delete');
    }
  }

  return (
    <div className="space-y-5">
      <Link href="/farm/farms" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Farms & fields</Link>
      <StateCard loading={loading && !farm} error={error} forbidden={forbidden}>
        {farm && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">{farm.name}</h1>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1"><MapPin className="h-4 w-4" />{[farm.village, farm.district, farm.state].filter(Boolean).join(', ') || 'No address'}</span>
                  <span>{farm.code}</span>
                  {farm.manager && <span>Manager: {farm.manager.name}</span>}
                </p>
              </div>
              {canManage && (
                <div className="flex gap-2">
                  <Button variant="ghost" className="text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /></Button>
                  <Button variant="secondary" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /> Edit</Button>
                  <Button onClick={() => setModal('field')}><Plus className="h-4 w-4" /> Add field</Button>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4"><div className="text-xs text-slate-500">Land</div><div className="text-xl font-bold text-slate-900">{acres(farm.area)}</div><div className="text-xs text-slate-400">{acres(farm.fieldArea)} in {farm.fields.length} fields</div></Card>
              <Card className="p-4"><div className="text-xs text-slate-500">Soil · water</div><div className="text-sm font-semibold text-slate-800">{farm.soilType ?? '—'}</div><div className="flex items-center gap-1 text-xs text-slate-500"><Droplets className="h-3.5 w-3.5 text-sky-500" />{farm.waterSource ?? '—'}</div></Card>
              <Card className="p-4">
                <div className="text-xs text-slate-500">Ownership</div>
                <div className="text-sm font-semibold text-slate-800">{farm.ownership === 'LEASED' ? `Leased · ${inrShort(farm.leaseRent)}/year` : 'Owned'}</div>
                {farm.leaseEnd && <div className={cn('text-xs', relDay(farm.leaseEnd).startsWith('In') && Number(relDay(farm.leaseEnd).split(' ')[1]) < 90 ? 'font-semibold text-amber-700' : 'text-slate-500')}>Lease ends {fmtDayYear(farm.leaseEnd)}</div>}
              </Card>
              <Card className="p-4">
                <div className="text-xs text-slate-500">Harvested · last 12 months</div>
                <div className="text-sm font-semibold text-slate-800">{farm.harvestLastYear.map((h) => qty(h.quantity, h.unit)).join(' · ') || '—'}</div>
              </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-2 xl:col-span-2">
                <FarmMap height={420} farms={[farm]} fields={farm.fields.map((f) => ({ ...f, crop: f.current?.crop ?? null }))} onFieldClick={(fid) => router.push(`/farm/fields/${fid}`)} />
                <MapLegend />
              </div>
              <div>
                <SectionTitle action={<Link href="/farm/activities" className="text-xs font-medium text-brand-600">All jobs →</Link>}>Planned field work</SectionTitle>
                <Card className="divide-y divide-slate-100">
                  {farm.upcoming.length === 0 && <p className="p-5 text-center text-sm text-slate-400">Nothing planned.</p>}
                  {farm.upcoming.map((a) => (
                    <div key={a.id} className="flex items-start gap-3 px-4 py-3">
                      <span className={cn('mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold', ACTIVITY_TINT[a.type])}>{ACTIVITY_LABEL[a.type]}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-slate-800">{a.title}</div>
                        <div className="truncate text-xs text-slate-500">{a.field.name}{a.season ? ` · ${a.season.crop}` : ''}</div>
                      </div>
                      <span className="shrink-0 text-xs text-slate-500">{relDay(a.scheduledDate)}</span>
                    </div>
                  ))}
                </Card>
              </div>
            </div>

            <div>
              <SectionTitle>Fields</SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {farm.fields.map((f) => (
                  <Link key={f.id} href={`/farm/fields/${f.id}`}>
                    <Card className="h-full p-4 transition-shadow hover:shadow-md">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900">{f.name}</div>
                          <div className="text-xs text-slate-500">{f.code} · {acres(f.area)}{f.soilType ? ` · ${f.soilType}` : ''}{f.irrigation ? ` · ${f.irrigation}` : ''}</div>
                        </div>
                        <FieldStatusChip status={f.status} />
                      </div>
                      {f.current ? (
                        <div className="mt-3 rounded-lg bg-emerald-50/70 px-3 py-2 text-sm">
                          <div className="font-medium text-emerald-900">{f.current.crop}{f.current.variety ? ` · ${f.current.variety}` : ''}</div>
                          <div className="text-xs text-emerald-800">{f.current.stage ?? SEASON_STATUS_LABEL[f.current.status]}{f.current.expectedHarvestDate ? ` · harvest ${relDay(f.current.expectedHarvestDate).toLowerCase()}` : ''}</div>
                        </div>
                      ) : (
                        <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">No crop on this field</div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {f.history.filter((h) => h.id !== f.current?.id).slice(0, 3).map((h) => (
                          <span key={h.id} className="inline-flex items-center gap-1 text-[11px] text-slate-500"><StatusBadge status={h.status} label={`${h.crop} ${h.year}`} /></span>
                        ))}
                        {f.plannedActivities > 0 && <span className="text-[11px] text-slate-500">{f.plannedActivities} jobs planned</span>}
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            </div>
          </>
        )}
      </StateCard>

      {modal === 'edit' && farm && <FarmModal farm={farm as unknown as FarmRow} onClose={() => setModal(null)} onSaved={() => { setModal(null); void reload(); }} />}
      {modal === 'field' && farm && <FieldModal field={null} farmId={farm.id} onClose={() => setModal(null)} onSaved={(fid) => (fid ? router.push(`/farm/fields/${fid}`) : reload())} />}
    </div>
  );
}
