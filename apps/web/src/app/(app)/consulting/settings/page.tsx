'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, Settings2 } from 'lucide-react';
import { api } from '@/lib/api';
import { refreshWorkspace } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Card } from '@/components/ui';
import { ErrorNote, fmtDate, StateCard, useAction, useApiData } from '@/components/kit';
import { iconFor } from '@/components/icons';

interface Settings {
  name: string;
  subcategory: string;
  version: number;
  publishedAt: string | null;
  operations: { key: string; kind: string; label: string; icon: string; description: string | null; visible: boolean; roles: string[]; hidden: boolean }[];
}

/**
 * Organisation workspace settings (Org Admin / Practice Manager): switch off
 * operations this organisation does not use. Only operations the Drawlead
 * team published for the sub-category appear here; nothing can be added.
 */
export default function ConsultingSettingsPage() {
  const { data, loading, error, forbidden, setData } = useApiData<Settings>('/consulting/settings');
  const [hidden, setHidden] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const { busy, error: saveError, run } = useAction();
  useEffect(() => setHidden(data?.operations.filter((o) => o.hidden).map((o) => o.key) ?? []), [data]);
  const dirty = data && [...hidden].sort().join() !== data.operations.filter((o) => o.hidden).map((o) => o.key).sort().join();

  async function save() {
    const res = await run(() => api<Settings>('/consulting/settings', { method: 'PUT', body: { hidden } }));
    if (res) {
      setData(res);
      setSaved(true);
      refreshWorkspace();
      setTimeout(() => setSaved(false), 2500);
    }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600"><Settings2 className="h-5 w-5" /></div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Workspace settings</h1>
            <p className="text-sm text-slate-500">{data ? `${data.name} · ${data.subcategory} · version ${data.version}${data.publishedAt ? ` (published ${fmtDate(data.publishedAt)})` : ''}` : 'Operations your organisation uses'}</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
          <Button onClick={save} disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <div className="space-y-4">
            <ErrorNote error={saveError} />
            <p className="text-sm text-slate-600">
              Switch off operations your organisation does not use. They disappear from everyone’s sidebar and their pages stop opening; nothing is deleted, so switching one back on brings its records back.
              Business details, branches, team and roles are under <Link href="/settings/business" className="text-brand-700 hover:underline">Business settings</Link>, <Link href="/settings/team" className="text-brand-700 hover:underline">Team</Link> and <Link href="/settings/roles" className="text-brand-700 hover:underline">Roles</Link>.
            </p>
            <Card className="divide-y divide-slate-100">
              {data.operations.map((o) => {
                const Icon = iconFor(o.icon);
                const off = hidden.includes(o.key);
                return (
                  <div key={o.key} className={cn('flex items-center gap-3 px-5 py-3', (!o.visible || off) && 'bg-slate-50')}>
                    <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg', off || !o.visible ? 'bg-slate-100 text-slate-400' : 'bg-indigo-50 text-indigo-600')}><Icon className="h-[18px] w-[18px]" /></div>
                    <div className="min-w-0 flex-1">
                      <div className={cn('text-sm font-medium', off ? 'text-slate-400 line-through' : 'text-slate-800')}>{o.label}</div>
                      <div className="truncate text-xs text-slate-500">
                        {o.description}
                        {!o.visible && ' · hidden by the Drawlead team'}
                        {o.roles.length > 0 && ` · only for: ${o.roles.join(', ')}`}
                      </div>
                    </div>
                    {o.visible && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!off}
                        onClick={() => setHidden((h) => (off ? h.filter((k) => k !== o.key) : [...h, o.key]))}
                        className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium', off ? 'border-slate-200 text-slate-500' : 'border-emerald-300 bg-emerald-50 text-emerald-700')}
                      >
                        {off ? <><EyeOff className="h-3.5 w-3.5" /> Off</> : <><Eye className="h-3.5 w-3.5" /> On</>}
                      </button>
                    )}
                  </div>
                );
              })}
            </Card>
          </div>
        )}
      </StateCard>
    </div>
  );
}
