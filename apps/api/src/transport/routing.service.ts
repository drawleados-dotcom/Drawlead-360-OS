import { Injectable, Logger } from '@nestjs/common';
import { LatLng, haversineKm, round } from './tsp-common';

export interface RoutePlan {
  distanceKm: number;
  durationMin: number;
  /** Road path [[lat, lng], …], thinned to at most ~400 points. */
  geometry: LatLng[];
  source: 'osrm' | 'estimate';
}

const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org';
/** Straight-line distance × this ≈ road distance on Indian highways. */
const ROAD_FACTOR = 1.3;
/** Average truck speed for estimates (km/h). */
const AVG_SPEED = 40;

/**
 * Road distance, drive time and path between points via the public OSRM
 * server (free, no key). It is rate-limited and best-effort, so every call
 * has a timeout and falls back to a straight-line estimate. Results are
 * cached in memory for a day.
 */
@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);
  private readonly cache = new Map<string, { at: number; plan: RoutePlan }>();

  async plan(points: LatLng[]): Promise<RoutePlan | null> {
    const pts = points.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (pts.length < 2) return null;
    const key = pts.map((p) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`).join(';');
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 86_400_000) return hit.plan;

    let plan: RoutePlan | null = null;
    if (process.env.DISABLE_OSRM !== 'true') plan = await this.osrm(pts).catch(() => null);
    plan ??= estimate(pts);
    if (this.cache.size > 2000) this.cache.clear();
    this.cache.set(key, { at: Date.now(), plan });
    return plan;
  }

  private async osrm(pts: LatLng[]): Promise<RoutePlan | null> {
    const coords = pts.slice(0, 25).map(([lat, lng]) => `${lng},${lat}`).join(';');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${OSRM}/route/v1/driving/${coords}?overview=simplified&geometries=geojson`, {
        signal: ctrl.signal,
        headers: { 'User-Agent': 'DrawleadOS/1.0 (transport routing)' },
      });
      if (!res.ok) throw new Error(`OSRM ${res.status}`);
      const body = (await res.json()) as { code: string; routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[] };
      const r = body.routes?.[0];
      if (body.code !== 'Ok' || !r) return null;
      const path = r.geometry.coordinates.map(([lng, lat]) => [round(lat, 5), round(lng, 5)] as LatLng);
      return { distanceKm: round(r.distance / 1000, 1), durationMin: Math.round(r.duration / 60), geometry: thin(path, 400), source: 'osrm' };
    } catch (e) {
      this.logger.warn(`OSRM unavailable, using estimate: ${(e as Error).message}`);
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}

export function estimate(pts: LatLng[]): RoutePlan {
  let km = 0;
  for (let i = 0; i < pts.length - 1; i++) km += haversineKm(pts[i], pts[i + 1]);
  const distanceKm = round(km * ROAD_FACTOR, 1);
  return { distanceKm, durationMin: Math.round((distanceKm / AVG_SPEED) * 60), geometry: pts, source: 'estimate' };
}

function thin(path: LatLng[], max: number): LatLng[] {
  if (path.length <= max) return path;
  const step = path.length / max;
  const out: LatLng[] = [];
  for (let i = 0; i < max; i++) out.push(path[Math.floor(i * step)]);
  out.push(path[path.length - 1]);
  return out;
}
