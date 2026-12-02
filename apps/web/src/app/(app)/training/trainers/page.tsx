'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Card } from '@/components/ui';
import { ErrorNote, StateCard, Table, Td, fmtDate, useAction } from '@/components/kit';
import { EMPLOYMENT_LABEL } from '@/lib/training-types';
import { AttendancePct, Avatar, Chip, FilterSelect, ListFooter, PageTitle, SearchBox, SortTh, TabBar, Toolbar, confirmRun, useList, useOptions, useTab } from '@/components/training/shared';
import { FeedbackModal, StaffLike, StaffModal, Stars } from '@/components/training/forms2';

interface StaffRow extends StaffLike {
  code: string; batches: { id: string; code: string; name: string }[]; upcomingSessions: number; deliveredLast30: number; attendancePct: number | null; rating: number | null; reviews: number; _count: { courses: number };
}
interface FeedbackRow { id: string; rating: number; comment: string | null; createdAt: string; learner: { id: string; customer: { name: string } }; trainer: { id: string; name: string } | null; course: { id: string; name: string } | null }

const TABS = ['trainers', 'team', 'feedback'] as const;

export default function TrainersPage() {
  const [tab, setTab] = useTab(TABS, 'trainers');
  return (
    <div className="space-y-5">
      <PageTitle title="Trainers & Team" sub="Profiles, qualifications, availability, assignments, workload, performance and learner feedback." />
      <TabBar tabs={[{ key: 'trainers', label: 'Trainers' }, { key: 'team', label: 'Team' }, { key: 'feedback', label: 'Learner feedback' }]} value={tab} onChange={setTab} />
      {tab === 'feedback' ? <Feedback /> : <People kind={tab === 'team' ? 'STAFF' : 'TRAINER'} />}
    </div>
  );
}

function People({ kind }: { kind: 'TRAINER' | 'STAFF' }) {
  const router = useRouter();
  const { hasPermission } = useSession();
  const list = useList<StaffRow>(`/training/staff?kind=${kind}`, { filters: ['status', 'employment'], prefix: kind === 'STAFF' ? 't' : '' });
  const [editing, setEditing] = useState<StaffRow | 'new' | null>(null);
  const { data, state } = list;
  const canManage = hasPermission('training.staff.manage');
  return (
    <>
      <Toolbar right={canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> {kind === 'TRAINER' ? 'New trainer' : 'New team member'}</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search name, role, specialisation…" />
        <FilterSelect value={state.filters.employment} onChange={(v) => list.setFilter('employment', v)} all="All engagement types" options={Object.entries(EMPLOYMENT_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.status} onChange={(v) => list.setFilter('status', v)} all="All statuses" options={[{ value: 'ACTIVE', label: 'Active' }, { value: 'ON_LEAVE', label: 'On leave' }, { value: 'INACTIVE', label: 'Inactive' }]} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="Nobody here yet.">
        {data && (
          <Table head={kind === 'TRAINER'
            ? [<SortTh key="n" label="Trainer" k="name" state={state} onSort={list.toggleSort} />, 'Engagement', 'Specialisations', <SortTh key="e" label="Experience" k="experience" state={state} onSort={list.toggleSort} />, 'Batches', 'Workload', 'Attendance', 'Rating', 'Status']
            : [<SortTh key="n" label="Name" k="name" state={state} onSort={list.toggleSort} />, 'Role', 'Engagement', 'Contact', 'Login', 'Status', '']}>
            {data.rows.map((s) =>
              kind === 'TRAINER' ? (
                <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/training/trainers/${s.id}`)}>
                  <Td><div className="flex items-center gap-2.5"><Avatar name={s.name} /><div><div className="font-medium text-slate-800">{s.name}</div><div className="text-xs text-slate-400">{s.code} · {s.role}</div></div></div></Td>
                  <Td className="text-xs">{EMPLOYMENT_LABEL[s.employment]}</Td>
                  <Td className="max-w-[220px] text-xs">{s.specializations.join(', ') || '—'}</Td>
                  <Td className="text-xs">{s.experienceYears} yrs</Td>
                  <Td className="text-xs">{s.batches.map((b) => b.code).join(', ') || '—'}</Td>
                  <Td className="text-xs">{s.upcomingSessions} upcoming · {s.deliveredLast30} in 30 days</Td>
                  <Td><AttendancePct value={s.attendancePct} /></Td>
                  <Td><Stars value={s.rating} /></Td>
                  <Td><Chip status={s.status} /></Td>
                </tr>
              ) : (
                <tr key={s.id}>
                  <Td><div className="flex items-center gap-2.5"><Avatar name={s.name} /><div><div className="font-medium text-slate-800">{s.name}</div><div className="text-xs text-slate-400">{s.code}</div></div></div></Td>
                  <Td>{s.role}</Td>
                  <Td className="text-xs">{EMPLOYMENT_LABEL[s.employment]}</Td>
                  <Td className="text-xs">{[s.phone, s.email].filter(Boolean).join(' · ') || '—'}</Td>
                  <Td className="text-xs">{s.userId ? 'Linked' : '—'}</Td>
                  <Td><Chip status={s.status} /></Td>
                  <Td>{canManage && <button onClick={() => setEditing(s)} className="text-xs font-medium text-violet-700 hover:underline">Edit</button>}</Td>
                </tr>
              ),
            )}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <StaffModal staff={editing === 'new' ? undefined : editing} kind={kind} canLink={canManage} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
    </>
  );
}

function Feedback() {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const list = useList<FeedbackRow, { average: number | null }>('/training/feedback', { filters: ['trainerId', 'courseId', 'rating'], prefix: 'f' });
  const [adding, setAdding] = useState(false);
  const act = useAction();
  const { data, state } = list;
  return (
    <>
      <Toolbar right={hasPermission('training.learner.manage') && <Button onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Record feedback</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search comments or learner…" />
        <FilterSelect value={state.filters.trainerId} onChange={(v) => list.setFilter('trainerId', v)} all="All trainers" options={(opts?.staff ?? []).filter((s) => s.kind === 'TRAINER').map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.rating} onChange={(v) => list.setFilter('rating', v)} all="Any rating" options={[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? 's' : ''}` }))} />
        {data?.average != null && <span className="text-sm text-slate-600">Average <Stars value={data.average} /></span>}
      </Toolbar>
      <ErrorNote error={act.error} />
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No feedback yet.">
        {data && (
          <Card className="divide-y divide-slate-50">
            {data.rows.map((f) => (
              <div key={f.id} className="flex gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <Stars value={f.rating} />
                    <Link href={`/training/learners/${f.learner.id}`} className="font-medium text-violet-700 hover:underline">{f.learner.customer.name}</Link>
                    {f.course && <span>· {f.course.name}</span>}
                    {f.trainer && <span>· {f.trainer.name}</span>}
                    <span>· {fmtDate(f.createdAt)}</span>
                    <Chip status={f.rating >= 4 ? 'PASSED' : 'PENDING'} label={f.rating >= 4 ? 'Positive' : 'Constructive'} />
                  </div>
                  {f.comment && <p className="mt-1 text-sm text-slate-700">{f.comment}</p>}
                </div>
                {hasPermission('training.learner.manage') && <button className="text-slate-300 hover:text-red-600" aria-label="Delete feedback" onClick={() => void act.run(() => confirmRun('Delete this feedback?', async () => { await api(`/training/feedback/${f.id}`, { method: 'DELETE' }); await list.reload(); }))}><Trash2 className="h-4 w-4" /></button>}
              </div>
            ))}
          </Card>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {adding && <FeedbackModal onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void list.reload(); }} />}
    </>
  );
}
