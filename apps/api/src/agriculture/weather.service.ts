import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../common/types';
import { AgriSettings, readSettings, round } from './agri-common';

/**
 * Live weather from Open-Meteo (free, no API key) for a farm's location, plus
 * farming advice: spray windows (low wind, no rain), heavy-rain, heat and
 * dry-spell alerts. Forecasts are cached for 30 minutes per location.
 */
const TTL_MS = 30 * 60_000;
const URL = 'https://api.open-meteo.com/v1/forecast';

export interface DayForecast {
  date: string;
  code: number;
  tMax: number;
  tMin: number;
  rain: number;
  rainChance: number;
  windMax: number;
  et0: number;
}

export interface Advisory {
  level: 'info' | 'good' | 'warn' | 'alert';
  date: string | null;
  title: string;
  detail: string;
}

interface Raw {
  current?: { time: string; temperature_2m: number; relative_humidity_2m: number; precipitation: number; weather_code: number; wind_speed_10m: number };
  hourly?: { time: string[]; temperature_2m: number[]; precipitation_probability: number[]; wind_speed_10m: number[] };
  daily?: {
    time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_sum: number[];
    precipitation_probability_max: (number | null)[]; wind_speed_10m_max: number[]; et0_fao_evapotranspiration: number[];
  };
}

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);
  private readonly cache = new Map<string, { at: number; data: Raw }>();

  constructor(private readonly prisma: PrismaService) {}

  /** Forecast for a farm (or the first farm with a location). */
  async forFarm(tenant: TenantContext, farmId?: string) {
    const farms = await this.prisma.farm.findMany({
      where: { businessId: tenant.businessId, isActive: true, latitude: { not: null }, longitude: { not: null } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, name: true, latitude: true, longitude: true, village: true, district: true },
    });
    const farm = farmId ? farms.find((f) => f.id === farmId) : farms[0];
    if (farmId && !farm) throw new NotFoundException('Farm not found or it has no location set');
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true } });
    const settings = readSettings(biz.settings);
    const base = { farms: farms.map((f) => ({ id: f.id, name: f.name })), farm: farm ?? null };
    if (!farm) return { ...base, available: false as const, reason: 'Add a location (latitude & longitude) to a farm to see its weather.' };
    const raw = await this.fetch(farm.latitude!, farm.longitude!);
    if (!raw) return { ...base, available: false as const, reason: 'Weather service is not reachable right now. Try again in a few minutes.' };
    return { ...base, available: true as const, ...summarise(raw, settings) };
  }

  /** Daily forecast only, used by the dashboard and the scheduler. */
  async daily(lat: number, lng: number): Promise<DayForecast[] | null> {
    const raw = await this.fetch(lat, lng);
    return raw ? days(raw) : null;
  }

  private async fetch(lat: number, lng: number): Promise<Raw | null> {
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lng.toFixed(4),
      current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',
      hourly: 'temperature_2m,precipitation_probability,wind_speed_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration',
      timezone: 'auto',
      forecast_days: '7',
    });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8_000);
    try {
      const res = await fetch(`${URL}?${params}`, { signal: ctrl.signal, headers: { 'User-Agent': 'DrawleadOS/1.0' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as Raw;
      this.cache.set(key, { at: Date.now(), data });
      if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value!);
      return data;
    } catch (err) {
      this.logger.warn(`Open-Meteo request failed for ${key}: ${(err as Error).message}`);
      return hit?.data ?? null; // a stale forecast beats none
    } finally {
      clearTimeout(timer);
    }
  }
}

function days(raw: Raw): DayForecast[] {
  const d = raw.daily;
  if (!d) return [];
  return d.time.map((date, i) => ({
    date,
    code: d.weather_code[i],
    tMax: round(d.temperature_2m_max[i], 1),
    tMin: round(d.temperature_2m_min[i], 1),
    rain: round(d.precipitation_sum[i] ?? 0, 1),
    rainChance: d.precipitation_probability_max[i] ?? 0,
    windMax: round(d.wind_speed_10m_max[i], 1),
    et0: round(d.et0_fao_evapotranspiration[i] ?? 0, 1),
  }));
}

export function adviseDays(daily: DayForecast[], s: AgriSettings): Advisory[] {
  const out: Advisory[] = [];
  for (const d of daily) {
    if (d.rain >= s.heavyRainMm) {
      out.push({ level: 'alert', date: d.date, title: `Heavy rain: ${d.rain} mm`, detail: 'Postpone spraying and fertiliser, clear field drainage and protect harvested produce.' });
    } else if (d.rainChance >= 70 && d.rain >= 5) {
      out.push({ level: 'warn', date: d.date, title: `Rain likely (${d.rainChance}%)`, detail: 'Avoid spraying; a light top-dressing can be timed just before the rain.' });
    }
    if (d.tMax >= s.heatAlertC) {
      out.push({ level: 'warn', date: d.date, title: `Heat: ${d.tMax}°C`, detail: 'Irrigate early morning or evening and avoid field work in the afternoon.' });
    }
  }
  const next3 = daily.slice(0, 3);
  const rain3 = next3.reduce((n, d) => n + d.rain, 0);
  const et3 = next3.reduce((n, d) => n + d.et0, 0);
  if (next3.length === 3 && rain3 < 3 && et3 >= 12) {
    out.push({ level: 'info', date: null, title: 'Dry spell ahead', detail: `Only ${round(rain3, 1)} mm rain in 3 days against ${round(et3, 1)} mm crop water use: plan irrigation.` });
  }
  const sprayDays = daily.filter((d) => d.windMax < s.sprayWindLimit && d.rainChance < 40 && d.rain < 2).map((d) => d.date);
  if (sprayDays.length) {
    out.push({ level: 'good', date: sprayDays[0], title: `Good spray days: ${sprayDays.length} of ${daily.length}`, detail: `Low wind (under ${s.sprayWindLimit} km/h) and little chance of rain.` });
  }
  return out;
}

function summarise(raw: Raw, s: AgriSettings) {
  const daily = days(raw);
  const h = raw.hourly;
  const nowIso = raw.current?.time ?? new Date().toISOString().slice(0, 13);
  const start = h ? Math.max(0, h.time.findIndex((t) => t >= nowIso.slice(0, 13))) : 0;
  const hourly = h
    ? h.time.slice(start, start + 48).map((time, i) => ({
        time,
        temp: round(h.temperature_2m[start + i], 1),
        rainChance: h.precipitation_probability[start + i] ?? 0,
        wind: round(h.wind_speed_10m[start + i], 1),
      }))
    : [];
  // Spray windows: 2+ consecutive daylight hours with low wind and low rain chance.
  const windows: { start: string; end: string }[] = [];
  let open: string | null = null;
  let last: string | null = null;
  for (const x of hourly) {
    const hour = Number(x.time.slice(11, 13));
    const ok = hour >= 6 && hour <= 18 && x.wind < s.sprayWindLimit && x.rainChance < 30;
    if (ok) {
      open ??= x.time;
      last = x.time;
    } else if (open && last) {
      if (Number(last.slice(11, 13)) - Number(open.slice(11, 13)) >= 1 || last.slice(0, 10) !== open.slice(0, 10)) windows.push({ start: open, end: last });
      open = null;
    }
  }
  if (open && last) windows.push({ start: open, end: last });
  return {
    current: raw.current
      ? { time: raw.current.time, temp: round(raw.current.temperature_2m, 1), humidity: raw.current.relative_humidity_2m, rain: raw.current.precipitation, code: raw.current.weather_code, wind: round(raw.current.wind_speed_10m, 1) }
      : null,
    daily,
    hourly,
    sprayWindows: windows.slice(0, 6),
    advisories: adviseDays(daily, s),
    thresholds: { sprayWindLimit: s.sprayWindLimit, heavyRainMm: s.heavyRainMm, heatAlertC: s.heatAlertC },
  };
}
