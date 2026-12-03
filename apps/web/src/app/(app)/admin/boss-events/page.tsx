'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { BOSS_EVENT } from '@/lib/events';
import { UsersTable } from '../users/users-table';
import { RegistrationsTab } from './registrations-tab';
import { AutoQueueTab, ManualUrlTab } from './url-tabs';

const TABS = [
  { key: 'registrations', label: 'Registrations' },
  { key: 'manual', label: 'Manual URL' },
  { key: 'queue', label: 'Automatic Queue' },
  { key: 'users', label: 'Users' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/** Event screens, each opened on its own device. */
const SCREENS = [
  { href: '/event/boss-2026', label: 'Tablet' },
  { href: '/event/boss-2026/live-display', label: 'Live display' },
  { href: '/event/boss-2026/manual-preview', label: 'Manual preview' },
];

/** BOSS Events (platform Super Admin): BNI BOSS 2026 registrations, URLs, queue and analytics, plus the compact users table. */
export default function BossEventPage() {
  const [tab, setTab] = useState<TabKey>('registrations');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-slate-200">
        <nav className="flex flex-wrap items-end gap-6" role="tablist" aria-label={BOSS_EVENT.name}>
          <span className="pb-2 text-sm font-extrabold text-slate-900">{BOSS_EVENT.name}</span>
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`-mb-px border-b-2 px-1 pb-2 text-sm font-semibold transition-colors ${
                tab === t.key ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap gap-4 pb-2">
          {SCREENS.map((s) => (
            <Link key={s.href} href={s.href} target="_blank" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
              {s.label} <ExternalLink className="h-3 w-3" />
            </Link>
          ))}
        </div>
      </div>

      {tab === 'registrations' && <RegistrationsTab />}
      {tab === 'manual' && <ManualUrlTab />}
      {tab === 'queue' && <AutoQueueTab />}
      {tab === 'users' && <UsersTable />}
    </div>
  );
}
