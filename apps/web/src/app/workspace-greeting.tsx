'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Star } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Glows, Underlined } from './page-decor';

/** Full-screen greeting shown once the workspace exists. Its button opens the dashboard. */
export function WorkspaceGreeting({ businessName, ownerName }: { businessName: string; ownerName: string }) {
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
        <Stars />

        <section className="relative flex flex-1 flex-col items-center justify-center py-12">
          <h1
            id="greeting-title"
            className="text-balance text-[32px] font-semibold leading-tight tracking-tight text-drawlead-dark sm:text-5xl"
          >
            Your Workspace <Underlined>is Ready</Underlined>
          </h1>
          <dl className="mt-12 w-full max-w-2xl space-y-8">
            <Detail label="Business Name" value={businessName} />
            <Detail label="Owner Name" value={ownerName} />
          </dl>
        </section>

        <div className="relative pb-10 sm:pb-14">
          <button
            type="button"
            onClick={explore}
            disabled={leaving}
            className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-drawlead px-6 py-3 text-base font-medium text-white shadow-lg shadow-drawlead/25 transition-colors hover:bg-drawlead-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-drawlead disabled:opacity-60 motion-safe:animate-float"
          >
            {leaving ? 'Opening your Workspace…' : 'Explore your Workspace in the big screen'}
            <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      </div>
    </dialog>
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
