'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, ChevronRight, Layers, Lock, Plus } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { PRODUCTS, ProductKey } from '@/lib/products';
import { cn } from '@/lib/cn';
import { Card } from '@/components/ui';
import { CategoryCard, Meta, SubcategoryCard } from './types';
import { ConfigEditor, StatusChip } from './editor';
import { RolloutPanel } from './rollout-panel';
import { IndustryFormModal } from '../industries/industry-form-modal';

/**
 * OS Configuration Manager (platform Super Admin): Category → Sub-category →
 * operations → Save draft → Publish. The API checks Super Admin on every call.
 */
export default function OsConfigPage() {
  return (
    <Suspense fallback={<Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>}>
      <OsConfigManager />
    </Suspense>
  );
}

function OsConfigManager() {
  const router = useRouter();
  const params = useSearchParams();
  const category = params.get('category');
  const sub = params.get('sub');
  const [meta, setMeta] = useState<Meta | null>(null);
  const [cats, setCats] = useState<CategoryCard[] | null>(null);
  const [subs, setSubs] = useState<SubcategoryCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newOs, setNewOs] = useState(false);
  const [rolloutTick, setRolloutTick] = useState(0);

  const go = useCallback((c: string | null, s: string | null) => {
    const sp = new URLSearchParams();
    if (c) sp.set('category', c);
    if (s) sp.set('sub', s);
    router.replace(`/admin/os-config${sp.size ? `?${sp}` : ''}`, { scroll: false });
  }, [router]);

  useEffect(() => {
    apiGlobal<CategoryCard[]>('/admin/os-config/categories')
      .then(setCats)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  // Roles differ per category (each OS has its own), so reference data follows the selected category.
  useEffect(() => {
    if (!category) return;
    setMeta(null);
    apiGlobal<Meta>(`/admin/os-config/meta?category=${encodeURIComponent(category)}`)
      .then(setMeta)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, [category]);
  const loadSubs = useCallback(() => {
    if (!category) return setSubs(null);
    apiGlobal<SubcategoryCard[]>(`/admin/os-config/categories/${category}/subcategories`).then(setSubs).catch(() => setSubs([]));
  }, [category]);
  useEffect(() => { loadSubs(); }, [loadSubs]);

  const selectedCat = cats?.find((c) => c.slug === category) ?? null;
  const productNames = (keys: string[]) => keys.map((k) => PRODUCTS[k as ProductKey]?.name ?? k).join(', ');

  if (error) return <Card className="p-8 text-center text-sm text-red-600">{error}</Card>;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Layers className="h-5 w-5 text-slate-400" />
        <button onClick={() => go(null, null)} className={cn('font-semibold', category ? 'text-slate-500 hover:text-slate-800' : 'text-slate-900')}>OS Configuration Manager</button>
        {selectedCat && <><ChevronRight className="h-4 w-4 text-slate-300" /><button onClick={() => go(selectedCat.slug, null)} className={cn('font-semibold', sub ? 'text-slate-500 hover:text-slate-800' : 'text-slate-900')}>{selectedCat.name}</button></>}
        {sub && subs && <><ChevronRight className="h-4 w-4 text-slate-300" /><span className="font-semibold text-slate-900">{subs.find((s) => s.industryKey === sub)?.subcategory ?? sub}</span></>}
      </div>

      {/* Step 1: category */}
      <section>
        <StepTitle n={1} title="Select industry category" hint="Categories on the configurable engine can be edited here. The others run a fixed OS (or none yet)." />
        {!cats ? <Card className="p-6 text-center text-sm text-slate-400">Loading…</Card> : (
          <div className={cn('grid gap-2', category ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4')}>
            {cats.filter((c) => !category || c.slug === category || c.configurable).map((c) => {
              const selected = c.slug === category;
              return (
                <button
                  key={c.slug}
                  disabled={!c.configurable}
                  onClick={() => go(selected ? null : c.slug, null)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors',
                    selected ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500' : c.configurable ? 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/40' : 'cursor-not-allowed border-slate-200 bg-slate-50',
                  )}
                >
                  <div className="min-w-0">
                    <div className={cn('flex items-center gap-1.5 text-sm font-semibold', c.configurable ? 'text-slate-800' : 'text-slate-500')}>
                      {selected && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}{!c.configurable && <Lock className="h-3.5 w-3.5" />}{c.name}
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      {c.subcategories} sub-categories · {c.configurable ? `${c.published} published${c.pending ? ` · ${c.pending} with draft changes` : ''}` : c.products.length ? `Fixed: ${productNames(c.products)}` : 'Not configurable yet'}
                    </div>
                  </div>
                  {c.configurable && <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />}
                </button>
              );
            })}
          </div>
        )}
        {category && <button onClick={() => go(null, null)} className="mt-2 text-xs font-medium text-brand-700">Show all categories</button>}
      </section>

      {/* Step 2: sub-category */}
      {category && (
        <section>
          {category === 'manufacturing' ? (
            <div className="mb-4 flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <h2 className="text-base font-semibold text-slate-900">Manufacturing</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-600">{sub ? 1 : 0} / {subs?.length ?? 29}</span>
            </div>
          ) : <StepTitle n={2} title="Select sub-category" hint="Each sub-category has its own operations, names, order and roles. Editing one never changes another." />}
          {!subs ? <Card className="p-6 text-center text-sm text-slate-400">Loading…</Card> : (
            <div className={cn('grid gap-2', category === 'manufacturing' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4')}>
              {subs.map((s) => {
                const selected = s.industryKey === sub;
                return (
                  <button
                    key={s.industryKey}
                    onClick={() => go(category, selected ? null : s.industryKey)}
                    className={cn('rounded-xl border px-4 py-3 text-left transition-colors', category === 'manufacturing' && 'flex min-h-12 items-center justify-between gap-3 rounded-lg', selected ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500' : 'border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/40')}
                  >
                    <div className={cn(category === 'manufacturing' ? 'min-w-0 flex-1' : 'flex items-start justify-between gap-2')}>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm font-medium text-slate-700">{selected && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}<span className="truncate">{s.subcategory}</span></div>
                        {category !== 'manufacturing' && <div className="truncate text-xs text-slate-500">{s.osName ?? '—'} · {s.operations} operations</div>}
                      </div>
                    </div>
                    {category === 'manufacturing' ? <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" /> : <div className="mt-2 flex flex-wrap items-center gap-2"><StatusChip status={s.status} version={s.publishedVersion} /><span className="text-[11px] text-slate-400">{s.businesses} organisation{s.businesses === 1 ? '' : 's'}</span></div>}
                  </button>
                );
              })}
            </div>
          )}
          <button onClick={() => setNewOs(true)} className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
            <Plus className="h-3.5 w-3.5" /> New OS in {selectedCat?.name ?? 'this category'}
          </button>
        </section>
      )}

      {/* Step 3: operations */}
      {category && sub && meta && (
        <section>
          <StepTitle n={3} title="Configure operations" hint="Add, remove, rename, reorder, hide or restrict operations; save the draft; preview the sidebar; publish." />
          <ConfigEditor key={sub} industryKey={sub} meta={meta} onChanged={() => { loadSubs(); setRolloutTick((t) => t + 1); }} />
        </section>
      )}

      {/* Step 4: rollout to existing businesses */}
      {category && sub && (
        <section>
          <StepTitle n={4} title="Roll out" hint="Publishing never changes existing businesses. Upgrade them here, one at a time or all at once." />
          <RolloutPanel key={sub} industryKey={sub} refreshKey={rolloutTick} />
        </section>
      )}

      <IndustryFormModal
        open={newOs}
        industry={null}
        categories={(cats ?? []).filter((c) => c.configurable).map((c) => [c.slug, c.name] as [string, string])}
        defaultCategory={category ?? undefined}
        onClose={() => setNewOs(false)}
        onSaved={() => { loadSubs(); apiGlobal<CategoryCard[]>('/admin/os-config/categories').then(setCats).catch(() => undefined); }}
      />
    </div>
  );
}

function StepTitle({ n, title, hint }: { n: number; title: string; hint: string }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">{n}</span>
      <div>
        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
        <p className="text-xs text-slate-500">{hint}</p>
      </div>
    </div>
  );
}
