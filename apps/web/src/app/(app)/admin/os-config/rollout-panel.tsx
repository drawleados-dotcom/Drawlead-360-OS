'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { Button, Card } from '@/components/ui';
import { ConfirmAction, StatusChip, formatDay } from '../admin-kit';

type Rollout = {
  publishedVersion: number;
  isEnabled: boolean;
  businesses: { id: string; name: string; status: string; workspace: string; version: number; createdAt: string }[];
};

type Pending = { kind: 'toggle' } | { kind: 'upgrade'; ids?: string[]; label: string };

/**
 * Rollout for one OS: the on/off switch and which version each business runs.
 * Publishing never moves a business; upgrades happen here, one or all at once.
 */
export function RolloutPanel({ industryKey, refreshKey }: { industryKey: string; refreshKey?: number }) {
  const [data, setData] = useState<Rollout | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const base = `/admin/os-config/configurations/${encodeURIComponent(industryKey)}`;

  const load = useCallback(() => {
    setError(null);
    apiGlobal<Rollout>(`${base}/businesses`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load businesses'));
  }, [base]);
  useEffect(load, [load, refreshKey]);

  async function confirm() {
    if (!pending || !data) return;
    if (pending.kind === 'toggle') {
      await apiGlobal(`${base}/enabled`, { method: 'PATCH', body: { enabled: !data.isEnabled } });
    } else {
      await apiGlobal(`${base}/upgrade`, { method: 'POST', body: pending.ids ? { businessIds: pending.ids } : {} });
    }
    load();
  }

  if (error) return <Card className="p-5 text-sm text-red-600">{error}</Card>;
  if (!data) return <Card className="p-5 text-center text-sm text-slate-400">Loading rollout…</Card>;

  const behind = data.businesses.filter((b) => b.version < data.publishedVersion);

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Rollout</h3>
            <StatusChip status={data.isEnabled ? 'ENABLED' : 'DISABLED'} />
          </div>
          <p className="text-xs text-slate-500">
            Latest published: {data.publishedVersion ? `v${data.publishedVersion}` : 'none'} · {data.businesses.length} business
            {data.businesses.length === 1 ? '' : 'es'} · {behind.length} on an older version
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => setPending({ kind: 'toggle' })}>
            {data.isEnabled ? 'Disable OS' : 'Enable OS'}
          </Button>
          <Button
            size="sm"
            disabled={behind.length === 0}
            onClick={() => setPending({ kind: 'upgrade', label: `all ${behind.length} businesses` })}
          >
            Upgrade all to v{data.publishedVersion}
          </Button>
        </div>
      </div>
      {data.businesses.length === 0 ? (
        <p className="p-5 text-center text-sm text-slate-400">No business uses this OS yet.</p>
      ) : (
        <ul className="max-h-72 divide-y divide-slate-50 overflow-y-auto">
          {data.businesses.map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-800">{b.name}</p>
                <p className="truncate text-xs text-slate-400">
                  {b.workspace} · since {formatDay(b.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <StatusChip status={b.status} />
                <span className={b.version < data.publishedVersion ? 'text-xs font-semibold text-amber-700' : 'text-xs text-slate-500'}>
                  v{b.version}
                </span>
                {b.version < data.publishedVersion && (
                  <Button size="sm" variant="secondary" onClick={() => setPending({ kind: 'upgrade', ids: [b.id], label: b.name })}>
                    Upgrade
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmAction
        open={!!pending}
        onClose={() => setPending(null)}
        title={pending?.kind === 'toggle' ? (data.isEnabled ? 'Disable this OS?' : 'Enable this OS?') : 'Upgrade businesses?'}
        danger={pending?.kind === 'toggle' && data.isEnabled}
        confirmLabel={pending?.kind === 'toggle' ? (data.isEnabled ? 'Disable OS' : 'Enable OS') : 'Upgrade'}
        message={
          pending?.kind === 'toggle' ? (
            data.isEnabled ? (
              <p>
                Every business on this OS loses its configured operations until you enable it again. Their records are kept.
              </p>
            ) : (
              <p>Businesses get their operations back, each on the version it is pinned to.</p>
            )
          ) : pending ? (
            <p>
              Move <span className="font-semibold text-slate-900">{pending.label}</span> to v{data.publishedVersion}. Their sidebar
              and operations change the next time they open the workspace.
            </p>
          ) : null
        }
        onConfirm={confirm}
      />
    </Card>
  );
}
