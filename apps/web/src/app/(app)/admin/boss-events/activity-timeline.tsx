'use client';

import { AlertTriangle, Bot, MessageCircle, Monitor, ShieldCheck, User } from 'lucide-react';
import { EventActivityRecord, formatSeconds } from '@/lib/events';
import { cn } from '@/lib/cn';

/** Who (or what) caused a step: drives the icon, colour and the "by" label. */
type Actor = 'customer' | 'system' | 'screen' | 'admin' | 'whatsapp' | 'problem';

const ACTOR: Record<Actor, { label: string; icon: typeof User; tone: string }> = {
  customer: { label: 'Customer', icon: User, tone: 'bg-emerald-100 text-emerald-700' },
  system: { label: 'System', icon: Bot, tone: 'bg-slate-100 text-slate-600' },
  screen: { label: 'Big screen', icon: Monitor, tone: 'bg-sky-100 text-sky-700' },
  admin: { label: 'Super Admin', icon: ShieldCheck, tone: 'bg-indigo-100 text-indigo-700' },
  whatsapp: { label: 'WhatsApp', icon: MessageCircle, tone: 'bg-green-100 text-green-700' },
  problem: { label: 'Problem', icon: AlertTriangle, tone: 'bg-red-100 text-red-700' },
};

/** Plain-language title, who did it, and what it means. */
const STEP: Record<string, { title: string; actor: Actor; explain?: string }> = {
  REGISTRATION_STARTED: { title: 'Started filling in the form', actor: 'customer', explain: 'The customer opened the registration form.' },
  REGISTRATION_SUBMITTED: { title: 'Submitted the form', actor: 'customer', explain: 'Registration is complete.' },
  OS_GENERATION_STARTED: { title: 'Started building their Business OS', actor: 'system' },
  OS_GENERATED: { title: 'Business OS ready', actor: 'system', explain: 'Their workspace was created for their industry.' },
  URL_GENERATED: { title: 'Personal link created', actor: 'system', explain: 'The link that opens their own Business OS.' },
  QUEUED: { title: 'Waiting in line for the big screen', actor: 'screen' },
  AUTO_SELECTED: { title: 'Picked next for the big screen', actor: 'screen' },
  AUTO_PREVIEW_STARTED: { title: 'Shown on the big screen', actor: 'screen' },
  AUTO_PREVIEW_ENDED: { title: 'Finished on the big screen', actor: 'screen' },
  QUEUE_RELEASED: { title: 'Taken off the big screen', actor: 'screen' },
  SKIPPED_BY_AUTO_QUEUE: { title: 'Not shown on the big screen', actor: 'screen' },
  RETURNED_TO_QUEUE: { title: 'Put back in line', actor: 'screen' },
  MANUALLY_SELECTED: { title: 'Picked by staff to show', actor: 'admin' },
  MANUAL_PREVIEW_STARTED: { title: 'Staff started showing it', actor: 'admin' },
  MANUAL_PREVIEW_ENDED: { title: 'Staff finished showing it', actor: 'admin' },
  MARKED_MANUALLY_SERVED: { title: 'Shown by staff', actor: 'admin', explain: 'Removed from the big-screen line, since staff already showed it.' },
  ADMIN_PREVIEW_OPENED: { title: 'Opened by Super Admin', actor: 'admin' },
  ADMIN_PREVIEW_STARTED: { title: 'Super Admin started viewing it', actor: 'admin' },
  ADMIN_PREVIEW_ENDED: { title: 'Super Admin finished viewing it', actor: 'admin' },
  SKIPPED_BY_ADMIN: { title: 'Skipped by Super Admin', actor: 'admin', explain: 'Taken out of the big-screen line.' },
  REQUEUED_BY_ADMIN: { title: 'Put back in line by Super Admin', actor: 'admin' },
  RELEASED_BY_ADMIN: { title: 'Taken off the big screen by Super Admin', actor: 'admin' },
  PREVIEW_CANCELLED: { title: 'Preview closed before it loaded', actor: 'problem' },
  PREVIEW_FAILED: { title: 'Preview failed to load', actor: 'problem' },
  WHATSAPP_CLICKED: { title: 'Tapped the WhatsApp button', actor: 'customer' },
  WHATSAPP_NUMBER_CONFIRMED: { title: 'Confirmed their WhatsApp number', actor: 'customer' },
  WHATSAPP_REQUESTED: { title: 'WhatsApp message being sent', actor: 'whatsapp' },
  WHATSAPP_SENT: { title: 'WhatsApp message sent', actor: 'whatsapp', explain: 'Their personal link was sent on WhatsApp.' },
  WHATSAPP_FAILED: { title: 'WhatsApp message failed', actor: 'problem' },
  WHATSAPP_NOT_CONFIGURED: { title: 'WhatsApp message not sent', actor: 'problem', explain: 'WhatsApp sending is not set up.' },
  WHATSAPP_RETRY_REQUESTED: { title: 'WhatsApp message re-sent', actor: 'admin' },
  LOGIN_MESSAGE_MARKED_SENT: { title: 'Login message marked sent', actor: 'admin' },
  LOGIN_MESSAGE_UNMARKED: { title: 'Login message unmarked', actor: 'admin' },
  LINK_OPENED: { title: 'Opened their Business OS', actor: 'customer', explain: 'From their personal link.' },
};

/** Why the big screen passed it over, in plain words. */
const SKIP_REASON: Record<string, string> = {
  'Registered on the main page': 'They signed up on the website, not at the event stall, so the big screen does not show it.',
  'Workspace no longer exists': 'Their Business OS was deleted, so there was nothing to show.',
  'Already manually served': 'Staff had already shown it to them.',
  'Demo mode started': 'Moved back when demo mode started.',
  'Went live': 'Moved back when the event went live.',
};

/** Extra facts recorded with a step, as short sentences. */
function facts(a: EventActivityRecord, nth: number): string[] {
  const d = a.data ?? {};
  const out: string[] = [];
  if (typeof d.formSeconds === 'number') out.push(`Took ${formatSeconds(d.formSeconds)} to fill in.`);
  if (typeof d.durationMs === 'number') out.push(`Built in ${(d.durationMs / 1000).toFixed(1)} seconds.`);
  if (typeof d.position === 'number') out.push(`Number ${d.position} in line.`);
  if (typeof d.waitedSeconds === 'number') out.push(`Waited ${formatSeconds(d.waitedSeconds)}.`);
  if (typeof d.durationSeconds === 'number') out.push(`Watched for ${formatSeconds(d.durationSeconds)}.`);
  if (typeof d.number === 'string') out.push(`Number: ${d.number}.`);
  if (typeof d.attempt === 'number') out.push(`Attempt ${d.attempt}.`);
  if (typeof d.error === 'string') out.push(`Error: ${d.error}`);
  if (typeof d.reason === 'string') out.push(SKIP_REASON[d.reason] ?? d.reason);
  if (typeof d.nextCode === 'string') out.push(`${d.nextCode} was shown instead.`);
  if (typeof d.nextRetrySeconds === 'number') out.push(`Will try again in ${d.nextRetrySeconds} seconds.`);
  if (a.type === 'LINK_OPENED' && nth > 1) out.push(`${ordinal(nth)} time.`);
  if (a.deviceId) out.push(`Screen: ${a.deviceId}`);
  return out;
}

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

/** "56s later", "15h 18m later"; nothing for the first step or a gap under a second. */
function gap(from: string | undefined, to: string): string | null {
  if (!from) return null;
  const s = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000);
  if (s < 1) return null;
  if (s < 60) return `${s}s later`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s later`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m later`;
  return `${Math.floor(h / 24)} days later`;
}

const dayKey = (iso: string) => new Date(iso).toDateString();
const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  const date = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (d.toDateString() === today.toDateString()) return `Today · ${date}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday · ${date}`;
  return date;
};
/** "8 Dec 2026 · 7:10:22 PM": every entry carries its date, so steps from different days never look out of order. */
const timeLabel = (iso: string) => {
  const d = new Date(iso);
  const date = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
  return `${date} · ${time}`;
};

/** Everything that happened to one registration, oldest first, grouped by day, in plain language. */
export function ActivityTimeline({ activities: raw }: { activities: EventActivityRecord[] }) {
  if (!raw.length) return <p className="text-sm text-slate-500">Nothing recorded yet.</p>;
  // Oldest first, whatever order they arrive in (stable sort keeps same-instant steps in recorded order).
  const activities = [...raw].sort((x, y) => new Date(x.at).getTime() - new Date(y.at).getTime());

  const opens = activities.filter((a) => a.type === 'LINK_OPENED');
  const days: { key: string; items: { a: EventActivityRecord; prev?: string; nth: number }[] }[] = [];
  let opened = 0;
  activities.forEach((a, i) => {
    if (a.type === 'LINK_OPENED') opened += 1;
    const key = dayKey(a.at);
    if (days[days.length - 1]?.key !== key) days.push({ key, items: [] });
    days[days.length - 1].items.push({ a, prev: activities[i - 1]?.at, nth: opened });
  });

  return (
    <div className="space-y-5">
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        {activities.length} steps, oldest first.{' '}
        {opens.length > 0
          ? `The customer opened their Business OS ${opens.length === 1 ? 'once' : `${opens.length} times`}; last on ${new Date(opens[opens.length - 1].at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.`
          : 'The customer has not opened their Business OS yet.'}
      </p>

      {days.map((day) => (
        <section key={day.key}>
          <h5 className="sticky top-0 z-10 mb-2 bg-white py-1 text-xs font-semibold text-slate-500">{dayLabel(day.items[0].a.at)}</h5>
          <ol>
            {day.items.map(({ a, prev, nth }, i) => {
              const step = STEP[a.type] ?? { title: a.type.replace(/_/g, ' ').toLowerCase(), actor: 'system' as Actor };
              const actor = ACTOR[step.actor];
              const Icon = actor.icon;
              const lines = [step.explain, ...facts(a, nth)].filter(Boolean) as string[];
              const after = gap(prev, a.at);
              const last = i === day.items.length - 1;
              return (
                <li key={a.id} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-full', actor.tone)} title={actor.label}>
                      <Icon className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    {!last && <span className="w-px flex-1 bg-slate-200" aria-hidden />}
                  </div>
                  <div className={cn('min-w-0 flex-1', !last && 'pb-4')}>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="text-sm font-medium text-slate-900">{step.title}</p>
                      <p className="whitespace-nowrap text-xs tabular-nums text-slate-500">{timeLabel(a.at)}</p>
                    </div>
                    <p className="text-xs text-slate-500">
                      <span className="font-medium text-slate-600">{actor.label}</span>
                      {after && <span className="text-slate-400"> · {after}</span>}
                    </p>
                    {lines.map((l) => (
                      <p key={l} className="mt-0.5 break-words text-xs text-slate-600">{l}</p>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
