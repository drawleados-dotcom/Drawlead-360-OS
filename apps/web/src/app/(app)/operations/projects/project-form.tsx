'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { isConstruction } from '@/lib/products';
import { getTerms } from '@/lib/industry-config';
import { PROJECT_STATUSES, ProjectDetail } from '@/lib/dept-types';
import { useCustomerOptions, usePeopleOptions } from '@/lib/lookups';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, clean, dateInput, humanize, useAction } from '@/components/kit';

const CONSTRUCTION_TYPES = ['Residential', 'Commercial', 'Industrial', 'Infrastructure', 'Renovation', 'Interior'];

export function ProjectFormModal({
  open,
  onClose,
  onSaved,
  project,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
  project?: ProjectDetail | null;
}) {
  const { activeBusiness } = useSession();
  const construction = isConstruction(activeBusiness?.industryKey);
  const terms = getTerms(activeBusiness?.industryKey);
  const { options: customers } = useCustomerOptions();
  const people = usePeopleOptions();
  const cf = (project?.customFields ?? {}) as Record<string, string | number | undefined>;
  const [form, setForm] = useState({
    name: project?.name ?? '',
    customerId: project?.customerId ?? '',
    managerUserId: project?.managerUserId ?? '',
    status: project?.status ?? 'PLANNING',
    startDate: dateInput(project?.startDate),
    endDate: dateInput(project?.endDate),
    contractValue: project?.contractValue != null ? String(project.contractValue) : '',
    location: project?.location ?? '',
    description: project?.description ?? '',
    projectType: String(cf.projectType ?? ''),
    builtUpArea: cf.builtUpArea != null ? String(cf.builtUpArea) : '',
    floors: String(cf.floors ?? ''),
  });
  const { busy, error, run } = useAction();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { projectType, builtUpArea, floors, ...base } = form;
    const customFields = construction
      ? clean({ projectType, builtUpArea, floors }, ['builtUpArea'])
      : undefined;
    const body = project
      ? {
          ...clean(base, ['contractValue']),
          customerId: base.customerId || null,
          managerUserId: base.managerUserId || null,
          startDate: base.startDate || null,
          endDate: base.endDate || null,
          ...(customFields ? { customFields } : {}),
        }
      : { ...clean(base, ['contractValue']), ...(customFields ? { customFields } : {}) };
    const saved = await run(() =>
      api<{ id: string }>(project ? `/operations/projects/${project.id}` : '/operations/projects', {
        method: project ? 'PATCH' : 'POST',
        body,
      }),
    );
    if (saved) onSaved(saved.id);
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title={project ? `Edit ${project.code}` : `New ${terms.project.toLowerCase()}`}>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2">
          <Input required value={form.name} onChange={set('name')} placeholder={construction ? 'e.g. Green Meadows – Block B' : 'Project name'} />
        </Field>
        <Field label={construction ? 'Client' : 'Customer'}>
          <Select value={form.customerId} onChange={set('customerId')}>
            <option value="">— None —</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </Select>
        </Field>
        <Field label={construction ? 'Project manager' : 'Manager'}>
          <Select value={form.managerUserId} onChange={set('managerUserId')}>
            <option value="">— Unassigned —</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </Select>
        </Field>
        <Field label="Status">
          <Select value={form.status} onChange={set('status')}>
            {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </Select>
        </Field>
        <Field label="Contract value">
          <Input type="number" min={0} value={form.contractValue} onChange={set('contractValue')} />
        </Field>
        <Field label="Start date"><Input type="date" value={form.startDate} onChange={set('startDate')} /></Field>
        <Field label="Target completion"><Input type="date" value={form.endDate} onChange={set('endDate')} /></Field>
        <Field label={construction ? 'Site location' : 'Location'} className="sm:col-span-2">
          <Input value={form.location} onChange={set('location')} />
        </Field>
        {construction && (
          <>
            <Field label="Project type">
              <Select value={form.projectType} onChange={set('projectType')}>
                <option value="">—</option>
                {CONSTRUCTION_TYPES.map((t) => <option key={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Built-up area (sq ft)">
              <Input type="number" min={0} value={form.builtUpArea} onChange={set('builtUpArea')} />
            </Field>
            <Field label="Floors" hint="e.g. G+2">
              <Input value={form.floors} onChange={set('floors')} />
            </Field>
          </>
        )}
        <Field label="Description" className="sm:col-span-2">
          <Textarea rows={3} value={form.description} onChange={set('description')} />
        </Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
}
