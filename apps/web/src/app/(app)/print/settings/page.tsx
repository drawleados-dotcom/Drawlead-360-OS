'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { PrintSettings, STAGES } from '@/lib/print-types';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';

const LABEL_KEYS = ['DRAFT', 'QUOTED', ...STAGES, 'DELIVERED'];

export default function PrintSettingsPage() {
  const { data, loading, error, forbidden, setData } = useApiData<PrintSettings>('/print/settings');
  const [s, setS] = useState<PrintSettings | null>(null);
  const [machines, setMachines] = useState('');
  const [saved, setSaved] = useState(false);
  const act = useAction();
  useEffect(() => { if (data) { setS(data); setMachines(data.machines.join('\n')); } }, [data]);
  if (!s) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  async function save() {
    const r = await act.run(() => api<PrintSettings>('/print/settings', {
      method: 'PUT',
      body: { numberPrefix: s!.numberPrefix, taxRate: Number(s!.taxRate), quoteValidDays: Number(s!.quoteValidDays), turnaroundDays: Number(s!.turnaroundDays), paymentInstructions: s!.paymentInstructions, stageLabels: s!.stageLabels, machines: machines.split('\n') },
    }));
    if (r) { setData(r); setSaved(true); setTimeout(() => setSaved(false), 2000); }
  }
  return (
    <div className="space-y-4">
      <PageTitle title="Print settings" sub="Numbering, tax, stage names and machines">
        <Button disabled={act.busy} onClick={() => void save()}>{saved ? 'Saved ✓' : 'Save'}</Button>
      </PageTitle>
      <ErrorNote error={act.error} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Estimates &amp; billing</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Order number prefix" hint={`e.g. ${s.numberPrefix}0001`}><Input value={s.numberPrefix} onChange={(e) => setS({ ...s, numberPrefix: e.target.value })} /></Field>
            <Field label="Tax %"><Input type="number" min={0} max={100} value={s.taxRate} onChange={(e) => setS({ ...s, taxRate: Number(e.target.value) })} /></Field>
            <Field label="Estimate valid (days)"><Input type="number" min={1} value={s.quoteValidDays} onChange={(e) => setS({ ...s, quoteValidDays: Number(e.target.value) })} /></Field>
            <Field label="Default turnaround (days)"><Input type="number" min={0} value={s.turnaroundDays} onChange={(e) => setS({ ...s, turnaroundDays: Number(e.target.value) })} /></Field>
            <Field label="Payment details on invoices" className="sm:col-span-2"><Textarea rows={2} value={s.paymentInstructions} onChange={(e) => setS({ ...s, paymentInstructions: e.target.value })} placeholder="Bank account / UPI ID" /></Field>
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle>Stage names</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {LABEL_KEYS.map((k) => (
              <Field key={k} label={k.replace('_', ' ').toLowerCase()}><Input value={s.stageLabels[k] ?? ''} onChange={(e) => setS({ ...s, stageLabels: { ...s.stageLabels, [k]: e.target.value } })} /></Field>
            ))}
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle>Machines &amp; work stations</SectionTitle>
          <Field label="One per line" hint="Picked on each job ticket"><Textarea rows={6} value={machines} onChange={(e) => setMachines(e.target.value)} /></Field>
        </Card>
      </div>
    </div>
  );
}
