'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Droplets, SprayCan, Thermometer, Wind } from 'lucide-react';
import { WeatherView, weatherInfo } from '@/lib/agri-types';
import { Card, Select } from '@/components/ui';
import { SectionTitle, StateCard, useApiData } from '@/components/kit';
import { AdvisoryList, ForecastStrip, PageTitle } from '@/components/agri/shared';
import { cn } from '@/lib/cn';

const hourLabel = (t: string) => {
  const h = Number(t.slice(11, 13));
  return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
};
const dayLabel = (t: string) => new Date(`${t.slice(0, 10)}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });

export default function WeatherPage() {
  const [farmId, setFarmId] = useState('');
  const { data, loading, error, forbidden } = useApiData<WeatherView>(`/farm/weather${farmId ? `?farmId=${farmId}` : ''}`);

  return (
    <div className="space-y-5">
      <PageTitle title="Weather" sub="7-day forecast for your farm, with spray and irrigation advice">
        {data && data.farms.length > 1 && (
          <Select value={farmId || data.farm?.id || ''} onChange={(e) => setFarmId(e.target.value)} className="w-56">
            {data.farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </Select>
        )}
      </PageTitle>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && !data.available && (
          <Card className="p-8 text-center text-sm text-slate-500">
            {data.reason} {data.farms.length === 0 && <Link href="/farm/farms" className="font-medium text-emerald-700">Farms & fields →</Link>}
          </Card>
        )}
        {data && data.available && (
          <>
            {data.current && (
              <Card className="overflow-hidden">
                <div className="flex flex-wrap items-center gap-6 bg-gradient-to-r from-sky-500 to-cyan-500 p-5 text-white">
                  <div className="text-5xl">{weatherInfo(data.current.code).icon}</div>
                  <div>
                    <div className="text-4xl font-bold">{Math.round(data.current.temp)}°C</div>
                    <div className="text-sm text-sky-50">{weatherInfo(data.current.code).label} · {data.farm.name}{data.farm.village ? `, ${data.farm.village}` : ''}</div>
                  </div>
                  <div className="ml-auto grid grid-cols-3 gap-6 text-sm">
                    <div><Droplets className="mb-1 h-4 w-4 text-sky-100" />{data.current.humidity}%<div className="text-xs text-sky-100">Humidity</div></div>
                    <div><Wind className="mb-1 h-4 w-4 text-sky-100" />{Math.round(data.current.wind)} km/h<div className="text-xs text-sky-100">Wind</div></div>
                    <div><Thermometer className="mb-1 h-4 w-4 text-sky-100" />{data.current.rain} mm<div className="text-xs text-sky-100">Rain now</div></div>
                  </div>
                </div>
              </Card>
            )}

            <div>
              <SectionTitle>Next 7 days</SectionTitle>
              <Card className="p-4"><ForecastStrip days={data.daily} sprayWindLimit={data.thresholds.sprayWindLimit} /></Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <div>
                  <SectionTitle>Next 48 hours</SectionTitle>
                  <Card className="overflow-x-auto p-4">
                    <div className="flex min-w-max gap-1">
                      {data.hourly.filter((_, i) => i % 2 === 0).map((h) => {
                        const spray = Number(h.time.slice(11, 13)) >= 6 && Number(h.time.slice(11, 13)) <= 18 && h.wind < data.thresholds.sprayWindLimit && h.rainChance < 30;
                        return (
                          <div key={h.time} className={cn('w-14 shrink-0 rounded-md px-1 py-2 text-center', spray ? 'bg-emerald-50' : 'bg-slate-50')}>
                            <div className="text-[10px] text-slate-400">{h.time.slice(11, 13) === '00' ? dayLabel(h.time) : hourLabel(h.time)}</div>
                            <div className="text-sm font-semibold text-slate-800">{Math.round(h.temp)}°</div>
                            <div className="relative mx-auto mt-1 h-10 w-2 overflow-hidden rounded-full bg-white"><div className="absolute bottom-0 w-full rounded-full bg-sky-400" style={{ height: `${h.rainChance}%` }} /></div>
                            <div className="text-[10px] text-sky-700">{h.rainChance}%</div>
                            <div className="text-[10px] text-slate-500">{Math.round(h.wind)}</div>
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">Bars: chance of rain. Bottom: wind km/h. Green: good for spraying (6am–6pm, wind under {data.thresholds.sprayWindLimit} km/h, rain chance under 30%).</p>
                  </Card>
                </div>
              </div>
              <div className="space-y-6">
                <div>
                  <SectionTitle>Spray windows</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {data.sprayWindows.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No good spray window in the next 48 hours.</p>}
                    {data.sprayWindows.map((w) => (
                      <div key={w.start} className="flex items-center gap-3 px-4 py-3 text-sm">
                        <SprayCan className="h-4 w-4 text-emerald-600" />
                        <span className="text-slate-700">{dayLabel(w.start)} {hourLabel(w.start)} – {hourLabel(w.end)}</span>
                      </div>
                    ))}
                  </Card>
                </div>
                <div>
                  <SectionTitle>Advice</SectionTitle>
                  <AdvisoryList items={data.advisories} />
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-400">Forecast by Open-Meteo for {data.farm.latitude?.toFixed(3)}, {data.farm.longitude?.toFixed(3)}. Refreshed every 30 minutes.</p>
          </>
        )}
      </StateCard>
    </div>
  );
}
