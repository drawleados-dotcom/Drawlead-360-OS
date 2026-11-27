'use client';

import Link from 'next/link';
import { CalendarCheck, UserCheck, UserX, Users } from 'lucide-react';
import { HrOverview } from '@/lib/dept-types';
import { Card } from '@/components/ui';
import { SectionTitle, Stat, StateCard, useApiData } from '@/components/kit';

export default function HrOverviewPage() {
  const { data, loading, error, forbidden } = useApiData<HrOverview>('/hr/overview');
  return (
    <StateCard loading={loading} error={error} forbidden={forbidden}>
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={Users} label="Active people" value={data.employees.active} hint={`${data.employees.inactive} inactive`} href="/hr/employees" />
            <Stat icon={UserCheck} label="Present today" value={data.today.PRESENT + data.today.HALF_DAY} hint={`${data.today.HALF_DAY} half-day`} tint="bg-emerald-50 text-emerald-600" href="/hr/attendance" />
            <Stat icon={UserX} label="Absent / leave today" value={data.today.ABSENT + data.today.LEAVE} tint="bg-red-50 text-red-600" href="/hr/attendance" />
            <Stat icon={CalendarCheck} label="Not yet marked" value={data.today.notMarked}
              tint={data.today.notMarked ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'} href="/hr/attendance"
              hint={data.today.notMarked ? <Link href="/hr/attendance" className="font-medium text-brand-600">Mark today’s attendance →</Link> : 'All marked'} />
          </div>
          <div className="max-w-xl">
            <SectionTitle>Headcount by role</SectionTitle>
            <Card className="divide-y divide-slate-50">
              {data.byDesignation.length === 0 && <p className="p-6 text-center text-sm text-slate-400">No employees yet.</p>}
              {data.byDesignation.map((d) => (
                <div key={d.designation} className="flex items-center gap-3 p-3 text-sm">
                  <span className="w-40 text-slate-700">{d.designation}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${(d.count / Math.max(data.employees.active, 1)) * 100}%` }} />
                  </div>
                  <span className="w-8 text-right font-semibold text-slate-800">{d.count}</span>
                </div>
              ))}
            </Card>
          </div>
        </div>
      )}
    </StateCard>
  );
}
