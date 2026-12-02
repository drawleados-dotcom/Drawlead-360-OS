'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Plus, Trash2, Upload } from 'lucide-react';
import { api, apiUpload, fileUrl } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useSession } from '@/lib/session';
import { TECH_EVENT_LABELS, TechSettings } from '@/lib/tech-types';
import { TECH_PRODUCTS } from '@/lib/tech-products';
import { Button, Card, Input, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { PageTitle, ProductMark } from '@/components/tech/shared';

type Section =
  | 'organization' | 'product' | 'tax' | 'invoice' | 'work' | 'lead' | 'employee'
  | 'expense' | 'subscription' | 'notifications' | 'workspace' | 'access';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'organization', label: 'Organisation profile' },
  { key: 'product', label: 'OS product' },
  { key: 'tax', label: 'Tax' },
  { key: 'invoice', label: 'Invoices' },
  { key: 'work', label: 'Projects & tasks' },
  { key: 'lead', label: 'Customers & leads' },
  { key: 'employee', label: 'Employees & leave' },
  { key: 'expense', label: 'Expenses' },
  { key: 'subscription', label: 'Subscriptions' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'workspace', label: 'Workspace' },
  { key: 'access', label: 'Users, roles & branches' },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'LKR', 'BDT', 'NPR', 'MYR'];
const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Colombo', 'Asia/Dhaka', 'Asia/Kathmandu', 'Asia/Kuala_Lumpur', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney', 'UTC'];

/** One-per-line text area <-> string list. */
function ListBox({ value, onChange, rows = 6, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows?: number; placeholder?: string }) {
  return <Textarea rows={Math.max(rows, value.length + 1)} value={value.join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} placeholder={placeholder} />;
}

function Check({ checked, onChange, title, hint }: { checked: boolean; onChange: (v: boolean) => void; title: string; hint?: string }) {
  return (
    <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-sm">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300" />
      <span>
        <b className="text-slate-800">{title}</b>
        {hint && <span className="block text-xs text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

export default function TechSettingsPage() {
  const { refresh } = useSession();
  const { data, loading, error, forbidden } = useApiData<TechSettings>('/tech/settings');
  const [s, setS] = useState<TechSettings | null>(null);
  // Last saved values, used to discard unsaved edits when switching sections.
  const [base, setBase] = useState<TechSettings | null>(null);
  const [section, setSection] = useState<Section>('organization');
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const act = useAction();
  const logoAct = useAction();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (data) {
      setS(data);
      setBase(data);
    }
  }, [data]);
  if (!s) return <StateCard loading={loading} error={error} forbidden={forbidden} />;

  const set = <K extends keyof TechSettings>(key: K, patch: Partial<TechSettings[K]>) => {
    setS({ ...s, [key]: { ...(s[key] as object), ...patch } });
    setDirty(true);
    setSaved(false);
  };

  // Which API sections the visible panel edits.
  const payloadFor = (sec: Section): Record<string, unknown> | null => {
    const tidy = (l: string[]) => l.map((x) => x.trim()).filter(Boolean);
    switch (sec) {
      case 'organization':
        return { organization: { name: s.organization.name, legalName: s.organization.legalName, currency: s.organization.currency, timezone: s.organization.timezone }, profile: s.profile };
      case 'tax':
        return { tax: { ...s.tax, rates: s.tax.rates.filter((r) => r.name.trim()) } };
      case 'invoice':
        return { invoice: s.invoice };
      case 'work':
        return { project: s.project, task: { ...s.task, categories: tidy(s.task.categories) } };
      case 'lead':
        return { customer: { ...s.customer, categories: tidy(s.customer.categories) }, lead: { ...s.lead, lostReasons: tidy(s.lead.lostReasons), sources: tidy(s.lead.sources) } };
      case 'employee':
        return { employee: { ...s.employee, leaveTypes: s.employee.leaveTypes.filter((l) => l.name.trim()) } };
      case 'expense':
        return { expense: { ...s.expense, categories: tidy(s.expense.categories) } };
      case 'subscription':
        return { subscription: s.subscription };
      case 'notifications':
        return { notifications: s.notifications };
      case 'workspace':
        return { workspace: s.workspace };
      default:
        return null;
    }
  };
  const body = payloadFor(section);

  const save = () =>
    act.run(async () => {
      if (!body) return;
      const next = await api<TechSettings>('/tech/settings', { method: 'PUT', body });
      setS(next);
      setBase(next);
      setDirty(false);
      setSaved(true);
      if (section === 'organization') await refresh(); // name / currency in the top bar
    });

  const switchTo = (sec: Section) => {
    if (dirty && !window.confirm('You have unsaved changes in this section. Leave without saving?')) return;
    if (dirty && base) setS({ ...base, logoUrl: s.logoUrl });
    setDirty(false);
    setSaved(false);
    act.setError(null);
    setSection(sec);
  };

  const uploadLogo = (file: File) =>
    logoAct.run(async () => {
      const form = new FormData();
      form.append('file', file);
      const res = await apiUpload<{ logoUrl: string | null }>('/tech/settings/logo', form);
      setS({ ...s, logoUrl: res.logoUrl });
      if (base) setBase({ ...base, logoUrl: res.logoUrl });
    });
  const removeLogo = () =>
    logoAct.run(async () => {
      if (!window.confirm('Remove the company logo?')) return;
      const res = await api<{ logoUrl: string | null }>('/tech/settings/logo', { method: 'DELETE' });
      setS({ ...s, logoUrl: res.logoUrl });
      if (base) setBase({ ...base, logoUrl: res.logoUrl });
    });

  return (
    <div className="space-y-5">
      <PageTitle title="Settings" sub={`${s.product.name} · ${s.organization.name}`}>
        {saved && <span className="text-sm text-emerald-700">Saved</span>}
        {body && <Button onClick={save} disabled={act.busy || !dirty}>{act.busy ? 'Saving…' : 'Save changes'}</Button>}
      </PageTitle>

      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible" aria-label="Settings sections">
          {SECTIONS.map((x) => (
            <button
              key={x.key}
              onClick={() => switchTo(x.key)}
              aria-current={section === x.key ? 'page' : undefined}
              className={cn(
                'whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
                section === x.key ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:bg-white hover:text-slate-800',
              )}
            >
              {x.label}
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-4">
          <ErrorNote error={act.error} />

          {section === 'organization' && (
            <>
              <Card className="p-5">
                <SectionTitle>Company</SectionTitle>
                <div className="flex flex-wrap items-center gap-4">
                  <ProductMark product={s.product} logoUrl={fileUrl(s.logoUrl)} size="lg" />
                  <div className="flex flex-wrap gap-2">
                    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = ''; }} />
                    <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={logoAct.busy}>
                      <Upload className="h-3.5 w-3.5" /> {s.logoUrl ? 'Change logo' : 'Upload logo'}
                    </Button>
                    {s.logoUrl && <Button size="sm" variant="ghost" onClick={removeLogo} disabled={logoAct.busy}>Remove</Button>}
                  </div>
                  <p className="text-xs text-slate-400">PNG, JPG or WEBP, up to 2 MB. Shown on invoices and in the workspace.</p>
                </div>
                <div className="mt-2"><ErrorNote error={logoAct.error} /></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Field label="Company name"><Input value={s.organization.name} onChange={(e) => set('organization', { name: e.target.value })} /></Field>
                  <Field label="Legal name" hint="As registered; printed on invoices"><Input value={s.organization.legalName} onChange={(e) => set('organization', { legalName: e.target.value })} /></Field>
                  <Field label="Currency">
                    <Select value={s.organization.currency} onChange={(e) => set('organization', { currency: e.target.value })}>
                      {[...new Set([s.organization.currency, ...CURRENCIES])].map((c) => <option key={c}>{c}</option>)}
                    </Select>
                  </Field>
                  <Field label="Time zone">
                    <Select value={s.organization.timezone} onChange={(e) => set('organization', { timezone: e.target.value })}>
                      {[...new Set([s.organization.timezone, ...TIMEZONES])].map((c) => <option key={c}>{c}</option>)}
                    </Select>
                  </Field>
                  <Field label="Tax ID (GSTIN / VAT)"><Input value={s.profile.taxId} onChange={(e) => set('profile', { taxId: e.target.value })} /></Field>
                  <Field label="Website"><Input value={s.profile.website} onChange={(e) => set('profile', { website: e.target.value })} placeholder="https://" /></Field>
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle>Contact &amp; address</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Email"><Input type="email" value={s.profile.email} onChange={(e) => set('profile', { email: e.target.value })} /></Field>
                  <Field label="Phone"><Input value={s.profile.phone} onChange={(e) => set('profile', { phone: e.target.value })} /></Field>
                  <Field label="Address" className="sm:col-span-2"><Input value={s.profile.addressLine} onChange={(e) => set('profile', { addressLine: e.target.value })} /></Field>
                  <Field label="City"><Input value={s.profile.city} onChange={(e) => set('profile', { city: e.target.value })} /></Field>
                  <Field label="State"><Input value={s.profile.state} onChange={(e) => set('profile', { state: e.target.value })} /></Field>
                  <Field label="Postal code"><Input value={s.profile.postalCode} onChange={(e) => set('profile', { postalCode: e.target.value })} /></Field>
                  <Field label="Country"><Input value={s.profile.country} onChange={(e) => set('profile', { country: e.target.value })} /></Field>
                </div>
              </Card>
            </>
          )}

          {section === 'product' && (
            <>
              <Card className="p-5">
                <SectionTitle>Your OS product</SectionTitle>
                <div className="flex items-center gap-4">
                  <ProductMark product={s.product} size="lg" />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{s.product.name}</div>
                    <div className="text-sm text-slate-500">{s.product.description}</div>
                    <div className="mt-1 text-xs text-slate-400">Industry category: {s.product.category} · Product ID {s.product.id} · Version {s.product.version}</div>
                  </div>
                </div>
                <p className="mt-4 text-xs text-slate-500">
                  The product follows the business type chosen when the organisation was registered. Ask the platform administrator to move you to another product.
                </p>
              </Card>
              <Card className="p-5">
                <SectionTitle>The {s.product.category} family</SectionTitle>
                <div className="grid gap-2 sm:grid-cols-2">
                  {TECH_PRODUCTS.map((p) => (
                    <div key={p.id} className={cn('flex items-center gap-3 rounded-lg border p-3', p.id === s.product.id ? 'border-brand-300 bg-brand-50/40' : 'border-slate-200')}>
                      <ProductMark product={p} size="sm" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-800">{p.name}{p.id === s.product.id && <span className="ml-2 text-xs text-brand-600">Yours</span>}</div>
                        <div className="truncate text-[11px] text-slate-400">{p.coverage.join(', ')}</div>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-xs text-slate-400">All twelve run the same modules; only the name and look differ.</p>
              </Card>
            </>
          )}

          {section === 'tax' && (
            <Card className="p-5">
              <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => set('tax', { rates: [...s.tax.rates, { name: '', rate: 0 }] })}><Plus className="h-3.5 w-3.5" /> Add rate</Button>}>Tax</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Tax name" hint="GST, VAT, Sales tax"><Input value={s.tax.taxName} onChange={(e) => set('tax', { taxName: e.target.value })} /></Field>
                <Field label="Default rate (%)"><Input type="number" min={0} max={100} value={s.tax.defaultRate} onChange={(e) => set('tax', { defaultRate: Number(e.target.value) })} /></Field>
              </div>
              <div className="mt-3"><Check checked={s.tax.pricesIncludeTax} onChange={(v) => set('tax', { pricesIncludeTax: v })} title="Prices include tax" hint="Unit prices on invoices already contain the tax." /></div>
              <div className="mt-4 space-y-2">
                {s.tax.rates.map((r, i) => (
                  <div key={i} className="grid grid-cols-[minmax(0,1fr)_120px_28px] items-center gap-2">
                    <Input value={r.name} placeholder="Name, e.g. GST 18%" onChange={(e) => set('tax', { rates: s.tax.rates.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                    <Input type="number" min={0} max={100} value={r.rate} aria-label="Rate %" onChange={(e) => set('tax', { rates: s.tax.rates.map((x, k) => (k === i ? { ...x, rate: Number(e.target.value) } : x)) })} />
                    <button onClick={() => set('tax', { rates: s.tax.rates.filter((_, k) => k !== i) })} className="text-slate-300 hover:text-red-600" aria-label="Remove rate"><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {section === 'invoice' && (
            <Card className="p-5">
              <SectionTitle>Invoices</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Number prefix" hint={`Next numbers look like ${s.invoice.prefix}0001`}><Input value={s.invoice.prefix} onChange={(e) => set('invoice', { prefix: e.target.value })} /></Field>
                <Field label="Payment terms (days)"><Input type="number" min={0} value={s.invoice.paymentTermsDays} onChange={(e) => set('invoice', { paymentTermsDays: Number(e.target.value) })} /></Field>
              </div>
              <div className="mt-3 grid gap-3">
                <Field label="Terms & conditions"><Textarea rows={3} value={s.invoice.terms} onChange={(e) => set('invoice', { terms: e.target.value })} /></Field>
                <Field label="Payment details" hint="Bank account, IFSC, UPI ID"><Textarea rows={2} value={s.invoice.paymentInstructions} onChange={(e) => set('invoice', { paymentInstructions: e.target.value })} /></Field>
                <Field label="Footer"><Input value={s.invoice.footer} onChange={(e) => set('invoice', { footer: e.target.value })} /></Field>
              </div>
            </Card>
          )}

          {section === 'work' && (
            <>
              <Card className="p-5">
                <SectionTitle>Projects</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Project ID prefix" hint={`e.g. ${s.project.codePrefix}0001`}><Input value={s.project.codePrefix} onChange={(e) => set('project', { codePrefix: e.target.value })} /></Field>
                  <Field label="Default priority">
                    <Select value={s.project.defaultPriority} onChange={(e) => set('project', { defaultPriority: e.target.value as TechSettings['project']['defaultPriority'] })}>
                      <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
                    </Select>
                  </Field>
                  <Field label="Budget alert at (%)" hint="Warn when spend reaches this share of the budget"><Input type="number" min={1} max={200} value={s.project.budgetAlertPct} onChange={(e) => set('project', { budgetAlertPct: Number(e.target.value) })} /></Field>
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle>Tasks</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Task categories" hint="One per line"><ListBox value={s.task.categories} onChange={(v) => set('task', { categories: v })} /></Field>
                  <div className="space-y-3">
                    <Field label="Default priority">
                      <Select value={s.task.defaultPriority} onChange={(e) => set('task', { defaultPriority: e.target.value as TechSettings['task']['defaultPriority'] })}>
                        <option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option>
                      </Select>
                    </Field>
                    <Check checked={s.task.remindOverdue} onChange={(v) => set('task', { remindOverdue: v })} title="Remind about overdue tasks" hint="The assignee gets an in-app notification when a task passes its due date." />
                  </div>
                </div>
              </Card>
            </>
          )}

          {section === 'lead' && (
            <>
              <Card className="p-5">
                <SectionTitle>Customers</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Customer code prefix" hint={`e.g. ${s.customer.codePrefix}0001`}><Input value={s.customer.codePrefix} onChange={(e) => set('customer', { codePrefix: e.target.value })} /></Field>
                  <Field label="Customer categories" hint="One per line"><ListBox value={s.customer.categories} onChange={(v) => set('customer', { categories: v })} /></Field>
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle>Leads</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Lead sources offered" hint="One per line; any other name typed on a lead is kept too"><ListBox value={s.lead.sources} onChange={(v) => set('lead', { sources: v })} /></Field>
                  <Field label="Reasons a lead is lost" hint="One per line; picked when rejecting a lead"><ListBox value={s.lead.lostReasons} onChange={(v) => set('lead', { lostReasons: v })} /></Field>
                  <Field label="Default follow-up (days)" hint="New leads get a follow-up this many days out (0 = none)"><Input type="number" min={0} max={90} value={s.lead.followUpDays} onChange={(e) => set('lead', { followUpDays: Number(e.target.value) })} /></Field>
                </div>
              </Card>
            </>
          )}

          {section === 'employee' && (
            <>
              <Card className="p-5">
                <SectionTitle>Employees &amp; working time</SectionTitle>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Employee ID prefix" hint={`e.g. ${s.employee.idPrefix}001`}><Input value={s.employee.idPrefix} onChange={(e) => set('employee', { idPrefix: e.target.value })} /></Field>
                  <Field label="Working hours per day" hint="Hours beyond this count as overtime"><Input type="number" min={1} max={24} step={0.5} value={s.employee.workHoursPerDay} onChange={(e) => set('employee', { workHoursPerDay: Number(e.target.value) })} /></Field>
                </div>
                <div className="mt-4">
                  <div className="mb-1.5 text-sm font-medium text-slate-700">Working days</div>
                  <div className="flex flex-wrap gap-2">
                    {DAYS.map((d, i) => {
                      const on = s.employee.workDays.includes(i + 1);
                      return (
                        <button key={d} type="button" aria-pressed={on}
                          onClick={() => set('employee', { workDays: on ? s.employee.workDays.filter((x) => x !== i + 1) : [...s.employee.workDays, i + 1] })}
                          className={cn('h-9 w-12 rounded-lg border text-sm font-medium', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-500')}>
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Card>
              <Card className="p-5">
                <SectionTitle action={<Button size="sm" variant="secondary" onClick={() => set('employee', { leaveTypes: [...s.employee.leaveTypes, { name: '', daysPerYear: 0 }] })}><Plus className="h-3.5 w-3.5" /> Add leave type</Button>}>Leave types</SectionTitle>
                <div className="space-y-2">
                  {s.employee.leaveTypes.map((l, i) => (
                    <div key={i} className="grid grid-cols-[minmax(0,1fr)_140px_28px] items-center gap-2">
                      <Input value={l.name} placeholder="Leave type" onChange={(e) => set('employee', { leaveTypes: s.employee.leaveTypes.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })} />
                      <Input type="number" min={0} value={l.daysPerYear} aria-label="Days per year" title="Days per year (0 = no limit)" onChange={(e) => set('employee', { leaveTypes: s.employee.leaveTypes.map((x, k) => (k === i ? { ...x, daysPerYear: Number(e.target.value) } : x)) })} />
                      <button onClick={() => set('employee', { leaveTypes: s.employee.leaveTypes.filter((_, k) => k !== i) })} className="text-slate-300 hover:text-red-600" aria-label="Remove leave type"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-slate-400">Days per year; 0 means no yearly limit.</p>
              </Card>
            </>
          )}

          {section === 'expense' && (
            <Card className="p-5">
              <SectionTitle>Expenses</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Expense categories" hint="One per line"><ListBox value={s.expense.categories} onChange={(v) => set('expense', { categories: v })} /></Field>
                <div className="space-y-3">
                  <Check checked={s.expense.approvalRequired} onChange={(v) => set('expense', { approvalRequired: v })} title="Employee expenses need approval" hint="Claims wait for an approver before they count as spent." />
                  <Field label={`Approve automatically below (${s.organization.currency})`} hint="0 = every claim needs approval"><Input type="number" min={0} value={s.expense.autoApproveBelow} onChange={(e) => set('expense', { autoApproveBelow: Number(e.target.value) })} disabled={!s.expense.approvalRequired} /></Field>
                </div>
              </div>
            </Card>
          )}

          {section === 'subscription' && (
            <Card className="p-5">
              <SectionTitle>Customer subscriptions</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Remind before renewal (days)"><Input type="number" min={0} max={90} value={s.subscription.renewalReminderDays} onChange={(e) => set('subscription', { renewalReminderDays: Number(e.target.value) })} /></Field>
              </div>
              <p className="mt-3 text-xs text-slate-400">These are your customers’ plans and service contracts. Your own Drawlead subscription is managed in account billing.</p>
            </Card>
          )}

          {section === 'notifications' && (
            <Card className="p-5">
              <SectionTitle>In-app notifications</SectionTitle>
              <p className="mb-3 text-sm text-slate-500">Choose which events notify the people involved.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {Object.keys(TECH_EVENT_LABELS).map((k) => (
                  <label key={k} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-sm">
                    <span className="text-slate-700">{TECH_EVENT_LABELS[k]}</span>
                    <input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={s.notifications[k] !== false} onChange={(e) => set('notifications', { [k]: e.target.checked })} />
                  </label>
                ))}
              </div>
            </Card>
          )}

          {section === 'workspace' && (
            <Card className="p-5">
              <SectionTitle>Workspace</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Date format">
                  <Select value={s.workspace.dateFormat} onChange={(e) => set('workspace', { dateFormat: e.target.value })}>
                    {['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].map((f) => <option key={f}>{f}</option>)}
                  </Select>
                </Field>
                <Field label="Financial year starts">
                  <Select value={s.workspace.fiscalYearStartMonth} onChange={(e) => set('workspace', { fiscalYearStartMonth: Number(e.target.value) })}>
                    {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </Select>
                </Field>
                <Field label="Week starts on">
                  <Select value={s.workspace.weekStart} onChange={(e) => set('workspace', { weekStart: Number(e.target.value) })}>
                    <option value={1}>Monday</option><option value={7}>Sunday</option>
                  </Select>
                </Field>
              </div>
            </Card>
          )}

          {section === 'access' && (
            <Card className="divide-y divide-slate-100">
              {[
                { href: '/settings/team', title: 'Users & invitations', text: 'Invite employees, give them a role, limit a login to one branch.' },
                { href: '/settings/roles', title: 'Roles & permissions', text: 'The nine standard roles, plus custom roles with your own permissions.' },
                { href: '/settings/branches', title: 'Branches', text: 'Offices and locations; branch-scoped logins only see their branch.' },
                { href: '/settings/audit', title: 'Audit log', text: 'Who changed what, and when, across the organisation.' },
              ].map((l) => (
                <Link key={l.href} href={l.href} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-800">{l.title}</div>
                    <div className="text-xs text-slate-500">{l.text}</div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-300" />
                </Link>
              ))}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
