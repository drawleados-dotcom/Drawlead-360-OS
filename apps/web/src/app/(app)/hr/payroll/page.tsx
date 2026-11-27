'use client';

import { useState } from 'react';
import { PayrollRow } from '@/lib/dept-types';
import { Card, Input } from '@/components/ui';
import { StateCard, Table, Td, fmtNum, localDay, useApiData, useMoney } from '@/components/kit';

const PER = { MONTHLY: 'month', DAILY: 'day', HOURLY: 'hour' } as const;

export default function PayrollPage() {
  const money = useMoney();
  const [month, setMonth] = useState(localDay().slice(0, 7));
  const { data, loading, error, forbidden } = useApiData<{ month: string; rows: PayrollRow[]; totals: { gross: number } | null }>(
    `/hr/payroll?month=${month}`,
  );
  const wages = !!data?.totals;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input type="month" className="h-9 w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        {wages && (
          <Card className="px-4 py-2 text-sm">Gross wages: <span className="font-bold text-slate-900">{money(data!.totals!.gross)}</span></Card>
        )}
        <p className="text-xs text-slate-400">
          Daily wage × paid days (half-day = ½) + overtime at the hourly rate. Monthly salaries are pro-rated over 26 working days.
        </p>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.rows.length === 0} emptyText="No employees.">
        <Table head={['Name', 'Present', 'Half-day', 'Absent', 'Leave', 'OT hrs', 'Paid days', ...(wages ? ['Rate', 'Gross'] : [])]}>
          {data?.rows.map((r) => (
            <tr key={r.employee.id}>
              <Td><div className="font-medium text-slate-800">{r.employee.name}</div><div className="text-xs text-slate-400">{r.employee.designation ?? ''}</div></Td>
              <Td className="text-emerald-700">{r.PRESENT}</Td>
              <Td className="text-amber-700">{r.HALF_DAY}</Td>
              <Td className="text-red-700">{r.ABSENT}</Td>
              <Td>{r.LEAVE}</Td>
              <Td>{fmtNum(r.overtimeHours, 1)}</Td>
              <Td className="font-semibold text-slate-800">{fmtNum(r.paidDays, 1)}</Td>
              {wages && <Td className="whitespace-nowrap text-xs">{money(r.wageRate)} / {r.wageType ? PER[r.wageType] : ''}</Td>}
              {wages && <Td className="font-semibold text-slate-900">{money(r.gross)}</Td>}
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
