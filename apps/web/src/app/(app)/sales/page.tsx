'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Users, Wallet, Trophy, Percent } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { SalesOverview } from '@/lib/types';
import { LEAD_STAGES, stageMeta, stageLabel, formatMoney, formatDate } from '@/lib/sales';
import { getIndustryConfig } from '@/lib/industry-config';
import { isConstruction } from '@/lib/products';
import { Card } from '@/components/ui';

function Stat({
  icon: Icon,
  label,
  value,
  tint,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  tint: string;
}) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${tint}`}>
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

export default function SalesOverviewPage() {
  const { activeBusinessId, activeBusiness } = useSession();
  const currency = activeBusiness?.currency ?? 'INR';
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const leadsHref = isConstruction(activeBusiness?.industryKey) ? '/sales/pipeline' : '/sales/leads';
  const [data, setData] = useState<SalesOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<SalesOverview>('/sales/overview')
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  if (loading) {
    return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  }
  if (!data) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500">
        Couldn’t load the sales overview.
      </Card>
    );
  }

  const maxStage = Math.max(1, ...LEAD_STAGES.map((s) => data.byStage[s.key].count));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={Users} label={`Total ${cfg.leadLabelPlural.toLowerCase()}`} value={String(data.totals.total)} tint="bg-brand-50 text-brand-600" />
        <Stat icon={Wallet} label="Open pipeline" value={formatMoney(data.totals.openValue, currency)} tint="bg-amber-50 text-amber-600" />
        <Stat icon={Trophy} label="Won value" value={formatMoney(data.totals.wonValue, currency)} tint="bg-green-50 text-green-600" />
        <Stat icon={Percent} label="Conversion" value={`${data.totals.conversionRate}%`} tint="bg-indigo-50 text-indigo-600" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Funnel */}
        <Card className="p-5 lg:col-span-3">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">Pipeline by stage</h2>
          <div className="space-y-3">
            {LEAD_STAGES.map((s) => {
              const cell = data.byStage[s.key];
              return (
                <div key={s.key} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-xs font-medium text-slate-500">
                    {stageLabel(s.key, cfg)}
                  </span>
                  <div className="flex-1">
                    <div className="h-6 w-full overflow-hidden rounded bg-slate-100">
                      <div
                        className={`h-full ${s.dot} opacity-80`}
                        style={{ width: `${(cell.count / maxStage) * 100}%` }}
                      />
                    </div>
                  </div>
                  <span className="w-8 shrink-0 text-right text-sm font-semibold text-slate-700">
                    {cell.count}
                  </span>
                  <span className="w-24 shrink-0 text-right text-xs text-slate-400">
                    {formatMoney(cell.value, currency)}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Recent */}
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">Recent {cfg.leadLabelPlural.toLowerCase()}</h2>
            <Link href={leadsHref} className="text-xs font-medium text-brand-600 hover:underline">
              View all
            </Link>
          </div>
          <div className="space-y-2">
            {data.recent.length === 0 && (
              <p className="text-sm text-slate-400">No {cfg.leadLabelPlural.toLowerCase()} yet.</p>
            )}
            {data.recent.map((lead) => {
              const sm = stageMeta(lead.stage);
              return (
                <Link
                  key={lead.id}
                  href={leadsHref}
                  className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-800">
                      {lead.name}
                    </div>
                    <div className="truncate text-xs text-slate-400">
                      {lead.source?.name ?? 'No source'} · {formatDate(lead.createdAt)}
                    </div>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${sm.badge}`}>
                    {stageLabel(lead.stage, cfg)}
                  </span>
                </Link>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
