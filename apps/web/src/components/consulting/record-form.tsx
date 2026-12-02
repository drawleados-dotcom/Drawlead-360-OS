'use client';

import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { RecordRow, RecordSchema } from '@/lib/consulting';
import { Button, Input, Modal, Select } from '@/components/ui';
import { ErrorNote, Field, useAction } from '@/components/kit';
import { ClientSelect, FieldInput, PersonSelect, useLookups } from './shared';
import { ClientFormModal } from './client-form';

type Values = Record<string, string | boolean>;

function initialData(schema: RecordSchema, rec?: RecordRow | null): Values {
  const out: Values = {};
  for (const f of schema.fields) {
    const v = rec?.data?.[f.key];
    out[f.key] = f.type === 'boolean' ? !!v : v === undefined || v === null ? '' : String(v);
  }
  return out;
}

/** Create / edit form generated from an operation's published schema (the API validates it again). */
export function RecordFormModal({
  opKey,
  opLabel,
  schema,
  record,
  defaultClientId,
  canApprove = false,
  onClose,
  onSaved,
}: {
  opKey: string;
  opLabel: string;
  schema: RecordSchema;
  record?: RecordRow | null;
  defaultClientId?: string;
  /** May set statuses that need approval (never on create, never on own records). */
  canApprove?: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const { lookups, reloadLookups } = useLookups();
  const { hasPermission } = useSession();
  const [addingClient, setAddingClient] = useState(false);
  const [title, setTitle] = useState(record?.title ?? '');
  const [status, setStatus] = useState(record?.status ?? schema.statuses[0].key);
  const [priority, setPriority] = useState(record?.priority ?? 'MEDIUM');
  const [customerId, setCustomerId] = useState(record?.customer?.id ?? defaultClientId ?? '');
  const [ownerUserId, setOwner] = useState(record ? record.owner?.id ?? '' : lookups?.me ?? '');
  const [dueDate, setDue] = useState(record?.dueDate ?? '');
  const [data, setData] = useState<Values>(() => initialData(schema, record));
  const { busy, error, run } = useAction();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      title: title.trim(),
      status,
      priority,
      ...(schema.client !== 'none' ? { customerId: customerId || null } : {}),
      ownerUserId: ownerUserId || null,
      ...(schema.dueLabel ? { dueDate: dueDate || null } : {}),
      data: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === '' ? null : v])),
    };
    const res = await run(() =>
      record
        ? api<{ record: RecordRow }>(`/consulting/records/${record.id}`, { method: 'PATCH', body: payload })
        : api<{ record: RecordRow }>(`/consulting/ops/${opKey}/records`, { method: 'POST', body: payload }),
    );
    if (res) onSaved(res.record.id);
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={record ? `Edit ${record.ref}` : `New ${schema.titleLabel.toLowerCase()} · ${opLabel}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="record-form" disabled={busy}>{busy ? 'Saving…' : record ? 'Save changes' : 'Create'}</Button>
        </>
      }
    >
      <form id="record-form" onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <Field label={`${schema.titleLabel} *`}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} autoFocus />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              {schema.statuses.map((s) => (
                <option key={s.key} value={s.key} disabled={!!s.approval && s.key !== record?.status && (!record || !canApprove)}>
                  {s.label}{s.approval ? ' (needs approval)' : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={priority} onChange={(e) => setPriority(e.target.value as RecordRow['priority'])}>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </Select>
          </Field>
          {schema.client !== 'none' && (
            <Field label={schema.client === 'required' ? 'Client *' : 'Client'}>
              <div className="flex gap-2">
                <div className="min-w-0 flex-1"><ClientSelect value={customerId} onChange={setCustomerId} required={schema.client === 'required'} /></div>
                {hasPermission('consult.client.manage') && (
                  <Button type="button" variant="secondary" onClick={() => setAddingClient(true)} title="Register a new client"><UserPlus className="h-4 w-4" /> New</Button>
                )}
              </div>
            </Field>
          )}
          <Field label="Owner">
            <PersonSelect value={ownerUserId} onChange={setOwner} placeholder="Unassigned" />
          </Field>
          {schema.dueLabel && (
            <Field label={schema.dueLabel}>
              <Input type="date" value={dueDate} onChange={(e) => setDue(e.target.value)} />
            </Field>
          )}
        </div>
        {schema.fields.length > 0 && (
          <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            {schema.fields.map((f) => (
              <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`} className={f.type === 'textarea' ? 'sm:col-span-2' : undefined}>
                <FieldInput field={f} value={data[f.key]} onChange={(v) => setData((d) => ({ ...d, [f.key]: v }))} />
              </Field>
            ))}
          </div>
        )}
      </form>
      {addingClient && (
        <ClientFormModal
          onClose={() => setAddingClient(false)}
          onSaved={(c) => {
            setAddingClient(false);
            reloadLookups();
            setCustomerId(c.id);
          }}
        />
      )}
    </Modal>
  );
}
