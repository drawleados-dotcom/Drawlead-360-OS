'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { isOtherIndustry, searchIndustries } from '@/lib/industries';
import { secondsSince } from '@/lib/types';
import { cn } from '@/lib/cn';
import { BOSS_EVENT, type EventRegistered } from '@/lib/events';
import { EventReady, WorkspaceGreeting } from './workspace-greeting';

const FIELD =
  'h-12 w-full rounded-lg border border-slate-300 bg-white px-4 text-base text-slate-900 placeholder:text-slate-500 focus:border-drawlead focus:outline-none focus:ring-2 focus:ring-drawlead-mint';

type EventKey = typeof BOSS_EVENT.key;

/** Window event that opens the Start to Build popup from anywhere on the main page. */
export const OPEN_START_TO_BUILD = 'drawlead:start-to-build';

/**
 * Main-page button. Opening the popup starts the timer. Every workspace is registered for the BOSS event
 * under its host; the greeting opens it in a new tab and this tab goes back to the main page.
 * With `event` (the exhibition tablet) the workspace is never opened here: the tablet shows "Ready" with the registration number, and is back to this page in 5 seconds.
 */
export function StartToBuild({ event }: { event?: EventKey }) {
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);
  const [registered, setRegistered] = useState<EventRegistered | null>(null);

  // A refresh brings the greeting back until the visitor goes on to the dashboard.
  useEffect(() => {
    if (!event) setCreated(savedGreeting.get());
  }, [event]);

  // The landing page's other CTAs (header, final section) open this same popup.
  useEffect(() => {
    if (event) return;
    const openDialog = () => setOpen(true);
    window.addEventListener(OPEN_START_TO_BUILD, openDialog);
    return () => window.removeEventListener(OPEN_START_TO_BUILD, openDialog);
  }, [event]);

  function onCreated(c: Created) {
    savedGreeting.set(c);
    setCreated(c);
  }

  // The workspace opened in a new tab: this tab is back on the main page, ready for the next build.
  function closeGreeting() {
    savedGreeting.clear();
    setOpen(false);
    setCreated(null);
  }

  function onRegistered(r: EventRegistered) {
    setOpen(false);
    setRegistered(r);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group mt-9 inline-flex h-12 w-full max-w-[260px] items-center justify-center gap-2 rounded-lg bg-drawlead px-6 text-base font-medium text-white shadow-lg shadow-drawlead/25 transition hover:bg-drawlead-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-drawlead"
      >
        Start to Build
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </button>
      {open && !created && (
        <WorkspaceDialog event={event} onClose={() => setOpen(false)} onCreated={onCreated} onRegistered={onRegistered} />
      )}
      {created && <WorkspaceGreeting {...created} onExplore={closeGreeting} />}
      {registered && <EventReady code={registered.code} businessName={registered.businessName} onDone={() => setRegistered(null)} />}
    </>
  );
}

interface Created {
  businessName: string;
  ownerName: string;
  /** The generated link that opens the workspace. */
  link: string;
}

const GREETING_KEY = 'dl_greeting';

/** The greeting still to be answered in this tab. Without browser storage it just does not survive a refresh. */
const savedGreeting = {
  get(): Created | null {
    try {
      const saved = JSON.parse(sessionStorage.getItem(GREETING_KEY) ?? 'null') as Created | null;
      return saved?.link ? saved : null;
    } catch {
      return null;
    }
  },
  set(c: Created) {
    try {
      sessionStorage.setItem(GREETING_KEY, JSON.stringify(c));
    } catch {}
  },
  clear() {
    try {
      sessionStorage.removeItem(GREETING_KEY);
    } catch {}
  },
};

function WorkspaceDialog({
  event,
  onClose,
  onCreated,
  onRegistered,
}: {
  event?: EventKey;
  onClose: () => void;
  onCreated: (c: Created) => void;
  onRegistered: (r: EventRegistered) => void;
}) {
  const eventKey = event ?? BOSS_EVENT.key;
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [industry, setIndustry] = useState<Industry | null>(null);
  // Only numbers are shown; their names are in Super Admin → BOSS Events → Config.
  const [hosts, setHosts] = useState(DEFAULT_HOSTS);
  const [host, setHost] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    apiGlobal<number[]>(`/events/${eventKey}/host-numbers`, { auth: false })
      .then(setHosts)
      .catch(() => undefined); // keep the default numbers; the API checks the choice
  }, [eventKey]);

  // Build-time stat: the clock starts when the popup opens.
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!industry) {
      setError('Choose your industry from the list, or choose Other.');
      return;
    }
    if (!host) {
      setError('Choose a host.');
      return;
    }
    setError(null);
    setLoading(true);
    const body = {
      name,
      phone,
      businessName,
      ...(industry.key && { industryKey: industry.key }),
      ...(industry.ownName && { customIndustry: industry.ownName.trim() }),
      buildSeconds: secondsSince(openedAt),
      source: host,
      ...(!event && { openHere: true }),
    };
    try {
      const res = await apiGlobal<EventRegistered>(`/events/${eventKey}/registrations`, { method: 'POST', body, auth: false });
      if (res.previewLink) onCreated({ businessName: res.businessName, ownerName: res.customerName, link: res.previewLink });
      else onRegistered(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the workspace');
      setLoading(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="workspace-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!loading) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-5xl overflow-y-auto rounded-2xl bg-white p-0 text-left text-slate-900 shadow-2xl backdrop:bg-drawlead-dark/60"
    >
      <div className="grid md:min-h-[580px] md:grid-cols-2">
        <div className="flex items-center justify-center bg-drawlead-dark p-6 md:p-10">
          <Timer since={openedAt} />
        </div>

        <div className="relative flex flex-col justify-center p-6 sm:p-10">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close"
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
          <h2 id="workspace-title" className="pr-10 text-2xl font-bold text-drawlead-dark">
            Create a Workspace
          </h2>
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <input
              autoFocus
              required
              aria-label="Name"
              placeholder="Name"
              autoComplete="name"
              maxLength={120}
              pattern=".*\S.*"
              title="Enter your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={FIELD}
            />
            <input
              required
              type="tel"
              inputMode="numeric"
              aria-label="WhatsApp Number"
              placeholder="WhatsApp Number"
              autoComplete="tel-national"
              pattern="[0-9]{10}"
              title="Enter a 10-digit WhatsApp number"
              value={phone}
              onChange={(e) => setPhone(tenDigits(e.target.value))}
              className={FIELD}
            />
            <input
              required
              aria-label="Business Name"
              placeholder="Business Name"
              autoComplete="organization"
              maxLength={120}
              pattern=".*\S.*\S.*"
              title="Enter at least 2 characters"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className={FIELD}
            />
            <IndustryField value={industry} onChange={setIndustry} />
            {industry && isOtherIndustry(industry.key) && (
              <input
                autoFocus
                required
                aria-label="Your industry name"
                placeholder="Your industry name"
                autoComplete="off"
                maxLength={120}
                pattern=".*\S.*"
                title="Enter your industry name"
                value={industry.ownName ?? ''}
                onChange={(e) => setIndustry({ ...industry, ownName: e.target.value })}
                className={FIELD}
              />
            )}
            <select
              required
              aria-label="Host"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              className={cn(FIELD, !host && 'text-slate-500')}
            >
              <option value="" disabled>
                Host
              </option>
              {hosts.map((no) => (
                <option key={no} value={String(no).padStart(2, '0')} className="text-slate-900">
                  Host {no}
                </option>
              ))}
            </select>

            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="h-12 w-full rounded-lg bg-drawlead text-base font-semibold text-white hover:bg-drawlead-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-drawlead disabled:opacity-60"
            >
              {loading ? 'Creating your Workspace…' : 'Create your Workspace'}
            </button>
          </form>
        </div>
      </div>
    </dialog>
  );
}

/** Digits only, 10 at most. A pasted +91 number drops its country code. */
function tenDigits(text: string) {
  const digits = text.replace(/\D/g, '');
  return (text.trim().startsWith('+91') ? digits.slice(2) : digits).slice(0, 10);
}

/** Offered until the event's own host numbers load. */
const DEFAULT_HOSTS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** The ring fills in green over this long, then turns red. */
const TARGET_SECONDS = 30;
const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Counts up from 01 until the registration is complete. */
function Timer({ since }: { since: number }) {
  const [count, setCount] = useState(1);
  const late = count > TARGET_SECONDS;

  useEffect(() => {
    const id = setInterval(() => setCount(Math.floor((Date.now() - since) / 1000) + 1), 250);
    return () => clearInterval(id);
  }, [since]);

  return (
    <div role="timer" aria-label={`${count} seconds`} className="relative h-36 w-36 md:h-72 md:w-72">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="5" className="stroke-drawlead" />
        <circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - Math.min(count / TARGET_SECONDS, 1))}
          className={late ? 'stroke-red-500' : 'stroke-drawlead-light'}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-white" aria-hidden>
        <span className="text-5xl font-bold tabular-nums leading-none md:text-8xl">
          {String(count).padStart(2, '0')}
        </span>
        <span className="mt-1 text-xs text-drawlead-mint md:mt-3 md:text-base">seconds</span>
      </div>
    </div>
  );
}

/** A directory industry, or (key null) one typed by hand. */
interface Industry {
  key: string | null;
  label: string;
  /** The visitor's own industry name, for "Other" with or without a category. */
  ownName?: string;
}

/** Text field that filters every industry and category as you type, or keeps the typed text. */
function IndustryField({
  value,
  onChange,
}: {
  value: Industry | null;
  onChange: (v: Industry | null) => void;
}) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const typed = text.trim();
  const matches = searchIndustries(value ? '' : text);
  // Typed text is always offered as the last choice, unless it names a listed industry.
  const offerTyped =
    !value && typed.length > 0 && !matches.some((m) => m.subIndustry.toLowerCase() === typed.toLowerCase());
  const total = matches.length + (offerTyped ? 1 : 0);
  // Nothing listed matches: the typed name comes first, then the "Other" of every category.
  const noMatch = offerTyped && !matches.some((m) => named(m.label));
  const first = noMatch ? 1 : 0;
  const typedIndex = noMatch ? 0 : matches.length;

  /** Every typed word is in the label, so the text was a search, not an industry's own name. */
  function named(label: string) {
    return typed.toLowerCase().split(/\s+/).every((t) => label.toLowerCase().includes(t));
  }

  useEffect(() => {
    if (open) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  function pick(index: number) {
    const m = offerTyped && index === typedIndex ? null : matches[index - first];
    const next: Industry = !m
      ? { key: null, label: typed, ownName: typed }
      : { key: m.key, label: m.label, ...(isOtherIndustry(m.key) && !value && !named(m.label) && { ownName: typed }) };
    setText(next.label);
    onChange(next);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (total) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : total - 1)) % total);
    } else if (e.key === 'Enter' && open && total) {
      e.preventDefault();
      pick(active);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault(); // close the list, not the popup
      setOpen(false);
    }
  }

  const typedOption = (
    <Option index={typedIndex} active={active === typedIndex} onPick={pick}>
      <span className="font-semibold text-drawlead">Other</span>
      <span className="text-slate-600"> – create “{typed}” dashboard</span>
    </Option>
  );

  return (
    <div className="relative">
      <input
        required
        role="combobox"
        aria-label="Industry"
        aria-expanded={open}
        aria-controls="industry-list"
        aria-autocomplete="list"
        aria-activedescendant={open && total ? `industry-${active}` : undefined}
        placeholder="Industry"
        autoComplete="off"
        maxLength={120}
        value={text}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          setText(e.target.value);
          onChange(null);
          setActive(0);
          setOpen(true);
        }}
        className={cn(FIELD, value && !value.key && 'pr-20')}
      />
      {value && !value.key && (
        <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-drawlead-mint px-2.5 py-1 text-xs font-semibold text-drawlead">
          Other
        </span>
      )}
      {open && total > 0 && (
        // Opens upward so the popup's edge never cuts it off. Keep focus in the field on click.
        <div
          ref={list}
          id="industry-list"
          role="listbox"
          aria-label="Industries"
          onMouseDown={(e) => e.preventDefault()}
          className="absolute bottom-full z-10 mb-2 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl"
        >
          {noMatch && typedOption}
          {noMatch && <div className="px-4 pb-1 pt-2 text-xs font-semibold text-drawlead">Or choose your category</div>}
          {matches.map((m, i) => (
            <div key={m.key}>
              {!noMatch && m.category !== matches[i - 1]?.category && (
                <div className="px-4 pb-1 pt-2 text-xs font-semibold text-drawlead">{m.category}</div>
              )}
              <Option index={i + first} active={active === i + first} onPick={pick}>
                {noMatch ? m.label : m.subIndustry}
              </Option>
            </div>
          ))}
          {offerTyped && !noMatch && typedOption}
        </div>
      )}
    </div>
  );
}

function Option({
  index,
  active,
  onPick,
  children,
}: {
  index: number;
  active: boolean;
  onPick: (index: number) => void;
  children: React.ReactNode;
}) {
  return (
    <div
      id={`industry-${index}`}
      role="option"
      aria-selected={active}
      onClick={() => onPick(index)}
      className={cn('cursor-pointer px-4 py-2 text-sm hover:bg-drawlead-mint', active && 'bg-drawlead-mint')}
    >
      {children}
    </div>
  );
}
