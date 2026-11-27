'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MapPin, Plus, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { PROJECT_STATUSES, ProjectListItem } from '@/lib/dept-types';
import { Button, Card, Input, Select } from '@/components/ui';
import { BudgetBar, Progress, StateCard, StatusBadge, fmtDate, humanize, useApiData, useMoney } from '@/components/kit';
import { ProjectFormModal } from './project-form';

export default function ProjectsPage() {
  const router = useRouter();
  const { activeBusiness, hasPermission } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const money = useMoney();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) }).toString();
  const { data, loading, error, forbidden } = useApiData<ProjectListItem[]>(`/operations/projects${qs ? `?${qs}` : ''}`);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="h-9 w-60 pl-9" placeholder="Search name, code, location…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="h-9 w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
        </Select>
        <div className="flex-1" />
        {hasPermission('operations.project.manage') && (
          <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New {terms.project.toLowerCase()}</Button>
        )}
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0}
        emptyText={`No ${terms.projects.toLowerCase()} yet.`}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.map((p) => {
            const pct = p.budget && p.actualCost != null ? Math.round((p.actualCost / p.budget) * 100) : null;
            return (
              <Link key={p.id} href={`/operations/projects/${p.id}`}>
                <Card className="flex h-full flex-col gap-3 p-5 transition-shadow hover:shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-400">{p.code}</div>
                      <div className="truncate font-semibold text-slate-900">{p.name}</div>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>
                  <div className="space-y-1 text-xs text-slate-500">
                    {p.customer && <div>Client: <span className="text-slate-700">{p.customer.name}</span></div>}
                    {p.location && <div className="flex items-center gap-1"><MapPin className="h-3 w-3" />{p.location}</div>}
                    <div>{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">Progress</span><span className="font-medium text-slate-700">{p.progress}%</span></div>
                    <Progress value={p.progress} />
                  </div>
                  {p.contractValue != null && (
                    <div className="mt-auto flex items-end justify-between border-t border-slate-100 pt-3 text-xs">
                      <div><div className="text-slate-400">Contract</div><div className="font-semibold text-slate-800">{money(p.contractValue, true)}</div></div>
                      <div className="text-right"><div className="mb-1 text-slate-400">Budget used</div><BudgetBar pct={pct} /></div>
                    </div>
                  )}
                </Card>
              </Link>
            );
          })}
        </div>
      </StateCard>

      {creating && (
        <ProjectFormModal open onClose={() => setCreating(false)} onSaved={(id) => router.push(`/operations/projects/${id}`)} />
      )}
    </div>
  );
}
