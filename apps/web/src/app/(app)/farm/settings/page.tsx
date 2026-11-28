'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { AgriSettings } from '@/lib/agri-types';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/agri/shared';

const list = (s: string) => s.split(/[\n,]/).map((x) => x.trim()).filter(Boolean);

export default function FarmSettingsPage() {
  const { data, loading, error, forbidden, setData } = useApiData<AgriSettings>('/farm/settings');
  const { busy, error: saveError, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!data) return;
    setF({
      crops: data.crops.join(', '), yieldUnits: data.yieldUnits.join(', '), soilTypes: data.soilTypes.join(', '), irrigationTypes: data.irrigationTypes.join(', '),
      labourRate: String(data.labourRate), sprayWindLimit: String(data.sprayWindLimit), heavyRainMm: String(data.heavyRainMm), heatAlertC: String(data.heatAlertC),
      activityReminderDays: String(data.activityReminderDays), produceTaxRate: String(data.produceTaxRate), paymentInstructions: data.paymentInstructions,
    });
  }, [data]);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { setSaved(false); setF({ ...f, [k]: e.target.value }); };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      crops: list(f.crops), yieldUnits: list(f.yieldUnits), soilTypes: list(f.soilTypes), irrigationTypes: list(f.irrigationTypes),
      labourRate: Number(f.labourRate), sprayWindLimit: Number(f.sprayWindLimit), heavyRainMm: Number(f.heavyRainMm), heatAlertC: Number(f.heatAlertC),
      activityReminderDays: Number(f.activityReminderDays), produceTaxRate: Number(f.produceTaxRate), paymentInstructions: f.paymentInstructions,
    };
    const res = await run(() => api<AgriSettings>('/farm/settings', { method: 'PUT', body }));
    if (res) {
      setData(res);
      setSaved(true);
    }
  }

  return (
    <div className="space-y-5">
      <PageTitle title="Farm settings" sub="Crops, units, labour rate, weather alerts and invoices" />
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        <form onSubmit={save} className="space-y-6">
          <div>
            <SectionTitle>Lists used in forms</SectionTitle>
            <Card className="grid gap-4 p-5 sm:grid-cols-2">
              <Field label="Crops" hint="Comma separated" className="sm:col-span-2"><Textarea rows={2} value={f.crops ?? ''} onChange={set('crops')} /></Field>
              <Field label="Yield units"><Input value={f.yieldUnits ?? ''} onChange={set('yieldUnits')} /></Field>
              <Field label="Soil types"><Input value={f.soilTypes ?? ''} onChange={set('soilTypes')} /></Field>
              <Field label="Irrigation types" className="sm:col-span-2"><Input value={f.irrigationTypes ?? ''} onChange={set('irrigationTypes')} /></Field>
            </Card>
          </div>
          <div>
            <SectionTitle>Field work & weather</SectionTitle>
            <Card className="grid gap-4 p-5 sm:grid-cols-3">
              <Field label="Labour rate (₹ per worker-day)" hint="Suggests labour cost on field jobs"><Input type="number" min="0" value={f.labourRate ?? ''} onChange={set('labourRate')} /></Field>
              <Field label="Remind workers (days ahead)" hint="0 = on the day"><Input type="number" min="0" max="14" value={f.activityReminderDays ?? ''} onChange={set('activityReminderDays')} /></Field>
              <Field label="Spray only below wind (km/h)"><Input type="number" min="1" max="100" value={f.sprayWindLimit ?? ''} onChange={set('sprayWindLimit')} /></Field>
              <Field label="Heavy rain alert (mm/day)"><Input type="number" min="1" value={f.heavyRainMm ?? ''} onChange={set('heavyRainMm')} /></Field>
              <Field label="Heat alert (°C)"><Input type="number" min="20" max="60" value={f.heatAlertC ?? ''} onChange={set('heatAlertC')} /></Field>
            </Card>
          </div>
          <div>
            <SectionTitle>Buyer invoices</SectionTitle>
            <Card className="grid gap-4 p-5 sm:grid-cols-3">
              <Field label="GST on produce (%)" hint="Most fresh produce is exempt (0%)"><Input type="number" min="0" max="28" step="0.5" value={f.produceTaxRate ?? ''} onChange={set('produceTaxRate')} /></Field>
              <Field label="Payment details printed on invoices" className="sm:col-span-2"><Textarea rows={2} value={f.paymentInstructions ?? ''} onChange={set('paymentInstructions')} placeholder="Bank, account no., IFSC, UPI ID" /></Field>
            </Card>
          </div>
          <ErrorNote error={saveError} />
          <div className="flex items-center justify-end gap-3">
            {saved && <span className="text-sm text-emerald-700">Saved</span>}
            <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</Button>
          </div>
        </form>
      </StateCard>
    </div>
  );
}
