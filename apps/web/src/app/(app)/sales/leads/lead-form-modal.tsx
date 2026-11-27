'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { LeadSource } from '@/lib/types';
import { LEAD_STAGES, stageLabel } from '@/lib/sales';
import { getIndustryConfig } from '@/lib/industry-config';
import { getIndustryFields } from '@/lib/industry-fields';
import { Button, Input, Label, Modal, Select, Textarea } from '@/components/ui';
import { IndustryFields } from '@/components/industry-fields';
import type { Member } from '../use-lead-lookups';

export function LeadFormModal({
  sources,
  members,
  onClose,
  onSaved,
}: {
  sources: LeadSource[];
  members: Member[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { activeBusiness } = useSession();
  const cfg = getIndustryConfig(activeBusiness?.industryKey);
  const industryFields = getIndustryFields(activeBusiness?.industryKey);
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    company: '',
    sourceId: '',
    ownerUserId: '',
    value: '',
    stage: 'NEW',
    notes: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/sales/leads', {
        method: 'POST',
        body: {
          name: form.name,
          phone: form.phone || undefined,
          email: form.email || undefined,
          company: form.company || undefined,
          sourceId: form.sourceId || undefined,
          ownerUserId: form.ownerUserId || undefined,
          value: form.value ? Number(form.value) : undefined,
          stage: form.stage,
          notes: form.notes || undefined,
          customFields: Object.keys(customFields).length ? customFields : undefined,
        },
      });
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create lead');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={`New ${cfg.leadLabel.toLowerCase()}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={saving || !form.name}>
            {saving ? 'Saving…' : `Create ${cfg.leadLabel.toLowerCase()}`}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" required value={form.name} onChange={(e) => set('name', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="phone">Phone</Label>
          <Input id="phone" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="company">Company</Label>
          <Input id="company" value={form.company} onChange={(e) => set('company', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="value">Estimated value</Label>
          <Input id="value" type="number" min={0} value={form.value} onChange={(e) => set('value', e.target.value)} />
        </div>
        <div>
          <Label htmlFor="source">Source</Label>
          <Select id="source" value={form.sourceId} onChange={(e) => set('sourceId', e.target.value)}>
            <option value="">—</option>
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="stage">Stage</Label>
          <Select id="stage" value={form.stage} onChange={(e) => set('stage', e.target.value)}>
            {LEAD_STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {stageLabel(s.key, cfg)}
              </option>
            ))}
          </Select>
        </div>
        {members.length > 0 && (
          <div className="col-span-2">
            <Label htmlFor="owner">Owner</Label>
            <Select id="owner" value={form.ownerUserId} onChange={(e) => set('ownerUserId', e.target.value)}>
              <option value="">Unassigned</option>
              {members.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div className="col-span-2">
          <Label htmlFor="notes">Notes</Label>
          <Textarea id="notes" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </div>

        {industryFields.length > 0 && (
          <div className="col-span-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {cfg.leadLabel} details
            </div>
            <IndustryFields
              fields={industryFields}
              values={customFields}
              onChange={(k, v) => setCustomFields((p) => ({ ...p, [k]: v }))}
            />
          </div>
        )}

        {error && (
          <p className="col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}
      </form>
    </Modal>
  );
}
