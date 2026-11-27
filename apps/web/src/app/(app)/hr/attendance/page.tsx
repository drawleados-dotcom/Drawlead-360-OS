'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Save } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { isConstruction } from '@/lib/products';
import { AttendanceStatus, RosterRow } from '@/lib/dept-types';
import { useProjectOptions } from '@/lib/lookups';
import { Button, Card, Input, Select } from '@/components/ui';
import { ErrorNote, StateCard, Table, Td, localDay, useAction, useApiData } from '@/components/kit';
import { cn } from '@/lib/cn';

const STATUSES: { key: AttendanceStatus; short: string; on: string }[] = [
  { key: 'PRESENT', short: 'P', on: 'bg-emerald-600 text-white border-emerald-600' },
  { key: 'HALF_DAY', short: '½', on: 'bg-amber-500 text-white border-amber-500' },
  { key: 'ABSENT', short: 'A', on: 'bg-red-600 text-white border-red-600' },
  { key: 'LEAVE', short: 'L', on: 'bg-slate-500 text-white border-slate-500' },
];

interface Mark { status: AttendanceStatus | null; overtimeHours: string; dirty: boolean }

function shift(day: string, delta: number) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + delta);
  return localDay(d);
}

export default function AttendancePage() {
  const { activeBusiness, hasPermission } = useSession();
  const construction = isConstruction(activeBusiness?.industryKey);
  const canMark = hasPermission('hr.attendance.manage');
  const projects = useProjectOptions();
  const [date, setDate] = useState(localDay());
  const [projectId, setProjectId] = useState('');
  const { data, loading, error, forbidden, reload } = useApiData<RosterRow[]>(
    `/hr/attendance?date=${date}${projectId ? `&projectId=${projectId}` : ''}`,
  );
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const { busy, error: saveError, run } = useAction();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const next: Record<string, Mark> = {};
    for (const r of data ?? []) {
      next[r.id] = { status: r.record?.status ?? null, overtimeHours: r.record?.overtimeHours ? String(r.record.overtimeHours) : '', dirty: false };
    }
    setMarks(next);
    setSaved(false);
  }, [data]);

  const dirty = useMemo(() => Object.values(marks).filter((m) => m.dirty && m.status).length, [marks]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, LEAVE: 0, none: 0 };
    Object.values(marks).forEach((m) => (c[m.status ?? 'none'] += 1));
    return c;
  }, [marks]);

  function setMark(id: string, patch: Partial<Mark>) {
    setSaved(false);
    setMarks((m) => ({ ...m, [id]: { ...m[id], ...patch, dirty: true } }));
  }
  function markAllPresent() {
    setSaved(false);
    setMarks((m) => Object.fromEntries(Object.entries(m).map(([id, v]) => [id, v.status ? v : { ...v, status: 'PRESENT', dirty: true }])));
  }
  async function save() {
    const records = Object.entries(marks)
      .filter(([, m]) => m.dirty && m.status)
      .map(([employeeId, m]) => ({ employeeId, status: m.status, overtimeHours: m.overtimeHours ? Number(m.overtimeHours) : 0 }));
    if (await run(() => api('/hr/attendance', { method: 'PUT', body: { date, records } }))) {
      setSaved(true);
      void reload();
    }
  }
  const future = date > localDay();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" className="h-9" onClick={() => setDate(shift(date, -1))}><ChevronLeft className="h-4 w-4" /></Button>
        <Input type="date" className="h-9 w-40" value={date} max={localDay()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <Button variant="secondary" size="sm" className="h-9" disabled={date >= localDay()} onClick={() => setDate(shift(date, 1))}><ChevronRight className="h-4 w-4" /></Button>
        <Select className="h-9 w-64" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">{construction ? 'All sites' : 'Everyone'}</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
        <div className="flex-1" />
        {canMark && !future && (
          <>
            <Button variant="secondary" onClick={markAllPresent}>Mark rest present</Button>
            <Button onClick={save} disabled={busy || dirty === 0}><Save className="h-4 w-4" /> {busy ? 'Saving…' : `Save${dirty ? ` (${dirty})` : ''}`}</Button>
          </>
        )}
      </div>

      <Card className="flex flex-wrap gap-x-6 gap-y-1 px-5 py-3 text-sm">
        <span className="text-emerald-700">Present <b>{counts.PRESENT}</b></span>
        <span className="text-amber-700">Half-day <b>{counts.HALF_DAY}</b></span>
        <span className="text-red-700">Absent <b>{counts.ABSENT}</b></span>
        <span className="text-slate-600">Leave <b>{counts.LEAVE}</b></span>
        <span className="text-slate-400">Not marked <b>{counts.none}</b></span>
        {saved && <span className="ml-auto font-medium text-emerald-700">Saved ✓</span>}
      </Card>
      <ErrorNote error={saveError} />

      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No active people for this filter.">
        <Table head={['Name', construction ? 'Site' : 'Project', 'Status', 'Overtime (hrs)']}>
          {data?.map((r) => {
            const m = marks[r.id];
            return (
              <tr key={r.id}>
                <Td><div className="font-medium text-slate-800">{r.name}</div><div className="text-xs text-slate-400">{r.designation ?? ''}</div></Td>
                <Td className="text-xs">{r.project ? `${r.project.code} · ${r.project.name}` : '—'}</Td>
                <Td>
                  <div className="flex gap-1">
                    {STATUSES.map((s) => (
                      <button
                        key={s.key}
                        disabled={!canMark || future}
                        title={s.key.replace('_', ' ').toLowerCase()}
                        onClick={() => setMark(r.id, { status: s.key })}
                        className={cn('h-8 w-8 rounded-md border text-sm font-semibold transition-colors',
                          m?.status === s.key ? s.on : 'border-slate-200 bg-white text-slate-400 hover:border-slate-400')}
                      >
                        {s.short}
                      </button>
                    ))}
                  </div>
                </Td>
                <Td>
                  <Input type="number" min={0} max={24} step="0.5" className="h-8 w-20" disabled={!canMark || future || m?.status !== 'PRESENT'}
                    value={m?.overtimeHours ?? ''} onChange={(e) => setMark(r.id, { overtimeHours: e.target.value })} />
                </Td>
              </tr>
            );
          })}
        </Table>
      </StateCard>
    </div>
  );
}
