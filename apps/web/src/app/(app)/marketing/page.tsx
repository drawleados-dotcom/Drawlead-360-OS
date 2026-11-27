'use client';

import { Megaphone, Target, Wallet } from 'lucide-react';
import { MarketingOverview } from '@/lib/dept-types';
import { SectionTitle, Stat, StateCard, Table, Td, useApiData, useMoney } from '@/components/kit';

export default function MarketingOverviewPage() {
  const money = useMoney();
  const { data, loading, error, forbidden } = useApiData<MarketingOverview>('/marketing/overview');
  const leads = (data?.sources ?? []).reduce((s, r) => s + r.leads, 0);
  return (
    <StateCard loading={loading} error={error} forbidden={forbidden}>
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Stat icon={Megaphone} label="Active campaigns" value={data.activeCampaigns} href="/marketing/campaigns" />
            <Stat icon={Wallet} label="Campaign spend" value={money(data.spend.spent, true)} hint={`of ${money(data.spend.budget, true)} budgeted`} tint="bg-amber-50 text-amber-600" />
            <Stat icon={Target} label="Leads tracked" value={leads}
              hint={leads && data.spend.spent ? `${money(Math.round(data.spend.spent / leads))} per lead overall` : undefined} tint="bg-emerald-50 text-emerald-600" />
          </div>
          <div>
            <SectionTitle>Lead sources — what brings business</SectionTitle>
            <StateCard empty={data.sources.length === 0} emptyText="No leads yet. Leads added in Sales are attributed to their source.">
              <Table head={['Source', 'Leads', 'Won', 'Conversion', 'Won value', 'Spend', 'Cost / lead']}>
                {data.sources.map((s) => (
                  <tr key={s.source.id ?? 'none'}>
                    <Td className="font-medium text-slate-800">{s.source.name}</Td>
                    <Td>{s.leads}</Td>
                    <Td>{s.won}</Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-500" style={{ width: `${s.conversionRate}%` }} /></div>
                        <span className="text-xs">{s.conversionRate}%</span>
                      </div>
                    </Td>
                    <Td className="font-medium text-slate-800">{money(s.wonValue)}</Td>
                    <Td>{s.spent ? money(s.spent) : '—'}</Td>
                    <Td>{s.costPerLead ? money(s.costPerLead) : '—'}</Td>
                  </tr>
                ))}
              </Table>
            </StateCard>
          </div>
        </div>
      )}
    </StateCard>
  );
}
