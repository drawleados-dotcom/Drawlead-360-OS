'use client';

import { useState } from 'react';
import { Check, Copy, Crosshair, MapPin, Plane, Ship, TrainFront, Truck } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useApiData } from '@/components/kit';
import { Button, Input } from '@/components/ui';
import { TransportMap } from '@/components/transport/map';
import {
  DRIVER_LABEL,
  DRIVER_TINT,
  DriverStatus,
  FREIGHT_LABEL,
  FREIGHT_TINT,
  FreightStatus,
  LatLng,
  Mode,
  Options,
  SHIPMENT_LABEL,
  SHIPMENT_TINT,
  STAGES,
  SHIPMENT_LABEL as SL,
  ShipmentEvent,
  ShipmentStatus,
  TRIP_LABEL,
  TRIP_TINT,
  TripStatus,
  VEHICLE_LABEL,
  VEHICLE_TINT,
  VehicleStatus,
  daysLeftText,
  fmtDateTime,
  stageIndex,
  trackingUrl,
} from '@/lib/transport-types';

export { PageTitle } from '@/components/agency/shared';
export { HBars, Columns } from '@/components/real-estate/shared';

/** Dropdown sources for transport forms (one request, cached per mount). */
export function useOptions() {
  return useApiData<Options>('/transport/options');
}

export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number | null }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
          )}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-blue-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

const chip = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium';
export const ShipmentBadge = ({ status }: { status: ShipmentStatus }) => <span className={cn(chip, SHIPMENT_TINT[status])}>{SHIPMENT_LABEL[status]}</span>;
export const TripBadge = ({ status }: { status: TripStatus }) => <span className={cn(chip, TRIP_TINT[status])}>{TRIP_LABEL[status]}</span>;
export const VehicleBadge = ({ status }: { status: VehicleStatus }) => <span className={cn(chip, VEHICLE_TINT[status])}>{VEHICLE_LABEL[status]}</span>;
export const DriverBadge = ({ status }: { status: DriverStatus }) => <span className={cn(chip, DRIVER_TINT[status])}>{DRIVER_LABEL[status]}</span>;
export const FreightBadge = ({ status }: { status: FreightStatus }) => <span className={cn(chip, FREIGHT_TINT[status])}>{FREIGHT_LABEL[status]}</span>;

export function ExpiryChip({ daysLeft, label }: { daysLeft: number | null | undefined; label?: string }) {
  if (daysLeft == null) return <span className="text-xs text-slate-400">—</span>;
  const tone = daysLeft < 0 ? 'bg-red-50 text-red-700' : daysLeft <= 15 ? 'bg-amber-50 text-amber-700' : daysLeft <= 30 ? 'bg-yellow-50 text-yellow-700' : 'bg-slate-100 text-slate-600';
  return <span className={cn(chip, tone)}>{label ? `${label}: ` : ''}{daysLeftText(daysLeft)}</span>;
}

/** Booked → Picked up → In transit → Out for delivery → Delivered. */
export function StageBar({ status }: { status: ShipmentStatus }) {
  const idx = stageIndex(status);
  const bad = status === 'FAILED' || status === 'RETURNED' || status === 'CANCELLED';
  return (
    <div className="flex items-center gap-1">
      {STAGES.map((s, i) => (
        <div key={s} className="flex flex-1 flex-col items-center gap-1">
          <div className={cn('h-1.5 w-full rounded-full', i <= idx ? (bad && i === idx ? 'bg-red-500' : status === 'DELIVERED' ? 'bg-emerald-500' : 'bg-blue-500') : 'bg-slate-200')} />
          <span className={cn('hidden text-[10px] sm:block', i <= idx ? 'font-medium text-slate-700' : 'text-slate-400')}>{SL[s]}</span>
        </div>
      ))}
    </div>
  );
}

/** Tracking timeline (newest first). */
export function Timeline({ events, showInternal = true }: { events: ShipmentEvent[]; showInternal?: boolean }) {
  const rows = showInternal ? events : events.filter((e) => e.isPublic);
  if (!rows.length) return <p className="text-sm text-slate-400">No updates yet.</p>;
  return (
    <ol className="relative space-y-4 border-l border-slate-200 pl-5">
      {rows.map((e, i) => (
        <li key={e.id ?? i} className="relative">
          <span className={cn('absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-white', i === 0 ? (e.status === 'DELIVERED' ? 'bg-emerald-500' : e.status === 'FAILED' ? 'bg-red-500' : 'bg-blue-600') : 'bg-slate-300')} />
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className={cn('text-sm', i === 0 ? 'font-semibold text-slate-900' : 'font-medium text-slate-700')}>{e.title}</span>
            {!e.isPublic && <span className="rounded bg-slate-100 px-1.5 text-[10px] font-medium text-slate-500">internal</span>}
          </div>
          <div className="text-xs text-slate-500">
            {fmtDateTime(e.at)}{e.location ? ` · ${e.location}` : ''}{e.by ? ` · ${e.by}` : ''}
          </div>
          {e.note && <div className="mt-0.5 text-xs italic text-slate-600">{e.note}</div>}
        </li>
      ))}
    </ol>
  );
}

export function CopyTrackingLink({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(trackingUrl(code));
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          window.prompt('Copy the tracking link', trackingUrl(code));
        }
      }}
      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
    >
      {done ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} {done ? 'Copied' : 'Tracking link'}
    </button>
  );
}

/** Lat/lng inputs with "use my location" and pick-on-map. */
export function LocationPicker({ value, onChange, label = 'Map location' }: { value: { lat: number | null; lng: number | null }; onChange: (v: { lat: number | null; lng: number | null }) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const here = () => {
    if (!navigator.geolocation) return alert('Location is not available in this browser');
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setBusy(false); onChange({ lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6 }); },
      () => { setBusy(false); alert('Could not get your location'); },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };
  const has = value.lat != null && value.lng != null;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-600">{label}</span>
        <Input type="number" step="any" placeholder="Latitude" value={value.lat ?? ''} onChange={(e) => onChange({ ...value, lat: e.target.value === '' ? null : Number(e.target.value) })} className="h-8 w-28 text-xs" />
        <Input type="number" step="any" placeholder="Longitude" value={value.lng ?? ''} onChange={(e) => onChange({ ...value, lng: e.target.value === '' ? null : Number(e.target.value) })} className="h-8 w-28 text-xs" />
        <Button type="button" size="sm" variant="secondary" onClick={() => setOpen((o) => !o)}><MapPin className="h-3.5 w-3.5" /> {open ? 'Hide map' : 'Pick on map'}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={here} disabled={busy}><Crosshair className="h-3.5 w-3.5" /> {busy ? 'Locating…' : 'Here'}</Button>
      </div>
      {open && (
        <TransportMap
          height={220}
          markers={has ? [{ id: 'p', lat: value.lat!, lng: value.lng!, kind: 'point', label: 'Selected' }] : []}
          onPick={([lat, lng]) => onChange({ lat, lng })}
          fallbackZoom={has ? 13 : 6}
          fitKey={has ? 'set' : 'none'}
        />
      )}
    </div>
  );
}

/** Small "label: value" row for detail cards. */
export function Info({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 py-1.5 text-sm', className)}>
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-800">{children}</span>
    </div>
  );
}

export const asLL = (lat: number | null | undefined, lng: number | null | undefined): LatLng | null => (lat != null && lng != null ? [lat, lng] : null);

export function ModeIcon({ mode, className }: { mode: Mode; className?: string }) {
  const I = mode === 'AIR' ? Plane : mode === 'SEA' ? Ship : mode === 'RAIL' ? TrainFront : Truck;
  return <I className={className} />;
}
