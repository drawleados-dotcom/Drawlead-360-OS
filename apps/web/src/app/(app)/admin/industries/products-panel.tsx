'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGlobal } from '@/lib/api';
import { CONFIGURABLE_PRODUCTS, ProductKey } from '@/lib/products';
import { ModuleCatalog } from '@/lib/types';
import { Card } from '@/components/ui';
import { productName } from '../portal-kit';

/** Every industry OS product with how many businesses run it. */
export function ProductsPanel() {
  const [data, setData] = useState<ModuleCatalog | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    apiGlobal<ModuleCatalog>('/admin/modules').then(setData).catch(() => setData(null));
  }, []);
  if (!data) return null;
  const rows = [...data.products].sort((a, b) => b.on - a.on || productName(a.key).localeCompare(productName(b.key)));
  const shown = open ? rows : rows.slice(0, 8);
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-700">Products ({rows.length} industry OSes)</h2>
        <Link href="/admin/modules" className="text-xs font-medium text-brand-600 hover:underline">Manage modules per business →</Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((p) => (
          <div key={p.key} className="rounded-lg border border-slate-100 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium text-slate-800">{productName(p.key)}</span>
              <span className="text-sm font-semibold text-slate-900">{p.on}</span>
            </div>
            <div className="truncate text-xs text-slate-500">
              {CONFIGURABLE_PRODUCTS.includes(p.key as ProductKey) ? 'Configurable' : 'Fixed'} ·{' '}
              {p.categories.length ? `${p.categories.length} categor${p.categories.length === 1 ? 'y' : 'ies'}` : `${p.industryKeys} industries`}
              {p.overridden ? ` · ${p.overridden} override${p.overridden === 1 ? '' : 's'}` : ''}
            </div>
          </div>
        ))}
      </div>
      {rows.length > 8 && (
        <button type="button" onClick={() => setOpen(!open)} className="mt-2 text-xs font-medium text-brand-700">
          {open ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </Card>
  );
}
