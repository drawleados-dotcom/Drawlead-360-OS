'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Download, MessageSquare, Paperclip, Pencil, Trash2, TriangleAlert } from 'lucide-react';
import { api, apiUpload } from '@/lib/api';
import { displayValue, downloadFile, fmtBytes, fmtDateTime, RecordRow, RecordSchema, statusOf } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Select, Textarea } from '@/components/ui';
import { ErrorNote, fmtDate, humanize, useAction, useMoney } from '@/components/kit';
import { Drawer, StatusPill } from './shared';
import { RecordFormModal } from './record-form';

interface Detail {
  /** Booking clash warning (operations with a `resource` and an `end_date` field); null when not applicable. */
  clashes?: { resource: string; records: { id: string; ref: string; title: string; status: string; start: string | null; end: string }[]; hidden: number } | null;
  operation: { key: string; label: string; schema: RecordSchema };
  record: RecordRow & { createdBy: string | null };
  events: { id: string; kind: string; content: string | null; changes: unknown; actor: string; createdAt: string }[];
  documents: { id: string; title: string; fileName: string; category: string; size: number; version: number; uploadedBy: string | null; updatedAt: string }[];
  meetings: { id: string; title: string; startAt: string; status: string }[];
  permissions: { update: boolean; delete: boolean; attach: boolean; approve: boolean };
}

export function RecordDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const money = useMoney();
  const [d, setD] = useState<Detail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    try {
      setD(await api<Detail>(`/consulting/records/${id}`));
      setLoadError(null);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load the record');
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const schema = d?.operation.schema;

  async function setStatus(status: string) {
    const r = await run(() => api<Detail>(`/consulting/records/${id}`, { method: 'PATCH', body: { status } }));
    if (r) { setD(r); onChanged(); }
  }
  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api<Detail>(`/consulting/records/${id}/notes`, { method: 'POST', body: { content: note } }));
    if (r) { setD(r); setNote(''); onChanged(); }
  }
  async function remove() {
    if (!d || !window.confirm(`Delete ${d.record.ref} “${d.record.title}”? Its history goes with it; attached documents stay in Documents.`)) return;
    if (await run(() => api(`/consulting/records/${id}`, { method: 'DELETE' }))) { onChanged(); onClose(); }
  }
  async function attach(file: File) {
    const form = new FormData();
    form.append('file', file);
    form.append('recordId', id);
    form.append('title', file.name);
    if (await run(() => apiUpload(`/consulting/documents`, form))) { await load(); onChanged(); }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={d ? (
        <div className="min-w-0">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-400">{d.operation.label} · {d.record.ref}</div>
          <div className="truncate">{d.record.title}</div>
        </div>
      ) : 'Loading…'}
      footer={d && (
        <>
          {d.permissions.delete && <Button variant="ghost" onClick={remove} disabled={busy} className="mr-auto text-red-600"><Trash2 className="h-4 w-4" /> Delete</Button>}
          {d.permissions.update && <Button variant="secondary" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button>}
        </>
      )}
    >
      {loadError && <p className="text-sm text-red-600">{loadError}</p>}
      {d && schema && (
        <div className="space-y-6">
          <ErrorNote error={error} />
          <div className="flex flex-wrap items-center gap-3">
            {d.permissions.update ? (
              <Select value={d.record.status} onChange={(e) => setStatus(e.target.value)} disabled={busy} className="h-9 w-auto">
                {schema.statuses.map((s) => (
                  <option key={s.key} value={s.key} disabled={!!s.approval && !d.permissions.approve && s.key !== d.record.status}>
                    {s.label}{s.approval ? ' (needs approval)' : ''}
                  </option>
                ))}
              </Select>
            ) : (
              <StatusPill schema={schema} status={d.record.status} />
            )}
            <span className="text-xs text-slate-500">Priority: {humanize(d.record.priority)}</span>
            {d.record.overdue && <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">Overdue</span>}
          </div>
          {schema.statuses.some((s) => s.approval) && (
            <p className="-mt-3 text-xs text-slate-500">
              {schema.statuses.find((s) => s.key === d.record.status)?.approval
                ? 'Approved: the details are locked. Move it back to an earlier status to change them; it then needs approval again.'
                : d.permissions.approve
                  ? 'You can approve this record.'
                  : 'Statuses marked “needs approval” are set by a colleague with approval permission, never by the person who created the record.'}
            </p>
          )}

          {d.clashes && (d.clashes.records.length > 0 || d.clashes.hidden > 0) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-center gap-2 font-medium"><TriangleAlert className="h-4 w-4 shrink-0" /> {d.clashes.resource} is also booked for overlapping dates</div>
              <ul className="mt-2 space-y-1 text-xs">
                {d.clashes.records.map((c) => (
                  <li key={c.id}>
                    <Link className="font-medium underline" href={`/consulting/m/${d.operation.key}?open=${c.id}`}>{c.ref}</Link> {c.title} · {fmtDate(c.start)}{c.end !== c.start ? ` – ${fmtDate(c.end)}` : ''} · {c.status}
                  </li>
                ))}
                {d.clashes.hidden > 0 && <li>{d.clashes.hidden} more booking{d.clashes.hidden === 1 ? '' : 's'} you don’t have access to.</li>}
              </ul>
              <p className="mt-2 text-xs text-amber-800">The booking is saved. Change the resource or dates, or cancel one of them, if this is not intended.</p>
            </div>
          )}

          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {schema.client !== 'none' && (
              <Item label="Client">{d.record.customer ? <Link className="text-brand-700 hover:underline" href={`/consulting/clients/${d.record.customer.id}`}>{d.record.customer.name}</Link> : '—'}</Item>
            )}
            <Item label="Owner">{d.record.owner?.name ?? 'Unassigned'}</Item>
            {schema.dueLabel && <Item label={schema.dueLabel}>{fmtDate(d.record.dueDate)}</Item>}
            <Item label="Created">{fmtDateTime(d.record.createdAt)}{d.record.createdBy ? ` by ${d.record.createdBy}` : ''}</Item>
            {schema.fields.map((f) => (
              <Item key={f.key} label={f.label} wide={f.type === 'textarea'}>
                <span className={cn(f.type === 'textarea' && 'whitespace-pre-wrap')}>{displayValue(f, d.record.data[f.key], money)}</span>
              </Item>
            ))}
          </dl>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-800"><Paperclip className="h-4 w-4" /> Files</h3>
              {d.permissions.attach && (
                <>
                  <input ref={fileRef} type="file" className="hidden" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void attach(f); e.target.value = ''; }} />
                  <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>Attach file</Button>
                </>
              )}
            </div>
            {d.documents.length === 0 ? (
              <p className="text-sm text-slate-400">No files attached. PDF, Word, Excel and images up to 15 MB.</p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {d.documents.map((doc) => (
                  <li key={doc.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-800">{doc.title}</div>
                      <div className="text-xs text-slate-500">v{doc.version} · {fmtBytes(doc.size)} · {doc.uploadedBy ?? '—'}</div>
                    </div>
                    <button onClick={() => run(() => downloadFile(`/consulting/documents/${doc.id}/download`, doc.fileName))} className="text-slate-500 hover:text-brand-700" title="Download"><Download className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {d.meetings.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">Meetings</h3>
              <ul className="space-y-1 text-sm">
                {d.meetings.map((m) => (
                  <li key={m.id}><Link href={`/consulting/meetings?open=${m.id}`} className="text-brand-700 hover:underline">{m.title}</Link> <span className="text-xs text-slate-500">· {fmtDateTime(m.startAt)} · {humanize(m.status)}</span></li>
                ))}
              </ul>
            </section>
          )}

          <section>
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800"><MessageSquare className="h-4 w-4" /> Notes & history</h3>
            {d.permissions.update && (
              <form onSubmit={addNote} className="mb-3 flex items-start gap-2">
                <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" maxLength={4000} required />
                <Button type="submit" size="sm" disabled={busy || !note.trim()}>Add</Button>
              </form>
            )}
            <ol className="space-y-3 border-l border-slate-200 pl-4">
              {d.events.map((e) => (
                <li key={e.id} className="relative">
                  <span className={cn('absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full', e.kind === 'NOTE' ? 'bg-indigo-500' : e.kind === 'STATUS' ? 'bg-emerald-500' : e.kind === 'FILE' ? 'bg-amber-500' : 'bg-slate-300')} />
                  <div className={cn('text-sm', e.kind === 'NOTE' ? 'whitespace-pre-wrap text-slate-800' : 'text-slate-600')}>{e.content}</div>
                  {e.kind === 'UPDATED' && Array.isArray(e.changes) && (
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-500">
                      {(e.changes as { field: string; from: unknown; to: unknown }[]).map((c, i) => (
                        <li key={i}>{c.field}: <span className="line-through">{String(c.from ?? '—')}</span> → {String(c.to ?? '—')}</li>
                      ))}
                    </ul>
                  )}
                  <div className="text-xs text-slate-400">{e.actor} · {fmtDateTime(e.createdAt)}</div>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
      {editing && d && schema && (
        <RecordFormModal
          opKey={d.operation.key}
          opLabel={d.operation.label}
          schema={schema}
          record={d.record}
          canApprove={d.permissions.approve}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); void load(); onChanged(); }}
        />
      )}
    </Drawer>
  );
}

function Item({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cn(wide && 'sm:col-span-2')}>
      <dt className="text-xs font-medium text-slate-400">{label}</dt>
      <dd className="mt-0.5 text-slate-800">{children}</dd>
    </div>
  );
}

export { statusOf };
