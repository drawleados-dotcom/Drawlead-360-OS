'use client';

import { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { OPEN_START_TO_BUILD } from './start-to-build';

/** The landing page's seven sections, in page order. Header links and section ids come from here. */
export const LANDING_NAV = [
  { id: 'home', label: 'Home' },
  { id: 'industries', label: 'Industries' },
  { id: 'modules', label: 'Modules' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'dashboards', label: 'Dashboards' },
  { id: 'security', label: 'Security' },
  { id: 'get-started', label: 'Get started' },
] as const;

/** Black pill button that opens the hero's Start to Build popup. */
export function StartCta({ className, label = 'Start to Build' }: { className?: string; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_START_TO_BUILD))}
      className={cn(
        'group inline-flex h-11 items-center justify-center gap-2 rounded-full bg-neutral-950 px-6 text-sm font-semibold text-white shadow-lg shadow-neutral-950/20 transition hover:bg-drawlead-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-drawlead',
        className,
      )}
    >
      {label}
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}

/** Drawlead wordmark: the green D tile used across the app, plus the name. */
export function Wordmark({ light }: { light?: boolean }) {
  return (
    <a href="#home" className="flex items-center gap-2.5" aria-label="Drawlead OS home">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-drawlead text-lg font-bold text-white">D</span>
      <span className={cn('text-lg font-extrabold tracking-tight', light ? 'text-white' : 'text-neutral-950')}>
        Drawlead <span className="text-drawlead-light">OS</span>
      </span>
    </a>
  );
}

export function LandingHeader() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Wordmark />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {LANDING_NAV.slice(1, -1).map((n) => (
            <a
              key={n.id}
              href={`#${n.id}`}
              className="rounded-full px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-drawlead-mint hover:text-drawlead"
            >
              {n.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href="/sign-in"
            className="hidden h-11 items-center rounded-full px-4 text-sm font-semibold text-slate-700 transition hover:bg-drawlead-mint hover:text-drawlead sm:inline-flex"
          >
            Login
          </a>
          <StartCta className="hidden sm:inline-flex" />
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="landing-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="landing-menu" aria-label="Main" className="border-t border-slate-100 bg-white px-4 pb-4 pt-2 lg:hidden">
          {LANDING_NAV.map((n) => (
            <a
              key={n.id}
              href={`#${n.id}`}
              onClick={() => setOpen(false)}
              className="block rounded-lg px-3 py-2.5 text-base font-medium text-slate-700 hover:bg-drawlead-mint hover:text-drawlead"
            >
              {n.label}
            </a>
          ))}
          <a
            href="/sign-in"
            className="block rounded-lg px-3 py-2.5 text-base font-medium text-slate-700 hover:bg-drawlead-mint hover:text-drawlead"
          >
            Login
          </a>
          <StartCta className="mt-3 w-full sm:hidden" />
        </nav>
      )}
    </header>
  );
}
