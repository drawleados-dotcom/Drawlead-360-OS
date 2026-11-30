'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { Button, Input, Modal } from '@/components/ui';
import { ErrorNote, Field, useAction } from '@/components/kit';

export function CustomerModal({ customer, onClose, onSaved }: { customer?: { id: string; name: string; company: string | null; phone: string | null; email: string | null; address: string | null; notes: string | null }; onClose: () => void; onSaved: (id: string) => void }) {
  const act = useAction();
  const [f, setF] = useState({ name: customer?.name ?? '', company: customer?.company ?? '', phone: customer?.phone ?? '', email: customer?.email ?? '', address: customer?.address ?? '', notes: customer?.notes ?? '' });
  const n = (s: string) => s.trim() || null;
  async function save() {
    const body = { name: f.name.trim(), company: n(f.company), phone: n(f.phone), email: n(f.email), address: n(f.address), notes: n(f.notes) };
    const r = await act.run(() => api<{ id: string }>(customer ? `/print/customers/${customer.id}` : '/print/customers', { method: customer ? 'PATCH' : 'POST', body }));
    if (r) onSaved(r.id);
  }
  return (
    <Modal open onClose={onClose} title={customer ? 'Edit customer' : 'Add customer'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!f.name.trim() || act.busy} onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Company"><Input value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} placeholder="GSTIN, preferred paper, delivery timings…" /></Field>
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
