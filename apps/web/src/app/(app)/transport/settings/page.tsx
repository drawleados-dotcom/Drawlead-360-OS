'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { HUB_LABEL, HubType, ServiceLevel, TransportSettings } from '@/lib/transport-types';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/transport/shared';
import { HubInput, HubModal } from '@/components/transport/modals';

const NOTIFY: [keyof TransportSettings['notify'], string][] = [
  ['shipmentUpdates', 'Tell client-portal customers when shipments are picked up, out for delivery, delivered or failed'],
  ['driverAssignment', 'Notify drivers of new trips and assignments'],
  ['deliveryReminders', 'Remind dispatch about pickups due without a driver'],
  ['delays', 'Alert dispatch about delayed shipments and trips with no GPS signal'],
  ['maintenance', 'Service due / overdue alerts to the fleet team'],
  ['documentExpiry', 'Vehicle paper and driving licence expiry reminders'],
  ['payments', 'Overdue freight invoice reminders (accounts + customer portal)'],
];

export default function TransportSettingsPage() {
  const { data, loading, error, forbidden, reload } = useApiData<TransportSettings>('/transport/settings');
  const hubs = useApiData<(HubInput & { code: string })[]>('/transport/hubs');
  const [s, setS] = useState<TransportSettings | null>(null);
  const [types, setTypes] = useState('');
  const [vtypes, setVtypes] = useState('');
  const [hub, setHub] = useState<HubInput | 'new' | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error: saveError, run } = useAction();
  useEffect(() => {
    if (!data) return;
    setS(data);
    setTypes(data.shipmentTypes.join('\n'));
    setVtypes(data.vehicleTypes.join('\n'));
  }, [data]);

  const setRate = (k: keyof TransportSettings['rates'], v: string) => s && setS({ ...s, rates: { ...s.rates, [k]: Number(v) } });
  const setService = (i: number, patch: Partial<ServiceLevel>) => s && setS({ ...s, services: s.services.map((x, j) => (j === i ? { ...x, ...patch } : x)) });

  async function save() {
    if (!s) return;
    const lines = (t: string) => t.split('\n').map((x) => x.trim()).filter(Boolean);
    const r = await run(() => api('/transport/settings', {
      method: 'PUT',
      body: {
        shipmentTypes: lines(types), vehicleTypes: lines(vtypes), services: s.services.filter((x) => x.name.trim()), rates: s.rates, taxRate: s.taxRate,
        podRequireSignature: s.podRequireSignature, podRequirePhoto: s.podRequirePhoto, maxAttempts: s.maxAttempts, deviationKm: s.deviationKm,
        expiryReminderDays: s.expiryReminderDays, serviceReminderKm: s.serviceReminderKm, invoiceDueDays: s.invoiceDueDays, paymentInstructions: s.paymentInstructions, notify: s.notify,
      },
    }));
    if (r) { setSaved(true); setTimeout(() => setSaved(false), 2000); void reload(); }
  }
  const num = (v: number, on: (x: string) => void, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => <Input type="number" step="any" value={v} onChange={(e) => on(e.target.value)} {...props} />;

  return (
    <div className="space-y-5">
      <PageTitle title="Transport settings" sub="Rate card, service levels, categories, delivery rules, alerts and branches">
        <Button onClick={save} disabled={busy || !s}>{busy ? 'Saving…' : saved ? 'Saved ✓' : 'Save settings'}</Button>
      </PageTitle>
      <ErrorNote error={saveError} />
      <StateCard loading={loading && !s} error={error} forbidden={forbidden}>
        {s && (
          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="p-5">
              <SectionTitle>Rate card</SectionTitle>
              <p className="mb-3 text-xs text-slate-500">Freight = (base + per kg × chargeable kg + per km × distance) × service multiplier, at least the minimum. Chargeable kg is the higher of actual and volumetric weight.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Base charge (₹)">{num(s.rates.baseCharge, (v) => setRate('baseCharge', v))}</Field>
                <Field label="Per kg (₹)">{num(s.rates.perKg, (v) => setRate('perKg', v))}</Field>
                <Field label="Per km (₹)">{num(s.rates.perKm, (v) => setRate('perKm', v))}</Field>
                <Field label="Minimum (₹)">{num(s.rates.minCharge, (v) => setRate('minCharge', v))}</Field>
                <Field label="Fuel surcharge %">{num(s.rates.fuelSurchargePct, (v) => setRate('fuelSurchargePct', v))}</Field>
                <Field label="COD fee %">{num(s.rates.codFeePct, (v) => setRate('codFeePct', v))}</Field>
                <Field label="Volumetric divisor" hint="5000 road/courier, 6000 air">{num(s.rates.volumetricDivisor, (v) => setRate('volumetricDivisor', v))}</Field>
                <Field label="GST on freight %">{num(s.taxRate, (v) => setS({ ...s, taxRate: Number(v) }))}</Field>
                <Field label="Invoice due (days)">{num(s.invoiceDueDays, (v) => setS({ ...s, invoiceDueDays: Number(v) }))}</Field>
              </div>
            </Card>

            <Card className="p-5">
              <SectionTitle action={<Button size="sm" variant="ghost" onClick={() => setS({ ...s, services: [...s.services, { name: '', days: 2, multiplier: 1 }] })}><Plus className="h-4 w-4" /> Add</Button>}>Service levels</SectionTitle>
              <div className="space-y-2">
                {s.services.map((x, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input value={x.name} onChange={(e) => setService(i, { name: e.target.value })} placeholder="Name" className="flex-1" />
                    <label className="flex items-center gap-1 text-xs text-slate-500"><Input type="number" min={0} value={x.days} onChange={(e) => setService(i, { days: Number(e.target.value) })} className="w-16" /> days</label>
                    <label className="flex items-center gap-1 text-xs text-slate-500">×<Input type="number" step="0.05" min={0.1} value={x.multiplier} onChange={(e) => setService(i, { multiplier: Number(e.target.value) })} className="w-20" /></label>
                    <button onClick={() => setS({ ...s, services: s.services.filter((_, j) => j !== i) })} disabled={s.services.length <= 1} className="text-slate-400 hover:text-red-600 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <SectionTitle>Categories</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Shipment types (one per line)"><Textarea rows={8} value={types} onChange={(e) => setTypes(e.target.value)} /></Field>
                <Field label="Vehicle types (one per line)"><Textarea rows={8} value={vtypes} onChange={(e) => setVtypes(e.target.value)} /></Field>
              </div>
            </Card>

            <Card className="p-5">
              <SectionTitle>Delivery & tracking rules</SectionTitle>
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.podRequireSignature} onChange={(e) => setS({ ...s, podRequireSignature: e.target.checked })} className="h-4 w-4 rounded border-slate-300" /> Drivers must capture the receiver’s signature</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.podRequirePhoto} onChange={(e) => setS({ ...s, podRequirePhoto: e.target.checked })} className="h-4 w-4 rounded border-slate-300" /> Drivers must take a delivery photo</label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Failed attempts before return" hint="Then dispatch is told to return it">{num(s.maxAttempts, (v) => setS({ ...s, maxAttempts: Number(v) }), { min: 1, max: 10 })}</Field>
                  <Field label="Route deviation alert (km)" hint="Distance off the planned path">{num(s.deviationKm, (v) => setS({ ...s, deviationKm: Number(v) }), { min: 0.5 })}</Field>
                  <Field label="Expiry reminders (days ahead)">{num(s.expiryReminderDays, (v) => setS({ ...s, expiryReminderDays: Number(v) }), { min: 1 })}</Field>
                  <Field label="Service reminder (km before due)">{num(s.serviceReminderKm, (v) => setS({ ...s, serviceReminderKm: Number(v) }), { min: 0 })}</Field>
                </div>
                <Field label="Payment instructions on invoices" hint="Bank account / UPI details"><Textarea rows={2} value={s.paymentInstructions} onChange={(e) => setS({ ...s, paymentInstructions: e.target.value })} /></Field>
              </div>
            </Card>

            <Card className="p-5">
              <SectionTitle>Notifications</SectionTitle>
              <div className="space-y-2.5">
                {NOTIFY.map(([k, label]) => (
                  <label key={k} className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" checked={s.notify[k]} onChange={(e) => setS({ ...s, notify: { ...s.notify, [k]: e.target.checked } })} className="mt-0.5 h-4 w-4 rounded border-slate-300" /> {label}</label>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => setHub('new')}><Plus className="h-4 w-4" /> Add</Button>}>Branches, warehouses & hubs</SectionTitle>
              <ul className="divide-y divide-slate-100">
                {(hubs.data ?? []).map((h) => (
                  <li key={h.id} className="flex items-center justify-between py-2 text-sm">
                    <span><b className="font-medium text-slate-800">{h.name}</b> <span className="text-xs text-slate-400">{HUB_LABEL[h.type as HubType]} · {h.code}{h.city ? ` · ${h.city}` : ''}{h.isActive ? '' : ' · inactive'}</span></span>
                    <button onClick={() => setHub(h)} className="text-xs font-medium text-slate-500 hover:text-slate-800">Edit</button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500">Users, roles and permissions are in <Link href="/settings" className="text-blue-600">Settings → Members & roles</Link>; the company profile in business settings.</p>
            </Card>
          </div>
        )}
      </StateCard>
      {hub && <HubModal hub={hub === 'new' ? null : hub} onClose={() => setHub(null)} onSaved={() => { setHub(null); void hubs.reload(); }} />}
    </div>
  );
}
