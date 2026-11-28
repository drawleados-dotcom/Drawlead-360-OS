'use client';

import { useRef, useState } from 'react';
import { FileText, Film, Image as ImageIcon, Loader2, Music, Package, Upload } from 'lucide-react';
import { apiUpload, fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { useApiData } from '@/components/kit';
import { Button } from '@/components/ui';
import {
  AgencySettings,
  CampaignOption,
  ClientOption,
  CreativeFile,
  CreativeKind,
  PLATFORM_DOT,
  PLATFORM_LABEL,
  PLATFORM_TINT,
  Person,
  Platform,
  TeamOption,
} from '@/lib/agency-types';

import { Columns as BaseColumns } from '@/components/real-estate/shared';
export { Avatar, HBars } from '@/components/real-estate/shared';

/** Grouped monthly columns; accepts any row objects with a label + numeric series keys. */
export function Columns(props: Omit<React.ComponentProps<typeof BaseColumns>, 'rows'> & { rows: object[] }) {
  return <BaseColumns {...props} rows={props.rows as Record<string, number | string>[]} />;
}

// ── Shared dropdown sources ───────────────────────────────────────────────────
export function useAgencySettings() {
  return useApiData<AgencySettings>('/agency/settings').data;
}
export function useClientOptions() {
  return useApiData<ClientOption[]>('/agency/clients/options').data ?? [];
}
export function useCampaignOptions() {
  return useApiData<CampaignOption[]>('/agency/campaigns/options').data ?? [];
}
export function useTeamOptions() {
  return useApiData<TeamOption[]>('/agency/team/options').data ?? [];
}
export function usePeople() {
  const { hasPermission } = useSession();
  return useApiData<Person[]>(hasPermission('operations.task.read') ? '/agency/people' : null).data ?? [];
}

// ── Chips & previews ──────────────────────────────────────────────────────────
export function PlatformChip({ platform, handle, className }: { platform: Platform; handle?: string; className?: string }) {
  return (
    <span className={cn('inline-flex max-w-full items-center gap-1.5 truncate rounded-full px-2 py-0.5 text-xs font-medium', PLATFORM_TINT[platform], className)}>
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', PLATFORM_DOT[platform])} />
      <span className="truncate">{handle ? `@${handle}` : PLATFORM_LABEL[platform]}</span>
    </span>
  );
}

const KIND_ICON: Record<CreativeKind, typeof FileText> = { IMAGE: ImageIcon, VIDEO: Film, DOCUMENT: FileText, AUDIO: Music, OTHER: Package };

/** Preview of a creative: the image itself, a video player, or a kind icon. */
export function AssetPreview({
  url,
  mimeType,
  kind,
  className,
  controls = false,
}: {
  url: string | null | undefined;
  mimeType?: string | null;
  kind: CreativeKind;
  className?: string;
  controls?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = fileUrl(url);
  const isImage = mimeType ? mimeType.startsWith('image/') : kind === 'IMAGE';
  const isVideo = mimeType ? mimeType.startsWith('video/') : false;
  if (src && !failed && isImage) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} className={cn('bg-slate-100 object-cover', className)} />;
  }
  if (src && !failed && isVideo) {
    return <video src={src} controls={controls} muted={!controls} preload="metadata" onError={() => setFailed(true)} className={cn('bg-black object-cover', className)} />;
  }
  const Icon = KIND_ICON[kind] ?? Package;
  return (
    <div className={cn('flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400', className)}>
      <Icon className="h-8 w-8" />
    </div>
  );
}

/** Upload a new version of a creative. */
export const CREATIVE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm,audio/mpeg,audio/wav,application/pdf,.doc,.docx,.xls,.xlsx,.pptx,.zip';

export function VersionUpload({
  assetId,
  label = 'Upload file',
  onDone,
  variant = 'secondary',
}: {
  assetId: string;
  label?: string;
  onDone: (f: CreativeFile) => void;
  variant?: 'primary' | 'secondary';
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function pick(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      onDone(await apiUpload<CreativeFile>(`/agency/creatives/${assetId}/versions`, form));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  return (
    <span className="inline-flex flex-col items-end">
      <input ref={input} type="file" className="hidden" accept={CREATIVE_ACCEPT} onChange={(e) => void pick(e.target.files)} />
      <Button type="button" size="sm" variant={variant} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} {busy ? 'Uploading…' : label}
      </Button>
      {error && <span className="mt-1 max-w-xs text-right text-xs text-red-600">{error}</span>}
    </span>
  );
}

// ── Charts ────────────────────────────────────────────────────────────────────
/** Area/line chart for a daily series (one or two lines). */
export function LineChart({
  rows: rawRows,
  series,
  height = 150,
  format = (n: number) => n.toLocaleString(),
}: {
  rows: object[];
  series: { key: string; label: string; color: string }[];
  height?: number;
  format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const rows = rawRows as Record<string, number | string>[];
  if (rows.length < 2) return <p className="py-8 text-center text-sm text-slate-400">Not enough data yet.</p>;
  const W = 600;
  const H = height;
  const maxOf = (k: string) => Math.max(1, ...rows.map((r) => Number(r[k]) || 0));
  const x = (i: number) => (i / (rows.length - 1)) * W;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full" style={{ height: H }} onMouseLeave={() => setHover(null)}>
        {[0.25, 0.5, 0.75].map((g) => (
          <line key={g} x1={0} x2={W} y1={H * g} y2={H * g} stroke="currentColor" className="text-slate-100" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        ))}
        {series.map((s) => {
          const max = maxOf(s.key);
          const pts = rows.map((r, i) => `${x(i)},${H - 6 - ((Number(r[s.key]) || 0) / max) * (H - 12)}`);
          return (
            <g key={s.key}>
              <polygon points={`0,${H} ${pts.join(' ')} ${W},${H}`} fill={s.color} opacity={0.08} />
              <polyline points={pts.join(' ')} fill="none" stroke={s.color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
            </g>
          );
        })}
        {rows.map((_, i) => (
          <rect key={i} x={x(i) - W / rows.length / 2} y={0} width={W / rows.length} height={H} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H} stroke="#94a3b8" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />}
      </svg>
      {hover != null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs text-white shadow-lg"
          style={{ left: `${(hover / (rows.length - 1)) * 100}%` }}
        >
          <div className="font-semibold">{String(rows[hover].label ?? rows[hover].date)}</div>
          {series.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-2 w-2 rounded-full" style={{ background: s.color }} /> {s.label}: {format(Number(rows[hover][s.key]) || 0)}
            </div>
          ))}
        </div>
      )}
      <div className="mt-1 flex justify-between text-[10px] text-slate-400">
        <span>{String(rows[0].label ?? rows[0].date)}</span>
        <span>{String(rows[rows.length - 1].label ?? rows[rows.length - 1].date)}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-500">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} /> {s.label}</span>
        ))}
      </div>
    </div>
  );
}

/** Progress toward a target. */
export function TargetBar({ label, value, target, format = (n: number) => n.toLocaleString() }: { label: string; value: number; target?: number; format?: (n: number) => string }) {
  const pct = target ? Math.min(100, Math.round((value / target) * 100)) : null;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">
          {format(value)}
          {target ? <span className="font-normal text-slate-400"> / {format(target)}</span> : null}
        </span>
      </div>
      {pct != null && (
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-emerald-500' : 'bg-pink-500')} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

/** Budget usage: green → amber at the alert % → red over 100%. */
export function SpendBar({ pct, alertPct = 80 }: { pct: number | null; alertPct?: number }) {
  if (pct == null) return <span className="text-xs text-slate-400">No budget</span>;
  const color = pct >= 100 ? 'bg-red-500' : pct >= alertPct ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100">
        <div className={cn('h-full rounded-full', color)} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className={cn('text-xs font-semibold tabular-nums', pct >= 100 ? 'text-red-600' : pct >= alertPct ? 'text-amber-600' : 'text-slate-600')}>{pct}%</span>
    </div>
  );
}

/** Small filter pill group. */
export function Pills<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
            value === o.value ? 'border-pink-600 bg-pink-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
          )}
        >
          {o.label}
          {o.count != null && <span className={cn('ml-1.5', value === o.value ? 'text-pink-100' : 'text-slate-400')}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Page heading row with actions on the right. */
export function PageTitle({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
