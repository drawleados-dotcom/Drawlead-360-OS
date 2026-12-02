'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DailyBars } from './daily-bars';
import { Building2, Briefcase, Users, Target, UserCheck, Factory } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminOverview } from '@/lib/types';
import { Card } from '@/components/ui';

function Stat({ icon: Icon, label, value }: { icon: typeof Users; label: string; value: number }) {
  return (
    <Card className="p-5">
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
    <Card className="h-full p-5 transition-colors hover:border-slate-300">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-3xl font-bold text-slate-900">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{detail}</div>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGlobal<AdminOverview>('/admin/overview')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  if (!data) return <Card className="p-8 text-center text-sm text-slate-500">Couldn’t load platform data.</Card>;

  const c = data.counts;
  const g = data.growth;
  const conversion =
    g.visits.uniqueVisitors30 > 0
      ? `${((g.signups.last30 / g.visits.uniqueVisitors30) * 100).toFixed(1)}%`
      : '—';
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Headline
          label="Workspaces created"
          value={g.signups.total}
          detail={`${g.signups.today} today · ${g.signups.last7} in 7 days`}
          href="/admin/signups"
        />
        <Headline
          label="Landing page visits"
          value={g.visits.total}
          detail={`${g.visits.today} today · ${g.visits.last7} in 7 days`}
        />
        <Headline
          label="Unique visitors (30 days)"
          value={g.visits.uniqueVisitors30}
          detail={`${g.visits.last30} visits in 30 days`}
        />
        <Headline
          label="Visitor → signup (30 days)"
          value={conversion}
          detail={`${g.signups.last30} signups in 30 days`}
        />
      </div>

      <Card className="grid gap-8 p-5 lg:grid-cols-2">
        <DailyBars
          title="Workspaces created per day"
          unit="signups"
          points={g.daily.map((d) => ({ day: d.day, value: d.signups }))}
        />
        <DailyBars
          title="Landing page visits per day"
          unit="visits"
          points={g.daily.map((d) => ({ day: d.day, value: d.visits }))}
        />
      </Card>

      <h2 className="pt-2 text-sm font-semibold text-slate-700">Platform totals</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat icon={Building2} label="Accounts" value={c.accounts} />
        <Stat icon={Briefcase} label="Businesses" value={c.businesses} />
        <Stat icon={Users} label="Users" value={c.users} />
        <Stat icon={Target} label="Leads" value={c.leads} />
        <Stat icon={UserCheck} label="Customers" value={c.customers} />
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
