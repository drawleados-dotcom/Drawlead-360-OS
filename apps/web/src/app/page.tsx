import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  Check,
  GraduationCap,
  HardHat,
  HeartPulse,
  LineChart,
  Megaphone,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { VisitTracker } from './Landingpage/visit-tracker';

/** Small green tick pinned to a card's corner. */
function Tick({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'absolute flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white',
        className,
      )}
    >
      <Check className="h-3 w-3" strokeWidth={3} />
    </span>
  );
}

/** Round, coloured bubble holding an industry icon. */
function Bubble({ icon: Icon, size, tone }: { icon: LucideIcon; size: 'sm' | 'md' | 'lg'; tone: string }) {
  const dims = { sm: 'h-14 w-14', md: 'h-20 w-20', lg: 'h-32 w-32' }[size];
  const icon = { sm: 'h-6 w-6', md: 'h-8 w-8', lg: 'h-12 w-12' }[size];
  return (
    <div className={cn('flex items-center justify-center rounded-full shadow-sm', dims, tone)}>
      <Icon className={icon} strokeWidth={1.75} />
    </div>
  );
}

/** White label card: icon tile + title + caption, with a tick. */
function Label({ icon: Icon, tone, title, sub }: { icon: LucideIcon; tone: string; title: string; sub: string }) {
  return (
    <div className="relative flex items-center gap-2.5 rounded-lg bg-white px-3 py-2.5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-100">
      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md', tone)}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="leading-tight">
        <p className="whitespace-nowrap text-[13px] font-semibold text-slate-800">{title}</p>
        <p className="whitespace-nowrap text-[11px] text-slate-500">{sub}</p>
      </div>
      <Tick className="-right-2 -top-2" />
    </div>
  );
}

export default function IndexPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-b from-slate-50 via-indigo-50/40 to-white px-4 py-16">
      <VisitTracker />
      {/* Soft background glows */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-32 top-10 h-80 w-80 rounded-full bg-brand-100/50 blur-3xl" />
        <div className="absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-amber-100/50 blur-3xl" />
      </div>

      {/* Floating cards: decorative, desktop only */}
      <div aria-hidden className="pointer-events-none absolute inset-0 mx-auto hidden max-w-7xl lg:block">
        {/* Left column */}
        <div className="absolute left-[6%] top-[12%]">
          <Bubble icon={HardHat} size="md" tone="bg-amber-100 text-amber-600" />
          <div className="absolute left-14 top-[-18px]">
            <Label icon={HardHat} tone="bg-amber-500 text-white" title="Construction OS" sub="Sites, labour & materials" />
          </div>
        </div>

        <div className="absolute left-[4%] top-[42%] flex items-end gap-2">
          <Bubble icon={Building2} size="sm" tone="bg-sky-100 text-sky-600" />
          <div className="relative rounded-lg bg-white p-2.5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-sky-500 text-white">
              <Building2 className="h-4 w-4" />
            </span>
            <Tick className="-right-2 -top-2" />
          </div>
        </div>

        <div className="absolute bottom-[12%] left-[12%]">
          <Bubble icon={LineChart} size="lg" tone="bg-brand-100 text-brand-600" />
          {/* hand-drawn arrow pointing at the bubble */}
          <svg viewBox="0 0 60 50" className="absolute -right-14 -top-4 h-12 w-14 text-amber-400" fill="none">
            <path d="M55 6c-6 14-20 22-38 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M22 22l-7 8 9 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="absolute -bottom-6 left-16">
            <Label icon={LineChart} tone="bg-brand-600 text-white" title="Sales pipeline" sub="Leads to booked deals" />
          </div>
        </div>

        {/* Right column */}
        <div className="absolute right-[8%] top-[10%]">
          <Bubble icon={HeartPulse} size="md" tone="bg-rose-100 text-rose-500" />
          <div className="absolute right-10 top-14">
            <Label icon={HeartPulse} tone="bg-rose-500 text-white" title="Healthcare OS" sub="Clinics, labs & billing" />
          </div>
        </div>

        <div className="absolute right-[16%] top-[40%]">
          <Bubble icon={Megaphone} size="sm" tone="bg-violet-100 text-violet-600" />
          <div className="absolute -left-10 top-8 rounded-lg bg-white p-2.5 shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-100">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-violet-500 text-white">
              <Megaphone className="h-4 w-4" />
            </span>
            <Tick className="-right-2 -top-2" />
          </div>
        </div>

        <div className="absolute bottom-[10%] right-[6%]">
          <Bubble icon={GraduationCap} size="lg" tone="bg-emerald-100 text-emerald-600" />
          <div className="absolute -bottom-4 right-20">
            <Label icon={GraduationCap} tone="bg-emerald-500 text-white" title="Training OS" sub="Batches, fees & attendance" />
          </div>
        </div>
      </div>

      {/* Centre content */}
      <section className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        <h1 className="text-balance text-[32px] font-semibold leading-tight tracking-tight text-slate-800 sm:text-5xl">
          Build Your{' '}
          <span className="relative inline-block whitespace-nowrap text-brand-600">
            Business Overview
            <svg
              aria-hidden
              viewBox="0 0 300 16"
              preserveAspectRatio="none"
              className="absolute -bottom-3 left-0 h-3.5 w-full text-amber-400"
              fill="none"
            >
              <path d="M4 11C70 4 160 2 296 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
              <path d="M40 14c60-4 130-5 220-2" stroke="currentColor" strokeWidth="3" strokeLinecap="round" opacity=".7" />
            </svg>
          </span>
        </h1>

        <p className="mt-7 max-w-md text-pretty text-base text-slate-500 sm:text-lg">
          One OS for your whole business: sales, operations, finance and your team, all in one place.
        </p>

        <Link
          href="/Landingpage#signup"
          className="group mt-9 inline-flex h-12 w-full max-w-[260px] items-center justify-center gap-2 rounded-lg bg-brand-600 px-6 text-base font-medium text-white shadow-lg shadow-brand-600/25 transition hover:bg-brand-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          Start to Build
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>

        <p className="mt-5 text-sm text-slate-500">
          Already have an account?{' '}
          <Link href="/Landingpage#signin" className="font-medium text-brand-600 hover:text-brand-700">
            Sign in
          </Link>
        </p>
      </section>
    </main>
  );
}
