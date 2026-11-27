'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { EXPENSE_CATEGORIES, Expense, PAYMENT_METHODS } from '@/lib/dept-types';
import { useProjectOptions } from '@/lib/lookups';
import { Button, Card, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, StateCard, Table, Td, clean, fmtDate, localDay, useAction, useApiData, useMoney } from '@/components/kit';

export default function ExpensesPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('finance.expense.manage');
  const money = useMoney();
  const projects = useProjectOptions();
  const [projectId, setProjectId] = useState('');
  const [category, setCategory] = useState('');
  const qs = new URLSearchParams({ ...(projectId ? { projectId } : {}), ...(category ? { category } : {}) }).toString();
  const { data, loading, error, forbidden, reload } = useApiData<Expense[]>(`/finance/expenses${qs ? `?${qs}` : ''}`);
  const [open, setOpen] = useState(false);
  const empty = { category: 'Equipment', amount: '', date: localDay(), projectId: '', vendor: '', description: '', paymentMethod: 'Bank transfer' };
  const [form, setForm] = useState(empty);
  const { busy, error: actionError, run } = useAction();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => api('/finance/expenses', { method: 'POST', body: clean(form, ['amount']) }))) {
      setOpen(false);
      setForm(empty);
      void reload();
    }
  }
  async function remove(id: string) {
    if (await run(() => api(`/finance/expenses/${id}`, { method: 'DELETE' }))) void reload();
  }
  const total = (data ?? []).reduce((s, x) => s + x.amount, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="h-9 w-60" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">All projects</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
        <Select className="h-9 w-44" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </Select>
        <Card className="px-4 py-2 text-sm">Total: <span className="font-bold text-slate-900">{money(total)}</span></Card>
        <div className="flex-1" />
        {canManage && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> Add expense</Button>}
      </div>
      <p className="text-xs text-slate-400">Materials issued from stock and labour from attendance are costed automatically — record only other spend here (equipment hire, subcontractors, permits, overheads…).</p>
      <ErrorNote error={actionError} />
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No expenses recorded.">
        <Table head={['Date', 'Category', 'Description', 'Vendor', 'Project', 'Paid via', 'Amount', '']}>
          {data?.map((x) => (
            <tr key={x.id}>
              <Td>{fmtDate(x.date)}</Td>
              <Td className="font-medium text-slate-800">{x.category}</Td>
              <Td>{x.description ?? '—'}</Td>
              <Td>{x.vendor ?? '—'}</Td>
              <Td className="text-xs">{x.project ? `${x.project.code} · ${x.project.name}` : 'General'}</Td>
              <Td className="text-xs">{x.paymentMethod ?? '—'}</Td>
              <Td className="font-semibold text-slate-900">{money(x.amount)}</Td>
              <Td>{canManage && <button onClick={() => remove(x.id)} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>

      <Modal open={open} onClose={() => setOpen(false)} title="Add expense">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Category">
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Amount"><Input required type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Date"><Input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Project / site">
            <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">— General / office —</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Vendor"><Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></Field>
          <Field label="Paid via">
            <Select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
              {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
            </Select>
          </Field>
          <Field label="Description" className="sm:col-span-2"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="sm:col-span-2"><ErrorNote error={actionError} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
