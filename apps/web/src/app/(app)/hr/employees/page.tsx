'use client';

import { useState } from 'react';
import { KeyRound, Pencil, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { isConstruction } from '@/lib/products';
import { Employee } from '@/lib/dept-types';
import { useProjectOptions } from '@/lib/lookups';
import { Role } from '@/lib/types';
import { Badge, Button, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, clean, dateInput, useAction, useApiData, useMoney } from '@/components/kit';

const TRADES = ['Site Engineer', 'Site Supervisor', 'Mason', 'Carpenter', 'Bar Bender', 'Electrician', 'Plumber', 'Painter', 'Welder', 'Helper', 'Driver', 'Storekeeper'];
const WAGE_LABEL = { MONTHLY: '/ month', DAILY: '/ day', HOURLY: '/ hour' } as const;

type Form = {
  name: string; code: string; phone: string; email: string; designation: string; department: string;
  wageType: string; wageRate: string; joinDate: string; projectId: string; status: string;
};
const EMPTY: Form = { name: '', code: '', phone: '', email: '', designation: '', department: '', wageType: 'MONTHLY', wageRate: '', joinDate: '', projectId: '', status: 'ACTIVE' };

export default function EmployeesPage() {
  const { activeBusiness, hasPermission } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const construction = isConstruction(activeBusiness?.industryKey);
  const canManage = hasPermission('hr.employee.manage');
  const canLogin = canManage && hasPermission('platform.member.manage');
  const money = useMoney();
  const projects = useProjectOptions();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const qs = new URLSearchParams({ ...(q ? { q } : {}), ...(status ? { status } : {}) }).toString();
  const { data, loading, error, forbidden, reload } = useApiData<Employee[]>(`/hr/employees?${qs}`);
  const { data: roles } = useApiData<Role[]>(canLogin ? '/rbac/roles' : null);

  const [editing, setEditing] = useState<Employee | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [loginFor, setLoginFor] = useState<Employee | null>(null);
  const [login, setLogin] = useState({ email: '', password: '', roleId: '' });
  const { busy, error: actionError, run, setError } = useAction();

  function open(e: Employee | 'new') {
    setError(null);
    setEditing(e);
    setForm(
      e === 'new'
        ? { ...EMPTY, wageType: construction ? 'DAILY' : 'MONTHLY' }
        : {
            name: e.name, code: e.code ?? '', phone: e.phone ?? '', email: e.email ?? '', designation: e.designation ?? '',
            department: e.department ?? '', wageType: e.wageType, wageRate: String(e.wageRate), joinDate: dateInput(e.joinDate),
            projectId: e.projectId ?? '', status: e.status,
          },
    );
  }
  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    const isNew = editing === 'new';
    const { status: st, ...rest } = form;
    const body = isNew
      ? clean(rest, ['wageRate'])
      : { ...clean(form, ['wageRate']), projectId: form.projectId || null, joinDate: form.joinDate || null, email: form.email || null };
    const ok = await run(() =>
      api(isNew ? '/hr/employees' : `/hr/employees/${(editing as Employee).id}`, { method: isNew ? 'POST' : 'PATCH', body }),
    );
    if (ok) { setEditing(null); void reload(); }
    void st;
  }
  async function createLogin(ev: React.FormEvent) {
    ev.preventDefault();
    const ok = await run(() => api(`/hr/employees/${loginFor!.id}/login`, { method: 'POST', body: clean(login) }));
    if (ok) { setLoginFor(null); void reload(); }
  }
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input className="h-9 w-60 pl-9" placeholder="Search name, trade, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Select className="h-9 w-36" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option><option value="">All</option>
        </Select>
        <div className="flex-1" />
        {canManage && <Button onClick={() => open('new')}><Plus className="h-4 w-4" /> Add person</Button>}
      </div>

      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText={`No ${terms.employees.toLowerCase()} yet.`}>
        <Table head={['Name', construction ? 'Trade' : 'Designation', construction ? 'Current site' : 'Project', 'Wage', 'Login', 'Status', '']}>
          {data?.map((e) => (
            <tr key={e.id}>
              <Td><div className="font-medium text-slate-800">{e.name}</div><div className="text-xs text-slate-400">{[e.code, e.phone].filter(Boolean).join(' · ')}</div></Td>
              <Td>{e.designation ?? '—'}</Td>
              <Td>{e.project ? `${e.project.code} · ${e.project.name}` : '—'}</Td>
              <Td className="whitespace-nowrap">{money(e.wageRate)} <span className="text-xs text-slate-400">{WAGE_LABEL[e.wageType]}</span></Td>
              <Td>{e.user ? <Badge className="bg-emerald-50 text-emerald-700">{e.user.email}</Badge> : <span className="text-xs text-slate-400">No login</span>}</Td>
              <Td><StatusBadge status={e.status} /></Td>
              <Td className="whitespace-nowrap text-right">
                {canLogin && !e.user && (
                  <button title="Give app login" onClick={() => { setError(null); setLogin({ email: e.email ?? '', password: '', roleId: '' }); setLoginFor(e); }} className="p-1 text-slate-400 hover:text-brand-600">
                    <KeyRound className="h-4 w-4" />
                  </button>
                )}
                {canManage && <button title="Edit" onClick={() => open(e)} className="p-1 text-slate-400 hover:text-brand-600"><Pencil className="h-4 w-4" /></button>}
              </Td>
            </tr>
          ))}
        </Table>
      </StateCard>

      <Modal open={!!editing} onClose={() => setEditing(null)} size="lg" title={editing === 'new' ? 'Add person' : 'Edit person'}>
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><Input required value={form.name} onChange={set('name')} /></Field>
          <Field label="Employee code"><Input value={form.code} onChange={set('code')} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={set('phone')} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={set('email')} /></Field>
          <Field label={construction ? 'Trade' : 'Designation'}>
            <Input list="trades" value={form.designation} onChange={set('designation')} />
            <datalist id="trades">{TRADES.map((t) => <option key={t} value={t} />)}</datalist>
          </Field>
          <Field label="Department"><Input value={form.department} onChange={set('department')} placeholder={construction ? 'Site / Office' : ''} /></Field>
          <Field label="Wage type">
            <Select value={form.wageType} onChange={set('wageType')}>
              <option value="MONTHLY">Monthly salary</option><option value="DAILY">Daily wage</option><option value="HOURLY">Hourly</option>
            </Select>
          </Field>
          <Field label={`Rate ${WAGE_LABEL[form.wageType as keyof typeof WAGE_LABEL]}`}><Input type="number" min={0} value={form.wageRate} onChange={set('wageRate')} /></Field>
          <Field label={construction ? 'Assigned site' : 'Assigned project'}>
            <Select value={form.projectId} onChange={set('projectId')}>
              <option value="">— None —</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Joining date"><Input type="date" value={form.joinDate} onChange={set('joinDate')} /></Field>
          {editing !== 'new' && (
            <Field label="Status">
              <Select value={form.status} onChange={set('status')}><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></Select>
            </Field>
          )}
          <div className="sm:col-span-2"><ErrorNote error={actionError} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={!!loginFor} onClose={() => setLoginFor(null)} title={`App login for ${loginFor?.name ?? ''}`}>
        <form onSubmit={createLogin} className="space-y-4">
          <p className="text-sm text-slate-500">Optional — site crew don’t need a login for attendance. Share the password with them; they can sign in right away.</p>
          <Field label="Email"><Input required type="email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} /></Field>
          <Field label="Starting password"><Input required minLength={8} value={login.password} onChange={(e) => setLogin({ ...login, password: e.target.value })} /></Field>
          <Field label="Role">
            <Select value={login.roleId} onChange={(e) => setLogin({ ...login, roleId: e.target.value })}>
              <option value="">Employee (default)</option>
              {roles?.filter((r) => !['owner', 'client', 'employee'].includes(r.slug)).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
          <ErrorNote error={actionError} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLoginFor(null)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Creating…' : 'Create login'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
