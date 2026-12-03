'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ExternalLink, Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Glows, Underlined } from './page-decor';

/**
 * Full-screen greeting shown once the workspace exists. Its button opens the dashboard;
 * when the 5s countdown ends it closes, back on the main "Build Your Business Overview" page.
 */
export function WorkspaceGreeting({
  businessName,
  ownerName,
  onExplore,
  onTimeout,
}: {
  businessName: string;
  ownerName: string;
  onExplore: () => void;
  onTimeout: () => void;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  function explore() {
    setLeaving(true);
    onExplore();
    router.push('/dashboard');
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="greeting-title"
      onCancel={(e) => {
        e.preventDefault(); // Esc also goes on to the workspace
        explore();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overflow-x-hidden bg-white p-0 text-center text-slate-900"
    >
      <div className="relative flex min-h-full flex-col overflow-hidden bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-white px-4">
        <Glows />
        <Balloons />
        <MiniStars />
        <Stars />

        <section className="relative flex flex-1 flex-col items-center justify-center py-12">
          <h1
            id="greeting-title"
            className="text-balance text-[32px] font-semibold leading-tight tracking-tight text-drawlead-dark sm:text-5xl"
          >
            Your Workspace Overview <Underlined>is Ready</Underlined>
          </h1>
          <dl className="mt-12 w-full max-w-2xl space-y-8">
            <Detail label="Business Name" value={businessName} />
            <Detail label="Owner Name" value={ownerName} />
          </dl>
          <button
            type="button"
            onClick={explore}
            disabled={leaving}
            className="mt-12 inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-drawlead px-6 py-3 text-base font-medium text-white shadow-lg shadow-drawlead/25 transition-colors hover:bg-drawlead-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-drawlead disabled:opacity-60 motion-safe:animate-float"
          >
            {leaving ? 'Opening your Workspace…' : 'Explore your Workspace in the big screen'}
          </button>
          {!leaving && <Countdown onDone={onTimeout} />}
        </section>
      </div>
    </dialog>
  );
}

/** Seconds the exhibition tablet shows "Ready" before it is back on the registration page. */
const EVENT_RESET_SECONDS = 5;

/**
 * Exhibition tablet, after a visitor registers: a success animation and their
 * registration number, then back to the registration page by itself. It
 * never opens the visitor's Business OS here: that is on the big screen.
 */
export function EventReady({
  code,
  businessName,
  dashboardLink,
  onDone,
}: {
  code: string;
  businessName: string;
  /** The visitor's keyed link; opens their dashboard in a new tab with a session of its own. */
  dashboardLink: string;
  onDone: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [left, setLeft] = useState(EVENT_RESET_SECONDS);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setLeft((n) => Math.max(1, n - 1)), 1000);
    const reset = setTimeout(() => done.current(), EVENT_RESET_SECONDS * 1000);
    return () => {
      clearInterval(tick);
      clearTimeout(reset);
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="event-ready-title"
      onCancel={(e) => e.preventDefault()}
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-white p-0 text-center text-slate-900"
    >
      <div className="relative flex min-h-full flex-col overflow-hidden bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-white px-4">
        <Glows />
        <Balloons />
        <MiniStars />
        <Stars />

        <section className="relative flex flex-1 flex-col items-center justify-center py-12">
          <div className="relative flex h-28 w-28 items-center justify-center sm:h-36 sm:w-36">
            <span aria-hidden className="absolute inset-0 rounded-full bg-emerald-400/40 motion-safe:animate-ping" />
            <span className="relative flex h-full w-full items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl shadow-emerald-500/30 motion-safe:animate-float">
              <Check className="h-14 w-14 sm:h-20 sm:w-20" strokeWidth={3} />
            </span>
          </div>
          <h1
            id="event-ready-title"
            className="mt-10 text-balance text-[32px] font-semibold leading-tight tracking-tight text-drawlead-dark sm:text-5xl"
          >
            Your Business OS Overview <Underlined>Is Ready!</Underlined>
          </h1>
          <p className="mt-6 text-xl font-medium text-slate-600 sm:text-2xl">Explore Your OS on the Big Screen.</p>
          <dl className="mt-10 w-full max-w-2xl space-y-6">
            <Detail label="Business Name" value={businessName} />
            <Detail label="Registration Number" value={code} />
          </dl>
          <a
            href={`${dashboardLink}&tab=1`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-10 inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-drawlead px-8 text-base font-semibold text-white shadow-lg shadow-drawlead/25 hover:bg-drawlead-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-drawlead"
          >
            Open Dashboard
            <ExternalLink className="h-4 w-4" />
          </a>
          <p aria-live="polite" className="mt-10 text-base font-medium tabular-nums text-slate-500">
            Next registration in {left}s
          </p>
        </section>
      </div>
    </dialog>
  );
}

const COUNT_FROM = 5;

/** Counts 5s to 1s below the button, then calls onDone. */
function Countdown({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(COUNT_FROM);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const id = setInterval(() => setLeft((n) => n - 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (left <= 0) done.current();
  }, [left]);

  return (
    <p aria-hidden className="mt-4 text-base font-medium tabular-nums text-slate-500">
      {left}s
    </p>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-base text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-2xl font-semibold text-drawlead-dark sm:text-3xl">{value}</dd>
    </div>
  );
}

const STAR_COUNT = 25;
const STAR_TONES = ['text-amber-400', 'text-drawlead-light', 'text-amber-300', 'text-emerald-500'];

/** 25 stars float up once. Starts spread over 2s plus a 3s rise: 5 seconds in all. */
function Stars() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: STAR_COUNT }, (_, i) => (
        <Star
          key={i}
          fill="currentColor"
          className={cn('absolute top-full opacity-0 motion-safe:animate-star-rise', STAR_TONES[i % STAR_TONES.length])}
          style={{
            left: `${(i * 37 + 2) % 97}%`, // scattered, no two in the same place
            width: 16 + ((i * 7) % 5) * 6,
            height: 16 + ((i * 7) % 5) * 6,
            animationDelay: `${(i * 2) / (STAR_COUNT - 1)}s`,
          }}
        />
      ))}
    </div>
  );
}

const BALLOONS = [
  'left-[3%] top-3 text-rose-400 lg:left-[14%] lg:top-[26%]',
  'left-1/2 top-3 -ml-4 text-amber-400 lg:top-[7%] lg:-ml-6',
  'right-[3%] top-3 text-violet-400 lg:right-[14%] lg:top-[34%]',
  'bottom-3 left-[3%] text-sky-400 lg:bottom-auto lg:left-[17%] lg:top-[51%]',
  'bottom-3 right-[3%] text-drawlead-light lg:bottom-auto lg:right-[5%] lg:top-[52%]',
];

/** Five balloons that stay still. */
function Balloons() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 mx-auto max-w-7xl">
      {BALLOONS.map((place) => (
        <svg key={place} viewBox="0 0 48 92" fill="none" className={cn('absolute w-8 lg:w-12', place)}>
          <path d="M24 60c-5 8 5 13 0 20-2 4-1 7 0 10" className="stroke-slate-300" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M24 52l-5 8h10z" fill="currentColor" />
          <ellipse cx="24" cy="28" rx="21" ry="26" fill="currentColor" />
          <ellipse cx="16" cy="18" rx="4" ry="7" transform="rotate(25 16 18)" fill="white" opacity=".5" />
        </svg>
      ))}
    </div>
  );
}

const MINI_STARS = [
  'left-[8%] top-[18%] lg:left-[27%] lg:top-[16%] text-amber-400',
  'right-[8%] top-[20%] lg:right-[28%] lg:top-[14%] text-drawlead-light',
  'right-[20%] top-[54%] text-amber-300',
  'bottom-[27%] left-[31%] text-emerald-500',
  'bottom-[25%] right-[27%] text-amber-400',
];

/** Five small stars that stay. */
function MiniStars() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 mx-auto max-w-7xl">
      {MINI_STARS.map((place) => (
        <Star key={place} fill="currentColor" className={cn('absolute h-4 w-4', place)} />
      ))}
    </div>
  );
}
