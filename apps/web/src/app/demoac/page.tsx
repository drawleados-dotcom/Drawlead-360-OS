'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Search } from 'lucide-react';
import { INDUSTRIES, INDUSTRY_CATEGORIES, type IndustryItem } from '@/lib/industries';
import { cn } from '@/lib/cn';

export default function DemoAccountsPage() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string | null>(null);

  const groups = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const byCategory = new Map<string, IndustryItem[]>();
    for (const item of INDUSTRIES) {
      const hay = item.label.toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
      const list = byCategory.get(item.category) ?? [];
      list.push(item);
      byCategory.set(item.category, list);
    }
    return INDUSTRY_CATEGORIES.filter((c) => byCategory.has(c)).map((c) => ({
      category: c,
      slug: byCategory.get(c)![0].categorySlug,
      items: byCategory.get(c)!,
    }));
  }, [query]);

  const total = groups.reduce((n, g) => n + g.items.length, 0);

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <Link href="/login" className="inline-flex items-center gap-3">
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
        <aside className="hidden w-60 shrink-0 lg:block">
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
                <span className="truncate">{g.category}</span>
                <span className="ml-2 text-xs text-slate-400">{g.items.length}</span>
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
                className="shrink-0 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600"
              >
                {g.category}
              </a>
            ))}
          </div>

          {total === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 py-16 text-center text-sm text-slate-500">
              No industries match “{query}”.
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
                    <h2 className="text-base font-semibold text-slate-900">{g.category}</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-500">
                      {g.items.length}
                    </span>
                  </div>
                  <div className="grid gap-2 p-4 sm:grid-cols-2 xl:grid-cols-3">
                    {g.items.map((item) => (
                      <Link
                        key={item.key}
                        href={`/demoac/${item.key}`}
                        className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-4 py-3 text-sm text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                      >
                        <span className="truncate">{item.subIndustry}</span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-brand-500" />
                      </Link>
                    ))}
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
