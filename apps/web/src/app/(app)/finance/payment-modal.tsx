'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { PAYMENT_METHODS } from '@/lib/dept-types';
import { useCustomerOptions, useProjectOptions } from '@/lib/lookups';
import { Button, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, clean, localDay, useAction } from '@/components/kit';

/** Record a payment — against an invoice (pre-filled) or as a client advance. */
export function PaymentModal({
  open,
  onClose,
  onSaved,
  invoice,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  invoice?: { id: string; number: string; total: number; amountPaid: number } | null;
}) {
  const { options: customers } = useCustomerOptions();
  const projects = useProjectOptions();
  const balance = invoice ? invoice.total - invoice.amountPaid : 0;
  const [form, setForm] = useState({
    amount: invoice ? String(balance) : '',
    date: localDay(),
    method: 'Bank transfer',
    reference: '',
    note: '',
    customerId: '',
    projectId: '',
  });
  const { busy, error, run } = useAction();

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = invoice
      ? { invoiceId: invoice.id, ...clean({ amount: form.amount, date: form.date, method: form.method, reference: form.reference, note: form.note }, ['amount']) }
      : clean(form, ['amount']);
    if (await run(() => api('/finance/payments', { method: 'POST', body }))) onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} title={invoice ? `Record payment · ${invoice.number}` : 'Record payment / advance'}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        {!invoice && (
          <>
            <Field label="Customer / client">
              <Select required value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
                <option value="">Select…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </Select>
            </Field>
            <Field label="Project">
              <Select value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
                <option value="">— None —</option>
                {projects.filter((p) => !form.customerId || p.customerId === form.customerId).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </Select>
            </Field>
          </>
        )}
        <Field label="Amount" hint={invoice ? `Balance due: ${balance}` : undefined}>
          <Input required type="number" min={1} max={invoice ? balance : undefined} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </Field>
        <Field label="Date"><Input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
        <Field label="Method">
          <Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Reference / UTR"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
        <Field label="Note" className="sm:col-span-2"><Input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button disabled={busy}>{busy ? 'Saving…' : 'Record payment'}</Button>
        </div>
      </form>
    </Modal>
  );
}
