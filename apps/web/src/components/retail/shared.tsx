'use client';

import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { BASE_URL, activeBusiness, api, fileUrl, tokens } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useApiData } from '@/components/kit';
import { Input } from '@/components/ui';
import { CHANNEL_LABEL, CHANNEL_TINT, Channel, OrderStatus, RetailOptions, STATUS_LABEL, STATUS_TINT, SearchHit, inr } from '@/lib/retail-types';

export { PageTitle } from '@/components/agency/shared';
export { HBars, Columns } from '@/components/real-estate/shared';

export function useRetailOptions() {
  return useApiData<RetailOptions>('/retail/options');
}

const chip = 'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium';
export const OrderBadge = ({ status }: { status: OrderStatus }) => <span className={cn(chip, STATUS_TINT[status])}>{STATUS_LABEL[status] ?? status}</span>;
export const ChannelBadge = ({ channel }: { channel: Channel }) => <span className={cn(chip, CHANNEL_TINT[channel])}>{CHANNEL_LABEL[channel] ?? channel}</span>;
export function PayBadge({ status }: { status: string }) {
  const tone = status === 'PAID' ? 'bg-emerald-50 text-emerald-700' : status === 'PARTIAL' ? 'bg-amber-50 text-amber-700' : status.includes('REFUND') ? 'bg-orange-50 text-orange-700' : 'bg-red-50 text-red-600';
  return <span className={cn(chip, tone)}>{status === 'PARTIAL' ? 'Part paid' : status.replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}</span>;
}

export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number | null }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn('rounded-full border px-3 py-1 text-xs font-medium transition-colors', value === o.value ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-rose-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Thumb({ url, alt, className }: { url: string | null | undefined; alt: string; className?: string }) {
  const src = fileUrl(url);
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={cn('h-10 w-10 shrink-0 rounded-lg border border-slate-100 object-cover', className)} />
  ) : (
    <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-400', className)}>{alt.slice(0, 2).toUpperCase()}</div>
  );
}

/**
 * Product search box with barcode support: USB / Bluetooth scanners type the
 * code and press Enter, which looks the code up exactly and picks the item.
 */
export function ProductPicker({ locationId, onPick, autoFocus, placeholder = 'Search name, SKU or scan barcode…' }: { locationId?: string; onPick: (h: SearchHit) => void; autoFocus?: boolean; placeholder?: string }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const rows = await api<SearchHit[]>(`/retail/catalog/search?q=${encodeURIComponent(term)}${locationId ? `&locationId=${locationId}` : ''}`);
        setHits(rows);
        setOpen(true);
      } catch {
        setHits([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q, locationId]);

  const pick = (h: SearchHit) => {
    onPick(h);
    setQ('');
    setHits([]);
    setOpen(false);
    ref.current?.focus();
  };
  const enter = async () => {
    const term = q.trim();
    if (!term) return;
    setErr(null);
    try {
      const h = await api<SearchHit>(`/retail/catalog/barcode/${encodeURIComponent(term)}${locationId ? `?locationId=${locationId}` : ''}`);
      pick(h);
    } catch {
      if (hits.length === 1) pick(hits[0]);
      else if (!hits.length) setErr(`Nothing found for "${term}"`);
    }
  };
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <Input
        ref={ref}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void enter();
          }
          if (e.key === 'Escape') setOpen(false);
        }}
        onFocus={() => hits.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="pl-9"
      />
      {err && <p className="mt-1 text-xs text-red-600">{err}</p>}
      {open && hits.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {hits.map((h) => (
            <button key={h.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50">
              <Thumb url={h.imageUrl} alt={h.product.name} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-800">{h.product.name}{h.name !== 'Default' ? ` · ${h.name}` : ''}</div>
                <div className="text-xs text-slate-500">{h.sku}{h.barcode ? ` · ${h.barcode}` : ''}</div>
              </div>
              <div className="text-right text-xs">
                <div className="font-semibold text-slate-800">{inr(h.sellingPrice)}</div>
                <div className={h.available > 0 ? 'text-emerald-600' : 'text-red-600'}>{h.available > 0 ? `${h.available} in stock` : 'Out of stock'}</div>
              </div>
            </button>
          ))}
        </div>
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

export function Toast({ text, tone = 'ok', onDone }: { text: string | null; tone?: 'ok' | 'warn'; onDone: () => void }) {
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(onDone, 4500);
    return () => clearTimeout(t);
  }, [text, onDone]);
  if (!text) return null;
  return <div className={cn('fixed bottom-5 right-5 z-[60] max-w-sm rounded-lg px-4 py-3 text-sm shadow-lg', tone === 'ok' ? 'bg-slate-900 text-white' : 'bg-amber-100 text-amber-900')}>{text}</div>;
}

/** Message for the WhatsApp update result returned by order actions. */
export function waNote(r: { whatsapp?: { queued: boolean; reason?: string } | null } | undefined): { text: string; tone: 'ok' | 'warn' } | null {
  if (!r?.whatsapp) return null;
  return r.whatsapp.queued ? { text: 'Customer will get a WhatsApp update.', tone: 'ok' } : { text: `No WhatsApp sent: ${r.whatsapp.reason}`, tone: 'warn' };
}

/** Downloads an authenticated CSV (exports, reports). */
export async function downloadCsv(path: string, filename: string) {
  const res = await fetch(`${BASE_URL}${path}`, { headers: { Authorization: `Bearer ${tokens.access() ?? ''}`, 'X-Business-Id': activeBusiness.get() ?? '' } });
  if (!res.ok) throw new Error('Download failed');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

