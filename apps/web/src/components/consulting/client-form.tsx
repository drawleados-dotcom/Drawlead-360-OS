'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, useAction } from '@/components/kit';

export interface Client {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  status: 'ACTIVE' | 'PROSPECT' | 'FORMER';
  industry: string | null;
  website: string | null;
  createdAt: string;
  updatedAt: string;
}

export function ClientFormModal({ client, onClose, onSaved }: { client?: Client | null; onClose: () => void; onSaved: (c: Client) => void }) {
  const [f, setF] = useState({
    name: client?.name ?? '',
    company: client?.company ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    status: client?.status ?? 'ACTIVE',
    industry: client?.industry ?? '',
    website: client?.website ?? '',
    address: client?.address ?? '',
    notes: client?.notes ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const { busy, error, run } = useAction();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, k === 'name' || k === 'status' ? v : v.trim() || null]));
    const saved = await run(() => (client ? api<Client>(`/consulting/clients/${client.id}`, { method: 'PATCH', body }) : api<Client>('/consulting/clients', { method: 'POST', body })));
    if (saved) onSaved(saved);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={client ? `Edit ${client.name}` : 'New client'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="client-form" disabled={busy}>{busy ? 'Saving…' : client ? 'Save changes' : 'Add client'}</Button>
        </>
      }
    >
      <form id="client-form" onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Client name *"><Input value={f.name} onChange={set('name')} required maxLength={160} autoFocus /></Field>
          <Field label="Company"><Input value={f.company} onChange={set('company')} maxLength={160} /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} maxLength={160} /></Field>
          <Field label="Phone"><Input type="tel" value={f.phone} onChange={set('phone')} maxLength={30} /></Field>
          <Field label="Status">
            <Select value={f.status} onChange={set('status')}>
              <option value="ACTIVE">Active</option>
              <option value="PROSPECT">Prospect</option>
              <option value="FORMER">Former</option>
            </Select>
          </Field>
          <Field label="Industry"><Input value={f.industry} onChange={set('industry')} maxLength={80} /></Field>
          <Field label="Website" className="sm:col-span-2"><Input type="url" placeholder="https://" value={f.website} onChange={set('website')} maxLength={200} /></Field>
          <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} maxLength={500} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={f.notes} onChange={set('notes')} maxLength={4000} /></Field>
        </div>
      </form>
    </Modal>
  );
}
