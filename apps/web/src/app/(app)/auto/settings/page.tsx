'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { AutoSettings } from '@/lib/auto-types';
import { PageTitle } from '@/components/auto/shared';

export default function AutoSettingsPage() {
  const { data, loading, error, forbidden } = useApiData<AutoSettings>('/auto/settings');
  const [s, setS] = useState<AutoSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const act = useAction();
  useEffect(() => {
    if (data) setS(data);
  }, [data]);
  if (!s) return <StateCard loading={loading} error={error} forbidden={forbidden} />;
  const set = (p: Partial<AutoSettings>) => { setS({ ...s, ...p }); setSaved(false); };
  const save = () =>
    act.run(async () => {
      const r = await api<AutoSettings>('/auto/settings', { method: 'PUT', body: { ...s, services: s.services.filter((x) => x.name.trim()), qcChecklist: s.qcChecklist.map((x) => x.trim()).filter(Boolean) } });
      setS(r);
      setSaved(true);
    });

  return (
    <div className="space-y-5">
      <PageTitle title="Workshop settings" sub="Services and labour charges, tax, bays and booking hours, QC checklist">
        {saved && <span className="text-sm text-emerald-700">Saved</span>}
        <Button onClick={save} disabled={act.busy}>{act.busy ? 'Saving…' : 'Save settings'}</Button>
      </PageTitle>
      <ErrorNote error={act.error} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Bookings &amp; workflow</SectionTitle>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Service bays" hint="Vehicles that can be booked into one slot"><Input type="number" value={s.bays} onChange={(e) => set({ bays: Number(e.target.value) })} /></Field>
            <Field label="Slot length (minutes)"><Input type="number" step={15} value={s.slotMinutes} onChange={(e) => set({ slotMinutes: Number(e.target.value) })} /></Field>
            <Field label="Opens at (hour)"><Input type="number" value={s.openHour} onChange={(e) => set({ openHour: Number(e.target.value) })} /></Field>
            <Field label="Closes at (hour)"><Input type="number" value={s.closeHour} onChange={(e) => set({ closeHour: Number(e.target.value) })} /></Field>
            <Field label="GST on service (%)"><Input type="number" value={s.taxRate} onChange={(e) => set({ taxRate: Number(e.target.value) })} /></Field>
            <Field label="Labour rate / hour"><Input type="number" value={s.labourRate} onChange={(e) => set({ labourRate: Number(e.target.value) })} /></Field>
            <Field label="Next service due after (days)"><Input type="number" value={s.serviceIntervalDays} onChange={(e) => set({ serviceIntervalDays: Number(e.target.value) })} /></Field>
          </div>
          <label className="mt-4 flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-sm">
            <input type="checkbox" checked={s.requireApproval} onChange={(e) => set({ requireApproval: e.target.checked })} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
            <span><b className="text-slate-800">Customer approval required</b><span className="block text-xs text-slate-500">Work can’t start until the customer approves the estimate, and extra work found later goes back for approval.</span></span>
          </label>
          <Field label="Payment details printed on invoices" className="mt-4"><Textarea rows={2} value={s.paymentInstructions} onChange={(e) => set({ paymentInstructions: e.target.value })} placeholder="Bank account, IFSC, UPI ID" /></Field>
        </Card>

        <Card className="p-5">
          <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => set({ qcChecklist: [...s.qcChecklist, ''] })}><Plus className="h-3.5 w-3.5" /> Add check</Button>}>Quality check list</SectionTitle>
          <div className="space-y-2">
            {s.qcChecklist.map((c, i) => (
              <div key={i} className="flex gap-2">
                <Input value={c} onChange={(e) => set({ qcChecklist: s.qcChecklist.map((x, k) => (k === i ? e.target.value : x)) })} />
                <button onClick={() => set({ qcChecklist: s.qcChecklist.filter((_, k) => k !== i) })} className="text-slate-300 hover:text-red-600" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card className="p-5">
        <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => set({ services: [...s.services, { name: '', labour: s.labourRate, minutes: 60 }] })}><Plus className="h-3.5 w-3.5" /> Add service</Button>}>Services &amp; labour charges</SectionTitle>
        <div className="space-y-2">
          <div className="grid grid-cols-[minmax(0,1fr)_120px_120px_24px] gap-2 text-[11px] font-medium uppercase text-slate-400"><span>Service</span><span>Labour charge</span><span>Minutes</span><span /></div>
          {s.services.map((x, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_120px_120px_24px] items-center gap-2">
              <Input value={x.name} onChange={(e) => set({ services: s.services.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)) })} />
              <Input type="number" value={x.labour} onChange={(e) => set({ services: s.services.map((y, k) => (k === i ? { ...y, labour: Number(e.target.value) } : y)) })} />
              <Input type="number" value={x.minutes} onChange={(e) => set({ services: s.services.map((y, k) => (k === i ? { ...y, minutes: Number(e.target.value) } : y)) })} />
              <button onClick={() => set({ services: s.services.filter((_, k) => k !== i) })} className="text-slate-300 hover:text-red-600" aria-label="Remove"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
