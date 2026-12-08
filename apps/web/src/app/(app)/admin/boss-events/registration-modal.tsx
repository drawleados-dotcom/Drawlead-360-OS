'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, LogIn, RotateCw } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import {
  EVENT_API,
  EventActivityRecord,
  EventRegistrationDetail,
  QUEUE_LABEL,
  WHATSAPP_LABEL,
  describeDevice,
  formatClock,
  formatSeconds,
  hostLabel,
} from '@/lib/events';
import { Button, Modal } from '@/components/ui';
import { Facts, StatusChip, formatDateTime, stackTable, useRecord } from '../admin-kit';
import { AdminPreview } from './admin-preview';
import { CopyUrl } from './copy-url';

/** Chip colours by queue status (admin-kit tones). */
export const QUEUE_TONE: Record<string, string> = {
  WAITING: 'PENDING',
  ACTIVE: 'TRIAL',
  COMPLETED: 'ACTIVE',
  MANUALLY_SERVED: 'ONBOARDING',
  SKIPPED: 'ARCHIVED',
};

const ACTIVITY: Record<string, string> = {
  REGISTRATION_STARTED: 'Registration started',
  REGISTRATION_SUBMITTED: 'Registration submitted',
  OS_GENERATION_STARTED: 'OS overview generation started',
  OS_GENERATED: 'OS overview generated',
  URL_GENERATED: 'Unique URL generated',
  QUEUED: 'Added to automatic queue',
  AUTO_SELECTED: 'Selected for the main display',
  AUTO_PREVIEW_STARTED: 'Main display preview started',
  AUTO_PREVIEW_ENDED: 'Main display preview ended',
  MANUALLY_SELECTED: 'Manually selected',
  MANUAL_PREVIEW_STARTED: 'Manual preview started',
  MANUAL_PREVIEW_ENDED: 'Manual preview ended',
  MARKED_MANUALLY_SERVED: 'Manually served: left the automatic queue',
  ADMIN_PREVIEW_OPENED: 'Opened by Super Admin',
  ADMIN_PREVIEW_STARTED: 'Super Admin preview started',
  ADMIN_PREVIEW_ENDED: 'Super Admin preview ended',
  PREVIEW_CANCELLED: 'Preview closed before it loaded',
  PREVIEW_FAILED: 'Preview failed to load',
  SKIPPED_BY_AUTO_QUEUE: 'Passed over by the automatic queue',
  SKIPPED_BY_ADMIN: 'Skipped by Super Admin',
  REQUEUED_BY_ADMIN: 'Returned to the queue by Super Admin',
  RETURNED_TO_QUEUE: 'Taken off the display at the go-live switch',
  RELEASED_BY_ADMIN: 'Released from the main display by Super Admin',
  WHATSAPP_CLICKED: 'WhatsApp button clicked',
  WHATSAPP_NUMBER_CONFIRMED: 'WhatsApp number confirmed',
  QUEUE_RELEASED: 'Released from the main display',
  WHATSAPP_REQUESTED: 'WhatsApp message requested',
  WHATSAPP_SENT: 'WhatsApp message sent',
  WHATSAPP_FAILED: 'WhatsApp message failed',
  WHATSAPP_NOT_CONFIGURED: 'WhatsApp not configured: not sent',
  WHATSAPP_RETRY_REQUESTED: 'WhatsApp retry requested',
  LINK_OPENED: 'Preview link opened by the customer',
};

/** Short detail for a timeline entry, from its recorded data. */
function detail(a: EventActivityRecord): string | null {
  const d = a.data ?? {};
  const parts: string[] = [];
  if (typeof d.formSeconds === 'number') parts.push(`form took ${formatSeconds(d.formSeconds)}`);
  if (typeof d.durationMs === 'number') parts.push(`${(d.durationMs / 1000).toFixed(1)}s`);
  if (typeof d.position === 'number') parts.push(`queue position ${d.position}`);
  if (typeof d.waitedSeconds === 'number') parts.push(`waited ${formatSeconds(d.waitedSeconds)}`);
  if (typeof d.durationSeconds === 'number') parts.push(`viewed ${formatSeconds(d.durationSeconds)}`);
  if (typeof d.number === 'string') parts.push(d.number);
  if (typeof d.attempt === 'number') parts.push(`attempt ${d.attempt}`);
  if (typeof d.error === 'string') parts.push(d.error);
  if (typeof d.reason === 'string') parts.push(d.reason);
  if (typeof d.nextCode === 'string') parts.push(`showed ${d.nextCode}`);
  if (typeof d.nextRetrySeconds === 'number') parts.push(`auto retry in ${d.nextRetrySeconds}s`);
  if (a.deviceId) parts.push(a.deviceId);
  return parts.length ? parts.join(' · ') : null;
}

function since(from: string | null, to: string | null) {
  if (!from || !to) return null;
  return formatSeconds(Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
}

const DETAIL_TABS = ['Registration', 'URL generation', 'Login', 'Preview activity', 'WhatsApp', 'Activity timeline'] as const;
type DetailTab = (typeof DETAIL_TABS)[number];

/** Everything recorded for one registration, with its activity timeline. */
export function RegistrationModal({ code, onClose, onChanged }: { code: string | null; onClose: () => void; onChanged?: () => void }) {
  const { data: r, error, reload } = useRecord<EventRegistrationDetail>(code ? `${EVENT_API}/registrations/${code}` : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [tab, setTab] = useState<DetailTab>('Registration');

  useEffect(() => {
    setTab('Registration');
    setActionError(null);
  }, [code]);

  async function act(path: string) {
    if (!r) return;
    setBusy(path);
    setActionError(null);
    try {
      await apiGlobal(`${EVENT_API}/registrations/${r.code}/${path}`, { method: 'POST' });
      reload();
      onChanged?.();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  }

  const viewed = r?.previews.reduce((sum, p) => sum + (p.durationSeconds ?? 0), 0) ?? 0;

  return (
    <>
      <Modal
        open={!!code}
        onClose={onClose}
        size="lg"
        title={r ? `${r.code} · ${r.businessName}` : code ?? ''}
        footer={
          r && (
            <>
              {r.queueStatus === 'WAITING' && (
                <Button variant="secondary" disabled={!!busy} onClick={() => void act('skip')}>
                  Skip in queue
                </Button>
              )}
              {r.queueStatus === 'SKIPPED' && (
                <Button variant="secondary" disabled={!!busy} onClick={() => void act('requeue')}>
                  Return to queue
                </Button>
              )}
              {r.queueStatus === 'ACTIVE' && (
                <Button variant="secondary" disabled={!!busy} onClick={() => void act('release')}>
                  Release main display
                </Button>
              )}
              {r.waNumber && r.waStatus !== 'SENT' && r.waStatus !== 'SENDING' && (
                <Button variant="secondary" disabled={!!busy} onClick={() => void act('whatsapp/retry')}>
                  <RotateCw className="mr-1.5 h-4 w-4" /> Retry WhatsApp
                </Button>
              )}
              <Button onClick={() => setPreviewing(true)}>Open preview</Button>
            </>
          )
        }
      >
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!r && !error && <p className="py-6 text-center text-sm text-slate-400">Loading…</p>}
        {r && (
          <div className="space-y-4">
            {actionError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>}

            <div role="tablist" aria-label="Registration details" className="flex gap-1 overflow-x-auto border-b border-slate-200">
              {DETAIL_TABS.map((label, index) => (
                <button
                  key={label}
                  type="button"
                  role="tab"
                  id={`registration-tab-${index}`}
                  aria-controls={`registration-panel-${index}`}
                  aria-selected={tab === label}
                  tabIndex={tab === label ? 0 : -1}
                  onClick={() => setTab(label)}
                  onKeyDown={(event) => {
                    let next = index;
                    if (event.key === 'ArrowRight') next = (index + 1) % DETAIL_TABS.length;
                    else if (event.key === 'ArrowLeft') next = (index + DETAIL_TABS.length - 1) % DETAIL_TABS.length;
                    else if (event.key === 'Home') next = 0;
                    else if (event.key === 'End') next = DETAIL_TABS.length - 1;
                    else return;
                    event.preventDefault();
                    setTab(DETAIL_TABS[next]);
                    document.getElementById(`registration-tab-${next}`)?.focus();
                  }}
                  className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600 ${tab === label ? 'border-brand-600 text-brand-600' : 'border-transparent text-slate-500 hover:text-slate-900'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <Section title="Registration" active={tab === 'Registration'}>
              <Facts
                items={[
                  ['Registration ID', r.code],
                  ['Unique ID', r.uniqueId],
                  ['Customer', r.customerName],
                  ['WhatsApp Number', r.phone],
                  ['Email', r.email ?? '—'],
                  ['Industry', r.industryLabel],
                  ['Host', hostLabel(r)],
                  ['Started', r.startedAt ? formatDateTime(r.startedAt) + ` (${formatClock(r.startedAt)})` : '—'],
                  ['Submitted', `${formatDateTime(r.submittedAt)} (${formatClock(r.submittedAt)})`],
                  ['Form completion', formatSeconds(r.formSeconds)],
                  [
                    'Queue status',
                    <span key="q" className="inline-flex flex-wrap items-center gap-1.5">
                      <StatusChip status={QUEUE_TONE[r.queueStatus]} label={QUEUE_LABEL[r.queueStatus]} />
                      {r.queuePosition ? <span className="text-xs text-slate-500">position {r.queuePosition}</span> : null}
                    </span>,
                  ],
                ]}
              />
            </Section>

            <Section title="URL generation" active={tab === 'URL generation'}>
              <Facts
                items={[
                  ['Customer URL', <CopyUrl key="u" url={r.previewUrl} copy={r.shareUrl} />],
                  ['URL status', r.urlStatus === 'GENERATED' ? 'Generated' : r.urlStatus],
                  ['URL created', r.urlGeneratedAt ? `${formatDateTime(r.urlGeneratedAt)} (${formatClock(r.urlGeneratedAt)})` : '—'],
                  ['Form completion', formatSeconds(r.formSeconds)],
                  ['URL created after submit', since(r.submittedAt, r.urlGeneratedAt) ?? '—'],
                  ['OS generation start', formatClock(r.osStartedAt)],
                  ['OS generation complete', formatClock(r.osCompletedAt)],
                  ['Generation duration', r.osGenerationMs !== null ? `${(r.osGenerationMs / 1000).toFixed(1)}s` : '—'],
                ]}
              />
            </Section>

            <Section title="Login" active={tab === 'Login'}>
              {r.login ? (
                <LoginDetails login={r.login} />
              ) : (
                <p className="text-sm text-slate-500">This registration has no Business OS workspace to sign in to.</p>
              )}
            </Section>

            <Section title="Preview activity" active={tab === 'Preview activity'}>
              <Facts
                items={[
                  ['Queue entry', formatClock(r.queuedAt)],
                  ['Manually served', r.manuallyServedAt ? formatClock(r.manuallyServedAt) : 'No'],
                  ['Main display', r.activeAt ? `${formatClock(r.activeAt)}${r.completedAt ? ` – ${formatClock(r.completedAt)}` : ''}` : '—'],
                  ['Total viewing time', formatSeconds(viewed)],
                ]}
              />
              {r.previews.length > 0 && (
                <div className="mt-3 overflow-x-auto rounded-lg border border-slate-100">
                  <table {...stackTable(['Type', 'Screen', 'Start', 'End', 'Viewed', 'Status'], 'text-xs')}>
                    <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-400">
                      <tr>
                        {['Type', 'Screen', 'Start', 'End', 'Viewed', 'Status'].map((h) => (
                          <th key={h} className="px-3 py-2 font-medium">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {r.previews.map((p) => (
                        <tr key={p.id} className="border-t border-slate-50">
                          <td className="px-3 py-2">{p.mode === 'AUTO' ? 'Automatic' : p.mode === 'MANUAL' ? 'Manual' : 'Super Admin'}</td>
                          <td className="px-3 py-2 text-slate-500">{p.deviceId ?? '—'}</td>
                          <td className="px-3 py-2">{formatClock(p.startedAt)}</td>
                          <td className="px-3 py-2">{formatClock(p.endedAt)}</td>
                          <td className="px-3 py-2">{formatSeconds(p.durationSeconds)}</td>
                          <td className="px-3 py-2" title={p.failureReason ?? undefined}>
                            <StatusChip status={p.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>

            <Section title="WhatsApp" active={tab === 'WhatsApp'}>
              <Facts
                items={[
                  ['Delivery status', <StatusChip key="w" status={r.waStatus === 'SENT' ? 'ACTIVE' : r.waStatus === 'FAILED' ? 'REJECTED' : 'PENDING'} label={WHATSAPP_LABEL[r.waStatus]} />],
                  ['Confirmed number', r.waNumber ?? '—'],
                  ['Button clicked', formatClock(r.waClickedAt)],
                  ['Requested', formatClock(r.waRequestedAt)],
                  ['Sent', formatClock(r.waSentAt)],
                  ['Attempts', String(r.waAttempts)],
                  ['Failure reason', r.waLastError ?? '—'],
                  ['Click to request', since(r.waClickedAt, r.waRequestedAt) ?? '—'],
                ]}
              />
            </Section>

            <Section title="Activity timeline" active={tab === 'Activity timeline'}>
              <ol className="relative space-y-3 border-l border-slate-200 pl-4">
                {r.activities.map((a) => {
                  const d = detail(a);
                  return (
                    <li key={a.id} className="text-sm">
                      <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-brand-600" aria-hidden />
                      <span className="font-mono text-xs tabular-nums text-slate-500">{formatClock(a.at)}</span>
                      <span className="mx-1.5 text-slate-300">–</span>
                      <span className="font-medium text-slate-800">{ACTIVITY[a.type] ?? a.type}</span>
                      {d && <p className="break-words text-xs text-slate-500">{d}</p>}
                    </li>
                  );
                })}
              </ol>
            </Section>
          </div>
        )}
      </Modal>
      {previewing && r && (
        <AdminPreview
          code={r.code}
          onClose={() => {
            setPreviewing(false);
            reload();
          }}
        />
      )}
    </>
  );
}

function Section({ title, active, children }: { title: DetailTab; active: boolean; children: React.ReactNode }) {
  return (
    <section
      role="tabpanel"
      id={`registration-panel-${DETAIL_TABS.indexOf(title)}`}
      aria-labelledby={`registration-tab-${DETAIL_TABS.indexOf(title)}`}
      hidden={!active}
      tabIndex={0}
      className="max-h-[50dvh] overflow-y-auto overscroll-contain pr-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
    >
      <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">{title}</h4>
      {children}
    </section>
  );
}

const LOGIN_METHOD: Record<string, string> = {
  UNIQUE_ID: 'User ID + phone',
  PASSWORD: 'Email + password',
  PREVIEW_LINK: 'Preview link',
};

/** User ID / password to sign in with, a Login button, and every sign-in with its device. */
function LoginDetails({ login }: { login: NonNullable<EventRegistrationDetail['login']> }) {
  return (
    <div className="space-y-4">
      <Facts
        items={[
          ['User ID', <CopyText key="id" text={login.userId} />],
          ['Password', <CopyText key="pw" text={login.password} />],
          ['Last login', login.lastLoginAt ? `${formatDateTime(login.lastLoginAt)} (${formatClock(login.lastLoginAt)})` : 'Never signed in'],
          ['Logins', String(login.logs.length)],
        ]}
      />
      <a
        href={`/login?id=${encodeURIComponent(login.userId)}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
      >
        <LogIn className="h-4 w-4" /> Login
      </a>
      <p className="text-xs text-slate-500">
        Opens the sign-in page in a new tab with the User ID filled in; the password is the phone number above.
        That tab signs in as the customer, and this one stays signed in as Super Admin.
      </p>
      {login.logs.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-slate-100">
          <table {...stackTable(['When', 'Device', 'Method', 'IP'], 'text-xs')}>
            <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-400">
              <tr>
                {['When', 'Device', 'Method', 'IP'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {login.logs.map((l) => (
                <tr key={l.id} className="border-t border-slate-50">
                  <td className="whitespace-nowrap px-3 py-2">{formatDateTime(l.at)}</td>
                  <td className="px-3 py-2" title={l.userAgent ?? undefined}>{describeDevice(l.userAgent)}</td>
                  <td className="px-3 py-2">{LOGIN_METHOD[l.method] ?? l.method}</td>
                  <td className="px-3 py-2 font-mono text-slate-500">{l.ip ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono">{text}</span>
      <button
        type="button"
        aria-label={`Copy ${text}`}
        title="Copy"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </span>
  );
}
