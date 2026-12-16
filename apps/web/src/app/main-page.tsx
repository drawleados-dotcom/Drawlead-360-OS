import {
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
import { manrope } from '@/lib/fonts';
import { VisitTracker } from './visit-tracker';
import { Glows, Underlined } from './page-decor';
import { StartToBuild } from './start-to-build';
import { LandingHeader } from './landing-header';
import { LandingSections } from './landing-sections';
import type { BOSS_EVENT } from '@/lib/events';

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

/** White label card: icon tile + title + caption, with a tick. `compact` is the phone and tablet size. */
function Label({
  icon: Icon,
  tone,
  title,
  sub,
  compact,
}: {
  icon: LucideIcon;
  tone: string;
  title: string;
  sub: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        'relative flex items-center rounded-lg bg-white shadow-[0_8px_24px_-8px_rgba(15,23,42,0.18)] ring-1 ring-slate-100',
        compact ? 'gap-2 px-2.5 py-1.5' : 'gap-2.5 px-3 py-2.5',
      )}
    >
      <span
        className={cn('flex shrink-0 items-center justify-center rounded-md', compact ? 'h-7 w-7' : 'h-8 w-8', tone)}
      >
        <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </span>
      <div className="leading-tight">
        <p className="whitespace-nowrap text-[13px] font-semibold text-slate-800">{title}</p>
        <p className="whitespace-nowrap text-[11px] text-slate-500">{sub}</p>
      </div>
      <Tick className="-right-2 -top-2" />
    </div>
  );
}

type Card = { icon: LucideIcon; bubble: string; tile: string; title: string; sub: string };

/** Phone and tablet: bubble-and-label cards beside the centre content, alternating left and right. */
function MobileCards({ cards }: { cards: Card[] }) {
  return (
    <div aria-hidden className="pointer-events-none flex w-full max-w-lg flex-1 flex-col justify-center lg:hidden">
      <div className="flex max-h-60 min-h-[148px] flex-1 flex-col justify-between">
        {cards.map((c, i) => {
          const right = i % 2 === 1;
          return (
            <div key={c.title} className="relative h-[42px]">
              <div className={cn('absolute', right ? 'bottom-0 right-0' : 'left-0 top-0')}>
                <Bubble icon={c.icon} size="sm" tone={c.bubble} />
              </div>
              <div className={cn('absolute top-0', right ? 'right-[50px]' : 'left-11')}>
                <Label compact icon={c.icon} tone={c.tile} title={c.title} sub={c.sub} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const MOBILE_TOP: Card[] = [
  { icon: HardHat, bubble: 'bg-amber-100 text-amber-600', tile: 'bg-amber-500 text-white', title: 'Construction OS', sub: 'Sites, labour & materials' },
  { icon: HeartPulse, bubble: 'bg-rose-100 text-rose-500', tile: 'bg-rose-500 text-white', title: 'Healthcare OS', sub: 'Clinics, labs & billing' },
  { icon: Megaphone, bubble: 'bg-violet-100 text-violet-600', tile: 'bg-violet-500 text-white', title: 'Marketing', sub: 'Campaigns & leads' },
];

const MOBILE_BOTTOM: Card[] = [
  { icon: LineChart, bubble: 'bg-drawlead-mint text-drawlead', tile: 'bg-drawlead text-white', title: 'Sales pipeline', sub: 'Leads to booked deals' },
  { icon: GraduationCap, bubble: 'bg-emerald-100 text-emerald-600', tile: 'bg-emerald-500 text-white', title: 'Training OS', sub: 'Batches, fees & attendance' },
  { icon: Building2, bubble: 'bg-sky-100 text-sky-600', tile: 'bg-sky-500 text-white', title: 'Real Estate OS', sub: 'Projects, units & bookings' },
];

/**
 * The registration screen: the main page, and the exhibition tablet when
 * `event` is set (registrations then join that event's preview queue).
 */
export function MainPage({ event }: { event?: typeof BOSS_EVENT.key } = {}) {
  // The exhibition tablet shows only the registration screen.
  if (event) {
    return (
      <main className="relative flex min-h-dvh flex-col items-center justify-center gap-5 overflow-hidden bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-white px-4 py-5 lg:py-16">
        <Hero event={event} />
      </main>
    );
  }

  return (
    <div id="landing" className={cn(manrope.className, 'bg-[#F7F9F8]')}>
      <VisitTracker />
      <LandingHeader />
      <main>
        {/* 1. Home */}
        <section
          id="home"
          aria-label="Home"
          className="relative flex min-h-[min(calc(100dvh-4rem),960px)] scroll-mt-16 flex-col items-center justify-center gap-5 overflow-hidden bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-[#F7F9F8] px-4 py-5 lg:py-16"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] opacity-40 [background-size:22px_22px]"
          />
          <Hero />
        </section>
        {/* 2-7 */}
        <LandingSections />
      </main>
    </div>
  );
}

/** Three headline numbers shown in a row under Start to Build. */
const HERO_STATS = [
  { value: '400+', label: 'Industries' },
  { value: '6', label: 'Departments' },
  { value: '1', label: 'Platform' },
];

/** The registration hero: floating industry cards around the headline and Start to Build. */
function Hero({ event }: { event?: typeof BOSS_EVENT.key }) {
  return (
    <>
      <Glows />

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
          <Bubble icon={LineChart} size="lg" tone="bg-drawlead-mint text-drawlead" />
          {/* hand-drawn arrow pointing at the bubble */}
          <svg viewBox="0 0 60 50" className="absolute -right-14 -top-4 h-12 w-14 text-amber-400" fill="none">
            <path d="M55 6c-6 14-20 22-38 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M22 22l-7 8 9 4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="absolute -bottom-6 left-16">
            <Label icon={LineChart} tone="bg-drawlead text-white" title="Sales pipeline" sub="Leads to booked deals" />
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

      <MobileCards cards={MOBILE_TOP} />

      {/* Centre content */}
      <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        <h1 className="text-balance text-[32px] font-semibold leading-tight tracking-tight text-drawlead-dark sm:text-5xl">
          Build Your{' '}
          <Underlined>Business Overview</Underlined>
        </h1>

        <p className="mt-7 max-w-md text-pretty text-base text-slate-500 sm:text-lg">
          One OS for your whole business: sales, operations, finance and your team, all in one place.
        </p>

        <StartToBuild event={event} />

        <div className="mt-8 grid w-full max-w-xl grid-cols-3 gap-2 sm:gap-3">
          {HERO_STATS.map((s) => (
            <div
              key={s.label}
              className="rounded-lg bg-white/80 px-2 py-4 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-100 backdrop-blur-sm sm:px-4"
            >
              <p className="text-2xl font-bold text-drawlead sm:text-4xl">{s.value}</p>
              <p className="mt-1 text-sm font-semibold text-slate-600 sm:text-base">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      <MobileCards cards={MOBILE_BOTTOM} />
    </>
  );
}
