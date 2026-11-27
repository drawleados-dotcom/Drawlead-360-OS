'use client';

import Link from 'next/link';
import { ProjectReportRow } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { StateCard, StatusBadge, Table, Td, useApiData, useMoney } from '@/components/kit';

export default function ProjectReportPage() {
  const money = useMoney();
  const { data, loading, error, forbidden } = useApiData<ProjectReportRow[]>('/management/reports/projects');
  const sum = (k: keyof ProjectReportRow) => (data ?? []).reduce((s, r) => s + (Number(r[k]) || 0), 0);

  return (
    <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No projects yet.">
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ['Contract value', sum('contractValue')],
          ['Cost to date', sum('actualCost')],
          ['Invoiced', sum('invoiced')],
          ['Outstanding', sum('outstanding')],
        ].map(([l, v]) => (
          <Card key={l as string} className="p-4"><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-bold text-slate-900">{money(v as number)}</div></Card>
        ))}
      </div>
      <Table head={['Project', 'Status', 'Progress', 'Contract', 'Budget', 'Cost to date', 'Invoiced', 'Received', 'Outstanding', 'Margin']}>
        {data?.map((r) => (
          <tr key={r.id}>
            <Td><Link href={`/operations/projects/${r.id}`} className="font-medium text-slate-800 hover:text-brand-700">{r.name}</Link><div className="text-xs text-slate-400">{r.code}{r.customer ? ` · ${r.customer.name}` : ''}</div></Td>
            <Td><StatusBadge status={r.status} /></Td>
            <Td>{r.progress}%</Td>
            <Td>{money(r.contractValue)}</Td>
            <Td>{r.budget ? money(r.budget) : '—'}</Td>
            <Td className={r.budget && r.actualCost > r.budget ? 'font-semibold text-red-600' : ''}>{money(r.actualCost)}</Td>
            <Td>{money(r.invoiced)}</Td>
            <Td className="text-emerald-700">{money(r.received)}</Td>
            <Td className={r.outstanding > 0 ? 'text-amber-700' : ''}>{money(r.outstanding)}</Td>
            <Td className={r.grossMargin < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-700'}>
              {money(r.grossMargin)}{r.marginPct != null && <span className="ml-1 text-xs font-normal">({r.marginPct}%)</span>}
            </Td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-slate-400">Margin = contract value − cost to date (expenses + materials issued + labour). For active projects this is the margin so far, not the final margin.</p>
    </StateCard>
  );
}
