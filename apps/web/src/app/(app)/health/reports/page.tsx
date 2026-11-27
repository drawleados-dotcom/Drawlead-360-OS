'use client';

import { useState } from 'react';
import { BedDouble, CalendarX, FlaskConical, Users } from 'lucide-react';
import { HealthReports } from '@/lib/health-types';
import { Card, Select } from '@/components/ui';
import { SectionTitle, Stat, StateCard, Table, Td, humanize, useApiData, useMoney } from '@/components/kit';

function Bars({ data, color = 'bg-teal-500' }: { data: Record<string, number>; color?: string }) {
  const max = Math.max(1, ...Object.values(data));
  return (
    <div className="space-y-2">
      {Object.entries(data).map(([k, v]) => (
        <div key={k} className="flex items-center gap-3 text-sm">
          <span className="w-24 shrink-0 text-slate-600">{k === k.toUpperCase() ? humanize(k) : k}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${(v / max) * 100}%` }} /></div>
          <span className="w-10 text-right font-semibold text-slate-800">{v}</span>
        </div>
      ))}
    </div>
  );
}

export default function HealthReportsPage() {
  const money = useMoney();
  const [days, setDays] = useState('30');
  const { data, loading, error, forbidden } = useApiData<HealthReports>(`/health/reports?days=${days}`);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Health reports</h1>
          <p className="text-sm text-slate-500">Patient statistics, clinical activity and revenue by service line.</p>
        </div>
        <Select className="h-9 w-40" value={days} onChange={(e) => setDays(e.target.value)}>
          <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option>
        </Select>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Stat icon={Users} label="Patients (total)" value={data.patients.total} hint={`${data.patients.new} new in period`} tint="bg-teal-50 text-teal-600" />
              <Stat icon={CalendarX} label="Appointments" value={data.appointments.total} hint={`${data.appointments.noShowRate}% no-show`} tint="bg-sky-50 text-sky-600" />
              <Stat icon={BedDouble} label="Admissions" value={data.ipd.admissions}
                hint={data.ipd.avgLengthOfStayDays != null ? `Avg stay ${data.ipd.avgLengthOfStayDays} days` : `${data.ipd.discharges} discharges`} tint="bg-indigo-50 text-indigo-600" />
              <Stat icon={FlaskConical} label="Lab reports issued" value={data.lab.reportsIssued} tint="bg-amber-50 text-amber-600" />
            </div>
            <div className="grid gap-6 lg:grid-cols-3">
              <div><SectionTitle>Age groups</SectionTitle><Card className="p-4"><Bars data={data.patients.ageBands} /></Card></div>
              <div><SectionTitle>Sex</SectionTitle><Card className="p-4"><Bars data={data.patients.gender} color="bg-sky-500" /></Card></div>
              <div><SectionTitle>Appointment outcomes</SectionTitle><Card className="p-4"><Bars data={data.appointments.byStatus} color="bg-indigo-500" /></Card></div>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <div>
                <SectionTitle>Revenue by service</SectionTitle>
                <Table head={['Service', 'Billed', 'Collected', 'Outstanding']}>
                  {data.revenue.map((r) => (
                    <tr key={r.category}>
                      <Td className="font-medium text-slate-800">{r.category}</Td>
                      <Td>{money(r.billed)}</Td>
                      <Td className="text-emerald-700">{money(r.collected)}</Td>
                      <Td className={r.billed - r.collected > 0 ? 'text-amber-700' : ''}>{money(r.billed - r.collected)}</Td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div>
                <SectionTitle>Consultations by doctor</SectionTitle>
                <Card className="divide-y divide-slate-50">
                  {data.appointments.byDoctor.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No completed visits in this period.</p>}
                  {data.appointments.byDoctor.map((r, i) => (
                    <div key={i} className="flex justify-between p-3 text-sm"><span>{r.doctor?.name ?? '—'} <span className="text-slate-400">{r.doctor?.specialization}</span></span><b>{r.completed}</b></div>
                  ))}
                </Card>
              </div>
            </div>
            <div>
              <SectionTitle>Most common diagnoses</SectionTitle>
              <Card className="p-4">
                {data.topDiagnoses.length === 0 ? <p className="text-sm text-slate-400">No diagnoses recorded in this period.</p>
                  : <Bars data={Object.fromEntries(data.topDiagnoses.map((d) => [d.diagnosis, d.count]))} color="bg-rose-400" />}
              </Card>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
