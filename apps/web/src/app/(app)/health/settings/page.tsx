'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { AuditEntry, fmtDateTime } from '@/lib/health-types';
import { Button, Card, Input } from '@/components/ui';
import { ErrorNote, Field, SectionTitle, StateCard, Table, Td, useAction, useApiData } from '@/components/kit';

interface Settings { retentionYears: number; reminderHours: number[]; encryption: 'configured' | 'development-key' | 'missing' }

export default function HealthSettingsPage() {
  const { hasPermission } = useSession();
  const { data, loading, error, forbidden, reload } = useApiData<Settings>('/health/settings');
  const [form, setForm] = useState({ retentionYears: '3', reminderHours: '24, 2' });
  const [saved, setSaved] = useState(false);
  const { busy, error: e2, run } = useAction();
  useEffect(() => { if (data) setForm({ retentionYears: String(data.retentionYears), reminderHours: data.reminderHours.join(', ') }); }, [data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Health OS settings</h1>
        <p className="text-sm text-slate-500">Privacy, retention and clinical configuration. Wards and lab tests are managed on their own pages; staff and roles under Settings → Team.</p>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-4 p-5">
              <SectionTitle>Records &amp; reminders</SectionTitle>
              <Field label="Medical-record retention (years)" hint="India: NMC regulations require at least 3 years. Patients can only be anonymised after this period.">
                <Input type="number" min={1} max={30} value={form.retentionYears} onChange={(e) => { setSaved(false); setForm({ ...form, retentionYears: e.target.value }); }} />
              </Field>
              <Field label="Appointment reminders (hours before)" hint="In-app now; SMS/WhatsApp plug in when a provider is connected.">
                <Input value={form.reminderHours} onChange={(e) => { setSaved(false); setForm({ ...form, reminderHours: e.target.value }); }} />
              </Field>
              <ErrorNote error={e2} />
              {saved && <p className="text-sm font-medium text-emerald-700">Saved ✓</p>}
              <Button disabled={busy} onClick={async () => {
                const reminderHours = form.reminderHours.split(',').map((x) => Number(x.trim())).filter((n) => n > 0);
                if (await run(() => api('/health/settings', { method: 'PATCH', body: { retentionYears: Number(form.retentionYears), reminderHours } }))) { setSaved(true); void reload(); }
              }}>Save</Button>
            </Card>
            <Card className="space-y-3 p-5 text-sm">
              <SectionTitle>Security posture</SectionTitle>
              <div className="flex gap-3">
                {data.encryption === 'configured' ? <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" /> : <ShieldAlert className="h-5 w-5 shrink-0 text-amber-600" />}
                <div>
                  <div className="font-medium text-slate-800">Encryption at rest (AES-256-GCM)</div>
                  <div className="text-slate-500">
                    {data.encryption === 'configured' ? 'Clinical notes are encrypted with your organisation key (HEALTH_DATA_KEY).'
                      : 'Running with the built-in development key. Set HEALTH_DATA_KEY on the server before storing real patient data.'}
                  </div>
                </div>
              </div>
              <div className="flex gap-3"><Lock className="h-5 w-5 shrink-0 text-emerald-600" /><div><div className="font-medium text-slate-800">Minimum-necessary access</div><div className="text-slate-500">Doctors see records of their own patients; other access requires a logged “break-the-glass” reason.</div></div></div>
              <div className="flex gap-3"><KeyRound className="h-5 w-5 shrink-0 text-emerald-600" /><div><div className="font-medium text-slate-800">Tenant isolation</div><div className="text-slate-500">Every record is scoped to this organisation in the application and by database row-level security.</div></div></div>
              <p className="text-xs text-slate-400">Backups, TLS and key management are configured on the server — see docs/health-os-security.md.</p>
            </Card>
          </div>
        )}
      </StateCard>
      {hasPermission('health.privacy.manage') && <BreakGlassReview />}
      <p className="text-sm text-slate-500">Manage <Link href="/health/wards" className="text-brand-600">wards &amp; beds</Link> · <Link href="/health/lab" className="text-brand-600">lab tests</Link> · <Link href="/settings/team" className="text-brand-600">staff &amp; roles</Link></p>
    </div>
  );
}

function BreakGlassReview() {
  const [onlyBg, setOnlyBg] = useState(true);
  const { data, loading, error } = useApiData<AuditEntry[]>(`/health/privacy/access-audit?breakGlass=${onlyBg}`);
  return (
    <div>
      <SectionTitle action={<label className="flex items-center gap-2 text-xs text-slate-500"><input type="checkbox" checked={onlyBg} onChange={(e) => setOnlyBg(e.target.checked)} /> Break-the-glass only</label>}>
        Medical-record access audit
      </SectionTitle>
      <StateCard loading={loading} error={error} empty={data?.length === 0} emptyText={onlyBg ? 'No break-the-glass access recorded. 👍' : 'No access recorded yet.'}>
        <Table head={['When', 'Who', 'Action', 'Patient', 'Reason / details']}>
          {data?.map((a) => (
            <tr key={a.id} className={a.action === 'emr.break_glass' ? 'bg-red-50/60' : ''}>
              <Td className="whitespace-nowrap">{fmtDateTime(a.createdAt)}</Td>
              <Td>{a.actor ? `${a.actor.firstName} ${a.actor.lastName}` : '—'}</Td>
              <Td className={a.action === 'emr.break_glass' ? 'font-semibold text-red-700' : ''}>{a.action}</Td>
              <Td>{a.entityId ? <Link href={`/health/patients/${a.entityId}`} className="text-brand-600">{String(a.metadata?.uhid ?? 'Open')}</Link> : '—'}</Td>
              <Td className="text-xs">{String(a.metadata?.reason ?? a.metadata?.what ?? '')}</Td>
            </tr>
          ))}
        </Table>
      </StateCard>
    </div>
  );
}
