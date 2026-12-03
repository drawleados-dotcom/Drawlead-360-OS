'use client';

import { useEffect, useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { cn } from '@/lib/cn';
import { PRODUCTS, ProductKey } from '@/lib/products';
import { AdminPlan, BusinessModules, PlatformCapability, PlatformMe, SubscriptionStatus } from '@/lib/types';
import { Button, Input, Label, Select } from '@/components/ui';

// Shared pieces for the Super Admin portal pages (plans, modules, access).

export const DEPARTMENTS: { key: string; name: string }[] = [
  { key: 'SALES', name: 'Sales' },
  { key: 'MARKETING', name: 'Marketing' },
  { key: 'OPERATIONS', name: 'Operations' },
  { key: 'FINANCE', name: 'Finance' },
  { key: 'HR', name: 'HR' },
  { key: 'MANAGEMENT', name: 'Management' },
];

export const SUBSCRIPTION_OPTIONS: { value: SubscriptionStatus; label: string }[] = [
  { value: 'TRIAL', label: 'Trial' },
  { value: 'ACTIVE', label: 'Active (paying)' },
  { value: 'PAST_DUE', label: 'Past due' },
  { value: 'CANCELLED', label: 'Cancelled' },
  { value: 'EXPIRED', label: 'Expired' },
];

export const productName = (key: string) => PRODUCTS[key as ProductKey]?.name ?? key;

export function formatMoney(amount: number, currency = 'INR') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(0)}`;
  }
}

let meCache: Promise<PlatformMe> | null = null;
/** The signed-in staff member's Super Admin role and what it allows. */
export function usePlatformMe() {
  const [me, setMe] = useState<PlatformMe | null>(null);
  useEffect(() => {
    meCache ??= apiGlobal<PlatformMe>('/admin/me').catch((e) => {
      meCache = null;
      throw e;
    });
    meCache.then(setMe).catch(() => setMe(null));
  }, []);
  const can = (cap: PlatformCapability) => !!me?.can.includes(cap);
  return { me, can };
}

export function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        on ? 'bg-emerald-500' : 'bg-slate-300',
      )}
    >
      <span className={cn('inline-block h-4 w-4 rounded-full bg-white shadow transition-transform', on ? 'translate-x-4' : 'translate-x-0.5')} />
    </button>
  );
}

const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
const fromDateInput = (v: string) => (v ? new Date(`${v}T00:00:00`).toISOString() : null);

/** Plan, status, billing cycle and dates for one business. */
export function SubscriptionEditor({
  businessId,
  value,
  canEdit,
  onSaved,
}: {
  businessId: string;
  value: { planId: string | null; subscriptionStatus: SubscriptionStatus; billingCycle: 'MONTHLY' | 'YEARLY'; trialEndsAt: string | null; renewsAt: string | null };
  canEdit: boolean;
  onSaved?: () => void;
}) {
  const [plans, setPlans] = useState<AdminPlan[] | null>(null);
  const [form, setForm] = useState(value);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    apiGlobal<AdminPlan[]>('/admin/plans').then(setPlans).catch(() => setPlans([]));
  }, []);
  useEffect(() => setForm(value), [value]);

  async function save() {
    setSaving(true);
    setMsg(null);
    try {
      await apiGlobal(`/admin/businesses/${businessId}/subscription`, { method: 'PATCH', body: form });
      setMsg({ ok: true, text: 'Saved.' });
      onSaved?.();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save' });
    } finally {
      setSaving(false);
    }
  }

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label>Plan</Label>
          <Select value={form.planId ?? ''} disabled={!canEdit} onChange={(e) => set('planId', e.target.value || null)}>
            <option value="">No plan</option>
            {(plans ?? []).map((p) => (
              <option key={p.id} value={p.id} disabled={!p.isActive && p.id !== form.planId}>
                {p.name} · {formatMoney(p.priceMonthly, p.currency)}/mo{p.isActive ? '' : ' (off)'}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Status</Label>
          <Select value={form.subscriptionStatus} disabled={!canEdit} onChange={(e) => set('subscriptionStatus', e.target.value as SubscriptionStatus)}>
            {SUBSCRIPTION_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </div>
        <div>
          <Label>Billing cycle</Label>
          <Select value={form.billingCycle} disabled={!canEdit} onChange={(e) => set('billingCycle', e.target.value as 'MONTHLY' | 'YEARLY')}>
            <option value="MONTHLY">Monthly</option>
            <option value="YEARLY">Yearly</option>
          </Select>
        </div>
        <div>
          <Label>Trial ends</Label>
          <Input type="date" disabled={!canEdit} value={toDateInput(form.trialEndsAt)} onChange={(e) => set('trialEndsAt', fromDateInput(e.target.value))} />
        </div>
        <div>
          <Label>Renews on</Label>
          <Input type="date" disabled={!canEdit} value={toDateInput(form.renewsAt)} onChange={(e) => set('renewsAt', fromDateInput(e.target.value))} />
        </div>
      </div>
      <p className="text-xs text-slate-500">
        Manual billing: nothing is charged here. A trial with no end date gets the plan&apos;s trial length. Plan limits (users, branches) and included departments apply at once.
      </p>
      {canEdit && (
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save subscription'}</Button>
          {msg && <span className={cn('text-sm', msg.ok ? 'text-emerald-600' : 'text-red-600')}>{msg.text}</span>}
        </div>
      )}
    </div>
  );
}

/** Per-business module switches on top of plan + industry defaults. */
export function ModuleEditor({ businessId, canEdit }: { businessId: string; canEdit: boolean }) {
  const [data, setData] = useState<BusinessModules | null>(null);
  const [overrides, setOverrides] = useState<BusinessModules['overrides']>({ departments: {}, products: {} });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setData(null);
    apiGlobal<BusinessModules>(`/admin/businesses/${businessId}/modules`)
      .then((d) => {
        setData(d);
        setOverrides(d.overrides);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load'));
  }, [businessId]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="py-4 text-center text-sm text-slate-400">Loading…</p>;

  const deptOn = (k: string) => overrides.departments[k] ?? data.defaults.departments.includes(k);
  const prodOn = (k: string) => overrides.products[k] ?? data.defaults.products.includes(k);
  // A switch that matches the default is stored as "follow default".
  function flip(kind: 'departments' | 'products', key: string, on: boolean) {
    const def = kind === 'departments' ? data!.defaults.departments.includes(key) : data!.defaults.products.includes(key);
    setOverrides((o) => {
      const next = { ...o[kind] };
      if (on === def) delete next[key];
      else next[key] = on;
      return { ...o, [kind]: next };
    });
    setSaved(false);
  }
  async function save() {
    setSaving(true);
    try {
      const d = await apiGlobal<BusinessModules>(`/admin/businesses/${businessId}/modules`, { method: 'PUT', body: overrides });
      setData(d);
      setOverrides(d.overrides);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  }

  const productKeys = Object.keys(PRODUCTS).sort((a, b) => {
    const da = data.defaults.products.includes(a) || overrides.products[a] !== undefined ? 0 : 1;
    const db = data.defaults.products.includes(b) || overrides.products[b] !== undefined ? 0 : 1;
    return da - db || productName(a).localeCompare(productName(b));
  });
  const Row = ({ label, on, isDefault, onChange }: { label: string; on: boolean; isDefault: boolean; onChange: (v: boolean) => void }) => (
    <li className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
      <span className="text-slate-700">
        {label}
        {!isDefault && <span className="ml-2 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">override</span>}
      </span>
      <Toggle on={on} onChange={onChange} disabled={!canEdit} label={label} />
    </li>
  );

  return (
    <div className="space-y-4">
      <p className="text-xs text-slate-500">
        Defaults: departments from the plan ({data.plan?.name ?? 'no plan: all departments'}), industry OS from the business&apos;s industry. Switch anything on or off for this business only.
      </p>
      <section>
        <h4 className="mb-1 text-sm font-semibold text-slate-700">Departments</h4>
        <ul className="divide-y divide-slate-50 rounded-lg border border-slate-100">
          {DEPARTMENTS.map((d) => (
            <Row key={d.key} label={d.name} on={deptOn(d.key)} isDefault={overrides.departments[d.key] === undefined} onChange={(v) => flip('departments', d.key, v)} />
          ))}
        </ul>
      </section>
      <section>
        <h4 className="mb-1 text-sm font-semibold text-slate-700">Industry OS products</h4>
        <ul className="max-h-72 divide-y divide-slate-50 overflow-y-auto rounded-lg border border-slate-100">
          {productKeys.map((k) => (
            <Row key={k} label={productName(k)} on={prodOn(k)} isDefault={overrides.products[k] === undefined} onChange={(v) => flip('products', k, v)} />
          ))}
        </ul>
      </section>
      {canEdit && (
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => void save()} disabled={saving}>{saving ? 'Saving…' : 'Save modules'}</Button>
          <Button size="sm" variant="ghost" onClick={() => { setOverrides({ departments: {}, products: {} }); setSaved(false); }}>Reset to defaults</Button>
          {saved && <span className="text-sm text-emerald-600">Saved. Takes effect on the business&apos;s next page load.</span>}
        </div>
      )}
    </div>
  );
}
