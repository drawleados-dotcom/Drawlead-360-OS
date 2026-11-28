'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, BadgeIndianRupee, CalendarClock, ClipboardList, Map as MapIcon, Package, Plus, Receipt, Sprout, Wheat } from 'lucide-react';
import { useSession } from '@/lib/session';
import { PRODUCTS } from '@/lib/products';
import {
  ACTIVITY_LABEL,
  ACTIVITY_TINT,
  ActivityType,
  Advisory,
  DayForecast,
  FieldStatus,
  LatLng,
  acres,
  fmtDay,
  qty,
  relDay,
} from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, useApiData } from '@/components/kit';
import { FarmMap } from '@/components/agri/farm-map';
import { AdvisoryList, Columns, ForecastStrip, MapLegend, SeverityBadge } from '@/components/agri/shared';
import { ActivityModal, HarvestModal, SaleModal, SeasonModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

interface Dashboard {
  me: { name: string } | null;
  seeAll: boolean;
  farms: { count: number; area: number; fields: number; fieldArea: number; croppedArea: number; byStatus: { status: FieldStatus; count: number }[] };
  crops: {
    growing: number; harvesting: number; planned: number; completedThisYear: number;
    mix: { crop: string; area: number }[];
    nextHarvests: { id: string; code: string; crop: string; variety: string | null; field: string; date: string; expectedYield: number; unit: string; status: string; stage: string | null }[];
  };
  activities: {
    overdue: number; dueThisWeek: number;
    upcoming: { id: string; type: ActivityType; title: string; scheduledDate: string; assignee: string | null; overdue: boolean; field: { name: string }; season: { crop: string } | null }[];
  };
  observations: { id: string; title: string; observation: string | null; severity: 'LOW' | 'MEDIUM' | 'HIGH' | null; completedAt: string; field: { name: string }; season: { crop: string } | null }[];
  harvest30: { crop: string; unit: string; quantity: number }[];
  money: { salesThisMonth: number; costsThisMonth: number; outstanding: number; monthly: { month: string; revenue: number; costs: number }[] } | null;
  weather: { farm: { id: string; name: string }; daily: DayForecast[]; advisories: Advisory[]; clashes: { id: string; title: string; date: string; field: string; rainChance: number }[] } | null;
  map: {
    farms: { id: string; name: string; latitude: number | null; longitude: number | null }[];
    fields: { id: string; name: string; area: number; status: FieldStatus; boundary: LatLng[] | null; latitude: number | null; longitude: number | null; farmId: string; crop: string | null; stage: string | null }[];
  };
}

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' });

export default function FarmDashboardPage() {
  const router = useRouter();
  const { activeBusiness, hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Dashboard>('/farm/dashboard');
  const [modal, setModal] = useState<'crop' | 'job' | 'harvest' | 'sale' | null>(null);
  const done = () => { setModal(null); void reload(); };

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-emerald-600 via-green-600 to-lime-600 p-5 text-white">
        <Sprout className="absolute -right-6 -top-6 h-36 w-36 text-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-emerald-100">{PRODUCTS.agriculture.name} · Active</div>
            <h1 className="text-xl font-bold">{activeBusiness?.name}</h1>
            <p className="text-sm text-emerald-50">
              {data?.me ? `Hi ${data.me.name}, ${data.seeAll ? 'here’s the farm today' : 'here’s your field work'}. ` : ''}
              {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {hasPermission('agri.activity.manage') && (
              <button onClick={() => setModal('job')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30"><ClipboardList className="h-4 w-4" /> Plan job</button>
            )}
            {hasPermission('agri.harvest.manage') && (
              <button onClick={() => setModal('harvest')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30"><Wheat className="h-4 w-4" /> Record harvest</button>
            )}
            {hasPermission('agri.sale.manage') && (
              <button onClick={() => setModal('sale')} className="inline-flex items-center gap-1.5 rounded-lg bg-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/30"><Receipt className="h-4 w-4" /> Record sale</button>
            )}
            {hasPermission('agri.crop.manage') && (
              <button onClick={() => setModal('crop')} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"><Plus className="h-4 w-4" /> Plan crop</button>
            )}
          </div>
        </div>
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            {data.weather && data.weather.clashes.length > 0 && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <b>Rain expected on planned spray / fertiliser days:</b>{' '}
                  {data.weather.clashes.map((c) => `${c.title} (${c.field}, ${fmtDay(c.date)}, ${c.rainChance}% rain)`).join('; ')}. Consider moving them to a dry day.
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={MapIcon} label="Land under crop" value={acres(data.farms.croppedArea)} hint={`${data.farms.count} farms · ${data.farms.fields} fields · ${acres(data.farms.fieldArea)} mapped`} tint="bg-emerald-50 text-emerald-600" href="/farm/farms" />
              <Stat icon={Sprout} label="Crops growing" value={data.crops.growing + data.crops.harvesting} hint={`${data.crops.harvesting} harvesting · ${data.crops.planned} planned`} tint="bg-lime-50 text-lime-700" href="/farm/crops" />
              <Stat
                icon={CalendarClock}
                label={data.seeAll ? 'Field jobs this week' : 'My jobs this week'}
                value={data.activities.dueThisWeek}
                hint={data.activities.overdue ? <span className="font-semibold text-red-600">{data.activities.overdue} overdue</span> : 'Nothing overdue'}
                tint={data.activities.overdue ? 'bg-red-50 text-red-600' : 'bg-sky-50 text-sky-600'}
                href="/farm/activities"
              />
              {data.money ? (
                <Stat icon={BadgeIndianRupee} label="Produce sales this month" value={inrShort(data.money.salesThisMonth)} hint={`${inrShort(data.money.outstanding)} due from buyers`} tint="bg-amber-50 text-amber-600" href="/farm/harvest" />
              ) : (
                <Stat icon={Package} label="Harvested · 30 days" value={data.harvest30.length} hint={data.harvest30.map((h) => `${h.crop} ${qty(h.quantity, h.unit)}`).join(' · ') || 'No harvest yet'} tint="bg-amber-50 text-amber-600" href="/farm/harvest" />
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                <div>
                  <SectionTitle action={<MapLegend />}>Farm map</SectionTitle>
                  {data.map.farms.length || data.map.fields.some((f) => f.boundary) ? (
                    <FarmMap
                      height={340}
                      farms={data.map.farms}
                      fields={data.map.fields}
                      onFieldClick={(id) => router.push(`/farm/fields/${id}`)}
                    />
                  ) : (
                    <Card className="p-8 text-center text-sm text-slate-400">
                      Add a farm with its location to see it on the map. <Link href="/farm/farms" className="font-medium text-emerald-700">Farms & fields →</Link>
                    </Card>
                  )}
                </div>

                {data.weather && (
                  <div>
                    <SectionTitle action={<Link href="/farm/weather" className="text-xs font-medium text-brand-600">Full forecast →</Link>}>Weather · {data.weather.farm.name}</SectionTitle>
                    <Card className="space-y-4 p-4">
                      <ForecastStrip days={data.weather.daily} />
                      <AdvisoryList items={data.weather.advisories} limit={3} />
                    </Card>
                  </div>
                )}

                {data.money && (
                  <div>
                    <SectionTitle action={hasPermission('agri.report.read') && <Link href="/farm/reports" className="text-xs font-medium text-brand-600">Reports →</Link>}>Produce sales vs farm costs · 6 months</SectionTitle>
                    <Card className="p-5">
                      <Columns
                        rows={data.money.monthly.map((m) => ({ label: monthLabel(m.month), revenue: m.revenue, costs: m.costs }))}
                        series={[{ key: 'revenue', label: 'Produce sales', color: 'bg-emerald-500' }, { key: 'costs', label: 'Field work & expenses', color: 'bg-amber-400' }]}
                      />
                    </Card>
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <div>
                  <SectionTitle action={<Link href="/farm/activities" className="text-xs font-medium text-brand-600">All jobs →</Link>}>Coming up</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {data.activities.upcoming.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No field jobs in the next two weeks.</p>}
                    {data.activities.upcoming.map((a) => (
                      <Link key={a.id} href="/farm/activities" className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
                        <span className={cn('mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold', ACTIVITY_TINT[a.type])}>{ACTIVITY_LABEL[a.type]}</span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium text-slate-800">{a.title}</div>
                          <div className="truncate text-xs text-slate-500">{a.field.name}{a.season ? ` · ${a.season.crop}` : ''}{a.assignee ? ` · ${a.assignee}` : ''}</div>
                        </div>
                        <span className={cn('shrink-0 text-xs', a.overdue ? 'font-semibold text-red-600' : 'text-slate-500')}>{relDay(a.scheduledDate)}</span>
                      </Link>
                    ))}
                  </Card>
                </div>

                <div>
                  <SectionTitle>Harvests ahead</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {data.crops.nextHarvests.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No harvests due.</p>}
                    {data.crops.nextHarvests.map((h) => (
                      <Link key={h.id} href={`/farm/crops/${h.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-slate-800">{h.crop}{h.variety ? ` · ${h.variety}` : ''}</div>
                          <div className="truncate text-xs text-slate-500">{h.field} · {h.stage ?? h.status.toLowerCase()} · ~{qty(h.expectedYield, h.unit)}</div>
                        </div>
                        <span className="shrink-0 text-xs text-slate-500">{relDay(h.date)}</span>
                      </Link>
                    ))}
                  </Card>
                </div>

                {data.crops.mix.length > 0 && (
                  <div>
                    <SectionTitle>Crop mix (acres)</SectionTitle>
                    <Card className="space-y-2 p-4">
                      {data.crops.mix.map((c) => {
                        const total = data.crops.mix.reduce((n, x) => n + x.area, 0) || 1;
                        return (
                          <div key={c.crop} className="flex items-center gap-3 text-sm">
                            <span className="w-24 shrink-0 truncate text-slate-600">{c.crop}</span>
                            <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(c.area / total) * 100}%` }} /></div>
                            <span className="w-14 text-right text-xs font-semibold tabular-nums text-slate-700">{c.area}</span>
                          </div>
                        );
                      })}
                    </Card>
                  </div>
                )}

                {data.observations.length > 0 && (
                  <div>
                    <SectionTitle>Field observations</SectionTitle>
                    <Card className="divide-y divide-slate-100">
                      {data.observations.map((o) => (
                        <div key={o.id} className="px-4 py-3 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-800">{o.field.name}{o.season ? ` · ${o.season.crop}` : ''}</span>
                            <SeverityBadge severity={o.severity} />
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{o.observation}</p>
                          <p className="text-[11px] text-slate-400">{fmtDay(o.completedAt)}</p>
                        </div>
                      ))}
                    </Card>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </StateCard>

      {modal === 'crop' && <SeasonModal season={null} onClose={() => setModal(null)} onSaved={(id) => router.push(`/farm/crops/${id}`)} />}
      {modal === 'job' && <ActivityModal activity={null} onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'harvest' && <HarvestModal onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'sale' && <SaleModal onClose={() => setModal(null)} onSaved={done} />}
    </div>
  );
}
