'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button } from '@/components/ui';
import { ErrorNote, StateCard, Table, Td, fmtDate, useAction } from '@/components/kit';
import { MATERIAL_KIND_LABEL, PROGRESS_KIND_LABEL, PROGRESS_LABEL, ProgressStatus } from '@/lib/training-types';
import { Bar, Chip, FilterSelect, ListFooter, PageTitle, Pills, SearchBox, SortTh, TabBar, Toolbar, confirmRun, useList, useOptions, useTab } from '@/components/training/shared';
import { AssignmentModal, MaterialModal, ProgressLike, ProgressModal } from '@/components/training/forms2';

interface MaterialRow { id: string; courseId: string; module: string | null; lesson: string | null; title: string; kind: string; url: string | null; description: string | null; sortOrder: number; published: boolean; course: { id: string; name: string; code: string } }
interface AssignmentRow { id: string; courseId: string; batchId: string | null; title: string; description: string | null; kind: string; dueDate: string | null; maxScore: number | null; course: { id: string; name: string }; batch: { id: string; code: string } | null; assigned: number; notStarted: number; inProgress: number; underReview: number; completed: number; avgScore: number | null }
interface ProgressRow extends ProgressLike { learner: { id: string; code: string; customer: { name: string } }; enrollment: { id: string; number: string; progressPct: number; course: { name: string }; batch: { code: string } | null } | null; assignment: { id: string; maxScore: number | null } | null; updatedAt: string }

const TABS = ['materials', 'assignments', 'progress'] as const;

export default function LearningPage() {
  const [tab, setTab] = useTab(TABS, 'materials');
  return (
    <div className="space-y-5">
      <PageTitle title="Learning Delivery & Progress" sub="Materials by module, assignments & homework, learning goals, coaching action plans, milestones and progress." />
      <TabBar tabs={[{ key: 'materials', label: 'Materials' }, { key: 'assignments', label: 'Assignments & homework' }, { key: 'progress', label: 'Learner progress' }]} value={tab} onChange={setTab} />
      {tab === 'materials' && <Materials />}
      {tab === 'assignments' && <Assignments />}
      {tab === 'progress' && <Progress />}
    </div>
  );
}

function Materials() {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.learning.manage');
  const list = useList<MaterialRow>('/training/materials', { filters: ['courseId', 'kind'], prefix: 'm', pageSize: 50 });
  const [editing, setEditing] = useState<MaterialRow | 'new' | null>(null);
  const act = useAction();
  const { data, state } = list;
  return (
    <>
      <Toolbar right={canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add material</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search title, module, lesson…" />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.kind} onChange={(v) => list.setFilter('kind', v)} all="All types" options={Object.entries(MATERIAL_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
      </Toolbar>
      <ErrorNote error={act.error} />
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No learning materials yet.">
        {data && (
          <Table head={[<SortTh key="t" label="Material" k="title" state={state} onSort={list.toggleSort} />, 'Course', <SortTh key="m" label="Module / lesson" k="module" state={state} onSort={list.toggleSort} />, 'Type', 'Visible', '']}>
            {data.rows.map((m) => (
              <tr key={m.id}>
                <Td><div className="font-medium text-slate-800">{m.title}</div>{m.description && <div className="text-xs text-slate-400">{m.description}</div>}</Td>
                <Td className="text-xs">{m.course.name}</Td>
                <Td className="text-xs">{m.module ?? '—'}{m.lesson ? ` · ${m.lesson}` : ''}</Td>
                <Td><Chip status="DRAFT" label={MATERIAL_KIND_LABEL[m.kind] ?? m.kind} /></Td>
                <Td className="text-xs">{m.published ? 'Yes' : 'Hidden'}</Td>
                <Td className="whitespace-nowrap text-xs">
                  {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-violet-700 hover:underline"><ExternalLink className="h-3.5 w-3.5" /> Open</a>}
                  {canManage && <button onClick={() => setEditing(m)} className="ml-3 font-medium text-slate-600 hover:underline">Edit</button>}
                  {canManage && <button aria-label="Delete material" onClick={() => void act.run(() => confirmRun(`Delete “${m.title}”?`, async () => { await api(`/training/materials/${m.id}`, { method: 'DELETE' }); await list.reload(); }))} className="ml-3 text-slate-300 hover:text-red-600"><Trash2 className="inline h-4 w-4" /></button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <MaterialModal material={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
    </>
  );
}

function Assignments() {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.learning.manage');
  const list = useList<AssignmentRow>('/training/assignments', { filters: ['courseId', 'batchId'], prefix: 'a' });
  const [editing, setEditing] = useState<AssignmentRow | 'new' | null>(null);
  const act = useAction();
  const { data, state } = list;
  return (
    <>
      <Toolbar right={canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> New assignment</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search assignments…" />
        <FilterSelect value={state.filters.courseId} onChange={(v) => list.setFilter('courseId', v)} all="All courses" options={(opts?.courses ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect value={state.filters.batchId} onChange={(v) => list.setFilter('batchId', v)} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: b.code }))} />
      </Toolbar>
      <ErrorNote error={act.error} />
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="No assignments yet.">
        {data && (
          <Table head={[<SortTh key="t" label="Assignment" k="title" state={state} onSort={list.toggleSort} />, 'Course / batch', <SortTh key="d" label="Due" k="dueDate" state={state} onSort={list.toggleSort} />, 'Submissions', 'Avg score', '']}>
            {data.rows.map((a) => (
              <tr key={a.id}>
                <Td><div className="font-medium text-slate-800">{a.title}</div><div className="text-xs text-slate-400">{a.kind.charAt(0) + a.kind.slice(1).toLowerCase()}{a.maxScore ? ` · out of ${a.maxScore}` : ''}</div></Td>
                <Td className="text-xs">{a.course.name}{a.batch ? ` · ${a.batch.code}` : ''}</Td>
                <Td className="text-xs">{a.dueDate ? fmtDate(a.dueDate) : '—'}</Td>
                <Td className="text-xs">
                  <Link href={`/training/learning?tab=progress&passignmentId=${a.id}`} className="text-violet-700 hover:underline">{a.completed}/{a.assigned} completed</Link>
                  <div className="text-slate-400">{a.underReview} under review · {a.inProgress} in progress · {a.notStarted} not started</div>
                </Td>
                <Td>{a.avgScore ?? '—'}</Td>
                <Td className="whitespace-nowrap text-xs">
                  {canManage && <button onClick={() => setEditing(a)} className="font-medium text-violet-700 hover:underline">Edit</button>}
                  {canManage && <button aria-label="Delete assignment" onClick={() => void act.run(() => confirmRun(`Delete “${a.title}” and its submissions?`, async () => { await api(`/training/assignments/${a.id}`, { method: 'DELETE' }); await list.reload(); }))} className="ml-3 text-slate-300 hover:text-red-600"><Trash2 className="inline h-4 w-4" /></button>}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <AssignmentModal assignment={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
    </>
  );
}

function Progress() {
  const opts = useOptions();
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.learning.manage');
  const list = useList<ProgressRow, { counts: Record<string, number> }>('/training/progress', { filters: ['status', 'kind', 'batchId', 'assignmentId'], prefix: 'p' });
  const [editing, setEditing] = useState<ProgressRow | 'new' | null>(null);
  const { data, state } = list;
  const counts = data?.counts ?? {};
  return (
    <>
      <Pills value={state.filters.status} onChange={(v) => list.setFilter('status', v)} options={[{ value: '', label: 'All' }, ...Object.entries(PROGRESS_LABEL).map(([value, label]) => ({ value, label, count: counts[value] }))]} />
      <Toolbar right={canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Goal / milestone / action plan</Button>}>
        <SearchBox value={list.draft} onChange={list.setDraft} placeholder="Search learner or item…" />
        <FilterSelect value={state.filters.kind} onChange={(v) => list.setFilter('kind', v)} all="All item types" options={Object.entries(PROGRESS_KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        <FilterSelect value={state.filters.batchId} onChange={(v) => list.setFilter('batchId', v)} all="All batches" options={(opts?.batches ?? []).map((b) => ({ value: b.id, label: b.code }))} />
        {state.filters.assignmentId && <button onClick={() => list.setFilter('assignmentId', '')} className="text-xs font-medium text-violet-700 hover:underline">Showing one assignment · clear</button>}
      </Toolbar>
      <StateCard loading={list.loading && !data} error={list.error} forbidden={list.forbidden} empty={!!data && !data.rows.length} emptyText="Nothing to track yet.">
        {data && (
          <Table head={['Learner', <SortTh key="t" label="Item" k="title" state={state} onSort={list.toggleSort} />, 'Status', <SortTh key="p" label="Progress" k="progress" state={state} onSort={list.toggleSort} />, 'Score', <SortTh key="d" label="Due" k="dueDate" state={state} onSort={list.toggleSort} />, 'Course progress']}>
            {data.rows.map((p) => (
              <tr key={p.id} className={canManage ? 'cursor-pointer hover:bg-slate-50' : ''} onClick={() => canManage && setEditing(p)}>
                <Td><Link onClick={(e) => e.stopPropagation()} href={`/training/learners/${p.learner.id}?tab=progress`} className="font-medium text-violet-700 hover:underline">{p.learner.customer.name}</Link><div className="text-xs text-slate-400">{p.enrollment ? `${p.enrollment.course.name}${p.enrollment.batch ? ` · ${p.enrollment.batch.code}` : ''}` : p.learner.code}</div></Td>
                <Td><div className="text-slate-800">{p.title}</div><div className="text-xs text-slate-400">{PROGRESS_KIND_LABEL[p.kind] ?? p.kind}{p.observation ? ` · ${p.observation}` : ''}</div></Td>
                <Td><Chip status={p.status as ProgressStatus} /></Td>
                <Td><div className="flex items-center gap-2"><Bar value={p.progressPct} /><span className="text-xs">{p.progressPct}%</span></div></Td>
                <Td className="text-xs">{p.score != null ? `${p.score}${p.assignment?.maxScore ? ` / ${p.assignment.maxScore}` : ''}` : '—'}</Td>
                <Td className="text-xs">{p.dueDate ? fmtDate(p.dueDate) : '—'}</Td>
                <Td className="text-xs">{p.enrollment ? `${p.enrollment.progressPct}%` : '—'}</Td>
              </tr>
            ))}
          </Table>
        )}
      </StateCard>
      <ListFooter data={data} onPage={list.setPage} />
      {editing && <ProgressModal item={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.reload(); }} />}
    </>
  );
}
