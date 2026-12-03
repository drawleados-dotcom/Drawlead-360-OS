'use client';

import { useEffect, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { cn } from '@/lib/cn';
import { AdminBusiness, ModuleCatalog } from '@/lib/types';
import { Card } from '@/components/ui';
import { ListState, SearchBox, usePagedList } from '../admin-kit';
import { ModuleEditor, productName, usePlatformMe } from '../portal-kit';

/** Modules (platform Super Admin): what businesses get, and per-business switches. */
export default function AdminModulesPage() {
  const [catalog, setCatalog] = useState<ModuleCatalog | null>(null);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const list = usePagedList<AdminBusiness>('/admin/businesses', {}, 8);
  const { can } = usePlatformMe();

  useEffect(() => {
    apiGlobal<ModuleCatalog>('/admin/modules').then(setCatalog).catch(() => setCatalog(null));
  }, [picked]);

  const rows = list.data?.rows ?? [];
  return (
    <div className="space-y-4">
      {catalog && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="mb-1 text-sm font-semibold text-slate-700">Departments</h2>
            <p className="mb-3 text-xs text-slate-500">Included by the business&apos;s plan (all when it has none). Switched off = its pages and permissions are hidden.</p>
            <ul className="space-y-2">
              {catalog.departments.map((d) => (
                <li key={d.key}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-600">{d.name}{d.overridden ? <span className="text-amber-600"> · {d.overridden} override{d.overridden === 1 ? '' : 's'}</span> : null}</span>
                    <span className="font-semibold text-slate-900">{d.on} / {catalog.businesses}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div className="h-2 rounded-full bg-brand-500" style={{ width: `${catalog.businesses ? Math.max(2, (d.on / catalog.businesses) * 100) : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="mb-1 text-sm font-semibold text-slate-700">Industry OS products in use</h2>
            <p className="mb-3 text-xs text-slate-500">Switched on by industry; the Super Admin can add or remove one for a single business.</p>
            <ul className="max-h-64 space-y-1.5 overflow-y-auto pr-1 text-sm">
              {catalog.products.filter((p) => p.on || p.overridden).sort((a, b) => b.on - a.on).map((p) => (
                <li key={p.key} className="flex justify-between gap-3">
                  <span className="truncate text-slate-700">{productName(p.key)}{p.overridden ? <span className="text-xs text-amber-600"> · {p.overridden} override{p.overridden === 1 ? '' : 's'}</span> : null}</span>
                  <span className="font-semibold text-slate-900">{p.on}</span>
                </li>
              ))}
              {catalog.products.every((p) => !p.on && !p.overridden) && <li className="text-slate-400">No businesses yet.</li>}
            </ul>
          </Card>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Card className="p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Pick a business</h2>
          <SearchBox value={list.q} onChange={list.setQ} placeholder="Search business or owner email…" />
          <div className="mt-3">
            <ListState loading={list.loading && !list.data} error={list.error} empty={rows.length === 0} emptyText="No businesses match." onRetry={list.reload}>
              <ul className="divide-y divide-slate-50">
                {rows.map((b) => (
                  <li key={b.id}>
                    <button
                      type="button"
                      onClick={() => setPicked({ id: b.id, name: b.name })}
                      className={cn('w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50', picked?.id === b.id && 'bg-emerald-50')}
                    >
                      <div className="text-sm font-medium text-slate-800">{b.name}</div>
                      <div className="truncate text-xs text-slate-500">{b.industry ?? 'No industry'} · {b.plan?.name ?? 'No plan'}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </ListState>
          </div>
        </Card>
        <Card className="p-5">
          {picked ? (
            <>
              <h2 className="mb-3 text-base font-semibold text-slate-900">{picked.name}</h2>
              <ModuleEditor businessId={picked.id} canEdit={can('catalog')} />
            </>
          ) : (
            <p className="py-10 text-center text-sm text-slate-400">Pick a business to see and switch its modules.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
