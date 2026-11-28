'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Pencil, Plus, SkipForward } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { ACTIVITY_LABEL, ACTIVITY_TINT, ACTIVITY_TYPES, ActivityRow, ActivityType, fmtDay, relDay, weekday } from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Select } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';
import { PageTitle, Pills, SeverityBadge, useFarmOptions } from '@/components/agri/shared';
import { ActivityModal, CompleteActivityModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

type View = 'upcoming' | 'overdue' | 'DONE' | 'ALL';

export default function ActivitiesPage() {
  const { hasPermission, user } = useSession();
  const farms = useFarmOptions();
  const [view, setView] = useState<View>('upcoming');
  const [type, setType] = useState<'' | ActivityType>('');
  const [farmId, setFarmId] = useState('');
  const [mine, setMine] = useState(false);
  const [editing, setEditing] = useState<ActivityRow | 'new' | null>(null);
  const [completing, setCompleting] = useState<ActivityRow | null>(null);
  const params = new URLSearchParams({
    ...(view === 'upcoming' || view === 'overdue' ? { when: view } : view === 'DONE' ? { status: 'DONE' } : {}),
    ...(type ? { type } : {}),
    ...(farmId ? { farmId } : {}),
    ...(mine ? { mine: 'true' } : {}),
  });
  const { data, loading, error, forbidden, reload } = useApiData<ActivityRow[]>(`/farm/activities?${params}`);
  const counts = useApiData<ActivityRow[]>(`/farm/activities?when=overdue${mine ? '&mine=true' : ''}`).data?.length;
  const canManage = hasPermission('agri.activity.manage');
  const canComplete = hasPermission('agri.activity.complete');

  const groups = useMemo(() => {
    const m = new Map<string, ActivityRow[]>();
    for (const a of data ?? []) {
      const k = a.scheduledDate.slice(0, 10);
      m.set(k, [...(m.get(k) ?? []), a]);
    }
    return [...m.entries()];
  }, [data]);

  async function skip(a: ActivityRow) {
    if (!confirm(`Skip "${a.title}"?`)) return;
    await api(`/farm/activities/${a.id}/status`, { method: 'POST', body: { status: 'SKIPPED' } }).catch((e) => alert(e.message));
    void reload();
  }
  const done = () => { setEditing(null); setCompleting(null); void reload(); };

  return (
    <div className="space-y-5">
      <PageTitle title="Field activities" sub="Sowing, irrigation, fertiliser, sprays, weeding and harvest: who does what, when">
        {canManage && <Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Plan job</Button>}
      </PageTitle>

      <div className="flex flex-wrap items-center gap-3">
        <Pills
          value={view}
          onChange={setView}
          options={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'overdue', label: 'Overdue', count: counts },
            { value: 'DONE', label: 'Done' },
            { value: 'ALL', label: 'All' },
          ]}
        />
        <Select value={type} onChange={(e) => setType(e.target.value as ActivityType | '')} className="w-full sm:w-44">
          <option value="">All job types</option>
          {ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{ACTIVITY_LABEL[t]}</option>)}
        </Select>
        <Select value={farmId} onChange={(e) => setFarmId(e.target.value)} className="w-full sm:w-48">
          <option value="">All farms</option>
          {farms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </Select>
        {hasPermission('agri.data.all') && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="h-4 w-4 rounded border-slate-300" /> My jobs only
          </label>
        )}
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!data?.length} emptyText={view === 'overdue' ? 'Nothing overdue. 🎉' : 'No field jobs here.'}>
        <div className="space-y-4">
          {groups.map(([date, items]) => (
            <div key={date}>
              <div className="mb-2 flex items-baseline gap-2 px-1">
                <span className="text-sm font-semibold text-slate-800">{weekday(date)} {fmtDay(date)}</span>
                <span className="text-xs text-slate-400">{relDay(date)}</span>
              </div>
              <Card className="divide-y divide-slate-100">
                {items.map((a) => (
                  <div key={a.id} className={cn('flex flex-wrap items-start gap-3 px-4 py-3', a.status === 'SKIPPED' && 'opacity-50')}>
                    <span className={cn('mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold', ACTIVITY_TINT[a.type])}>{ACTIVITY_LABEL[a.type]}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-800">{a.title}</span>
                        {a.overdue && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">Overdue</span>}
                        {a.status === 'DONE' && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">Done{a.doneBy ? ` · ${a.doneBy}` : ''}</span>}
                        {a.status === 'SKIPPED' && <span className="text-[11px] text-slate-400">Skipped</span>}
                      </div>
                      <div className="text-xs text-slate-500">
                        <Link href={`/farm/fields/${a.field.id}`} className="hover:underline">{a.field.farm.name} / {a.field.name}</Link>
                        {a.season && <> · <Link href={`/farm/crops/${a.season.id}`} className="hover:underline">{a.season.crop}</Link></>}
                        {' · '}{a.assignee ? (a.assignee.id === user?.id ? 'You' : a.assignee.name) : 'Unassigned'}
                        {a.workers ? ` · ${a.workers} workers` : ''}
                      </div>
                      {a.inputs.length > 0 && <div className="mt-0.5 text-xs text-slate-500">Inputs: {a.inputs.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(', ')}</div>}
                      {a.notes && <div className="mt-0.5 text-xs italic text-slate-500">{a.notes}</div>}
                      {a.observation && <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-600"><SeverityBadge severity={a.severity} /> {a.observation}</div>}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {a.status !== 'PLANNED' && a.cost > 0 && <span className="mr-2 text-xs tabular-nums text-slate-500">{inrShort(a.cost)}</span>}
                      {a.status === 'PLANNED' && canComplete && (canManage || a.assignee?.id === user?.id) && (
                        <Button size="sm" variant="secondary" onClick={() => setCompleting(a)}><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Done</Button>
                      )}
                      {a.status === 'PLANNED' && canManage && (
                        <>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(a)} title="Edit"><Pencil className="h-4 w-4" /></Button>
                          <Button size="sm" variant="ghost" onClick={() => skip(a)} title="Skip"><SkipForward className="h-4 w-4" /></Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </Card>
            </div>
          ))}
        </div>
      </StateCard>

      {editing && <ActivityModal activity={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={done} />}
      {completing && <CompleteActivityModal activity={completing} onClose={() => setCompleting(null)} onSaved={done} />}
    </div>
  );
}
