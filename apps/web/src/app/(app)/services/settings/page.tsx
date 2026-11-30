'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { PsSettings, UNITS } from '@/lib/ps-types';
import { PageTitle } from '@/components/psvc/shared';

export default function PsSettingsPage() {
  const { data, loading, error, forbidden } = useApiData<PsSettings>('/psvc/settings');
  const [s, setS] = useState<PsSettings | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const act = useAction();
  useEffect(() => {
    if (data) setS(data);
  }, [data]);
  if (!s) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  const set = (p: Partial<PsSettings>) => { setS({ ...s, ...p }); setSaved(false); };
  const setSvc = (i: number, p: Partial<PsSettings['services'][number]>) => set({ services: s.services.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const save = () =>
    act.run(async () => {
      const body = { ...s, services: s.services.filter((x) => x.name.trim()).map((x) => ({ ...x, checklist: x.checklist.map((c) => c.trim()).filter(Boolean) })) };
      setS(await api<PsSettings>('/psvc/settings', { method: 'PUT', body }));
      setSaved(true);
    });
  return (
    <div className="space-y-5">
      <PageTitle title="Service settings" sub="What you offer, your prices and the checklist for each service">
        {saved && <span className="text-sm text-emerald-700">Saved</span>}
        <Button onClick={save} disabled={act.busy}>{act.busy ? 'Saving…' : 'Save settings'}</Button>
      </PageTitle>
      <ErrorNote error={act.error} />
      <Card className="p-5">
        <SectionTitle>General</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="A job is called" hint="Job, Inspection, Valuation, Case, Pickup…"><Input value={s.jobLabel} onChange={(e) => set({ jobLabel: e.target.value })} /></Field>
          <Field label="GST (%)"><Input type="number" value={s.taxRate} onChange={(e) => set({ taxRate: Number(e.target.value) })} /></Field>
          <Field label="Quote valid for (days)"><Input type="number" value={s.quoteValidDays} onChange={(e) => set({ quoteValidDays: Number(e.target.value) })} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Opens"><Input type="number" value={s.openHour} onChange={(e) => set({ openHour: Number(e.target.value) })} /></Field>
            <Field label="Closes"><Input type="number" value={s.closeHour} onChange={(e) => set({ closeHour: Number(e.target.value) })} /></Field>
          </div>
        </div>
        <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-sm">
          <input type="checkbox" checked={s.requireQuote} onChange={(e) => set({ requireQuote: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
          <span><b className="text-slate-800">Customer must accept a quote first</b><span className="block text-xs text-slate-500">Untick for quick jobs (pickups, service calls) that can be scheduled straight from the request.</span></span>
        </label>
        <Field label="Payment details printed on invoices" className="mt-4"><Textarea rows={2} value={s.paymentInstructions} onChange={(e) => set({ paymentInstructions: e.target.value })} placeholder="Bank account, IFSC, UPI ID" /></Field>
      </Card>
      <Card className="p-5">
        <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => { set({ services: [...s.services, { name: '', unit: 'job', rate: 0, minutes: 60, checklist: [] }] }); setOpen(s.services.length); }}><Plus className="h-3.5 w-3.5" /> Add service</Button>}>Services, prices &amp; checklists</SectionTitle>
        <div className="space-y-2">
          {s.services.map((x, i) => (
            <div key={i} className="rounded-lg border border-slate-200">
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_28px_24px] items-center gap-2 p-2 sm:grid-cols-[minmax(0,1fr)_110px_110px_90px_28px_24px]">
                <Input value={x.name} onChange={(e) => setSvc(i, { name: e.target.value })} placeholder="Service name" className="col-span-5 sm:col-span-1" />
                <Select value={x.unit} onChange={(e) => setSvc(i, { unit: e.target.value })}>{[...new Set([x.unit, ...UNITS])].map((u) => <option key={u}>{u}</option>)}</Select>
                <Input type="number" value={x.rate} onChange={(e) => setSvc(i, { rate: Number(e.target.value) })} aria-label="Rate" />
                <Input type="number" value={x.minutes} onChange={(e) => setSvc(i, { minutes: Number(e.target.value) })} aria-label="Minutes" title="Typical duration (minutes)" />
                <button onClick={() => setOpen(open === i ? null : i)} className="text-slate-400 hover:text-slate-700" aria-label="Checklist"><ChevronDown className={cn('h-4 w-4 transition-transform', open === i && 'rotate-180')} /></button>
                <button onClick={() => set({ services: s.services.filter((_, k) => k !== i) })} className="text-slate-300 hover:text-red-600" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              </div>
              {open === i ? (
                <div className="border-t border-slate-100 p-3">
                  <div className="mb-1 text-xs text-slate-500">Checklist the team ticks on site</div>
                  <Textarea rows={Math.max(3, x.checklist.length + 1)} value={x.checklist.join('\n')} onChange={(e) => setSvc(i, { checklist: e.target.value.split('\n') })} placeholder="One check per line" />
                </div>
              ) : (
                <div className="px-3 pb-2 text-[11px] text-slate-400">{x.checklist.length} checks · {x.minutes} min · per {x.unit}</div>
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
