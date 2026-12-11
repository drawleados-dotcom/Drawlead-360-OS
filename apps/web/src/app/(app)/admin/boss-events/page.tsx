'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { BOSS_EVENT, EVENT_API, EventSchedule, RegistrationPage } from '@/lib/events';
import { UsersTable } from '../users/users-table';
import { DemoUsersTab } from './demo-users-tab';
import { RegistrationPageTab } from './registration-page-tab';
import { RegistrationsTab } from './registrations-tab';
import { AutoQueueTab, ManualUrlTab } from './url-tabs';
import { ConfigTab } from './config-tab';
import { HostsCard } from './hosts-card';

const TABS = [
  { key: 'registrations', label: 'Registrations' },
  { key: 'manual', label: 'Manual URL' },
  { key: 'queue', label: 'Automatic Queue' },
  { key: 'page', label: 'Registration Page' },
  { key: 'users', label: 'Users' },
  { key: 'demo-users', label: "Demo User's" },
  { key: 'config', label: 'Config' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

/** Shown from go-live on; until then registrations are only in Demo User's. */
const LIVE_ONLY: TabKey[] = ['manual', 'queue', 'users'];

/** Event screens, each opened on its own device (the tablet's URL can be changed in Registration Page). */
const SCREENS = [
  { href: '/event/boss-2026/live-display', label: 'Live display' },
  { href: '/event/boss-2026/manual-preview', label: 'Manual preview' },
];

/** BOSS Events (platform Super Admin): BNI BOSS 2026 registrations, URLs, queue and analytics, plus the compact users table. */
export default function BossEventPage() {
  const [selected, setTab] = useState<TabKey>('registrations');
  const [page, setPage] = useState<RegistrationPage | null>(null);
  const [schedule, setSchedule] = useState<EventSchedule | null>(null);
  const [scheduleError, setScheduleError] = useState(false);

  // ?tab=config (from the registration popup's "Edit format" link) opens that tab.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab');
    if (wanted && TABS.some((t) => t.key === wanted)) setTab(wanted as TabKey);
  }, []);

  useEffect(() => {
    apiGlobal<RegistrationPage>(`${EVENT_API}/registration-page`)
      .then(setPage)
      .catch(() => undefined);
  }, []);

  // Re-read now and then, so the page switches by itself at the go-live time.
  useEffect(() => {
    const load = () =>
      apiGlobal<EventSchedule>(`${EVENT_API}/schedule`)
        .then((s) => {
          setSchedule(s);
          setScheduleError(false);
        })
        .catch(() => setScheduleError(true));
    void load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);

  const tabs = TABS.filter((t) => !schedule?.demoMode || !LIVE_ONLY.includes(t.key));
  const tab = tabs.some((t) => t.key === selected) ? selected : 'registrations';

  const screens = [{ href: page?.path ?? '/event/boss-2026', label: 'Tablet' }, ...SCREENS];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-slate-200">
        <nav className="flex items-end gap-6 max-md:w-full max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden max-md:whitespace-nowrap md:flex-wrap" role="tablist" aria-label={BOSS_EVENT.name}>
          <span className="pb-2 text-sm font-extrabold text-slate-900">{BOSS_EVENT.name}</span>
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setTab(t.key)}
              className={`border-b-2 px-1 md:-mb-px pb-2 text-sm font-semibold transition-colors ${
                tab === t.key ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="flex flex-wrap gap-4 pb-2">
          {screens.map((s) => (
            <Link key={s.href} href={s.href} target="_blank" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
              {s.label} <ExternalLink className="h-3 w-3" />
            </Link>
          ))}
        </div>
      </div>

      {tab === 'registrations' && (
        <RegistrationsTab
          key={String(schedule?.demoMode)}
          emptyText={
            schedule?.demoMode && schedule.goLiveAt
              ? `Registrations start ${new Date(schedule.goLiveAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}. Earlier ones are in Demo User's.`
              : undefined
          }
        />
      )}
      {tab === 'manual' && <ManualUrlTab />}
      {tab === 'queue' && <AutoQueueTab />}
      {tab === 'page' && <RegistrationPageTab page={page} onSaved={setPage} />}
      {tab === 'users' && <UsersTable />}
      {tab === 'demo-users' && <DemoUsersTab schedule={schedule} loadError={scheduleError} onSaved={setSchedule} />}
      {tab === 'config' && (
        <div className="space-y-4">
          <HostsCard />
          <ConfigTab />
        </div>
      )}
    </div>
  );
}
