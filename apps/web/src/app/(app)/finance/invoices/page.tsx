'use client';

import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Invoice, InvoiceItem, invoiceDisplayStatus } from '@/lib/dept-types';
import { useCustomerOptions, useProjectOptions } from '@/lib/lookups';
import { Button, Card, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, StatusBadge, Table, Td, fmtDate, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { PaymentModal } from '../payment-modal';

function addDays(day: string, n: number) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

export default function InvoicesPage() {
  const { hasPermission } = useSession();
  const canManage = hasPermission('finance.invoice.manage');
  const money = useMoney();
  const [status, setStatus] = useState('');
  const { data, loading, error, forbidden, reload } = useApiData<Invoice[]>(`/finance/invoices${status ? `?status=${status}` : ''}`);
  const [creating, setCreating] = useState(false);
  const [viewId, setViewId] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select className="h-9 w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All invoices</option>
          {['DRAFT', 'SENT', 'PARTIAL', 'PAID', 'VOID'].map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
        </Select>
        <div className="flex-1" />
        {canManage && <Button onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New invoice</Button>}
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden} empty={data?.length === 0} emptyText="No invoices yet.">
        <Table head={['Number', 'Customer', 'Project', 'Issued', 'Due', 'Total', 'Balance', 'Status']}>
          {data?.map((inv) => (
            <tr key={inv.id} onClick={() => setViewId(inv.id)} className="cursor-pointer hover:bg-slate-50">
              <Td className="font-semibold text-brand-700">{inv.number}</Td>
              <Td className="text-slate-800">{inv.customer.name}</Td>
              <Td className="text-xs">{inv.project ? `${inv.project.code} · ${inv.project.name}` : '—'}</Td>
              <Td>{fmtDate(inv.issueDate)}</Td>
              <Td>{fmtDate(inv.dueDate)}</Td>
              <Td className="font-medium text-slate-800">{money(inv.total)}</Td>
              <Td>{inv.status === 'VOID' ? '—' : money(inv.total - inv.amountPaid)}</Td>
              <Td><StatusBadge status={invoiceDisplayStatus(inv)} /></Td>
            </tr>
          ))}
        </Table>
      </StateCard>
      {creating && <InvoiceForm onClose={() => setCreating(false)} onSaved={(id) => { setCreating(false); void reload(); setViewId(id); }} />}
      {viewId && <InvoiceView id={viewId} onClose={() => setViewId(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function InvoiceForm({ onClose, onSaved }: { onClose: () => void; onSaved: (id: string) => void }) {
  const money = useMoney();
  const { options: customers } = useCustomerOptions();
  const projects = useProjectOptions();
  const today = localDay();
  const [form, setForm] = useState({ customerId: '', projectId: '', issueDate: today, dueDate: addDays(today, 15), taxRate: '18', notes: '' });
  const [items, setItems] = useState<{ description: string; quantity: string; rate: string }[]>([{ description: '', quantity: '1', rate: '' }]);
  const { busy, error, run } = useAction();

  const parsed: InvoiceItem[] = items.map((i) => ({ description: i.description, quantity: Number(i.quantity) || 0, rate: Number(i.rate) || 0 }));
  const subtotal = Math.round(parsed.reduce((s, i) => s + i.quantity * i.rate, 0));
  const tax = Math.round((subtotal * (Number(form.taxRate) || 0)) / 100);

  async function save(status: 'DRAFT' | 'SENT') {
    const inv = await run(() =>
      api<{ id: string }>('/finance/invoices', {
        method: 'POST',
        body: {
          customerId: form.customerId,
          ...(form.projectId ? { projectId: form.projectId } : {}),
          issueDate: form.issueDate,
          ...(form.dueDate ? { dueDate: form.dueDate } : {}),
          taxRate: Number(form.taxRate) || 0,
          ...(form.notes ? { notes: form.notes } : {}),
          items: parsed,
          status,
        },
      }),
    );
    if (inv) onSaved(inv.id);
  }

  return (
    <Modal open onClose={onClose} size="lg" title="New invoice">
      <form onSubmit={(e) => { e.preventDefault(); void save('SENT'); }} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer / client">
            <Select required value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value, projectId: '' })}>
              <option value="">Select…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label="Project">
            <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">— None —</option>
              {projects.filter((p) => !p.customerId || p.customerId === form.customerId).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Issue date"><Input required type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} /></Field>
          <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-12 gap-2 text-xs font-medium uppercase text-slate-400">
            <span className="col-span-7">Description</span><span className="col-span-2">Qty</span><span className="col-span-3">Rate</span>
          </div>
          {items.map((it, i) => (
            <div key={i} className="grid grid-cols-12 gap-2">
              <Input required className="col-span-7 h-9" value={it.description} placeholder="e.g. Stage 4 – First floor slab"
                onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <Input required type="number" min={0} step="any" className="col-span-2 h-9" value={it.quantity}
                onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
              <div className="col-span-3 flex gap-1">
                <Input required type="number" min={0} className="h-9" value={it.rate}
                  onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} />
                {items.length > 1 && (
                  <button type="button" onClick={() => setItems(items.filter((_, j) => j !== i))} className="text-slate-300 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                )}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setItems([...items, { description: '', quantity: '1', rate: '' }])} className="text-sm font-medium text-brand-600">+ Add line</button>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4">
          <Field label="Tax %" className="w-28"><Input type="number" min={0} max={100} step="any" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} /></Field>
          <div className="text-right text-sm">
            <div className="text-slate-500">Subtotal {money(subtotal)} · Tax {money(tax)}</div>
            <div className="text-lg font-bold text-slate-900">Total {money(subtotal + tax)}</div>
          </div>
        </div>
        <Field label="Notes"><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Bank details, terms…" /></Field>
        <ErrorNote error={error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="secondary" disabled={busy || !form.customerId} onClick={() => save('DRAFT')}>Save draft</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : 'Issue invoice'}</Button>
        </div>
      </form>
    </Modal>
  );
}

function InvoiceView({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const { hasPermission } = useSession();
  const money = useMoney();
  const { data: inv, reload } = useApiData<Invoice>(`/finance/invoices/${id}`);
  const [paying, setPaying] = useState(false);
  const { busy, error, run } = useAction();

  async function patch(body: Record<string, unknown>) {
    if (await run(() => api(`/finance/invoices/${id}`, { method: 'PATCH', body }))) { void reload(); onChanged(); }
  }
  async function remove() {
    if (await run(() => api(`/finance/invoices/${id}`, { method: 'DELETE' }))) { onChanged(); onClose(); }
  }
  async function removePayment(pid: string) {
    if (await run(() => api(`/finance/payments/${pid}`, { method: 'DELETE' }))) { void reload(); onChanged(); }
  }
  const canManage = hasPermission('finance.invoice.manage');
  const canPay = hasPermission('finance.payment.manage');

  return (
    <Modal open onClose={onClose} size="lg" title={inv ? `Invoice ${inv.number}` : 'Invoice'}>
      {!inv ? (
        <p className="py-6 text-center text-sm text-slate-400">Loading…</p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between gap-4">
            <div>
              <div className="text-xs uppercase text-slate-400">Billed to</div>
              <div className="font-semibold text-slate-900">{inv.customer.name}</div>
              {inv.customer.address && <div className="text-sm text-slate-500">{inv.customer.address}</div>}
              {inv.project && <div className="mt-1 text-sm text-slate-500">Project: {inv.project.code} · {inv.project.name}</div>}
            </div>
            <div className="text-right text-sm">
              <StatusBadge status={invoiceDisplayStatus(inv)} />
              <div className="mt-1 text-slate-500">Issued {fmtDate(inv.issueDate)}</div>
              <div className="text-slate-500">Due {fmtDate(inv.dueDate)}</div>
            </div>
          </div>
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <thead><tr className="bg-slate-50 text-left text-xs uppercase text-slate-400"><th className="px-3 py-2">Item</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Rate</th><th className="px-3 py-2 text-right">Amount</th></tr></thead>
                <tbody>
                  {inv.items.map((it, i) => (
                    <tr key={i} className="border-t border-slate-50">
                      <td className="px-3 py-2 text-slate-700">{it.description}</td>
                      <td className="px-3 py-2 text-right">{it.quantity}</td>
                      <td className="px-3 py-2 text-right">{money(it.rate)}</td>
                      <td className="px-3 py-2 text-right">{money(it.quantity * it.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1 border-t border-slate-100 bg-slate-50 px-3 py-2 text-right text-sm">
              <div className="text-slate-500">Subtotal {money(inv.subtotal)} · Tax ({inv.taxRate}%) {money(inv.taxAmount)}</div>
              <div className="font-bold text-slate-900">Total {money(inv.total)}</div>
              <div className="text-emerald-700">Paid {money(inv.amountPaid)}</div>
              {inv.status !== 'VOID' && <div className="font-semibold text-slate-800">Balance {money(inv.total - inv.amountPaid)}</div>}
            </div>
          </Card>
          {inv.notes && <p className="whitespace-pre-line text-sm text-slate-500">{inv.notes}</p>}

          {inv.payments && inv.payments.length > 0 && (
            <div>
              <div className="mb-1 text-xs font-semibold uppercase text-slate-400">Payments</div>
              {inv.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between border-b border-slate-50 py-1.5 text-sm">
                  <span className="text-slate-600">{fmtDate(p.date)} · {p.method ?? '—'} {p.reference ? `· ${p.reference}` : ''}</span>
                  <span className="flex items-center gap-2 font-medium text-emerald-700">
                    {money(p.amount)}
                    {canPay && <button onClick={() => removePayment(p.id)} className="text-slate-300 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </span>
                </div>
              ))}
            </div>
          )}
          <ErrorNote error={error} />
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            {canManage && inv.status === 'DRAFT' && inv.amountPaid === 0 && <Button variant="ghost" className="text-red-600" disabled={busy} onClick={remove}>Delete draft</Button>}
            {canManage && inv.status !== 'VOID' && inv.amountPaid === 0 && inv.status !== 'DRAFT' && <Button variant="ghost" className="text-red-600" disabled={busy} onClick={() => patch({ status: 'VOID' })}>Void</Button>}
            {canManage && inv.status === 'DRAFT' && <Button variant="secondary" disabled={busy} onClick={() => patch({ status: 'SENT' })}>Mark as sent</Button>}
            {canPay && inv.status !== 'VOID' && inv.status !== 'PAID' && <Button onClick={() => setPaying(true)}>Record payment</Button>}
          </div>
        </div>
      )}
      {paying && inv && (
        <PaymentModal open invoice={inv} onClose={() => setPaying(false)} onSaved={() => { setPaying(false); void reload(); onChanged(); }} />
      )}
    </Modal>
  );
}
