'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { FieldDef, FieldType, RecordSchema, StatusDef, Tone, TONE_BADGE } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, useAction } from '@/components/kit';
import { iconFor } from '@/components/icons';
import { LibraryModule, Meta } from './types';

const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: 'Short text', textarea: 'Long text', number: 'Number', money: 'Amount (money)', percent: 'Percentage', date: 'Date',
  select: 'Choice list', boolean: 'Yes / no', email: 'Email', phone: 'Phone', url: 'Link',
};

const slugKey = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 40) || 'field';
const statusKey = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'S_$1').slice(0, 30) || 'STATUS';

const BLANK_SCHEMA: RecordSchema = {
  prefix: 'OP',
  titleLabel: 'Title',
  client: 'optional',
  dueLabel: 'Due date',
  statuses: [
    { key: 'OPEN', label: 'Open', tone: 'blue' },
    { key: 'IN_PROGRESS', label: 'In progress', tone: 'amber' },
    { key: 'DONE', label: 'Done', tone: 'emerald', closed: true },
  ],
  fields: [{ key: 'notes', label: 'Notes', type: 'textarea' }],
};

/** Icon grid used for operations and per-subcategory overrides. */
export function IconPicker({ icons, value, onChange }: { icons: string[]; value: string; onChange: (icon: string) => void }) {
  const [q, setQ] = useState('');
  const shown = icons.filter((i) => i.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search icons…" className="mb-2 h-8" />
      <div className="grid max-h-40 grid-cols-8 gap-1 overflow-y-auto rounded-lg border border-slate-200 p-1.5 sm:grid-cols-10">
        {shown.map((name) => {
          const Icon = iconFor(name);
          return (
            <button key={name} type="button" title={name} onClick={() => onChange(name)} className={cn('flex h-8 w-8 items-center justify-center rounded-md', value === name ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100')}>
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Create a custom operation, or edit one in the library (its name, icon,
 * description, fields and statuses). Library edits reach each workspace when
 * its configuration is published next.
 */
export function ModuleModal({ meta, module, categorySlug, onClose, onSaved }: { meta: Meta; module?: LibraryModule | null; categorySlug: string; onClose: () => void; onSaved: (m: LibraryModule) => void }) {
  const editing = !!module;
  const [name, setName] = useState(module?.name ?? '');
  const [description, setDescription] = useState(module?.description ?? '');
  const [icon, setIcon] = useState(module?.icon ?? 'ClipboardList');
  const [kind, setKind] = useState<'RECORDS' | 'LINK'>(module?.kind === 'LINK' ? 'LINK' : 'RECORDS');
  const [route, setRoute] = useState(module?.route ?? meta.linkTargets[0]?.route ?? '');
  const [scope, setScope] = useState<'category' | 'common'>(module ? (module.categorySlug ? 'category' : 'common') : 'category');
  const [schema, setSchema] = useState<RecordSchema>(() => (module?.schema ? structuredClone(module.schema) : structuredClone(BLANK_SCHEMA)));
  const { busy, error, run } = useAction();
  const fixedKind = editing && module!.kind !== 'RECORDS' && module!.kind !== 'LINK';

  const setStatus = (i: number, patch: Partial<StatusDef>) => setSchema((s) => ({ ...s, statuses: s.statuses.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const setField = (i: number, patch: Partial<FieldDef>) => setSchema((s) => ({ ...s, fields: s.fields.map((x, j) => (j === i ? { ...x, ...patch } : x)) }));
  const move = <T,>(list: T[], i: number, d: number) => { const out = [...list]; const [x] = out.splice(i, 1); out.splice(i + d, 0, x); return out; };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanSchema: RecordSchema = {
      ...schema,
      prefix: schema.prefix.toUpperCase(),
      dueLabel: schema.dueLabel?.trim() ? schema.dueLabel.trim() : null,
      fields: schema.fields.map((f) => ({ ...f, ...(f.type === 'select' ? { options: (f.options ?? []).map((o) => o.trim()).filter(Boolean) } : { options: undefined }) })),
    };
    const body = editing
      ? { name: name.trim(), description: description.trim() || null, icon, ...(module!.kind === 'RECORDS' ? { schema: cleanSchema } : {}), ...(module!.kind === 'LINK' ? { route } : {}) }
      : { name: name.trim(), description: description.trim() || null, icon, kind, categorySlug: scope === 'category' ? categorySlug : null, ...(kind === 'RECORDS' ? { schema: cleanSchema } : { route }) };
    const saved = await run(() => apiGlobal<LibraryModule>(editing ? `/admin/os-config/modules/${module!.id}` : '/admin/os-config/modules', { method: editing ? 'PATCH' : 'POST', body }));
    if (saved) onSaved(saved);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={editing ? `Edit operation · ${module!.name}` : 'Create custom operation'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="module-form" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save operation' : 'Create operation'}</Button></>}
    >
      <form id="module-form" onSubmit={submit} className="space-y-5">
        <ErrorNote error={error} />
        {editing && module!.usedBy.length > 0 && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Used by {module!.usedBy.map((u) => u.name).join(', ')}. Changes here are shared library edits; each workspace gets them when its configuration is published again.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Operation name *"><Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} autoFocus /></Field>
          {!editing && (
            <Field label="Available to">
              <Select value={scope} onChange={(e) => setScope(e.target.value as 'category' | 'common')}>
                <option value="category">This industry category</option>
                <option value="common">Every category (common operation)</option>
              </Select>
            </Field>
          )}
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} /></Field>
        </div>
        <Field label="Icon"><IconPicker icons={meta.icons} value={icon} onChange={setIcon} /></Field>

        {!editing && (
          <Field label="What it opens">
            <div className="grid gap-2 sm:grid-cols-2">
              {([['RECORDS', 'Its own records page', 'A list with your fields and statuses, search, filters, history and files.'], ['LINK', 'A shared department page', 'Opens an existing page (Leads, Employees, Invoices…) without copying it.']] as const).map(([k, t, d]) => (
                <button key={k} type="button" onClick={() => setKind(k)} className={cn('rounded-xl border p-3 text-left', kind === k ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 hover:border-slate-300')}>
                  <div className="text-sm font-semibold text-slate-800">{t}</div>
                  <div className="text-xs text-slate-500">{d}</div>
                </button>
              ))}
            </div>
          </Field>
        )}
        {fixedKind && <p className="text-xs text-slate-500">This built-in operation opens its own page; you can change its name, icon and description.</p>}

        {(editing ? module!.kind === 'LINK' : kind === 'LINK') && (
          <Field label="Shared page">
            <Select value={route} onChange={(e) => setRoute(e.target.value)}>{meta.linkTargets.map((t) => <option key={t.route} value={t.route}>{t.label}</option>)}</Select>
          </Field>
        )}

        {(editing ? module!.kind === 'RECORDS' : kind === 'RECORDS') && (
          <>
            <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
              <Field label="Number prefix" hint="BL → BL-0007"><Input value={schema.prefix} onChange={(e) => setSchema({ ...schema, prefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) })} required /></Field>
              <Field label="A record is called"><Input value={schema.titleLabel} onChange={(e) => setSchema({ ...schema, titleLabel: e.target.value })} required maxLength={40} /></Field>
              <Field label="Client link">
                <Select value={schema.client} onChange={(e) => setSchema({ ...schema, client: e.target.value as RecordSchema['client'] })}>
                  <option value="required">Required</option><option value="optional">Optional</option><option value="none">No client</option>
                </Select>
              </Field>
              <Field label="Date label" hint="Empty = no date"><Input value={schema.dueLabel ?? ''} onChange={(e) => setSchema({ ...schema, dueLabel: e.target.value })} maxLength={40} /></Field>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-800">Statuses <span className="font-normal text-slate-500">(new records start in the first; tick the finished ones, and the ones a second person must approve)</span></h4>
                <Button type="button" size="sm" variant="ghost" disabled={schema.statuses.length >= 12} onClick={() => setSchema({ ...schema, statuses: [...schema.statuses, { key: `STATUS_${schema.statuses.length + 1}`, label: 'New status', tone: 'slate' }] })}><Plus className="h-4 w-4" /> Status</Button>
              </div>
              <div className="space-y-2">
                {schema.statuses.map((s, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', TONE_BADGE[s.tone])}>{s.label || '…'}</span>
                    <Input value={s.label} onChange={(e) => setStatus(i, { label: e.target.value, ...(editing && module!.schema?.statuses.some((x) => x.key === s.key) ? {} : { key: statusKey(e.target.value) }) })} className="h-8 w-40" maxLength={40} required />
                    <Select value={s.tone} onChange={(e) => setStatus(i, { tone: e.target.value as Tone })} className="h-8 w-28">{meta.statusTones.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
                    <label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" checked={!!s.closed} disabled={i === 0} onChange={(e) => setStatus(i, { closed: e.target.checked || undefined })} /> Finished</label>
                    <label className="flex items-center gap-1 text-xs text-slate-600" title="Maker-checker: the person who created the record cannot set this status; a second person with approval permission must."><input type="checkbox" checked={!!s.approval} disabled={i === 0} onChange={(e) => setStatus(i, { approval: e.target.checked || undefined })} /> Needs approval</label>
                    <div className="ml-auto flex gap-1">
                      <button type="button" disabled={i === 0} onClick={() => setSchema({ ...schema, statuses: move(schema.statuses, i, -1) })} className="text-slate-400 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                      <button type="button" disabled={i === schema.statuses.length - 1} onClick={() => setSchema({ ...schema, statuses: move(schema.statuses, i, 1) })} className="text-slate-400 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                      <button type="button" disabled={schema.statuses.length <= 1} onClick={() => setSchema({ ...schema, statuses: schema.statuses.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600 disabled:opacity-30" aria-label="Remove status"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-800">Fields</h4>
                <Button type="button" size="sm" variant="ghost" disabled={schema.fields.length >= 30} onClick={() => setSchema({ ...schema, fields: [...schema.fields, { key: `field_${schema.fields.length + 1}`, label: 'New field', type: 'text' }] })}><Plus className="h-4 w-4" /> Field</Button>
              </div>
              <div className="space-y-2">
                {schema.fields.map((f, i) => {
                  const existing = editing && module!.schema?.fields.some((x) => x.key === f.key);
                  return (
                    <div key={i} className="rounded-lg border border-slate-200 p-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Input value={f.label} onChange={(e) => setField(i, { label: e.target.value, ...(existing ? {} : { key: slugKey(e.target.value) }) })} className="h-8 w-44" maxLength={60} required />
                        <Select value={f.type} onChange={(e) => setField(i, { type: e.target.value as FieldType, ...(e.target.value === 'select' && !f.options?.length ? { options: ['Option 1', 'Option 2'] } : {}) })} className="h-8 w-40">
                          {meta.fieldTypes.map((t) => <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>)}
                        </Select>
                        <label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked || undefined })} /> Required</label>
                        <label className="flex items-center gap-1 text-xs text-slate-600"><input type="checkbox" checked={!!f.column} onChange={(e) => setField(i, { column: e.target.checked || undefined })} /> List column</label>
                        <div className="ml-auto flex gap-1">
                          <button type="button" disabled={i === 0} onClick={() => setSchema({ ...schema, fields: move(schema.fields, i, -1) })} className="text-slate-400 disabled:opacity-30" aria-label="Move up"><ArrowUp className="h-4 w-4" /></button>
                          <button type="button" disabled={i === schema.fields.length - 1} onClick={() => setSchema({ ...schema, fields: move(schema.fields, i, 1) })} className="text-slate-400 disabled:opacity-30" aria-label="Move down"><ArrowDown className="h-4 w-4" /></button>
                          <button type="button" onClick={() => setSchema({ ...schema, fields: schema.fields.filter((_, j) => j !== i) })} className="text-slate-400 hover:text-red-600" aria-label="Remove field"><Trash2 className="h-4 w-4" /></button>
                        </div>
                      </div>
                      {f.type === 'select' && (
                        <Input value={(f.options ?? []).join(', ')} onChange={(e) => setField(i, { options: e.target.value.split(',').map((o) => o.trimStart()) })} placeholder="Choices, separated by commas" className="mt-2 h-8" />
                      )}
                    </div>
                  );
                })}
                {schema.fields.length === 0 && <p className="text-xs text-slate-400">No extra fields: records have a title, client, owner, date, priority and status.</p>}
              </div>
            </div>
          </>
        )}
      </form>
    </Modal>
  );
}
