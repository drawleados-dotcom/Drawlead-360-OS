'use client';

import { useRef, useState } from 'react';
import { Building2, Factory, Home, Landmark, Loader2, Upload } from 'lucide-react';
import { apiUpload, fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { useApiData } from '@/components/kit';
import { Button } from '@/components/ui';
import {
  AgentOption,
  EstateFile,
  EstateSettings,
  PropertyCategory,
  PropertyOption,
  inrShort,
} from '@/lib/real-estate-types';

const CATEGORY_ART: Record<PropertyCategory, { icon: typeof Home; tint: string }> = {
  RESIDENTIAL: { icon: Home, tint: 'from-sky-100 to-indigo-100 text-indigo-300' },
  COMMERCIAL: { icon: Building2, tint: 'from-violet-100 to-fuchsia-100 text-violet-300' },
  INDUSTRIAL: { icon: Factory, tint: 'from-slate-100 to-slate-200 text-slate-400' },
  LAND: { icon: Landmark, tint: 'from-lime-100 to-emerald-100 text-emerald-300' },
};

/** Listing photo (signed URL) with a category placeholder when there is none. */
export function PropertyImage({
  src,
  category = 'RESIDENTIAL',
  alt,
  className,
}: {
  src: string | null | undefined;
  category?: PropertyCategory;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const url = fileUrl(src);
  if (!url || failed) {
    const art = CATEGORY_ART[category];
    const Icon = art.icon;
    return (
      <div className={cn('flex items-center justify-center bg-gradient-to-br', art.tint, className)}>
        <Icon className="h-10 w-10" />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading="lazy" onError={() => setFailed(true)} className={cn('object-cover', className)} />;
}

/** Horizontal bars for a label → value map. */
export function HBars({ data, format = (n: number) => String(n), color = 'bg-indigo-500' }: { data: [string, number][]; format?: (n: number) => string; color?: string }) {
  const max = Math.max(1, ...data.map(([, v]) => v));
  if (!data.length) return <p className="py-6 text-center text-sm text-slate-400">No data for this period.</p>;
  return (
    <div className="space-y-2.5">
      {data.map(([k, v]) => (
        <div key={k} className="flex items-center gap-3 text-sm">
          <span className="w-32 shrink-0 truncate text-slate-600" title={k}>{k}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div className={cn('h-full rounded-full', color)} style={{ width: `${(v / max) * 100}%` }} />
          </div>
          <span className="w-20 text-right text-xs font-semibold tabular-nums text-slate-800">{format(v)}</span>
        </div>
      ))}
    </div>
  );
}

/** Vertical grouped columns (one or two series) — monthly trends. */
export function Columns({
  rows,
  series,
  format = inrShort,
  height = 160,
}: {
  rows: Record<string, number | string>[];
  series: { key: string; label: string; color: string }[];
  format?: (n: number) => string;
  height?: number;
}) {
  const max = Math.max(1, ...rows.flatMap((r) => series.map((s) => Number(r[s.key]) || 0)));
  return (
    <div>
      <div className="flex items-end gap-1.5 sm:gap-3" style={{ height }}>
        {rows.map((r) => (
          <div key={String(r.label)} className="group relative flex h-full flex-1 items-end justify-center gap-0.5">
            {series.map((s) => {
              const v = Number(r[s.key]) || 0;
              return (
                <div
                  key={s.key}
                  className={cn('w-full max-w-[18px] rounded-t transition-opacity group-hover:opacity-80', s.color)}
                  style={{ height: `${Math.max(v > 0 ? 3 : 0, (v / max) * 100)}%` }}
                  title={`${r.label} · ${s.label}: ${format(v)}`}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-1.5 sm:gap-3">
        {/* min-w-0 lets the labels shrink with the bars; on phones a long
            series shows every other label so they don't run off the screen */}
        {rows.map((r, i) => (
          <div
            key={String(r.label)}
            className={cn(
              'min-w-0 flex-1 whitespace-nowrap text-center text-[10px] text-slate-400',
              rows.length > 7 && i % 2 === 1 && 'max-sm:invisible',
            )}
          >
            {String(r.label)}
          </div>
        ))}
      </div>
      {series.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
          {series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5"><span className={cn('h-2.5 w-2.5 rounded-sm', s.color)} /> {s.label}</span>
          ))}
        </div>
      )}
    </div>
  );
}

/** File picker that uploads straight away. */
export function UploadButton({
  fields,
  accept,
  label = 'Upload',
  onDone,
  variant = 'secondary',
  multiple = false,
}: {
  fields: Record<string, string | boolean | undefined>;
  accept?: string;
  label?: string;
  onDone: (files: EstateFile[]) => void;
  variant?: 'primary' | 'secondary';
  multiple?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError(null);
    const done: EstateFile[] = [];
    try {
      for (const file of Array.from(list)) {
        const form = new FormData();
        form.append('file', file);
        for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== '') form.append(k, String(v));
        done.push(await apiUpload<EstateFile>('/real-estate/files', form));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
      if (done.length) onDone(done);
    }
  }

  return (
    <span className="inline-flex flex-col items-end">
      <input ref={input} type="file" className="hidden" accept={accept} multiple={multiple} onChange={(e) => void pick(e.target.files)} />
      <Button type="button" size="sm" variant={variant} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {busy ? 'Uploading…' : label}
      </Button>
      {error && <span className="mt-1 max-w-xs text-right text-xs text-red-600">{error}</span>}
    </span>
  );
}

export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const DOC_ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp,.doc,.docx,.xls,.xlsx';

// ── Shared dropdown sources ───────────────────────────────────────────────────
export function useEstateSettings() {
  return useApiData<EstateSettings>('/real-estate/settings').data;
}

export function usePropertyOptions() {
  return useApiData<PropertyOption[]>('/real-estate/properties/options').data ?? [];
}

export function useAgentOptions() {
  return useApiData<AgentOption[]>('/real-estate/agents/options').data ?? [];
}

export function useLeadOptions() {
  const { hasPermission } = useSession();
  const { data } = useApiData<{ id: string; name: string; phone: string | null; stage: string; customerId: string | null }[]>(
    hasPermission('sales.lead.read') ? '/sales/leads' : null,
  );
  return (data ?? []).filter((l) => l.stage !== 'LOST');
}

export function useClientOptions() {
  const { hasPermission } = useSession();
  const { data, reload } = useApiData<{ id: string; name: string; phone: string | null }[]>(
    hasPermission('realestate.client.read') ? '/real-estate/clients' : null,
  );
  return { clients: data ?? [], reload };
}

export function Avatar({ name, color }: { name: string; color?: string }) {
  const initials = name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white" style={{ background: color ?? '#64748b' }}>
      {initials}
    </span>
  );
}
