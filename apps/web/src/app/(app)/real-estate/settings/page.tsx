'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { EstateSettings } from '@/lib/real-estate-types';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';

function ChipEditor({ items, onChange, placeholder }: { items: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState('');
  function add() {
    const v = draft.trim();
    if (v && !items.includes(v)) onChange([...items, v]);
    setDraft('');
  }
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs text-indigo-700">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(items.filter((x) => x !== t))}><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Input className="h-9" value={draft} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button type="button" size="sm" variant="secondary" onClick={add}>Add</Button>
      </div>
    </div>
  );
}

export default function RealEstateSettingsPage() {
  const { data, loading, error, forbidden, reload } = useApiData<EstateSettings>('/real-estate/settings');
  const [s, setS] = useState<EstateSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error: saveError, run } = useAction();
  useEffect(() => { if (data) setS(data); }, [data]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    setSaved(false);
    if (await run(() => api('/real-estate/settings', { method: 'PUT', body: s }))) {
      setSaved(true);
      void reload();
    }
  }
  const num = (k: keyof EstateSettings) => (e: React.ChangeEvent<HTMLInputElement>) => s && setS({ ...s, [k]: Number(e.target.value) });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Real Estate settings</h1>
        <p className="text-sm text-slate-500">
          Property categories, commissions, payment and reminder rules. Company profile, users and roles live under{' '}
          <Link href="/settings/team" className="text-brand-600">Settings → Team</Link> and <Link href="/settings/roles" className="text-brand-600">Roles</Link>.
        </p>
      </div>
      <StateCard loading={loading && !s} error={error} forbidden={forbidden}>
        {s && (
          <form onSubmit={save} className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="space-y-3 p-5">
                <SectionTitle>Property types</SectionTitle>
                <ChipEditor items={s.propertyTypes} onChange={(v) => setS({ ...s, propertyTypes: v })} placeholder="e.g. Farmhouse" />
              </Card>
              <Card className="space-y-3 p-5">
                <SectionTitle>Amenities</SectionTitle>
                <ChipEditor items={s.amenities} onChange={(v) => setS({ ...s, amenities: v })} placeholder="e.g. EV charging" />
              </Card>
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="sm:col-span-2"><SectionTitle>Commissions & tax</SectionTitle></div>
                <Field label="Default sale commission %" hint="Of agreed price; an agent's own rate overrides it"><Input type="number" min={0} max={50} step="0.01" value={s.defaultCommission} onChange={num('defaultCommission')} /></Field>
                <Field label="Rental commission %" hint="Of total lease rent (8.33% ≈ one month per year)"><Input type="number" min={0} max={50} step="0.01" value={s.defaultRentalCommission} onChange={num('defaultRentalCommission')} /></Field>
                <Field label="GST on rent invoices %" hint="0 for residential; commercial leases usually 18%"><Input type="number" min={0} max={28} value={s.rentTaxRate} onChange={num('rentTaxRate')} /></Field>
              </Card>
              <Card className="grid gap-4 p-5 sm:grid-cols-2">
                <div className="sm:col-span-2"><SectionTitle>Notifications & reminders</SectionTitle></div>
                <Field label="Visit reminders (hours before)" hint="Comma-separated, e.g. 24, 2">
                  <Input
                    value={s.visitReminderHours.join(', ')}
                    onChange={(e) => setS({ ...s, visitReminderHours: e.target.value.split(',').map((x) => Number(x.trim())).filter((x) => x > 0 && x <= 168).slice(0, 4) })}
                  />
                </Field>
                <Field label="Payment reminder (days before due)" hint="Instalments are invoiced automatically at this point"><Input type="number" min={0} max={30} value={s.paymentReminderDays} onChange={num('paymentReminderDays')} /></Field>
                <Field label="Lease / document expiry alert (days)"><Input type="number" min={1} max={180} value={s.agreementExpiryDays} onChange={num('agreementExpiryDays')} /></Field>
              </Card>
            </div>
            <Card className="p-5">
              <SectionTitle>Payment settings</SectionTitle>
              <Field label="Payment instructions" hint="Printed on invoices and shown in the client portal — bank account, IFSC, UPI ID.">
                <Textarea rows={3} value={s.paymentInstructions} onChange={(e) => setS({ ...s, paymentInstructions: e.target.value })} />
              </Field>
            </Card>
            <ErrorNote error={saveError} />
            <div className="flex items-center justify-end gap-3">
              {saved && <span className="text-sm text-emerald-700">Saved.</span>}
              <Button disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</Button>
            </div>
          </form>
        )}
      </StateCard>
    </div>
  );
}
