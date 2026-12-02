'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction } from '@/components/kit';
import { iconFor } from '@/components/icons';
import { BUILTIN_OPS, BUILTIN_ORDER, BuiltinOp, OperationConfig, SHORTCUT_OPS, TrainingSettings, opMeta } from '@/lib/training-types';
import { PageTitle, notifySettingsChanged, useTrainingSettings } from '@/components/training/shared';

const newId = () => `op-${Math.random().toString(36).slice(2, 10)}`;

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', on ? 'bg-violet-600' : 'bg-slate-300')}>
      <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', on ? 'translate-x-5' : 'translate-x-0.5')} />
    </button>
  );
}

export default function TrainingSettingsPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('training.settings.manage');
  const { data, loading, error, forbidden, setData } = useTrainingSettings();
  const [ops, setOps] = useState<OperationConfig[]>([]);
  const [general, setGeneral] = useState({ taxRate: '18', minAttendance: '75', certificatePrefix: 'CERT', sessionMinutes: '90', rooms: '', categories: '', paymentInstructions: '' });
  const [adding, setAdding] = useState<'builtin' | 'shortcut' | 'link'>('builtin');
  const [add, setAdd] = useState({ key: '', label: '', url: '' });
  const [saved, setSaved] = useState<string | null>(null);
  const opsAction = useAction();
  const featAction = useAction();
  const genAction = useAction();

  useEffect(() => {
    if (!data) return;
    setOps(data.operations);
    setGeneral({
      taxRate: String(data.taxRate), minAttendance: String(data.minAttendance), certificatePrefix: data.certificatePrefix, sessionMinutes: String(data.sessionMinutes),
      rooms: data.rooms.join('\n'), categories: data.categories.join('\n'), paymentInstructions: data.paymentInstructions,
    });
  }, [data]);

  const dirty = useMemo(() => !!data && JSON.stringify(ops) !== JSON.stringify(data.operations), [ops, data]);
  const missingBuiltins = BUILTIN_ORDER.filter((k) => !ops.some((o) => o.type === 'builtin' && o.key === k));

  const put = async (body: Partial<TrainingSettings>, msg: string) => {
    const next = await api<TrainingSettings>('/training/settings', { method: 'PUT', body });
    setData(next);
    notifySettingsChanged();
    setSaved(msg);
    setTimeout(() => setSaved(null), 2500);
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= ops.length) return;
    const next = [...ops];
    [next[i], next[j]] = [next[j], next[i]];
    setOps(next);
  };
  const patch = (i: number, p: Partial<OperationConfig>) => setOps(ops.map((o, j) => (j === i ? { ...o, ...p } : o)));

  const addOp = () => {
    if (adding === 'builtin') {
      const key = (add.key || missingBuiltins[0]) as BuiltinOp;
      if (!key) return;
      setOps([...ops, { id: key, type: 'builtin', key, label: add.label.trim() || BUILTIN_OPS[key].label, enabled: true }]);
    } else if (adding === 'shortcut') {
      const key = add.key || Object.keys(SHORTCUT_OPS)[0];
      setOps([...ops, { id: newId(), type: 'shortcut', key, label: add.label.trim() || SHORTCUT_OPS[key].label, enabled: true }]);
    } else {
      if (!add.label.trim() || !/^https?:\/\/\S+$/i.test(add.url.trim())) {
        opsAction.setError('A link needs a name and an address starting with http:// or https://');
        return;
      }
      setOps([...ops, { id: newId(), type: 'link', key: 'link', label: add.label.trim(), url: add.url.trim(), enabled: true }]);
    }
    setAdd({ key: '', label: '', url: '' });
    opsAction.setError(null);
  };

  return (
    <div className="space-y-6">
      <PageTitle title="Training settings" sub={data ? `Settings for ${data.subcategoryName}. Other subcategories keep their own menu and settings.` : undefined} />
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <>
            {saved && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{saved}</p>}

            {/* Operations menu */}
            <div>
              <SectionTitle
                action={
                  canManage && (
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" disabled={opsAction.busy} onClick={() => { if (window.confirm(`Put the nine default operations back for ${data.subcategoryName}?`)) void opsAction.run(async () => { const next = await api<TrainingSettings>('/training/settings/reset-operations', { method: 'POST' }); setData(next); notifySettingsChanged(); setSaved('Default operations restored'); }); }}>
                        <RotateCcw className="h-4 w-4" /> Reset to defaults
                      </Button>
                      <Button size="sm" disabled={!dirty || opsAction.busy} onClick={() => void opsAction.run(() => put({ operations: ops }, 'Operations menu saved'))}>
                        {opsAction.busy ? 'Saving…' : 'Save menu'}
                      </Button>
                    </div>
                  )
                }
              >
                Operations menu
              </SectionTitle>
              <ErrorNote error={opsAction.error} />
              <Card className="divide-y divide-slate-100">
                {ops.map((o, i) => {
                  const meta = opMeta(o);
                  const Icon = iconFor(meta?.icon ?? 'LayoutDashboard');
                  return (
                    <div key={o.id} className={cn('flex flex-wrap items-center gap-3 px-4 py-3', !o.enabled && 'bg-slate-50')}>
                      <div className="flex flex-col">
                        <button type="button" disabled={!canManage || i === 0} onClick={() => move(i, -1)} className="text-slate-400 hover:text-slate-700 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                        <button type="button" disabled={!canManage || i === ops.length - 1} onClick={() => move(i, 1)} className="text-slate-400 hover:text-slate-700 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                      </div>
                      <div className={cn('flex h-9 w-9 items-center justify-center rounded-lg', o.enabled ? 'bg-violet-50 text-violet-700' : 'bg-slate-200 text-slate-500')}><Icon className="h-4 w-4" /></div>
                      <div className="min-w-0 flex-1">
                        <Input value={o.label} disabled={!canManage} maxLength={40} onChange={(e) => patch(i, { label: e.target.value })} className="h-8 max-w-xs" aria-label="Operation name" />
                        <div className="mt-1 truncate text-xs text-slate-500">
                          {o.type === 'builtin' ? `Built-in · ${BUILTIN_OPS[o.key as BuiltinOp]?.blurb ?? ''}` : o.type === 'shortcut' ? `Shortcut to ${SHORTCUT_OPS[o.key]?.label ?? o.key}` : `External link · ${o.url}`}
                        </div>
                      </div>
                      <span className={cn('text-xs font-medium', o.enabled ? 'text-emerald-700' : 'text-slate-400')}>{o.enabled ? 'On' : 'Off'}</span>
                      <Toggle on={o.enabled} onChange={(v) => canManage && patch(i, { enabled: v })} label={`Switch ${o.label}`} />
                      {canManage && (
                        <button type="button" onClick={() => setOps(ops.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label={`Remove ${o.label}`}><Trash2 className="h-4 w-4" /></button>
                      )}
                    </div>
                  );
                })}
                {!ops.length && <p className="p-6 text-center text-sm text-slate-400">No operations in the menu.</p>}
              </Card>
              {dirty && <p className="mt-2 text-xs text-amber-700">Unsaved changes: press “Save menu” to update the sidebar.</p>}

              {canManage && (
                <Card className="mt-4 p-4">
                  <p className="mb-3 text-sm font-semibold text-slate-800">Add an operation</p>
                  <div className="grid gap-3 sm:grid-cols-[180px_1fr_1fr_auto] sm:items-end">
                    <Field label="Kind">
                      <Select value={adding} onChange={(e) => { setAdding(e.target.value as typeof adding); setAdd({ key: '', label: '', url: '' }); }}>
                        <option value="builtin" disabled={!missingBuiltins.length}>Training operation{missingBuiltins.length ? '' : ' (all added)'}</option>
                        <option value="shortcut">Shortcut to a Drawlead module</option>
                        <option value="link">External link</option>
                      </Select>
                    </Field>
                    {adding === 'builtin' && (
                      <Field label="Operation">
                        <Select value={add.key || missingBuiltins[0] || ''} onChange={(e) => setAdd({ ...add, key: e.target.value })}>
                          {missingBuiltins.map((k) => <option key={k} value={k}>{BUILTIN_OPS[k].label}</option>)}
                        </Select>
                      </Field>
                    )}
                    {adding === 'shortcut' && (
                      <Field label="Module">
                        <Select value={add.key || Object.keys(SHORTCUT_OPS)[0]} onChange={(e) => setAdd({ ...add, key: e.target.value })}>
                          {Object.entries(SHORTCUT_OPS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                        </Select>
                      </Field>
                    )}
                    {adding === 'link' && <Field label="Address"><Input value={add.url} onChange={(e) => setAdd({ ...add, url: e.target.value })} placeholder="https://zoom.us/… or your LMS" /></Field>}
                    <Field label={adding === 'link' ? 'Name *' : 'Name (optional)'}><Input value={add.label} maxLength={40} onChange={(e) => setAdd({ ...add, label: e.target.value })} /></Field>
                    <Button variant="secondary" onClick={addOp} disabled={adding === 'builtin' && !missingBuiltins.length}><Plus className="h-4 w-4" /> Add</Button>
                  </div>
                </Card>
              )}
            </div>

            {/* Features */}
            <div>
              <SectionTitle>Assessments & certification</SectionTitle>
              <ErrorNote error={featAction.error} />
              <Card className="divide-y divide-slate-100">
                {[
                  { key: 'assessmentsEnabled' as const, title: 'Assessments', text: 'Tests, practical and skill evaluations, scores and results.' },
                  { key: 'certificatesEnabled' as const, title: 'Certificates', text: 'Completion certificates with unique reference numbers and verification codes.' },
                ].map((x) => (
                  <div key={x.key} className="flex items-center gap-4 px-4 py-3">
                    <div className="flex-1">
                      <div className="text-sm font-medium text-slate-800">{x.title}</div>
                      <div className="text-xs text-slate-500">{x.text}</div>
                    </div>
                    <Toggle on={data[x.key]} label={x.title} onChange={(v) => canManage && void featAction.run(() => put({ [x.key]: v }, `${x.title} ${v ? 'switched on' : 'switched off'}`))} />
                  </div>
                ))}
              </Card>
            </div>

            {/* General */}
            <div>
              <SectionTitle action={canManage && <Button size="sm" disabled={genAction.busy} onClick={() => void genAction.run(() => put({
                taxRate: Number(general.taxRate) || 0, minAttendance: Number(general.minAttendance) || 0, certificatePrefix: general.certificatePrefix.trim().toUpperCase(), sessionMinutes: Number(general.sessionMinutes) || 60,
                rooms: general.rooms.split('\n').map((x) => x.trim()).filter(Boolean), categories: general.categories.split('\n').map((x) => x.trim()).filter(Boolean), paymentInstructions: general.paymentInstructions.trim(),
              }, 'Settings saved'))}>{genAction.busy ? 'Saving…' : 'Save settings'}</Button>}>General</SectionTitle>
              <ErrorNote error={genAction.error} />
              <Card className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="GST % on new courses & invoices"><Input type="number" min={0} max={40} disabled={!canManage} value={general.taxRate} onChange={(e) => setGeneral({ ...general, taxRate: e.target.value })} /></Field>
                <Field label="Default minimum attendance %"><Input type="number" min={0} max={100} disabled={!canManage} value={general.minAttendance} onChange={(e) => setGeneral({ ...general, minAttendance: e.target.value })} /></Field>
                <Field label="Certificate number prefix"><Input disabled={!canManage} value={general.certificatePrefix} onChange={(e) => setGeneral({ ...general, certificatePrefix: e.target.value })} /></Field>
                <Field label="Default session length (minutes)"><Input type="number" min={15} max={480} disabled={!canManage} value={general.sessionMinutes} onChange={(e) => setGeneral({ ...general, sessionMinutes: e.target.value })} /></Field>
                <Field label="Classrooms & resources" hint="One per line"><Textarea rows={4} disabled={!canManage} value={general.rooms} onChange={(e) => setGeneral({ ...general, rooms: e.target.value })} /></Field>
                <Field label="Course categories" hint="One per line"><Textarea rows={4} disabled={!canManage} value={general.categories} onChange={(e) => setGeneral({ ...general, categories: e.target.value })} /></Field>
                <Field label="Payment instructions on invoices" className="sm:col-span-2"><Input disabled={!canManage} value={general.paymentInstructions} onChange={(e) => setGeneral({ ...general, paymentInstructions: e.target.value })} placeholder="Bank account / UPI ID" /></Field>
              </Card>
            </div>
          </>
        )}
      </StateCard>
    </div>
  );
}
