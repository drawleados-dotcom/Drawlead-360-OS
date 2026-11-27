'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Search } from 'lucide-react';
import { INDUSTRIES, INDUSTRY_CATEGORIES, type IndustryItem } from '@/lib/industries';
import { demoAccountFor } from '@/lib/demo-accounts';

export default function DemoAccountsPage() {
  const [query, setQuery] = useState('');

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
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <Link href="/login" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold">
              D
            </div>
            <span className="text-lg font-semibold">Drawlead OS</span>
          </Link>
          <h1 className="mt-8 text-3xl font-bold leading-tight">Demo accounts</h1>
          <p className="mt-2 max-w-xl text-slate-300">
            Pick your industry to open its demo workspace. {INDUSTRIES.length} industries across{' '}
            {INDUSTRY_CATEGORIES.length} categories.
          </p>
          <div className="relative mt-6 max-w-md">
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
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {!query && (
          <nav className="mb-8 flex flex-wrap gap-2">
            {groups.map((g) => (
              <a
                key={g.slug}
                href={`#${g.slug}`}
                className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:border-brand-300 hover:text-brand-700"
              >
                {g.category}
              </a>
            ))}
          </nav>
        )}

        {total === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">
            No industries match “{query}”.
          </p>
        ) : (
          <div className="space-y-10">
            {groups.map((g) => {
              const hasDemo = !!demoAccountFor(g.slug);
              return (
                <section key={g.slug} id={g.slug} className="scroll-mt-6">
                  <div className="mb-3 flex items-baseline gap-3">
                    <h2 className="text-lg font-semibold text-slate-900">{g.category}</h2>
                    <span className="text-xs text-slate-400">{g.items.length}</span>
                    {hasDemo && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Sample data
                      </span>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {g.items.map((item) => (
                      <Link
                        key={item.key}
                        href={`/demoac/${item.key}`}
                        className="group flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
                      >
                        <span>{item.subIndustry}</span>
                        <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-brand-500" />
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
