'use client';

import { useState } from 'react';
import Link from 'next/link';

const TABS = [{ key: 'url', label: 'URL' }] as const;
type TabKey = (typeof TABS)[number]['key'];

/** BOSS Events (platform Super Admin). Sub-tabs only for now; content to be specified. */
export default function BossEventPage() {
  const [tab, setTab] = useState<TabKey>('url');

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold">
        <Link href="/admin/boss-events" className="text-blue-600 underline underline-offset-4 hover:text-blue-700">BOSS Events</Link>
      </h1>
      <nav className="flex gap-6 border-b border-slate-200" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px border-b-2 px-1 pb-2 text-sm font-semibold transition-colors ${
              tab === t.key
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
