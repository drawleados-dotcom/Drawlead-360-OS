'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronRight, Search } from 'lucide-react';
import { INDUSTRIES, INDUSTRY_CATEGORIES, type IndustryItem } from '@/lib/industries';
import { activeProduct } from '@/lib/products';
import { cn } from '@/lib/cn';

/** Short name of the industry OS an industry opens ("Retail OS"), or null. */
const osName = (key: string) => activeProduct(key)?.name ?? null;
const OS_COUNT = INDUSTRIES.filter((i) => osName(i.key)).length;

/** Per category: how many of its industries open a full industry OS. */
const CATEGORY_STATS = new Map(
  INDUSTRY_CATEGORIES.map((c) => {
    const items = INDUSTRIES.filter((i) => i.category === c);
    return [c, { done: items.filter((i) => osName(i.key)).length, total: items.length }] as const;
  }),
);
const CATEGORIES_DONE = [...CATEGORY_STATS.values()].filter((s) => s.done === s.total).length;
const CATEGORIES_STARTED = [...CATEGORY_STATS.values()].filter((s) => s.done > 0 && s.done < s.total).length;

/** "34 / 34" badge: solid green when the whole category is done, light green when part done. */
function ProgressBadge({ category, className, icon = true }: { category: string; className?: string; icon?: boolean }) {
  const s = CATEGORY_STATS.get(category)!;
  const full = s.done === s.total;
  return (
    <span
      title={full ? 'Every industry in this category is complete' : `${s.done} of ${s.total} industries complete`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums',
        full ? 'bg-emerald-600 text-white' : s.done ? 'border border-emerald-300 bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
        className,
      )}
    >
      {full && icon && <CheckCircle2 className="h-3.5 w-3.5" />}
      {s.done} / {s.total}
    </span>
  );
}

/** All industries, those with a complete industry OS, or those still pending one. */
type Filter = 'all' | 'complete' | 'pending';
const FILTERS: { value: Filter; label: string; count: number }[] = [
  { value: 'all', label: 'All', count: INDUSTRIES.length },
  { value: 'complete', label: 'Complete', count: OS_COUNT },
  { value: 'pending', label: 'Pending', count: INDUSTRIES.length - OS_COUNT },
];

export default function DemoAccountsPage() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');

  const groups = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const byCategory = new Map<string, IndustryItem[]>();
    for (const item of INDUSTRIES) {
      const hay = item.label.toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
      if (filter === 'complete' && !osName(item.key)) continue;
      if (filter === 'pending' && osName(item.key)) continue;
      const list = byCategory.get(item.category) ?? [];
      list.push(item);
      byCategory.set(item.category, list);
    }
    return INDUSTRY_CATEGORIES.filter((c) => byCategory.has(c)).map((c) => {
      const items = byCategory.get(c)!;
      return {
        category: c,
        slug: items[0].categorySlug,
        items,
        os: [...new Set(items.map((i) => osName(i.key)).filter((n): n is string => !!n))],
        osItems: items.filter((i) => osName(i.key)).length,
        stats: CATEGORY_STATS.get(c)!,
      };
    });
  }, [query, filter]);

  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Link href="/Landingpage#signin" className="inline-flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold">
              D
            </div>
            <span className="text-lg font-semibold">Drawlead OS</span>
          </Link>
          <div className="mt-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-3xl font-bold leading-tight">Demo accounts</h1>
              <p className="mt-2 text-slate-300">
                Pick your industry to open its demo dashboard — {INDUSTRIES.length} industries in{' '}
                {INDUSTRY_CATEGORIES.length} categories.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                <div role="tablist" aria-label="Filter industries" className="inline-flex max-w-full rounded-full border border-slate-700 bg-slate-800 p-1">
                  {FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      role="tab"
                      aria-selected={filter === f.value}
                      onClick={() => setFilter(f.value)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-medium transition-colors sm:gap-2 sm:px-3.5',
                        filter === f.value ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white',
                      )}
                    >
                      {f.value === 'complete' && <CheckCircle2 className={cn('h-4 w-4', filter === f.value ? 'text-emerald-600' : 'text-emerald-400')} />}
                      {f.label}
                      <span className={cn('rounded-full px-2 text-xs', filter === f.value ? 'bg-slate-100 text-slate-600' : 'bg-slate-700 text-slate-300')}>{f.count}</span>
                    </button>
                  ))}
                </div>
                <span className="inline-flex items-center gap-2 text-slate-400">
                  <span className="h-3 w-3 rounded border border-emerald-400 bg-emerald-500/30" /> Green = full industry OS
                </span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 font-semibold text-white">
                  <CheckCircle2 className="h-4 w-4" /> {CATEGORIES_DONE} of {INDUSTRY_CATEGORIES.length} categories complete
                </span>
                {CATEGORIES_STARTED > 0 && (
                  <span className="rounded-full border border-emerald-400/60 bg-emerald-500/10 px-3 py-1 font-medium text-emerald-300">
                    {CATEGORIES_STARTED} in progress
                  </span>
                )}
                <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 font-medium text-slate-300">
                  {OS_COUNT} of {INDUSTRIES.length} sub-categories complete
                </span>
              </div>
            </div>
            <div className="relative w-full lg:w-96">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search industries…"
                className="h-11 w-full rounded-lg border border-slate-700 bg-slate-800 pl-9 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
              />
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* Category index — sticky sidebar on desktop */}
        <aside className="hidden w-72 shrink-0 lg:block">
          <nav className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
            <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Categories
            </p>
            {groups.map((g) => (
              <a
                key={g.slug}
                href={`#${g.slug}`}
                onClick={() => setActive(g.slug)}
                className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-2 text-sm transition-colors',
                  active === g.slug
                    ? 'bg-brand-50 font-medium text-brand-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {g.osItems > 0 && <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" title={g.os.join(', ')} />}
                  <span className="truncate">{g.category}</span>
                </span>
                <ProgressBadge category={g.category} icon={false} className="ml-2 px-2" />
              </a>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1">
          {/* Category chips on mobile / tablet */}
          <div className="-mx-4 mb-6 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden">
            {groups.map((g) => (
              <a
                key={g.slug}
                href={`#${g.slug}`}
                className={cn(
                  'shrink-0 rounded-full border px-3 py-1 text-xs font-medium',
                  g.stats.done === g.stats.total
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : g.stats.done > 0 ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-600',
                )}
              >
                {g.category}{' '}
                <span className="tabular-nums opacity-80">{g.stats.done}/{g.stats.total}</span>
              </a>
            ))}
          </div>

          {total === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 py-16 text-center text-sm text-slate-500">
              No {filter === 'complete' ? 'complete ' : filter === 'pending' ? 'pending ' : ''}industries{query.trim() ? <> match “{query}”</> : null}.
            </p>
          ) : (
            <div className="space-y-6">
              {groups.map((g) => (
                <section
                  key={g.slug}
                  id={g.slug}
                  className="scroll-mt-6 rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900">{g.category}</h2>
                    </div>
                    <ProgressBadge category={g.category} />
                  </div>
                  <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
                    {g.items.map((item) => {
                      const os = osName(item.key);
                      return (
                        <Link
                          key={item.key}
                          href={`/demoac/${item.key}`}
                          title={os ? `Opens the ${os} demo` : undefined}
                          className={cn(
                            'group flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm transition-colors',
                            os
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100'
                              : 'border-slate-200 text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            {os && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                            <span className="truncate">{item.subIndustry}</span>
                          </span>
                          <ChevronRight
                            className={cn(
                              'h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5',
                              os ? 'text-emerald-400 group-hover:text-emerald-600' : 'text-slate-300 group-hover:text-brand-500',
                            )}
                          />
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
