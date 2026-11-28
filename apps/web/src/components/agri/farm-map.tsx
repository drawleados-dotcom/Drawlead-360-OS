'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { FIELD_COLOR, FieldStatus, LatLng } from '@/lib/agri-types';

export interface MapField {
  id: string;
  name: string;
  status: FieldStatus;
  boundary: LatLng[] | null;
  latitude: number | null;
  longitude: number | null;
  crop?: string | null;
  /** Drawn bolder (e.g. the field being viewed). */
  highlight?: boolean;
}

export interface MapFarm {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
}

const SATELLITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const STREETS = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

/**
 * Farm map (Leaflet + OpenStreetMap / Esri satellite). Shows farm pins and
 * field boundaries coloured by status; in draw mode each click on the map adds
 * a boundary corner.
 */
export function FarmMap({
  farms = [],
  fields = [],
  height = 360,
  onFieldClick,
  draw,
  fallbackCenter = [20.5937, 78.9629],
}: {
  farms?: MapFarm[];
  fields?: MapField[];
  height?: number;
  onFieldClick?: (id: string) => void;
  /** Boundary drawing: the points so far and a setter. */
  draw?: { points: LatLng[]; onChange: (points: LatLng[]) => void };
  fallbackCenter?: LatLng;
}) {
  const el = useRef<HTMLDivElement>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const drawLayer = useRef<Leaflet.LayerGroup | null>(null);
  const fitted = useRef(false);
  const drawRef = useRef(draw);
  const clickRef = useRef(onFieldClick);
  const [ready, setReady] = useState(false);
  drawRef.current = draw;
  clickRef.current = onFieldClick;

  // Create the map once (Leaflet touches window, so load it in the browser only).
  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const lf = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
      L.current = lf;
      const m = lf.map(el.current, { zoomControl: true, attributionControl: true }).setView(fallbackCenter, 5);
      const sat = lf.tileLayer(SATELLITE, { maxZoom: 19, attribution: 'Imagery © Esri' });
      const streets = lf.tileLayer(STREETS, { maxZoom: 19, subdomains: 'abc', attribution: '© OpenStreetMap contributors' });
      sat.addTo(m);
      lf.control.layers({ Satellite: sat, Map: streets }, undefined, { position: 'topright' }).addTo(m);
      layer.current = lf.layerGroup().addTo(m);
      drawLayer.current = lf.layerGroup().addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => {
        const d = drawRef.current;
        if (d) d.onChange([...d.points, [Math.round(e.latlng.lat * 1e7) / 1e7, Math.round(e.latlng.lng * 1e7) / 1e7]]);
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

  // Fields and farm pins.
  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!ready || !lf || !m || !layer.current) return;
    layer.current.clearLayers();
    const bounds: LatLng[] = [];
    for (const f of fields) {
      const color = FIELD_COLOR[f.status] ?? '#16a34a';
      const label = `<b>${escapeHtml(f.name)}</b>${f.crop ? `<br/>${escapeHtml(f.crop)}` : ''}`;
      if (f.boundary && f.boundary.length >= 3) {
        const poly = lf
          .polygon(f.boundary, { color: f.highlight ? '#facc15' : '#ffffff', weight: f.highlight ? 3 : 1.5, fillColor: color, fillOpacity: f.highlight ? 0.55 : 0.4 })
          .bindTooltip(label, { sticky: true });
        if (clickRef.current) poly.on('click', (e) => { lf.DomEvent.stopPropagation(e); clickRef.current?.(f.id); });
        poly.addTo(layer.current);
        bounds.push(...f.boundary);
      } else if (f.latitude != null && f.longitude != null) {
        const dot = lf.circleMarker([f.latitude, f.longitude], { radius: 7, color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.9 }).bindTooltip(label);
        if (clickRef.current) dot.on('click', () => clickRef.current?.(f.id));
        dot.addTo(layer.current);
        bounds.push([f.latitude, f.longitude]);
      }
    }
    for (const farm of farms) {
      if (farm.latitude == null || farm.longitude == null) continue;
      lf.circleMarker([farm.latitude, farm.longitude], { radius: 6, color: '#1e293b', weight: 2, fillColor: '#fde047', fillOpacity: 1 })
        .bindTooltip(`<b>${escapeHtml(farm.name)}</b>`, { permanent: fields.length === 0, direction: 'top' })
        .addTo(layer.current);
      bounds.push([farm.latitude, farm.longitude]);
    }
    if (!fitted.current && bounds.length) {
      fitted.current = true;
      if (bounds.length === 1) m.setView(bounds[0], 16);
      else m.fitBounds(lf.latLngBounds(bounds), { padding: [24, 24], maxZoom: 17 });
    }
  }, [ready, fields, farms]);

  // Boundary being drawn.
  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!ready || !lf || !m || !drawLayer.current) return;
    drawLayer.current.clearLayers();
    m.getContainer().style.cursor = draw ? 'crosshair' : '';
    if (!draw) return;
    const pts = draw.points;
    if (pts.length >= 2) lf.polygon(pts, { color: '#facc15', weight: 3, dashArray: '6 4', fillColor: '#facc15', fillOpacity: 0.25 }).addTo(drawLayer.current);
    pts.forEach((p, i) =>
      lf.circleMarker(p, { radius: 5, color: '#1e293b', weight: 2, fillColor: i === 0 ? '#22c55e' : '#facc15', fillOpacity: 1 }).addTo(drawLayer.current!),
    );
  }, [ready, draw]);

  return <div ref={el} style={{ height }} className="z-0 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100" />;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Area of a [lat, lng] polygon in acres (matches the API's calculation). */
export function polygonAcres(points: LatLng[]): number {
  if (points.length < 3) return 0;
  const R = 6_378_137;
  const lat0 = (points.reduce((n, p) => n + p[0], 0) / points.length) * (Math.PI / 180);
  const xy = points.map(([lat, lng]) => [R * ((lng * Math.PI) / 180) * Math.cos(lat0), R * ((lat * Math.PI) / 180)]);
  let sum = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.round((Math.abs(sum) / 2 / 4046.8564224) * 100) / 100;
}
