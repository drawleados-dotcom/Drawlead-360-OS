'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MapPin, Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { FarmRow, acres } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';
import { FarmMap } from '@/components/agri/farm-map';
import { FieldStatusChip, MapLegend, PageTitle } from '@/components/agri/shared';
import { FarmModal, FieldModal } from '@/components/agri/modals';

export default function FarmsPage() {
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<FarmRow[]>('/farm/farms');
  const [modal, setModal] = useState<'farm' | 'field' | null>(null);
  const canManage = hasPermission('agri.farm.manage');
  const fields = useMemo(() => (data ?? []).flatMap((f) => f.fields.map((x) => ({ ...x, crop: x.current?.crop ?? null }))), [data]);
  const totals = useMemo(() => ({
    land: (data ?? []).reduce((n, f) => n + f.area, 0),
    mapped: (data ?? []).reduce((n, f) => n + f.fieldArea, 0),
    cropped: (data ?? []).reduce((n, f) => n + f.croppedArea, 0),
  }), [data]);

  return (
    <div className="space-y-5">
      <PageTitle title="Farms & fields" sub={data ? `${data.length} farms · ${acres(totals.land)} of land · ${acres(totals.cropped)} under crop` : 'Your land, mapped field by field'}>
        {canManage && (
          <>
            <Button variant="secondary" onClick={() => setModal('field')} disabled={!data?.length}><Plus className="h-4 w-4" /> Add field</Button>
            <Button onClick={() => setModal('farm')}><Plus className="h-4 w-4" /> Add farm</Button>
          </>
        )}
      </PageTitle>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText="No farms yet. Add your first farm with its location, then its fields.">
        {data && (
          <>
            <div className="space-y-2">
              <FarmMap height={380} farms={data} fields={fields} onFieldClick={(id) => router.push(`/farm/fields/${id}`)} />
              <MapLegend />
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              {data.map((farm) => (
                <Card key={farm.id} className="overflow-hidden">
                  <Link href={`/farm/farms/${farm.id}`} className="block border-b border-slate-100 p-4 hover:bg-slate-50">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-base font-semibold text-slate-900">{farm.name} {!farm.isActive && <span className="text-xs font-normal text-slate-400">(inactive)</span>}</div>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5" /> {[farm.village, farm.district, farm.state].filter(Boolean).join(', ') || 'No address'}
                        </div>
                      </div>
                      <span className={farm.ownership === 'LEASED' ? 'rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700' : 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700'}>
                        {farm.ownership === 'LEASED' ? `Leased · ${inrShort(farm.leaseRent)}/yr` : 'Owned'}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-lg bg-slate-50 py-2"><div className="text-sm font-semibold text-slate-800">{acres(farm.area)}</div>Land</div>
                      <div className="rounded-lg bg-slate-50 py-2"><div className="text-sm font-semibold text-slate-800">{farm.fields.length}</div>Fields</div>
                      <div className="rounded-lg bg-slate-50 py-2"><div className="text-sm font-semibold text-emerald-700">{acres(farm.croppedArea)}</div>Under crop</div>
                    </div>
                  </Link>
                  <div className="divide-y divide-slate-50">
                    {farm.fields.length === 0 && <p className="p-4 text-center text-sm text-slate-400">No fields yet.</p>}
                    {farm.fields.map((f) => (
                      <Link key={f.id} href={`/farm/fields/${f.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-800">{f.name} <span className="font-normal text-slate-400">· {acres(f.area)}</span></div>
                          <div className="truncate text-xs text-slate-500">
                            {f.current ? `${f.current.crop}${f.current.variety ? ` (${f.current.variety})` : ''}${f.current.stage ? ` · ${f.current.stage}` : ''}` : 'No crop'}
                            {!f.boundary && <span className="ml-1 text-amber-600">· boundary not drawn</span>}
                          </div>
                        </div>
                        <FieldStatusChip status={f.status} />
                      </Link>
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </StateCard>

      {modal === 'farm' && <FarmModal farm={null} onClose={() => setModal(null)} onSaved={(id) => router.push(`/farm/farms/${id}`)} />}
      {modal === 'field' && <FieldModal field={null} onClose={() => setModal(null)} onSaved={(id) => (id ? router.push(`/farm/fields/${id}`) : reload())} />}
    </div>
  );
}
