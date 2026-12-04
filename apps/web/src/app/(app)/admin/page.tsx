'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DailyBars } from './daily-bars';
import { BusinessBoard } from './board';
import { BossOverview } from './boss-overview';
import { ActivityFeed } from './admin-kit';
import { Building2, Briefcase, Users, Target, Factory } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminOverview, displayEmail } from '@/lib/types';
import { Card } from '@/components/ui';

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <Card data-kpi className="p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-900 text-white">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-2xl font-bold text-slate-900">{value}</div>
          <div className="text-xs text-slate-500">{label}</div>
        </div>
      </div>
    </Card>
  );
}

function Headline({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: number | string;
  detail: string;
  href?: string;
}) {
  const body = (
    <Card data-kpi className="h-full p-4 transition-colors hover:border-slate-300 sm:p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{detail}</div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/** Horizontal bars for a short ranked list (single series, value labels). */
function RankedBars({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { label: string; value: number }[];
  empty: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-slate-700">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-2 text-sm text-slate-400">{empty}</p>
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.label} title={`${r.label}: ${r.value}`}>
              <div className="mb-1 flex justify-between gap-3 text-xs">
                <span className="truncate text-slate-600">{r.label}</span>
                <span className="font-semibold text-slate-900">{r.value}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full bg-brand-500"
                  style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    apiGlobal<AdminOverview>('/admin/overview')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  if (!data)
    return (
      <Card className="p-8 text-center text-sm text-slate-500">
        Couldn’t load platform data.{' '}
        <button type="button" onClick={load} className="font-medium text-brand-600 hover:underline">
          Try again
        </button>
      </Card>
    );

  const c = data.counts;
  const g = data.growth;
  const conv = g.conversion;
  const convSince = new Date(conv.since).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const pending = data.signupReviews.PENDING ?? 0;
  const activeBusinesses = (data.businessesByStatus.ACTIVE ?? 0) + (data.businessesByStatus.ONBOARDING ?? 0);
  return (
    <div className="space-y-6">
      <BossOverview />
      {pending > 0 && (
        <Link
          href="/admin/signups"
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 hover:bg-amber-100"
        >
          <span>
            <span className="font-semibold">{pending}</span> signup{pending === 1 ? '' : 's'} waiting for review
          </span>
          <span className="font-medium">Review →</span>
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Headline
          label="Total workspaces"
          value={g.workspaces.total}
          detail={`${g.workspaces.last30} new in 30 days`}
          href="/admin/accounts"
        />
        <Headline
          label="Active users (7 days)"
          value={g.activeUsers7}
          detail={`of ${g.signups.total} signed-up users`}
          href="/admin/users"
        />
        <Headline
          label="Total businesses"
          value={c.businesses}
          detail={`${activeBusinesses} active · ${c.activeIndustries} industries enabled`}
          href="/admin/businesses"
        />
        <Headline
          label="Website visits"
          value={g.visits.total}
          detail={`${g.visits.today} today · ${g.visits.last7} in 7 days`}
        />
        <Headline
          label="Unique visitors (30 days)"
          value={g.visits.uniqueVisitors30}
          detail={`${g.visits.last30} visits in 30 days`}
        />
        <Headline
          label="Visitor → signup"
          value={conv.rate === null ? '—' : `${(conv.rate * 100).toFixed(1)}%`}
          detail={`${conv.signups} signups / ${conv.uniqueVisitors} visitors since ${convSince}`}
        />
      </div>

      <BusinessBoard />

      <Card className="grid gap-8 p-5 lg:grid-cols-2">
        <DailyBars
          title="Workspace growth (new per day)"
          unit="workspaces"
          points={g.daily.map((d) => ({ day: d.day, value: d.workspaces }))}
        />
        <DailyBars
          title="Website visits per day"
          unit="visits"
          points={g.daily.map((d) => ({ day: d.day, value: d.visits }))}
        />
      </Card>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Recent signups</h2>
            <Link href="/admin/signups" className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          {g.recentSignups.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">No one has created a workspace yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {g.recentSignups.map((s) => (
                <li key={s.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800">{s.name}</div>
                    <div className="truncate text-xs text-slate-500">
                      {displayEmail(s.email)}
                      {s.phone && <> · {s.phone}</>}
                    </div>
                  </div>
                  <div className="min-w-0 text-left text-xs sm:text-right">
                    <div className="text-slate-700">{s.business ?? s.workspace ?? '—'}</div>
                    <div className="text-slate-400">
                      {s.industry ? `${s.industry} · ` : ''}
                      {new Date(s.createdAt).toLocaleString(undefined, {
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid gap-4">
          <Card className="p-5">
            <RankedBars
              title="Top industries signed up"
              rows={g.topIndustries.map((r) => ({ label: r.label, value: r.count }))}
              empty="No signups yet."
            />
          </Card>
          <Card className="p-5">
            <RankedBars
              title="Where visitors come from (30 days)"
              rows={g.trafficSources.map((r) => ({ label: r.source, value: r.count }))}
              empty="No visits recorded yet."
            />
          </Card>
        </div>
      </div>

      <Card className="p-5">
        <h2 className="mb-1 text-sm font-semibold text-slate-700">Recent platform activity</h2>
        <ActivityFeed items={data.recentActivity} emptyText="No platform activity recorded yet." />
      </Card>

      <h2 className="pt-2 text-sm font-semibold text-slate-700">Platform totals</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat icon={Building2} label="Accounts" value={c.accounts} />
        <Stat icon={Briefcase} label="Businesses" value={c.businesses} />
        <Stat icon={Users} label="Users" value={c.users} />
        <Stat icon={Target} label="Leads" value={c.leads} />
        <Stat icon={Factory} label="Industries" value={c.industries} />
      </div>

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Businesses by status</h2>
        <div className="flex flex-wrap gap-2">
          {Object.entries(data.businessesByStatus).length === 0 && (
            <span className="text-sm text-slate-400">No businesses yet.</span>
          )}
          {Object.entries(data.businessesByStatus).map(([status, count]) => (
            <span key={status} className="rounded-lg bg-slate-100 px-3 py-1.5 text-sm text-slate-700">
              {status}: <span className="font-semibold">{count}</span>
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}
