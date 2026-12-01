'use client';

import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Download, FileText, Lock, Trash2, Upload, Users } from 'lucide-react';
import { api, apiUpload } from '@/lib/api';
import { downloadFile, fmtBytes, fmtDateTime, Paged } from '@/lib/consulting';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, fmtDate, Pagination, StateCard, Table, Td, useAction, useApiData } from '@/components/kit';
import { ClientSelect, Drawer, OpGate, OpTitle, SearchBox, useDebounced, useLookups } from '@/components/consulting/shared';

type Access = 'ALL_STAFF' | 'RESTRICTED' | 'PRIVATE';
interface Doc {
  id: string; title: string; category: string; description: string | null; customer: { id: string; name: string } | null; recordId: string | null;
  access: Access; accessRoles: string[]; expiresOn: string | null; expired: boolean; version: number; fileName: string; mimeType: string; size: number;
  uploadedBy: string | null; updatedBy: string | null; createdAt: string; updatedAt: string; canEdit: boolean;
}
type ListResponse = Paged<Doc> & { categories: string[]; canUpload: boolean };
interface Version { version: number; fileName: string; size: number; note: string | null; uploadedBy: string | null; createdAt: string }

const ROLE_CHOICES = [
  { slug: 'practice-manager', name: 'Practice Manager' },
  { slug: 'consultant', name: 'Consultant' },
  { slug: 'consulting-associate', name: 'Associate' },
  { slug: 'manager', name: 'Manager' },
  { slug: 'accountant', name: 'Accountant' },
  { slug: 'employee', name: 'Employee' },
];
const ACCESS_LABEL: Record<Access, string> = { ALL_STAFF: 'Everyone with document access', RESTRICTED: 'Only chosen roles', PRIVATE: 'Only me and managers' };
const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp';

export default function DocumentsPage() {
  return (
    <OpGate kind="DOCUMENTS">
      {(op) => (
        <Suspense fallback={null}>
          <DocumentsView label={op.label} icon={op.icon} description={op.description} />
        </Suspense>
      )}
    </OpGate>
  );
}

function DocumentsView({ label, icon, description }: { label: string; icon: string; description: string | null }) {
  const router = useRouter();
  const params = useSearchParams();
  const { lookups } = useLookups();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [clientId, setClientId] = useState('');
  const [expiry, setExpiry] = useState<'' | 'expired' | 'soon'>('');
  const [page, setPage] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(params.get('open'));
  const term = useDebounced(q);
  useEffect(() => setPage(1), [term, category, clientId, expiry]);
  const path = useMemo(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: '25' });
    if (term.trim()) sp.set('q', term.trim());
    if (category) sp.set('category', category);
    if (clientId) sp.set('clientId', clientId);
    if (expiry) sp.set('expiry', expiry);
    return `/consulting/documents?${sp}`;
  }, [page, term, category, clientId, expiry]);
  const { data, loading, error, forbidden, reload } = useApiData<ListResponse>(path);
  const { data: all } = useApiData<ListResponse>(openId && !data?.rows.some((d) => d.id === openId) ? '/consulting/documents?pageSize=100' : null);
  const openDoc = data?.rows.find((d) => d.id === openId) ?? all?.rows.find((d) => d.id === openId) ?? null;

  function open(id: string | null) {
    setOpenId(id);
    router.replace(id ? `/consulting/documents?open=${id}` : '/consulting/documents', { scroll: false });
  }

  return (
    <div>
      <OpTitle op={{ label, icon, description }} action={data?.canUpload ? <Button onClick={() => setUploading(true)}><Upload className="h-4 w-4" /> Upload document</Button> : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search title, file name…" />
        <Select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 w-full sm:w-44">
          <option value="">All categories</option>
          {data?.categories.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="h-9 w-full sm:w-48">
          <option value="">All clients</option>
          {lookups?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={expiry} onChange={(e) => setExpiry(e.target.value as typeof expiry)} className="h-9 w-full sm:w-44">
          <option value="">Any expiry</option>
          <option value="soon">Expires within 30 days</option>
          <option value="expired">Expired</option>
        </Select>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!!data && data.total === 0} emptyText={term || category || clientId || expiry ? 'No documents match.' : 'No documents yet.'}>
        {data && (
          <div className="space-y-3">
            <Table head={['Document', 'Category', 'Client', 'Version', 'Access', 'Expires', 'Updated']}>
              {data.rows.map((d) => (
                <tr key={d.id} onClick={() => open(d.id)} className="cursor-pointer hover:bg-slate-50">
                  <Td>
                    <div className="flex items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-slate-400" /><span className="font-medium text-slate-800">{d.title}</span></div>
                    <div className="pl-6 text-xs text-slate-500">{d.fileName} · {fmtBytes(d.size)}</div>
                  </Td>
                  <Td>{d.category}</Td>
                  <Td>{d.customer?.name ?? '—'}</Td>
                  <Td>v{d.version}</Td>
                  <Td><AccessBadge access={d.access} /></Td>
                  <Td className="whitespace-nowrap"><ExpiryBadge doc={d} /></Td>
                  <Td className="whitespace-nowrap text-xs">{fmtDateTime(d.updatedAt)}<div className="text-slate-400">{d.updatedBy ?? d.uploadedBy}</div></Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </div>
        )}
      </StateCard>
      {uploading && data && <UploadModal categories={data.categories} onClose={() => setUploading(false)} onSaved={(d) => { setUploading(false); void reload(); open(d.id); }} />}
      {openDoc && <DocumentDrawer doc={openDoc} categories={data?.categories ?? []} onClose={() => open(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function ExpiryBadge({ doc }: { doc: Pick<Doc, 'expiresOn' | 'expired'> }) {
  if (!doc.expiresOn) return <span className="text-xs text-slate-400">—</span>;
  const soon = !doc.expired && new Date(`${doc.expiresOn}T00:00:00`).getTime() - Date.now() < 30 * 86_400_000;
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', doc.expired ? 'bg-red-50 text-red-700' : soon ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-600')}>
      {doc.expired ? 'Expired ' : ''}{fmtDate(doc.expiresOn)}
    </span>
  );
}

function AccessBadge({ access }: { access: Access }) {
  const Icon = access === 'ALL_STAFF' ? Users : Lock;
  return <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium', access === 'ALL_STAFF' ? 'bg-slate-100 text-slate-600' : access === 'RESTRICTED' ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-700')}><Icon className="h-3 w-3" /> {access === 'ALL_STAFF' ? 'Shared' : access === 'RESTRICTED' ? 'Restricted' : 'Private'}</span>;
}

function AccessFields({ access, roles, onAccess, onRoles }: { access: Access; roles: string[]; onAccess: (a: Access) => void; onRoles: (r: string[]) => void }) {
  return (
    <>
      <Field label="Who can open it">
        <Select value={access} onChange={(e) => onAccess(e.target.value as Access)}>
          {(Object.keys(ACCESS_LABEL) as Access[]).map((a) => <option key={a} value={a}>{ACCESS_LABEL[a]}</option>)}
        </Select>
      </Field>
      {access === 'RESTRICTED' && (
        <Field label="Roles allowed" hint="People who see every record (owners, admins, practice managers) can always open it.">
          <div className="flex flex-wrap gap-2">
            {ROLE_CHOICES.map((r) => (
              <label key={r.slug} className={cn('cursor-pointer rounded-full border px-3 py-1 text-xs font-medium', roles.includes(r.slug) ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600')}>
                <input type="checkbox" className="sr-only" checked={roles.includes(r.slug)} onChange={(e) => onRoles(e.target.checked ? [...roles, r.slug] : roles.filter((x) => x !== r.slug))} />
                {r.name}
              </label>
            ))}
          </div>
        </Field>
      )}
    </>
  );
}

function UploadModal({ categories, onClose, onSaved }: { categories: string[]; onClose: () => void; onSaved: (d: Doc) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Other');
  const [description, setDescription] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [access, setAccess] = useState<Access>('ALL_STAFF');
  const [roles, setRoles] = useState<string[]>([]);
  const [expiresOn, setExpiresOn] = useState('');
  const { busy, error, run, setError } = useAction();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError('Choose a file');
    if (file.size > 15 * 1024 * 1024) return setError('Files can be up to 15 MB');
    const form = new FormData();
    form.append('file', file);
    form.append('title', title.trim() || file.name);
    form.append('category', category.trim() || 'Other');
    if (description.trim()) form.append('description', description.trim());
    if (customerId) form.append('customerId', customerId);
    form.append('access', access);
    if (access === 'RESTRICTED') form.append('accessRoles', roles.join(','));
    if (expiresOn) form.append('expiresOn', expiresOn);
    const saved = await run(() => apiUpload<Doc>('/consulting/documents', form));
    if (saved) onSaved(saved);
  }

  return (
    <Modal open onClose={onClose} title="Upload document" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="upload-form" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</Button></>}>
      <form id="upload-form" onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <Field label="File *" hint="PDF, Word, Excel, JPG, PNG or WEBP, up to 15 MB.">
          <input ref={fileRef} type="file" accept={ACCEPT} onChange={(e) => { const f = e.target.files?.[0] ?? null; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '')); }} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-700" />
        </Field>
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <Input list="doc-categories" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={60} />
            <datalist id="doc-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Client"><ClientSelect value={customerId} onChange={setCustomerId} /></Field>
          <Field label="Expiry date" hint="Contracts, licences, IDs: the uploader is reminded 30 days before."><Input type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} /></Field>
        </div>
        <Field label="Description"><Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} /></Field>
        <AccessFields access={access} roles={roles} onAccess={setAccess} onRoles={setRoles} />
      </form>
    </Modal>
  );
}

function DocumentDrawer({ doc, categories, onClose, onChanged }: { doc: Doc; categories: string[]; onClose: () => void; onChanged: () => void }) {
  const { data: versions, reload: reloadVersions } = useApiData<Version[]>(`/consulting/documents/${doc.id}/versions`);
  const [f, setF] = useState({ title: doc.title, category: doc.category, description: doc.description ?? '', customerId: doc.customer?.id ?? '', expiresOn: doc.expiresOn ?? '' });
  const [access, setAccess] = useState<Access>(doc.access);
  const [roles, setRoles] = useState<string[]>(doc.accessRoles);
  const [note, setNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();
  useEffect(() => { setF({ title: doc.title, category: doc.category, description: doc.description ?? '', customerId: doc.customer?.id ?? '', expiresOn: doc.expiresOn ?? '' }); setAccess(doc.access); setRoles(doc.accessRoles); }, [doc]);

  async function save() {
    if (await run(() => api(`/consulting/documents/${doc.id}`, { method: 'PATCH', body: { title: f.title.trim(), category: f.category.trim() || 'Other', description: f.description.trim() || null, customerId: f.customerId || null, expiresOn: f.expiresOn || null, access, accessRoles: access === 'RESTRICTED' ? roles : [] } }))) onChanged();
  }
  async function newVersion(file: File) {
    const form = new FormData();
    form.append('file', file);
    if (note.trim()) form.append('note', note.trim());
    if (await run(() => apiUpload(`/consulting/documents/${doc.id}/versions`, form))) { setNote(''); onChanged(); void reloadVersions(); }
  }
  async function remove() {
    if (!window.confirm(`Delete “${doc.title}” and all ${doc.version} version(s)?`)) return;
    if (await run(() => api(`/consulting/documents/${doc.id}`, { method: 'DELETE' }))) { onChanged(); onClose(); }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={<div><div className="text-xs font-medium uppercase tracking-wide text-slate-400">{doc.category} · v{doc.version}</div><div>{doc.title}</div></div>}
      footer={
        <>
          {doc.canEdit && <Button variant="ghost" className="mr-auto text-red-600" onClick={remove} disabled={busy}><Trash2 className="h-4 w-4" /> Delete</Button>}
          <Button variant="secondary" onClick={() => run(() => downloadFile(`/consulting/documents/${doc.id}/download`, doc.fileName))}><Download className="h-4 w-4" /> Download</Button>
          {doc.canEdit && <Button onClick={save} disabled={busy}>Save</Button>}
        </>
      }
    >
      <div className="space-y-5 text-sm">
        <ErrorNote error={error} />
        {doc.recordId && <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">Attached to an operation record.</p>}
        {doc.canEdit ? (
          <div className="space-y-4">
            <Field label="Title"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={160} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Category">
                <Input list="doc-categories-edit" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} maxLength={60} />
                <datalist id="doc-categories-edit">{categories.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Client"><ClientSelect value={f.customerId} onChange={(v) => setF({ ...f, customerId: v })} /></Field>
              <Field label="Expiry date"><Input type="date" value={f.expiresOn} onChange={(e) => setF({ ...f, expiresOn: e.target.value })} /></Field>
            </div>
            <Field label="Description"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={1000} /></Field>
            <AccessFields access={access} roles={roles} onAccess={setAccess} onRoles={setRoles} />
          </div>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            <div><dt className="text-xs text-slate-400">Client</dt><dd>{doc.customer ? <Link href={`/consulting/clients/${doc.customer.id}`} className="text-brand-700 hover:underline">{doc.customer.name}</Link> : '—'}</dd></div>
            <div><dt className="text-xs text-slate-400">Access</dt><dd><AccessBadge access={doc.access} /></dd></div>
            <div><dt className="text-xs text-slate-400">Expires</dt><dd><ExpiryBadge doc={doc} /></dd></div>
            {doc.description && <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Description</dt><dd className="whitespace-pre-wrap">{doc.description}</dd></div>}
          </dl>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Version history</h3>
          {doc.canEdit && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What changed (optional)" maxLength={300} className="h-9 flex-1" />
              <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void newVersion(file); e.target.value = ''; }} />
              <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}><Upload className="h-4 w-4" /> Upload new version</Button>
            </div>
          )}
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {versions?.map((v) => (
              <li key={v.version} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-800">v{v.version} · {v.fileName}</div>
                  <div className="text-xs text-slate-500">{fmtBytes(v.size)} · {v.uploadedBy ?? '—'} · {fmtDateTime(v.createdAt)}{v.note ? ` · ${v.note}` : ''}</div>
                </div>
                <button onClick={() => run(() => downloadFile(`/consulting/documents/${doc.id}/download?version=${v.version}`, v.fileName))} className="text-slate-500 hover:text-brand-700" title={`Download v${v.version}`}><Download className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Drawer>
  );
}
