'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useMoney } from '@/components/kit';
import { LEARNER_LABEL } from '@/lib/training-types';
import { AttendancePct, Bar, Chip, FilterSelect, ListFooter, PageTitle, Pills, SearchBox, SortTh, Toolbar, useList, useOptions } from '@/components/training/shared';
import { LearnerModal } from '@/components/training/forms';

interface LearnerRow {
  id: string; code: string; name: string; phone: string | null; email: string | null; type: string; organization: string | null; status: string; joinedAt: string;
  courses: { enrollmentId: string; id: string; name: string; batch: string | null; status: string; progressPct: number }[];
  progressPct: number; attendancePct: number | null; outstanding: number;
}

export default function LearnersPage() {
  const router = useRouter();
  const money = useMoney();
  const { hasPermission } = useSession();
  const opts = useOptions();
  const list = useList<LearnerRow, { counts: Record<string, number> }>('/training/learners', { filters: ['status', 'type', 'courseId', 'batchId'] });
  const [creating, setCreating] = useState(false);
  const { data, state } = list;
  const counts = data?.counts ?? {};
  return (
    <div className="space-y-5">
      <PageTitle title="Learners & Clients" sub="Individual learners and corporate clients with their courses, attendance, progress and fees." />
      <Pills value={state.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: '', label: 'All', count: Object.values(counts).reduce((n, c) => n + c, 0) }, ...Object.entries(LEARNER_LABEL).map(([value, label]) => ({ value, label, count: counts[value] ?? 0 }))]} />
      <Toolbar right={hasPermission('training.learner.manage') && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New learner / client</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search name, code, phone, company…" />
        <FilterSelect value={state.filters.type} onChange={(v) => list.setFilter('type', v)} all="Individual & corporate" options={[{ value: 'INDIVIDUAL', label: 'Individual' }, { value: 'CORPORATE', label: 'Corporate' }]} />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.batchId} onChange={(v) => list.setFilter('batchId', v)} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: `${b.code} · ${b.name}` }))} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No learners match these filters.">
        {data && (
          <Table head={[<SortTh key="n" label="Learner / client" k="name" state={state} onSort={list.toggleSort} />, 'Courses', <SortTh key="s" label="Status" k="status" state={state} onSort={list.toggleSort} />, 'Progress', 'Attendance', 'Outstanding', <SortTh key="j" label="Joined" k="joinedAt" state={state} onSort={list.toggleSort} />]}>
            {data.rows.map((l) => (
              <tr key={l.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/training/learners/${l.id}`)}>
                <Td>
                  <div className="font-medium text-slate-800">{l.name} {l.type === 'CORPORATE' && <Chip status="CORPORATE" className="ml-1" />}</div>
                  <div className="text-xs text-slate-400">{l.code}{l.organization ? ` · ${l.organization}` : ''}{l.phone ? ` · ${l.phone}` : ''}</div>
                </Td>
                <Td className="text-xs">{l.courses.length ? l.courses.map((c) => <div key={c.enrollmentId}>{c.name}{c.batch ? ` · ${c.batch}` : ''}</div>) : <span className="text-slate-400">Not admitted</span>}</Td>
                <Td><Chip status={l.status} /></Td>
                <Td><div className="flex items-center gap-2"><Bar value={l.progressPct} /><span className="text-xs tabular-nums">{l.progressPct}%</span></div></Td>
                <Td><AttendancePct value={l.attendancePct} /></Td>
                <Td className={l.outstanding ? 'font-medium text-red-600' : 'text-slate-400'}>{l.outstanding ? money(l.outstanding) : '—'}</Td>
                <Td className="text-xs">{fmtDate(l.joinedAt)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {creating && <LearnerModal onClose={() => setCreating(false)} onSaved={(id) => router.push(`/training/learners/${id}`)} />}
    </div>
  );
}
