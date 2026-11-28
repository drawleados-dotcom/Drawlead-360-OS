'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, CheckCircle2, ClipboardCheck, Plus, Wrench, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useProjectOptions } from '@/lib/lookups';
import { ErrorNote, StateCard, StatusBadge, useAction, useLiveData } from '@/components/kit';
import { Button, Card, Input, Label, Modal, Select, Textarea } from '@/components/ui';
import { Kpi } from '@/components/overview-kit';
import { SkeletonPage, TeamHeader, shortDate } from '@/components/ops-teams';
import { QcData, QcInspection, QcStatus } from '@/lib/ops-teams-types';
import { cn } from '@/lib/cn';

const FILTERS: { key: QcStatus | 'ALL'; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'FAILED', label: 'Failed' },
  { key: 'PASSED', label: 'Passed' },
];

export default function QcPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('operations.project.manage');
  const { data, loading, error, forbidden, updatedAt, reload } = useLiveData<QcData>('/operations/qc');
  const [filter, setFilter] = useState<QcStatus | 'ALL'>('ALL');
  const [creating, setCreating] = useState(false);
  const [recording, setRecording] = useState<{ row: QcInspection; status: 'PASSED' | 'FAILED' } | null>(null);

  const rows = useMemo(
    () => (data?.inspections ?? []).filter((r) => filter === 'ALL' || r.status === filter),
    [data, filter],
  );

  if (loading) return <SkeletonPage />;
  if (!data) return <StateCard error={error} forbidden={forbidden} />;
  const { summary } = data;

  return (
    <div className="space-y-6">
      <TeamHeader
        team="Quality control team"
        description="Stage inspections on every site. A failed check raises a high-priority rework task; passing the re-check closes it."
        updatedAt={updatedAt}
      >
        {canManage && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> Schedule inspection
          </Button>
        )}
      </TeamHeader>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CalendarClock} label="Scheduled" value={String(summary.scheduled)} tint="bg-brand-50 text-brand-600" foot="Inspections coming up" />
        <Kpi icon={ClipboardCheck} label="Pass rate" value={summary.passRate != null ? `${summary.passRate}%` : '—'} tint="bg-emerald-50 text-emerald-600"
          foot={`${summary.passed} passed · ${summary.failed} failed`}>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${summary.passRate ?? 0}%` }} />
          </div>
        </Kpi>
        <Kpi icon={XCircle} label="Failed checks" value={String(summary.failed)} tint={summary.failed ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'} foot="Need rework and a re-check" />
        <Kpi icon={Wrench} label="Open rework" value={String(summary.openRework)} tint={summary.openRework ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500'} foot="Rework tasks not finished" />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 px-4 py-2.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                filter === f.key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
        {rows.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-slate-500">No inspections here.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => {
              const overdue = r.status === 'SCHEDULED' && r.scheduledFor && new Date(r.scheduledFor) < new Date(new Date().toDateString());
              return (
                <li key={r.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,16rem)_auto] md:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                        r.status === 'PASSED' ? 'bg-emerald-50 text-emerald-600' : r.status === 'FAILED' ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      {r.status === 'PASSED' ? <CheckCircle2 className="h-4 w-4" /> : r.status === 'FAILED' ? <XCircle className="h-4 w-4" /> : <CalendarClock className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium text-slate-900">{r.title}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {r.project.code} · {r.project.name}
                        {r.area ? ` · ${r.area}` : ''}
                        {r.milestone ? ` · ${r.milestone.name}` : ''}
                      </p>
                      {r.remarks && <p className="mt-1 line-clamp-2 text-xs text-slate-600">“{r.remarks}”</p>}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.status === 'SCHEDULED' ? (
                      <span className={cn(overdue && 'font-medium text-red-600')}>
                        {overdue ? 'Overdue · ' : ''}Scheduled {shortDate(r.scheduledFor)}
                      </span>
                    ) : (
                      <span>Inspected {shortDate(r.inspectedAt)}</span>
                    )}
                    {r.reworkTask && (
                      <Link href="/operations/tasks" className="mt-1 flex items-center gap-1.5 text-slate-600 hover:text-brand-600">
                        <Wrench className="h-3.5 w-3.5" />
                        <span className="truncate">Rework</span>
                        <StatusBadge status={r.reworkTask.status} />
                      </Link>
                    )}
                  </div>
                  {canManage && r.status !== 'PASSED' && (
                    <div className="flex justify-end gap-2">
                      <Button size="sm" variant="secondary" onClick={() => setRecording({ row: r, status: 'FAILED' })}>
                        <XCircle className="h-4 w-4 text-red-500" /> Fail
                      </Button>
                      <Button size="sm" onClick={() => setRecording({ row: r, status: 'PASSED' })}>
                        <CheckCircle2 className="h-4 w-4" /> {r.status === 'FAILED' ? 'Re-check passed' : 'Pass'}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {creating && <ScheduleModal onClose={() => setCreating(false)} onSaved={async () => { setCreating(false); await reload(); }} />}
      {recording && (
        <ResultModal
          row={recording.row}
          status={recording.status}
          onClose={() => setRecording(null)}
          onSaved={async () => { setRecording(null); await reload(); }}
        />
      )}
    </div>
  );
}

function ScheduleModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const projects = useProjectOptions();
  const [form, setForm] = useState({ projectId: '', title: '', area: '', scheduledFor: '' });
  const { busy, error, run } = useAction();
  async function save() {
    const body = { projectId: form.projectId, title: form.title, area: form.area || undefined, scheduledFor: form.scheduledFor || undefined };
    if (await run(() => api('/operations/qc', { method: 'POST', body }))) onSaved();
  }
  return (
    <Modal
      open
      onClose={onClose}
      title="Schedule inspection"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} disabled={busy || !form.projectId || !form.title.trim()}>Schedule</Button>
        </div>
      }
    >
      <div className="space-y-3">
        <ErrorNote error={error} />
        <div>
          <Label>Site / project</Label>
          <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
            <option value="">Choose…</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
        </div>
        <div>
          <Label>Check</Label>
          <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Slab level & finish check" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Area</Label>
            <Input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} placeholder="Block A, 2nd floor" />
          </div>
          <div>
            <Label>Date</Label>
            <Input type="date" value={form.scheduledFor} onChange={(e) => setForm({ ...form, scheduledFor: e.target.value })} />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function ResultModal({ row, status, onClose, onSaved }: { row: QcInspection; status: 'PASSED' | 'FAILED'; onClose: () => void; onSaved: () => void }) {
  const [remarks, setRemarks] = useState('');
  const { busy, error, run } = useAction();
  const failed = status === 'FAILED';
  async function save() {
    if (await run(() => api(`/operations/qc/${row.id}/result`, { method: 'PATCH', body: { status, remarks: remarks || undefined } }))) onSaved();
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={failed ? 'Record a failed check' : 'Record a pass'}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={failed ? 'danger' : 'primary'} onClick={() => void save()} disabled={busy || (failed && !remarks.trim())}>
            {failed ? 'Fail & raise rework' : 'Mark passed'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <ErrorNote error={error} />
        <p className="text-sm text-slate-600">
          <span className="font-medium text-slate-900">{row.title}</span> · {row.project.code}
          {row.area ? ` · ${row.area}` : ''}
        </p>
        <div>
          <Label>{failed ? 'What failed? (goes on the rework task)' : 'Remarks (optional)'}</Label>
          <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </div>
        {failed ? (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">A high-priority rework task due in 3 days will be added to the project.</p>
        ) : row.reworkTask && row.reworkTask.status !== 'DONE' ? (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">The open rework task will be marked done.</p>
        ) : null}
      </div>
    </Modal>
  );
}
