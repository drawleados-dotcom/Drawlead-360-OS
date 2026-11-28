'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { api } from '@/lib/api';
import { AgencySettings } from '@/lib/agency-types';
import { Button, Card, Input, Textarea } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, useAction, useApiData } from '@/components/kit';
import { PageTitle } from '@/components/agency/shared';

type ListKey = 'channels' | 'expenseCategories' | 'assetCategories' | 'postTypes' | 'clientIndustries';
const LISTS: [ListKey, string, string][] = [
  ['channels', 'Campaign channels', 'Shown when planning campaigns and recording results'],
  ['postTypes', 'Post formats', 'Reel, Carousel, Story…'],
  ['assetCategories', 'Creative categories', 'How the creative library is organised'],
  ['expenseCategories', 'Expense categories', 'Used for campaign spend and agency costs'],
  ['clientIndustries', 'Client industries', 'For grouping clients'],
];

export default function AgencySettingsPage() {
  const { data, loading, error, forbidden } = useApiData<AgencySettings>('/agency/settings');
  const [s, setS] = useState<AgencySettings | null>(null);
  const [saved, setSaved] = useState(false);
  const { busy, error: saveError, run } = useAction();
  useEffect(() => { if (data) setS(data); }, [data]);

  async function save() {
    if (!s) return;
    const res = await run(() => api<AgencySettings>('/agency/settings', { method: 'PUT', body: s }));
    if (res) { setS(res); setSaved(true); setTimeout(() => setSaved(false), 2500); }
  }

  return (
    <div className="space-y-6">
      <PageTitle title="Agency Settings" sub="Lists, alerts and the approval workflow">
        {saved && <span className="text-sm text-emerald-700">Saved</span>}
        <Button onClick={() => void save()} disabled={busy || !s}>{busy ? 'Saving…' : 'Save settings'}</Button>
      </PageTitle>
      <StateCard loading={loading && !s} error={error} forbidden={forbidden}>
        {s && (
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="space-y-6">
              <div>
                <SectionTitle>Approvals & alerts</SectionTitle>
                <Card className="space-y-4 p-5">
                  <label className="flex items-start gap-3 text-sm">
                    <input type="checkbox" className="mt-1" checked={s.approvalRequired} onChange={(e) => setS({ ...s, approvalRequired: e.target.checked })} />
                    <span><span className="font-medium text-slate-800">Posts need approval before scheduling</span><span className="block text-xs text-slate-500">Editing approved content sends it back to draft.</span></span>
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Budget alert at (% used)"><Input type="number" min={50} max={100} value={s.budgetAlertPct} onChange={(e) => setS({ ...s, budgetAlertPct: Number(e.target.value) })} /></Field>
                    <Field label="Deadline warning (days before)"><Input type="number" min={1} max={30} value={s.deadlineReminderDays} onChange={(e) => setS({ ...s, deadlineReminderDays: Number(e.target.value) })} /></Field>
                    <Field label="Task reminder (hours before due)"><Input type="number" min={1} max={168} value={s.taskReminderHours} onChange={(e) => setS({ ...s, taskReminderHours: Number(e.target.value) })} /></Field>
                    <Field label="Post reminder (minutes before)"><Input type="number" min={5} max={1440} value={s.postReminderMinutes} onChange={(e) => setS({ ...s, postReminderMinutes: Number(e.target.value) })} /></Field>
                  </div>
                </Card>
              </div>
              <div>
                <SectionTitle>Billing</SectionTitle>
                <Card className="space-y-4 p-5">
                  <Field label="GST on retainer invoices (%)"><Input type="number" min={0} max={40} step="0.5" value={s.retainerTaxRate} onChange={(e) => setS({ ...s, retainerTaxRate: Number(e.target.value) })} /></Field>
                  <Field label="Payment instructions" hint="Shown to clients in their portal"><Textarea rows={2} value={s.paymentInstructions} onChange={(e) => setS({ ...s, paymentInstructions: e.target.value })} /></Field>
                </Card>
              </div>
              <Card className="space-y-2 p-5 text-sm text-slate-600">
                <div className="font-semibold text-slate-800">Workspace</div>
                <p>Agency profile, team logins, roles and permissions are shared with the rest of the workspace:</p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/settings/team" className="font-medium text-brand-600">Users & invites →</Link>
                  <Link href="/settings/roles" className="font-medium text-brand-600">Roles & permissions →</Link>
                  <Link href="/settings/branches" className="font-medium text-brand-600">Branches →</Link>
                </div>
                <p className="text-xs text-slate-500">Notification preferences: everyone receives in-app alerts (bell icon) for their own work; managers also get budget and approval alerts.</p>
              </Card>
              <ErrorNote error={saveError} />
            </div>
            <div className="space-y-6">
              {LISTS.map(([key, label, hint]) => (
                <div key={key}>
                  <SectionTitle>{label}</SectionTitle>
                  <Card className="p-4">
                    <ListEditor value={s[key]} onChange={(v) => setS({ ...s, [key]: v })} />
                    <p className="mt-2 text-xs text-slate-400">{hint}</p>
                  </Card>
                </div>
              ))}
            </div>
          </div>
        )}
      </StateCard>
    </div>
  );
}

function ListEditor({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (v && !value.includes(v)) onChange([...value, v]);
    setDraft('');
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700">
            {v}
            <button onClick={() => onChange(value.filter((x) => x !== v))} className="text-slate-400 hover:text-red-600" aria-label={`Remove ${v}`}><X className="h-3 w-3" /></button>
          </span>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} placeholder="Add…" />
        <Button variant="secondary" onClick={add}>Add</Button>
      </div>
    </div>
  );
}
