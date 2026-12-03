'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { PlatformRole, PlatformStaff, RoleTemplateDetail, RoleTemplateRow } from '@/lib/types';
import { Badge, Button, Card, Input, Label, Modal, PasswordInput, Select, Textarea } from '@/components/ui';
import { AdminTable, ListState, StatusChip, cellClass, formatDateTime, rowClass } from '../admin-kit';
import { productName, usePlatformMe } from '../portal-kit';

const nice = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');

/** Roles & Access (platform Super Admin): staff roles and customer role templates. */
export default function AdminAccessPage() {
  const [tab, setTab] = useState<'staff' | 'templates'>('staff');
  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-slate-200">
        {([['staff', 'Platform staff'], ['templates', 'Customer role templates']] as const).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn('-mb-px border-b-2 px-4 py-2 text-sm font-medium', tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'staff' ? <StaffTab /> : <TemplatesTab />}
    </div>
  );
}

// ── Platform staff ───────────────────────────────────────────────────────────
function StaffTab() {
  const { me, can } = usePlatformMe();
  const { user } = useSession();
  const [rows, setRows] = useState<PlatformStaff[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', password: '', role: 'SUPPORT' as PlatformRole });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);

  const load = useCallback(() => {
    apiGlobal<PlatformStaff[]>('/admin/staff').then(setRows).catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  useEffect(load, [load]);

  async function create() {
    setBusy(true);
    setFormError(null);
    try {
      await apiGlobal('/admin/staff', { method: 'POST', body: form });
      setAdding(false);
      setForm({ firstName: '', lastName: '', email: '', password: '', role: 'SUPPORT' });
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not add');
    } finally {
      setBusy(false);
    }
  }

  async function update(id: string, body: { role?: PlatformRole; status?: 'ACTIVE' | 'SUSPENDED' }) {
    setRowError(null);
    try {
      const updated = await apiGlobal<PlatformStaff>(`/admin/staff/${id}`, { method: 'PATCH', body });
      setRows((r) => r?.map((s) => (s.id === id ? updated : s)) ?? r);
    } catch (e) {
      setRowError(e instanceof Error ? e.message : 'Could not update');
    }
  }

  const roles = me?.roles ?? [];
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {roles.map((r) => (
          <Card key={r.key} className={cn('p-4', me?.role === r.key && 'ring-1 ring-brand-500')}>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900">{r.name}</span>
              {me?.role === r.key && <Badge className="bg-brand-50 text-brand-700">You</Badge>}
            </div>
            <p className="mt-1 text-xs text-slate-500">{r.description}</p>
          </Card>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-700">Super Admin team</h2>
        {can('staff') && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus className="mr-1 h-4 w-4" /> Add staff
          </Button>
        )}
      </div>
      {rowError && <p className="text-sm text-red-600">{rowError}</p>}
      <Card>
        <ListState loading={!rows && !error} error={error} empty={rows?.length === 0} emptyText="No staff." onRetry={load}>
          <AdminTable minWidth={720} head={['Name', 'Email', 'Role', 'Status', 'Last login', '']}>
            {(rows ?? []).map((s) => {
              const self = s.id === user?.id;
              const editable = can('staff') && !self;
              return (
                <tr key={s.id} className={rowClass}>
                  <td className={`${cellClass} font-medium text-slate-800`}>
                    {s.firstName} {s.lastName} {self && <span className="text-xs text-slate-400">(you)</span>}
                  </td>
                  <td className={`${cellClass} break-all text-slate-600`}>{s.email}</td>
                  <td className={cellClass}>
                    {editable ? (
                      <Select value={s.platformRole} onChange={(e) => void update(s.id, { role: e.target.value as PlatformRole })} className="h-8 w-32 text-sm">
                        {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
                      </Select>
                    ) : (
                      <span className="text-slate-700">{roles.find((r) => r.key === s.platformRole)?.name ?? nice(s.platformRole)}</span>
                    )}
                  </td>
                  <td className={cellClass}><StatusChip status={s.status} label={s.status === 'SUSPENDED' ? 'Deactivated' : undefined} /></td>
                  <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{s.lastLoginAt ? formatDateTime(s.lastLoginAt) : 'Never'}</td>
                  <td className={`${cellClass} text-right`}>
                    {editable && (
                      <Button size="sm" variant="secondary" onClick={() => void update(s.id, { status: s.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}>
                        {s.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </AdminTable>
        </ListState>
      </Card>

      <Modal
        open={adding}
        onClose={() => !busy && setAdding(false)}
        title="Add Super Admin staff"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button>
            <Button onClick={() => void create()} disabled={busy || !form.email || !form.firstName || form.password.length < 12}>{busy ? 'Adding…' : 'Add staff'}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><Label>First name</Label><Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></div>
            <div><Label>Last name</Label><Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></div>
          </div>
          <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div>
            <Label>Temporary password (12+ characters)</Label>
            <PasswordInput value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" />
          </div>
          <div>
            <Label>Role</Label>
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as PlatformRole })}>
              {roles.map((r) => <option key={r.key} value={r.key}>{r.name} — {r.description}</option>)}
            </Select>
          </div>
          <p className="text-xs text-slate-500">They sign in at /superadmin. Share the password privately; it isn&apos;t shown again.</p>
          {formError && <p className="text-sm text-red-600">{formError}</p>}
        </div>
      </Modal>
    </div>
  );
}

// ── Customer role templates ──────────────────────────────────────────────────
function TemplatesTab() {
  const { can } = usePlatformMe();
  const [rows, setRows] = useState<RoleTemplateRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    apiGlobal<RoleTemplateRow[]>('/admin/role-templates').then(setRows).catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-slate-500">
          The default roles every new business starts with. Edit a template, then use <span className="font-medium text-slate-700">Apply to businesses</span> to update existing businesses too.
        </p>
        {can('catalog') && (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="mr-1 h-4 w-4" /> New template
          </Button>
        )}
      </div>
      <Card>
        <ListState loading={!rows && !error} error={error} empty={rows?.length === 0} emptyText="No templates." onRetry={load}>
          <AdminTable minWidth={720} head={['Role', 'For', 'Permissions', 'Businesses using it', '']}>
            {(rows ?? []).map((r) => (
              <tr key={r.id} className={rowClass}>
                <td className={cellClass}>
                  <div className="font-medium text-slate-800">{r.name}</div>
                  <div className="text-xs text-slate-400">{r.description ?? r.slug}</div>
                  {r.permissionsEditedAt && <Badge className="mt-1 bg-amber-50 text-amber-700">Edited by Super Admin</Badge>}
                </td>
                <td className={`${cellClass} text-slate-600`}>{r.products.length ? r.products.map(productName).join(', ') : 'Every business'}</td>
                <td className={`${cellClass} text-slate-600`}>{r.permissions}</td>
                <td className={`${cellClass} text-slate-600`}>{r.businesses}</td>
                <td className={`${cellClass} text-right`}>
                  <Button size="sm" variant="secondary" onClick={() => setOpenId(r.id)}>{can('catalog') ? 'Edit' : 'View'}</Button>
                </td>
              </tr>
            ))}
          </AdminTable>
        </ListState>
      </Card>
      {(openId || creating) && (
        <TemplateEditor
          id={openId}
          canEdit={can('catalog')}
          onClose={() => {
            setOpenId(null);
            setCreating(false);
          }}
          onSaved={load}
        />
      )}
    </div>
  );
}

function TemplateEditor({ id, canEdit, onClose, onSaved }: { id: string | null; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
  const [detail, setDetail] = useState<RoleTemplateDetail | null>(null);
  const [catalog, setCatalog] = useState<RoleTemplateDetail['catalog']>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [keys, setKeys] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    // A new template borrows the permission catalog from any existing template.
    const load = async () => {
      if (id) {
        const d = await apiGlobal<RoleTemplateDetail>(`/admin/role-templates/${id}`);
        setDetail(d);
        setCatalog(d.catalog);
        setName(d.name);
        setDescription(d.description ?? '');
        setKeys(new Set(d.permissions));
      } else {
        const list = await apiGlobal<RoleTemplateRow[]>('/admin/role-templates');
        if (list[0]) setCatalog((await apiGlobal<RoleTemplateDetail>(`/admin/role-templates/${list[0].id}`)).catalog);
      }
    };
    load().catch((e) => setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not load' }));
  }, [id]);

  const groups = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const m = new Map<string, RoleTemplateDetail['catalog']>();
    for (const p of catalog) {
      if (f && !p.key.toLowerCase().includes(f) && !(p.description ?? '').toLowerCase().includes(f)) continue;
      m.set(p.department, [...(m.get(p.department) ?? []), p]);
    }
    return [...m];
  }, [catalog, filter]);

  const toggle = (k: string, on: boolean) =>
    setKeys((s) => {
      const n = new Set(s);
      if (on) n.add(k);
      else n.delete(k);
      return n;
    });

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const body = { name: name.trim(), description: description.trim(), permissionKeys: [...keys] };
      if (id) await apiGlobal(`/admin/role-templates/${id}`, { method: 'PUT', body });
      else await apiGlobal('/admin/role-templates', { method: 'POST', body });
      onSaved();
      if (id) setMsg({ ok: true, text: 'Saved. New businesses get this; use Apply to update existing ones.' });
      else onClose();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save' });
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!id) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiGlobal<{ added: number; updated: number }>(`/admin/role-templates/${id}/apply`, { method: 'POST' });
      setMsg({ ok: true, text: `Applied: ${r.updated} business role${r.updated === 1 ? '' : 's'} updated, ${r.added} added.` });
      onSaved();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not apply' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      size="lg"
      onClose={() => !busy && onClose()}
      title={id ? `Role template · ${detail?.name ?? ''}` : 'New role template'}
      footer={
        canEdit ? (
          <>
            {id && <Button variant="secondary" className="mr-auto" onClick={() => void apply()} disabled={busy}>Apply to businesses</Button>}
            <Button variant="secondary" onClick={onClose} disabled={busy}>Close</Button>
            <Button onClick={() => void save()} disabled={busy || name.trim().length < 2}>{busy ? 'Saving…' : 'Save template'}</Button>
          </>
        ) : undefined
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div><Label>Name</Label><Input value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} /></div>
          <div><Label>Search permissions</Label><Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="e.g. lead, invoice…" /></div>
        </div>
        <div><Label>Description</Label><Textarea rows={2} value={description} disabled={!canEdit} onChange={(e) => setDescription(e.target.value)} /></div>
        <div className="text-xs text-slate-500">{keys.size} of {catalog.length} permissions selected</div>
        <div className="max-h-[45vh] space-y-3 overflow-y-auto rounded-lg border border-slate-100 p-3">
          {groups.map(([dept, perms]) => {
            const all = perms.every((p) => keys.has(p.key));
            return (
              <section key={dept}>
                <div className="mb-1 flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{nice(dept)}</h4>
                  {canEdit && (
                    <button type="button" className="text-xs font-medium text-brand-700" onClick={() => perms.forEach((p) => toggle(p.key, !all))}>
                      {all ? 'Clear all' : 'Select all'}
                    </button>
                  )}
                </div>
                <div className="grid gap-1 sm:grid-cols-2">
                  {perms.map((p) => (
                    <label key={p.key} className="flex items-start gap-2 text-sm text-slate-700" title={p.description ?? undefined}>
                      <input type="checkbox" className="mt-1" disabled={!canEdit} checked={keys.has(p.key)} onChange={(e) => toggle(p.key, e.target.checked)} />
                      <span className="break-all">{p.key}</span>
                    </label>
                  ))}
                </div>
              </section>
            );
          })}
          {groups.length === 0 && <p className="text-sm text-slate-400">{catalog.length ? 'No permissions match.' : 'Loading…'}</p>}
        </div>
        {msg && <p className={cn('text-sm', msg.ok ? 'text-emerald-600' : 'text-red-600')}>{msg.text}</p>}
      </div>
    </Modal>
  );
}
