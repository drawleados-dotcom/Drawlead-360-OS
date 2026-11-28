'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { LatLng } from '@/lib/transport-types';

export type MarkerKind = 'truck' | 'hub' | 'pickup' | 'delivery' | 'stop' | 'done' | 'point' | 'alert';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  /** Plain text tooltip (escaped). */
  label?: string;
  sub?: string;
  /** Truck colour (on-route blue, off-route red, idle grey). */
  color?: string;
  permanent?: boolean;
}

export interface MapLine {
  points: LatLng[];
  color?: string;
  dashed?: boolean;
  weight?: number;
}

const STREETS = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const POINT_COLOR: Record<MarkerKind, string> = {
  truck: '#2563eb', hub: '#0f172a', pickup: '#0ea5e9', delivery: '#f59e0b', stop: '#94a3b8', done: '#10b981', point: '#7c3aed', alert: '#dc2626',
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function truckIcon(lf: typeof Leaflet, color: string) {
  return lf.divIcon({
    className: '',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>
    </div>`,
  });
}

function hubIcon(lf: typeof Leaflet) {
  return lf.divIcon({
    className: '',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:6px;background:#0f172a;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center">
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fde047" stroke-width="2.5"><path d="M3 21V8l9-5 9 5v13"/><path d="M9 21v-6h6v6"/></svg></div>`,
  });
}

/**
 * Transport map (Leaflet + OpenStreetMap / Esri satellite): vehicles, hubs and
 * stops as markers, planned routes as dashed lines and GPS trails as solid
 * lines. With `onPick`, a click on the map returns its coordinates.
 */
export function TransportMap({
  markers = [],
  lines = [],
  height = 380,
  onMarkerClick,
  onPick,
  fitKey,
  fallbackCenter = [11.0168, 76.9558],
  fallbackZoom = 6,
}: {
  markers?: MapMarker[];
  lines?: MapLine[];
  height?: number | string;
  onMarkerClick?: (id: string) => void;
  onPick?: (ll: LatLng) => void;
  /** Change this to re-fit the view to the content (e.g. on selection). */
  fitKey?: string;
  fallbackCenter?: LatLng;
  fallbackZoom?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const fitted = useRef<string | null>(null);
  const pickRef = useRef(onPick);
  const clickRef = useRef(onMarkerClick);
  const [ready, setReady] = useState(false);
  pickRef.current = onPick;
  clickRef.current = onMarkerClick;

  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const lf = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
      L.current = lf;
      const m = lf.map(el.current, { zoomControl: true, attributionControl: true }).setView(fallbackCenter, fallbackZoom);
      const streets = lf.tileLayer(STREETS, { maxZoom: 19, subdomains: 'abc', attribution: '© OpenStreetMap contributors' });
      const sat = lf.tileLayer(SATELLITE, { maxZoom: 19, attribution: 'Imagery © Esri' });
      streets.addTo(m);
      lf.control.layers({ Map: streets, Satellite: sat }, undefined, { position: 'topright' }).addTo(m);
      layer.current = lf.layerGroup().addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => {
        pickRef.current?.([Math.round(e.latlng.lat * 1e6) / 1e6, Math.round(e.latlng.lng * 1e6) / 1e6]);
      });
      map.current = m;
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!ready || !lf || !m || !layer.current) return;
    m.getContainer().style.cursor = onPick ? 'crosshair' : '';
    layer.current.clearLayers();
    const bounds: LatLng[] = [];
    for (const l of lines) {
      if (l.points.length < 2) continue;
      lf.polyline(l.points, { color: l.color ?? '#2563eb', weight: l.weight ?? 4, opacity: l.dashed ? 0.65 : 0.9, dashArray: l.dashed ? '8 8' : undefined }).addTo(layer.current);
      bounds.push(...l.points);
    }
    for (const mk of markers) {
      if (!Number.isFinite(mk.lat) || !Number.isFinite(mk.lng)) continue;
      const tip = mk.label ? `<b>${esc(mk.label)}</b>${mk.sub ? `<br/>${esc(mk.sub)}` : ''}` : '';
      let layerItem: Leaflet.Layer;
      if (mk.kind === 'truck') {
        const t = lf.marker([mk.lat, mk.lng], { icon: truckIcon(lf, mk.color ?? POINT_COLOR.truck), zIndexOffset: 1000 });
        if (tip) t.bindTooltip(tip, { direction: 'top', offset: [0, -14], permanent: mk.permanent });
        layerItem = t;
      } else if (mk.kind === 'hub') {
        const h = lf.marker([mk.lat, mk.lng], { icon: hubIcon(lf) });
        if (tip) h.bindTooltip(tip, { direction: 'top', offset: [0, -10], permanent: mk.permanent });
        layerItem = h;
      } else {
        const c = lf.circleMarker([mk.lat, mk.lng], { radius: mk.kind === 'stop' ? 5 : 7, color: '#fff', weight: 2, fillColor: mk.color ?? POINT_COLOR[mk.kind], fillOpacity: 1 });
        if (tip) c.bindTooltip(tip, { direction: 'top', permanent: mk.permanent });
        layerItem = c;
      }
      if (clickRef.current) layerItem.on('click', (e: Leaflet.LeafletEvent) => { lf.DomEvent.stopPropagation(e as unknown as Event); clickRef.current?.(mk.id); });
      layerItem.addTo(layer.current);
      bounds.push([mk.lat, mk.lng]);
    }
    const key = fitKey ?? 'default';
    if (fitted.current !== key && bounds.length) {
      fitted.current = key;
      if (bounds.length === 1) m.setView(bounds[0], 13);
      else m.fitBounds(lf.latLngBounds(bounds), { padding: [28, 28], maxZoom: 15 });
    }
  }, [ready, markers, lines, fitKey, onPick]);

  return <div ref={el} style={{ height }} className="z-0 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100" />;
}
