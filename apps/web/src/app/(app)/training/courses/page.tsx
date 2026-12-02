'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Button } from '@/components/ui';
import { StateCard, Table, Td, fmtDate, useMoney } from '@/components/kit';
import { BATCH_LABEL, COURSE_LABEL, MODE_LABEL, Mode } from '@/lib/training-types';
import { AttendancePct, Chip, FilterSelect, ListFooter, PageTitle, Pills, SearchBox, SortTh, TabBar, Toolbar, useList, useOptions, useTab } from '@/components/training/shared';
import { BatchLike, BatchModal, CourseModal } from '@/components/training/forms';

interface CourseRow {
  id: string; code: string; name: string; category: string | null; deliveryMode: Mode; format: string; level: string | null; durationWeeks: number; totalHours: number; fee: number;
  status: string; leadTrainer: { id: string; name: string } | null; modules: number; learners: number; activeLearners: number; completedLearners: number; collected: number;
  _count: { batches: number; materials: number; assessments: number };
}
interface BatchRow extends BatchLike {
  code: string; course: { id: string; name: string; code: string; sessionsPlanned: number }; trainer: { id: string; name: string } | null;
  seatsUsed: number; learners: number; sessionsDone: number; sessionsUpcoming: number; attendancePct: number | null;
}

const TABS = ['courses', 'batches'] as const;

export default function CoursesPage() {
  const [tab, setTab] = useTab(TABS, 'courses');
  return (
    <div className="space-y-5">
      <PageTitle title="Courses & Programs" sub="Curriculum, pricing, delivery, packages, trainers and batches." />
      <TabBar tabs={[{ key: 'courses', label: 'Courses & programs' }, { key: 'batches', label: 'Batches' }]} value={tab} onChange={setTab} />
      {tab === 'courses' ? <Courses /> : <Batches />}
    </div>
  );
}

function Courses() {
  const router = useRouter();
  const money = useMoney();
  const { hasPermission } = useSession();
  const opts = useOptions();
  const list = useList<CourseRow, { counts: Record<string, number> }>('/training/courses', { filters: ['status', 'category', 'mode', 'format'] });
  const [creating, setCreating] = useState(false);
  const { data, state } = list;
  const counts = data?.counts ?? {};
  return (
    <>
      <Pills value={state.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: '', label: 'All', count: Object.values(counts).reduce((n, c) => n + c, 0) }, ...Object.entries(COURSE_LABEL).map(([value, label]) => ({ value, label, count: counts[value] ?? 0 }))]} />
      <Toolbar right={hasPermission('training.course.manage') && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New course</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search course, code, category…" />
        <FilterSelect value={state.filters.category} onChange={(v) => list.setFilter('category', v)} all="All categories" options={(opts?.categories ?? []).map((c) => ({ value: c, label: c }))} />
        <FilterSelect value={state.filters.mode} onChange={(v) => list.setFilter('mode', v)} all="Online, offline & hybrid" options={Object.entries(MODE_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.format} onChange={(v) => list.setFilter('format', v)} all="Group & individual" options={[{ value: 'GROUP', label: 'Group programs' }, { value: 'INDIVIDUAL', label: 'Individual coaching' }]} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No courses match these filters.">
        {data && (
          <Table head={[<SortTh key="n" label="Course / program" k="name" state={state} onSort={list.toggleSort} />, 'Delivery', 'Duration', <SortTh key="f" label="Fee" k="fee" state={state} onSort={list.toggleSort} />, 'Learners', 'Batches', 'Lead trainer', <SortTh key="s" label="Status" k="status" state={state} onSort={list.toggleSort} />]}>
            {data.rows.map((c) => (
              <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/training/courses/${c.id}`)}>
                <Td><div className="font-medium text-slate-800">{c.name}</div><div className="text-xs text-slate-400">{c.code}{c.category ? ` · ${c.category}` : ''}{c.level ? ` · ${c.level}` : ''}{c.format === 'INDIVIDUAL' ? ' · 1:1' : ''}</div></Td>
                <Td><Chip status={c.deliveryMode} /></Td>
                <Td className="text-xs">{c.durationWeeks} wk · {c.totalHours} h · {c.modules} modules</Td>
                <Td>{money(c.fee)}</Td>
                <Td className="text-xs">{c.activeLearners} active · {c.completedLearners} done</Td>
                <Td>{c._count.batches}</Td>
                <Td className="text-xs">{c.leadTrainer?.name ?? '—'}</Td>
                <Td><Chip status={c.status} /></Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {creating && <CourseModal onClose={() => setCreating(false)} onSaved={(id) => router.push(`/training/courses/${id}`)} />}
    </>
  );
}

function Batches() {
  const { hasPermission } = useSession();
  const opts = useOptions();
  const list = useList<BatchRow>('/training/batches', { filters: ['courseId', 'status', 'trainerId'], prefix: 'b' });
  const [editing, setEditing] = useState<BatchRow | 'new' | null>(null);
  const { data, state } = list;
  return (
    <>
      <Toolbar right={hasPermission('training.course.manage') && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New batch</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search batch or course…" />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.status} onChange={(v) => list.setFilter('status', v)} all="All statuses" options={Object.entries(BATCH_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.trainerId} onChange={(v) => list.setFilter('trainerId', v)} all="All trainers" options={(opts?.staff ?? []).filter((s) => s.kind === 'TRAINER').map((s) => ({ value: s.id, label: s.name }))} />
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No batches yet.">
        {data && (
          <Table head={[<SortTh key="c" label="Batch" k="code" state={state} onSort={list.toggleSort} />, 'Course', 'Trainer', <SortTh key="d" label="Dates" k="startDate" state={state} onSort={list.toggleSort} />, 'Seats', 'Sessions', 'Attendance', 'Status', '']}>
            {data.rows.map((b) => (
              <tr key={b.id}>
                <Td><div className="font-medium text-slate-800">{b.code}</div><div className="text-xs text-slate-400">{b.name}</div></Td>
                <Td><Link href={`/training/courses/${b.course.id}`} className="text-violet-700 hover:underline">{b.course.name}</Link><div className="text-xs text-slate-400">{b.schedule ?? ''}</div></Td>
                <Td className="text-xs">{b.trainer?.name ?? '—'}</Td>
                <Td className="text-xs">{fmtDate(b.startDate)} – {fmtDate(b.endDate)}</Td>
                <Td className="text-xs">{b.seatsUsed} / {b.capacity}</Td>
                <Td className="text-xs">{b.sessionsDone} done · {b.sessionsUpcoming} upcoming</Td>
                <Td><AttendancePct value={b.attendancePct} /></Td>
                <Td><Chip status={b.status} /></Td>
                <Td className="whitespace-nowrap text-xs">
                  <Link href={`/training/schedule?tab=list&sbatchId=${b.id}`} className="font-medium text-slate-600 hover:underline">Sessions</Link>
                  {hasPermission('training.course.manage') && <button onClick={() => setEditing(b)} className="ml-3 font-medium text-violet-700 hover:underline">Edit</button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <BatchModal batch={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
    </>
  );
}
