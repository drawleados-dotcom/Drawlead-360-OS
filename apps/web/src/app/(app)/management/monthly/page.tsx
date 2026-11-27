'use client';

import { useState } from 'react';
import { MonthlyRow } from '@/lib/dept-types';
import { Card, Select } from '@/components/ui';
import { StateCard, Table, Td, useApiData, useMoney } from '@/components/kit';

const monthLabel = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

export default function MonthlyReportPage() {
  const money = useMoney();
  const [months, setMonths] = useState('6');
  const { data, loading, error, forbidden } = useApiData<MonthlyRow[]>(`/management/reports/monthly?months=${months}`);
  const max = Math.max(1, ...(data ?? []).flatMap((r) => [r.received, r.costs]));

  return (
    <div className="space-y-4">
      <Select className="h-9 w-40" value={months} onChange={(e) => setMonths(e.target.value)}>
        <option value="3">Last 3 months</option><option value="6">Last 6 months</option><option value="12">Last 12 months</option>
      </Select>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        <Card className="p-5">
          <div className="mb-3 flex gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Cash received</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-rose-400" /> Costs</span>
          </div>
          <div className="flex h-48 items-end gap-3">
            {data?.map((r) => (
              <div key={r.month} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex h-40 w-full items-end justify-center gap-1">
                  <div className="w-1/3 max-w-[22px] rounded-t bg-emerald-500" style={{ height: `${(r.received / max) * 100}%` }} title={`Received ${money(r.received)}`} />
                  <div className="w-1/3 max-w-[22px] rounded-t bg-rose-400" style={{ height: `${(r.costs / max) * 100}%` }} title={`Costs ${money(r.costs)}`} />
                </div>
                <span className="text-[11px] text-slate-500">{monthLabel(r.month)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Table head={['Month', 'Invoiced', 'Received', 'Expenses', 'Materials used', 'Labour', 'Total cost', 'Net cash']}>
          {data?.map((r) => (
            <tr key={r.month}>
              <Td className="font-medium text-slate-800">{monthLabel(r.month)}</Td>
              <Td>{money(r.invoiced)}</Td>
              <Td className="text-emerald-700">{money(r.received)}</Td>
              <Td>{money(r.expenses)}</Td>
              <Td>{money(r.materials)}</Td>
              <Td>{money(r.labour)}</Td>
              <Td className="font-medium text-slate-800">{money(r.costs)}</Td>
              <Td className={r.net < 0 ? 'font-semibold text-red-600' : 'font-semibold text-emerald-700'}>{money(r.net)}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
