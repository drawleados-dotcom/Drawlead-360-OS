'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, Eye, EyeOff, GripVertical, History, Pencil, Plus, RotateCcw, Rocket, Save, Search, Shield, Trash2, X } from 'lucide-react';
import { ApiError, apiGlobal } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Badge, Button, Card, Input, Modal, Textarea } from '@/components/ui';
import { ErrorNote, Field, useAction } from '@/components/kit';
import { iconFor } from '@/components/icons';
import { fmtDateTime } from '@/lib/consulting';
import { ConfigChanges, ConfigView, DraftItem, hasChanges, HistoryRow, KIND_LABEL, LibraryModule, Meta, VersionRow } from './types';
import { IconPicker, ModuleModal } from './module-modal';
import { PreviewModal } from './preview-modal';

type LibFilter = 'suggested' | 'industry' | 'common' | 'custom' | 'all';

const toItem = (m: LibraryModule): DraftItem => ({
  moduleId: m.id, key: m.key, kind: m.kind, name: m.name, description: m.description, moduleIcon: m.icon,
  label: null, icon: null, visible: true, roles: [], isCommon: m.isCommon, archived: m.archived,
});
const snapshot = (name: string, items: DraftItem[]) => JSON.stringify([name.trim(), items.map((i) => [i.moduleId, i.label?.trim() || null, i.icon, i.visible, [...i.roles].sort()])]);

export function ConfigEditor({ industryKey, meta, onChanged }: { industryKey: string; meta: Meta; onChanged: () => void }) {
  const [server, setServer] = useState<ConfigView | null>(null);
  const [name, setName] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [library, setLibrary] = useState<LibraryModule[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [filter, setFilter] = useState<LibFilter>('suggested');
  const [q, setQ] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [moduleModal, setModuleModal] = useState<LibraryModule | 'new' | null>(null);
  const [preview, setPreview] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [versions, setVersions] = useState(false);
  const { busy, error, setError, run } = useAction();
  const categorySlug = industryKey.split('.')[0];
  const subSlug = industryKey.split('.').slice(1).join('.');

  const apply = useCallback((v: ConfigView) => {
    setServer(v);
    setName(v.configuration.name);
    setItems(v.items.map(({ resolvedLabel: _l, resolvedIcon: _i, href: _h, ...rest }) => rest));
    setConflict(false);
  }, []);

  const loadLibrary = useCallback(() => apiGlobal<LibraryModule[]>(`/admin/os-config/modules?category=${categorySlug}`).then(setLibrary), [categorySlug]);
  const load = useCallback(async () => {
    try {
      const [v] = await Promise.all([apiGlobal<ConfigView>(`/admin/os-config/configurations/${industryKey}`), loadLibrary()]);
      apply(v);
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load the configuration');
    }
  }, [industryKey, apply, loadLibrary]);
  useEffect(() => {
    setServer(null);
    setNotice(null);
    void load();
  }, [load]);

  const dirty = !!server && snapshot(name, items) !== snapshot(server.configuration.name, server.items);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** Runs a write; a 409 means someone else changed the configuration first. */
  async function write(fn: () => Promise<ConfigView>, done?: string) {
    const v = await run(async () => {
      try {
        return await fn();
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) setConflict(true);
        throw e;
      }
    });
    if (v) {
      apply(v);
      setNotice(done ?? null);
      if (v.skipped?.length) setNotice(`${done ?? ''} Skipped archived operations: ${v.skipped.join(', ')}`.trim());
      onChanged();
      void loadLibrary();
    }
    return v;
  }

  const saveDraft = () =>
    write(
      () => apiGlobal<ConfigView>(`/admin/os-config/configurations/${industryKey}/draft`, {
        method: 'PUT',
        body: { revision: server!.configuration.revision, name: name.trim(), items: items.map(({ moduleId, label, icon, visible, roles }) => ({ moduleId, label: label?.trim() || null, icon, visible, roles })) },
      }),
      'Draft saved. Workspaces keep the live version until you publish.',
    );

  async function openPublish() {
    if (dirty && !(await saveDraft())) return;
    setPublishing(true);
  }

  const selected = useMemo(() => new Set(items.map((i) => i.moduleId)), [items]);
  const shownLibrary = library.filter((m) => {
    const term = q.trim().toLowerCase();
    if (term && !`${m.name} ${m.description ?? ''} ${m.key}`.toLowerCase().includes(term)) return false;
    if (filter === 'suggested') return m.suggestedFor.includes(subSlug) || m.isCommon;
    if (filter === 'industry') return !!m.categorySlug && m.isSystem;
    if (filter === 'common') return m.isCommon;
    if (filter === 'custom') return !m.isSystem;
    return true;
  });

  function add(m: LibraryModule) {
    if (selected.has(m.id)) return;
    setItems((list) => [...list, toItem(m)]);
  }
  const remove = (i: number) => setItems((list) => list.filter((_, j) => j !== i));
  const move = (from: number, to: number) => setItems((list) => {
    if (to < 0 || to >= list.length || from === to) return list;
    const out = [...list];
    const [x] = out.splice(from, 1);
    out.splice(to, 0, x);
    return out;
  });
  const patchItem = (i: number, patch: Partial<DraftItem>) => setItems((list) => list.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  async function archive(m: LibraryModule) {
    if (!window.confirm(`Remove "${m.name}" from the library?${m.isSystem ? ' Built-in operations are archived and can be restored.' : ''}`)) return;
    const r = await run(() => apiGlobal<{ deleted?: boolean; archived?: boolean }>(`/admin/os-config/modules/${m.id}`, { method: 'DELETE' }));
    if (r) { setNotice(r.deleted ? `"${m.name}" deleted.` : `"${m.name}" archived.`); void loadLibrary(); }
  }

  if (loadError) return <Card className="p-8 text-center text-sm text-red-600">{loadError}</Card>;
  if (!server) return <Card className="p-8 text-center text-sm text-slate-400">Loading configuration…</Card>;
  const cfg = server.configuration;
  const editItem = editIndex != null ? items[editIndex] : null;

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <Card className="p-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 flex-1 basis-72">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{cfg.category} › {cfg.subcategory}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-9 max-w-xs text-base font-semibold" aria-label="Workspace name" />
              <StatusChip status={cfg.status} version={cfg.publishedVersion} dirty={dirty} />
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {cfg.publishedAt ? `Live: version ${cfg.publishedVersion}, published ${fmtDateTime(cfg.publishedAt)}${server.published?.publishedBy ? ` by ${server.published.publishedBy}` : ''}` : 'Not published yet'}
              {cfg.draftSavedAt && ` · draft saved ${fmtDateTime(cfg.draftSavedAt)}${cfg.updatedBy ? ` by ${cfg.updatedBy}` : ''}`}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" size="sm" onClick={() => setVersions(true)}><History className="h-4 w-4" /> Versions</Button>
            {cfg.status === 'CHANGES_PENDING' && !dirty && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => window.confirm('Throw away the draft and go back to the live version?') && write(() => apiGlobal<ConfigView>(`/admin/os-config/configurations/${industryKey}/discard`, { method: 'POST', body: { revision: cfg.revision } }), 'Draft discarded.')}>
                <RotateCcw className="h-4 w-4" /> Discard draft
              </Button>
            )}
            {dirty && <Button variant="ghost" size="sm" onClick={() => apply(server)}><X className="h-4 w-4" /> Undo edits</Button>}
            <Button variant="secondary" size="sm" onClick={() => setPreview(true)} disabled={dirty} title={dirty ? 'Save the draft first' : undefined}><Eye className="h-4 w-4" /> Preview sidebar</Button>
            <Button variant="secondary" size="sm" onClick={saveDraft} disabled={busy || !dirty}><Save className="h-4 w-4" /> Save draft</Button>
            <Button size="sm" onClick={openPublish} disabled={busy || (!dirty && cfg.status === 'PUBLISHED')} className="bg-emerald-600 hover:bg-emerald-700"><Rocket className="h-4 w-4" /> Publish</Button>
          </div>
        </div>
        {conflict && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4" /> Someone else changed this configuration after you opened it. Your edits were not saved.
            <Button size="sm" variant="secondary" onClick={() => void load()}>Reload latest</Button>
          </div>
        )}
        {notice && !conflict && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
        <div className="mt-3"><ErrorNote error={conflict ? null : error} /></div>
        {!dirty && server.changes && hasChanges(server.changes) && <ChangeSummary changes={server.changes} />}
      </Card>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        {/* Selected operations */}
        <Card>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">Selected operations ({items.length})</h3>
              <p className="text-xs text-slate-500">Drag to reorder. This is the order of the Operations section in the sidebar.</p>
            </div>
          </div>
          {items.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">No operations selected. Add some from the library.</p>
          ) : (
            <ol className="divide-y divide-slate-100">
              {items.map((it, i) => {
                const Icon = iconFor(it.icon || it.moduleIcon);
                const label = it.label?.trim() || it.name;
                return (
                  <li
                    key={it.moduleId}
                    draggable
                    onDragStart={(e) => { setDragIndex(i); e.dataTransfer.effectAllowed = 'move'; }}
                    onDragOver={(e) => { e.preventDefault(); setOverIndex(i); }}
                    onDragLeave={() => setOverIndex((o) => (o === i ? null : o))}
                    onDrop={(e) => { e.preventDefault(); if (dragIndex != null) move(dragIndex, i); setDragIndex(null); setOverIndex(null); }}
                    onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
                    className={cn('flex items-center gap-2 px-3 py-2.5', dragIndex === i && 'opacity-40', overIndex === i && dragIndex !== i && 'bg-emerald-50 ring-1 ring-inset ring-emerald-300', !it.visible && 'bg-slate-50')}
                  >
                    <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-300" aria-hidden />
                    <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', it.visible ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400')}><Icon className="h-4 w-4" /></div>
                    <div className="min-w-0 flex-1">
                      <div className={cn('truncate text-sm font-medium', it.visible ? 'text-slate-800' : 'text-slate-400 line-through')}>{label}</div>
                      <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                        {it.label?.trim() && it.label.trim() !== it.name && <span>was “{it.name}” ·</span>}
                        <span>{KIND_LABEL[it.kind]}</span>
                        {it.isCommon && <Badge className="px-1.5 py-0 text-[10px]">Common</Badge>}
                        {it.roles.length > 0 && <Badge className="bg-amber-50 px-1.5 py-0 text-[10px] text-amber-800">{it.roles.length} role{it.roles.length > 1 ? 's' : ''}</Badge>}
                        {it.archived && <Badge className="bg-red-50 px-1.5 py-0 text-[10px] text-red-700">Archived</Badge>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp className="h-4 w-4" /></IconBtn>
                      <IconBtn label="Move down" disabled={i === items.length - 1} onClick={() => move(i, i + 1)}><ArrowDown className="h-4 w-4" /></IconBtn>
                      <IconBtn label={it.visible ? 'Hide' : 'Show'} onClick={() => patchItem(i, { visible: !it.visible })}>{it.visible ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}</IconBtn>
                      <IconBtn label="Rename, icon, roles" onClick={() => setEditIndex(i)}><Pencil className="h-4 w-4" /></IconBtn>
                      <IconBtn label="Remove" danger onClick={() => remove(i)}><Trash2 className="h-4 w-4" /></IconBtn>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        {/* Library */}
        <Card className="flex max-h-[80vh] flex-col">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800">Operation library</h3>
              <Button size="sm" variant="secondary" onClick={() => setModuleModal('new')}><Plus className="h-4 w-4" /> Add operation</Button>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search operations…" className="h-9 pl-9" />
            </div>
            <div className="flex flex-wrap gap-1">
              {([['suggested', 'Suggested'], ['industry', 'Consulting'], ['common', 'Common'], ['custom', 'Custom'], ['all', 'All']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setFilter(k)} className={cn('rounded-full px-2.5 py-1 text-xs font-medium', filter === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>{l}</button>
              ))}
            </div>
          </div>
          <ul className="flex-1 divide-y divide-slate-50 overflow-y-auto">
            {shownLibrary.map((m) => {
              const Icon = iconFor(m.icon);
              const isIn = selected.has(m.id);
              return (
                <li key={m.id} className="flex items-start gap-2 px-4 py-2.5">
                  <div className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md', isIn ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500')}><Icon className="h-3.5 w-3.5" /></div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-800">{m.name}{!m.isSystem && <span className="ml-1 text-[10px] font-semibold uppercase text-indigo-600">Custom</span>}</div>
                    <div className="line-clamp-2 text-xs text-slate-500">{m.description}</div>
                    {m.usedBy.length > 0 && <div className="mt-0.5 text-[11px] text-slate-400">In {m.usedBy.length} configuration{m.usedBy.length > 1 ? 's' : ''}</div>}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <IconBtn label="Edit operation" onClick={() => setModuleModal(m)}><Pencil className="h-3.5 w-3.5" /></IconBtn>
                    {!m.isSystem && m.usedBy.length === 0 && <IconBtn label="Delete operation" danger onClick={() => archive(m)}><Trash2 className="h-3.5 w-3.5" /></IconBtn>}
                    {isIn ? (
                      <span className="rounded-md bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">Added</span>
                    ) : (
                      <Button size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => add(m)}><Plus className="h-3.5 w-3.5" /> Add</Button>
                    )}
                  </div>
                </li>
              );
            })}
            {shownLibrary.length === 0 && <li className="p-6 text-center text-sm text-slate-400">No operations match.</li>}
          </ul>
        </Card>
      </div>

      {editItem && editIndex != null && (
        <ItemModal meta={meta} item={editItem} onClose={() => setEditIndex(null)} onSave={(patch) => { patchItem(editIndex, patch); setEditIndex(null); }} />
      )}
      {moduleModal && (
        <ModuleModal
          meta={meta}
          module={moduleModal === 'new' ? null : moduleModal}
          categorySlug={categorySlug}
          onClose={() => setModuleModal(null)}
          onSaved={(m) => {
            setModuleModal(null);
            void loadLibrary();
            if (moduleModal === 'new') {
              add(m);
              setNotice(`"${m.name}" created and added. Save the draft to keep it.`);
            } else {
              setItems((list) => list.map((x) => (x.moduleId === m.id ? { ...x, name: m.name, moduleIcon: m.icon, description: m.description } : x)));
              void apiGlobal<ConfigView>(`/admin/os-config/configurations/${industryKey}`).then((v) => setServer((s) => (s ? { ...s, configuration: v.configuration, changes: v.changes } : v)));
              setNotice(`"${m.name}" updated in the library. Publish each configuration that uses it to apply the change.`);
              onChanged();
            }
          }}
        />
      )}
      {preview && <PreviewModal industryKey={industryKey} meta={meta} hasPublished={cfg.publishedVersion > 0} onClose={() => setPreview(false)} />}
      {publishing && server && (
        <PublishModal
          view={server}
          onClose={() => setPublishing(false)}
          onPublish={async (note) => {
            const v = await write(() => apiGlobal<ConfigView>(`/admin/os-config/configurations/${industryKey}/publish`, { method: 'POST', body: { revision: server.configuration.revision, note: note || undefined } }), 'Published. Workspaces of this sub-category now load the new version.');
            if (v) setPublishing(false);
          }}
          busy={busy}
          error={error}
          setError={setError}
        />
      )}
      {versions && (
        <VersionsModal
          industryKey={industryKey}
          onClose={() => setVersions(false)}
          onRestore={async (version) => {
            if (dirty && !window.confirm('Restoring replaces your unsaved edits. Continue?')) return;
            const v = await write(() => apiGlobal<ConfigView>(`/admin/os-config/configurations/${industryKey}/versions/${version}/restore`, { method: 'POST', body: { revision: server.configuration.revision } }), `Version ${version} copied into the draft. Publish to make it live.`);
            if (v) setVersions(false);
          }}
        />
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className={cn('flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 disabled:opacity-30', danger ? 'hover:text-red-600' : 'hover:text-slate-700')}>
      {children}
    </button>
  );
}

export function StatusChip({ status, version, dirty }: { status: string; version: number; dirty?: boolean }) {
  if (dirty) return <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">Unsaved edits</span>;
  if (status === 'DRAFT') return <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">Draft · never published</span>;
  if (status === 'CHANGES_PENDING') return <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">v{version} live · draft has changes</span>;
  return <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white">Published · v{version}</span>;
}

function ChangeSummary({ changes }: { changes: ConfigChanges }) {
  const lines: string[] = [];
  if (changes.renamedOs) lines.push(`Workspace renamed to “${changes.renamedOs.to}”`);
  if (changes.added.length) lines.push(`Added: ${changes.added.join(', ')}`);
  if (changes.removed.length) lines.push(`Removed: ${changes.removed.join(', ')}`);
  for (const r of changes.renamed) lines.push(`Renamed: ${r.from} → ${r.to}`);
  if (changes.hidden.length) lines.push(`Hidden: ${changes.hidden.join(', ')}`);
  if (changes.shown.length) lines.push(`Shown again: ${changes.shown.join(', ')}`);
  if (changes.rolesChanged.length) lines.push(`Role access changed: ${changes.rolesChanged.join(', ')}`);
  if (changes.updated.length) lines.push(`Updated in the library: ${changes.updated.join(', ')}`);
  if (changes.reordered) lines.push('Order changed');
  return (
    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-900">
      <div className="mb-1 font-semibold">Not published yet</div>
      <ul className="list-disc space-y-0.5 pl-4">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

function ItemModal({ meta, item, onClose, onSave }: { meta: Meta; item: DraftItem; onClose: () => void; onSave: (p: Partial<DraftItem>) => void }) {
  const [label, setLabel] = useState(item.label ?? '');
  const [icon, setIcon] = useState(item.icon ?? item.moduleIcon);
  const [roles, setRoles] = useState<string[]>(item.roles);
  const [visible, setVisible] = useState(item.visible);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`${item.name} in this sub-category`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => onSave({ label: label.trim() || null, icon: icon === item.moduleIcon ? null : icon, roles, visible })}>Apply</Button></>}
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500">These settings apply only to this sub-category; other sub-categories using “{item.name}” are not affected.</p>
        <Field label="Name in the sidebar" hint={`Leave empty to use “${item.name}”.`}><Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={item.name} maxLength={60} /></Field>
        <Field label="Icon">
          <IconPicker icons={meta.icons} value={icon} onChange={setIcon} />
          {icon !== item.moduleIcon && <button type="button" onClick={() => setIcon(item.moduleIcon)} className="mt-1 text-xs text-brand-700">Use the operation’s own icon</button>}
        </Field>
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} className="h-4 w-4" /> Visible in the workspace</label>
        <Field label="Visible to roles" hint="None ticked = every role (each person still needs the permission the operation uses). Owners and admins always see it.">
          <div className="flex flex-wrap gap-2">
            {meta.roles.filter((r) => !['owner', 'admin'].includes(r.slug)).map((r) => (
              <label key={r.slug} title={r.description ?? undefined} className={cn('flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium', roles.includes(r.slug) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600')}>
                <input type="checkbox" className="sr-only" checked={roles.includes(r.slug)} onChange={(e) => setRoles((x) => (e.target.checked ? [...x, r.slug] : x.filter((y) => y !== r.slug)))} />
                <Shield className="h-3 w-3" /> {r.name}
              </label>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

function PublishModal({ view, onClose, onPublish, busy, error, setError }: { view: ConfigView; onClose: () => void; onPublish: (note: string) => void; busy: boolean; error: string | null; setError: (e: string | null) => void }) {
  const [note, setNote] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => () => setError(null), [setError]);
  const cfg = view.configuration;
  const visible = view.items.filter((i) => i.visible);
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={`Publish ${cfg.name}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={busy || !confirmed} onClick={() => onPublish(note.trim())} className="bg-emerald-600 hover:bg-emerald-700"><Rocket className="h-4 w-4" /> Publish version {cfg.publishedVersion + 1}</Button></>}
    >
      <div className="space-y-4 text-sm">
        <ErrorNote error={error} />
        <p className="text-slate-600">
          Every organisation in <span className="font-medium">{cfg.subcategory}</span> switches to this version the next time its sidebar loads. Other sub-categories are not affected. Version {cfg.publishedVersion || '—'} stays in the history and can be restored.
        </p>
        {view.changes ? <ChangeSummary changes={view.changes} /> : <p className="text-slate-600">First publish: {visible.length} operations.</p>}
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Sidebar after publishing</div>
          <div className="flex flex-wrap gap-1.5">{visible.map((i) => <span key={i.moduleId} className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs text-emerald-800">{i.resolvedLabel}</span>)}</div>
        </div>
        <Field label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="What changed and why" /></Field>
        <label className="flex items-center gap-2 font-medium text-slate-800"><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="h-4 w-4" /> I have checked the changes and want to publish them</label>
      </div>
    </Modal>
  );
}

function VersionsModal({ industryKey, onClose, onRestore }: { industryKey: string; onClose: () => void; onRestore: (v: number) => void }) {
  const [tab, setTab] = useState<'versions' | 'history'>('versions');
  const [rows, setRows] = useState<VersionRow[] | null>(null);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [open, setOpen] = useState<{ version: number; items: { label: string; icon: string; visible: boolean; roles: string[] }[] } | null>(null);
  useEffect(() => {
    void apiGlobal<VersionRow[]>(`/admin/os-config/configurations/${industryKey}/versions`).then(setRows);
    void apiGlobal<HistoryRow[]>(`/admin/os-config/configurations/${industryKey}/history`).then(setHistory);
  }, [industryKey]);
  const ACTION: Record<string, string> = {
    'os_config.draft_saved': 'Draft saved', 'os_config.published': 'Published', 'os_config.draft_discarded': 'Draft discarded', 'os_config.version_restored': 'Version restored into the draft',
  };
  return (
    <Modal open onClose={onClose} size="lg" title="Versions & history">
      <div className="mb-3 flex gap-1 border-b border-slate-200">
        {(['versions', 'history'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn('-mb-px border-b-2 px-3 py-2 text-sm font-medium', tab === t ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500')}>{t === 'versions' ? 'Published versions' : 'Change log'}</button>
        ))}
      </div>
      {tab === 'versions' ? (
        <ul className="divide-y divide-slate-100">
          {rows?.map((v) => (
            <li key={v.version} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-800">Version {v.version} {v.live && <span className="ml-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">LIVE</span>}</div>
                  <div className="text-xs text-slate-500">{fmtDateTime(v.publishedAt)} · {v.publishedBy} · {v.operations} operations{v.note ? ` · ${v.note}` : ''}</div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={async () => setOpen(open?.version === v.version ? null : await apiGlobal(`/admin/os-config/configurations/${industryKey}/versions/${v.version}`))}>{open?.version === v.version ? 'Hide' : 'View'}</Button>
                  {!v.live && <Button size="sm" variant="secondary" onClick={() => onRestore(v.version)}><RotateCcw className="h-3.5 w-3.5" /> Restore to draft</Button>}
                </div>
              </div>
              {open?.version === v.version && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {open.items.map((i) => <span key={i.label} className={cn('rounded-full px-2.5 py-0.5 text-xs', i.visible ? 'bg-slate-100 text-slate-700' : 'bg-slate-50 text-slate-400 line-through')}>{i.label}{i.roles.length ? ` (${i.roles.length} roles)` : ''}</span>)}
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-slate-100 text-sm">
          {history?.length === 0 && <li className="py-4 text-center text-slate-400">No changes recorded yet.</li>}
          {history?.map((h) => {
            const meta = (h.metadata ?? {}) as { version?: number; note?: string | null; operations?: number };
            return (
              <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span className="text-slate-800">{ACTION[h.action] ?? h.action}{meta.version ? ` · v${meta.version}` : ''}{meta.note ? ` · ${meta.note}` : ''}</span>
                <span className="text-xs text-slate-500">{h.by} · {fmtDateTime(h.at)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
