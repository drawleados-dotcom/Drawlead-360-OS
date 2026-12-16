import {
  BarChart3,
  Building2,
  Car,
  ClipboardCheck,
  Database,
  FileLock2,
  Globe,
  GraduationCap,
  HardHat,
  HeartPulse,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LineChart,
  Megaphone,
  MousePointerClick,
  PartyPopper,
  Scale,
  ScrollText,
  ShieldCheck,
  ShoppingBag,
  Sprout,
  Truck,
  UserRound,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { INDUSTRY_CATEGORIES } from '@/lib/industries';
import { CATEGORY_COUNT, INDUSTRY_COUNT } from '@/lib/industry-stats';
import { StartCta, Wordmark } from './landing-header';

/**
 * Optional section videos. Put a file in apps/web/public/videos/ and set its path here
 * (e.g. '/videos/modules.mp4'); until then each section shows its built-in illustration.
 * The project has no video files yet, so none are set.
 */
const SECTION_VIDEOS: Partial<Record<'industries' | 'modules' | 'how-it-works' | 'dashboards' | 'security', string>> = {};

/** Pastel card tones, in the order the reference palette uses them. */
const TONES = [
  { card: 'bg-[#E6F4EC]', icon: 'text-drawlead' },
  { card: 'bg-[#E6EEFB]', icon: 'text-sky-700' },
  { card: 'bg-[#EEE8FA]', icon: 'text-violet-700' },
  { card: 'bg-[#E2F3F1]', icon: 'text-teal-700' },
  { card: 'bg-[#FBE8EF]', icon: 'text-rose-700' },
  { card: 'bg-[#FCEDE0]', icon: 'text-orange-700' },
];

function Section({
  id,
  eyebrow,
  title,
  accent,
  intro,
  className,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  accent: string;
  intro: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn('scroll-mt-16 px-4 py-20 sm:px-6 lg:py-28', className)}>
      <div className="mx-auto max-w-7xl">
        <p className="inline-flex items-center gap-2 rounded-full border border-drawlead/15 bg-drawlead-mint/60 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-drawlead">
          <span className="h-1.5 w-1.5 rounded-full bg-drawlead" />
          {eyebrow}
        </p>
        <h2 id={`${id}-title`} className="mt-5 max-w-3xl text-balance text-3xl font-extrabold leading-[1.1] tracking-tight text-neutral-950 sm:text-5xl">
          {title} <span className="text-drawlead">{accent}</span>
        </h2>
        <p className="mt-5 max-w-2xl text-pretty text-base text-slate-600 sm:text-lg">{intro}</p>
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}

/** 16:9 media frame: the section's video when one is set, otherwise its illustration. */
function Media({ video, label, children }: { video?: string; label: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl bg-white p-2 shadow-[0_24px_60px_-24px_rgba(12,42,28,0.35)] ring-1 ring-slate-200/70">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-50">
        {video ? (
          <video
            src={video}
            aria-label={label}
            className="absolute inset-0 h-full w-full object-cover"
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          />
        ) : (
          <div role="img" aria-label={label} className="absolute inset-0">
            {children}
          </div>
        )}
      </div>
    </div>
  );
}

function IconTile({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) {
  return (
    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/5">
      <Icon className={cn('h-5 w-5', tone)} strokeWidth={1.9} />
    </span>
  );
}

/* ------------------------------------------------------------------ 2 */

const INDUSTRY_OSES: { icon: LucideIcon; title: string }[] = [
  { icon: HardHat, title: 'Construction OS' },
  { icon: HeartPulse, title: 'Healthcare OS' },
  { icon: Building2, title: 'Real Estate OS' },
  { icon: GraduationCap, title: 'Training OS' },
  { icon: ShoppingBag, title: 'Retail OS' },
  { icon: Truck, title: 'Transport & Shipping OS' },
  { icon: Car, title: 'Car & Motorcycle OS' },
  { icon: Sprout, title: 'Agriculture OS' },
  { icon: Landmark, title: 'Finance & Insurance OS' },
  { icon: Scale, title: 'Legal & Accounting OS' },
  { icon: Wrench, title: 'Repair OS' },
  { icon: PartyPopper, title: 'Event & Business OS' },
];

function Industries() {
  return (
    <Section
      id="industries"
      eyebrow="Industries"
      title={`${INDUSTRY_COUNT} industries.`}
      accent={`${CATEGORY_COUNT} categories. One OS each.`}
      intro="Pick your industry when you start and your workspace opens with that industry's own workflows, on the same shared business core."
    >
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <Media video={SECTION_VIDEOS.industries} label="Industry operating systems">
          <div className="grid h-full grid-cols-3 gap-2 p-3 sm:grid-cols-4 sm:gap-3 sm:p-5">
            {INDUSTRY_OSES.map((o, i) => {
              const t = TONES[i % TONES.length];
              return (
                <div
                  key={o.title}
                  // Phones fit three rows of three in the 16:9 frame; the last row shows from sm up.
                  className={cn('flex-col justify-between rounded-xl p-2 sm:flex sm:p-3', i >= 9 ? 'hidden' : 'flex', t.card)}
                >
                  <o.icon className={cn('h-4 w-4 sm:h-5 sm:w-5', t.icon)} strokeWidth={1.9} />
                  <p className="mt-1 text-[10px] font-semibold leading-tight text-slate-800 sm:text-xs">{o.title}</p>
                </div>
              );
            })}
          </div>
        </Media>

        <ul aria-label="Industry categories" className="flex flex-wrap gap-2">
          {INDUSTRY_CATEGORIES.map((c, i) => (
            <li
              key={c}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-sm font-medium text-slate-700 ring-1 ring-black/5',
                TONES[i % TONES.length].card,
              )}
            >
              {c}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ 3 */

const MODULES: { icon: LucideIcon; title: string; sub: string }[] = [
  { icon: LineChart, title: 'Sales', sub: 'Leads, customers & pipeline' },
  { icon: Megaphone, title: 'Marketing', sub: 'Campaigns & leads' },
  { icon: ClipboardCheck, title: 'Operations', sub: 'Projects, tasks, inventory, procurement & QC' },
  { icon: Wallet, title: 'Finance', sub: 'Invoices, payments, expenses & budgets' },
  { icon: Users, title: 'HR', sub: 'Employees, attendance & payroll' },
  { icon: Globe, title: 'Website', sub: 'Pages, blog, store & builder' },
];

function Modules() {
  return (
    <Section
      id="modules"
      eyebrow="Modules"
      title="One OS for your"
      accent="whole business."
      intro="Sales, operations, finance and your team, all in one place. Your industry's own operations sit inside the Operations department."
      className="bg-white"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((m, i) => {
          const t = TONES[i % TONES.length];
          return (
            <article key={m.title} className={cn('group rounded-2xl p-6 ring-1 ring-black/5 transition hover:-translate-y-1 hover:shadow-lg', t.card)}>
              <IconTile icon={m.icon} tone={t.icon} />
              <h3 className="mt-5 text-lg font-bold text-neutral-950">{m.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{m.sub}</p>
            </article>
          );
        })}
      </div>
      {SECTION_VIDEOS.modules && (
        <div className="mt-10">
          <Media video={SECTION_VIDEOS.modules} label="Drawlead OS modules">
            {null}
          </Media>
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ 4 */

const STEPS: { icon: LucideIcon; title: string; sub: string }[] = [
  { icon: MousePointerClick, title: 'Tap Start to Build', sub: 'One button on this page opens the form.' },
  { icon: UserRound, title: 'Tell us about your business', sub: 'Your name, phone, business name and industry.' },
  { icon: LayoutDashboard, title: 'Your workspace is ready', sub: "Open your dashboard with your industry's OS set up." },
];

function HowItWorks() {
  return (
    <Section
      id="how-it-works"
      eyebrow="How it works"
      title="From sign-up to workspace"
      accent="in three steps."
      intro="No setup calls and no long forms. Answer four fields and your business workspace is created."
    >
      <div className="grid gap-10 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <ol className="space-y-4">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-2xl bg-white p-5 ring-1 ring-slate-200/70">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-drawlead text-sm font-bold text-white">
                {i + 1}
              </span>
              <div>
                <h3 className="font-bold text-neutral-950">{s.title}</h3>
                <p className="mt-0.5 text-sm text-slate-600">{s.sub}</p>
              </div>
            </li>
          ))}
          <li className="list-none pt-2">
            <StartCta />
          </li>
        </ol>

        <Media video={SECTION_VIDEOS['how-it-works']} label="The Start to Build form">
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-drawlead-mint/70 to-white p-4">
            <div className="w-full max-w-xs space-y-2 rounded-2xl bg-white p-4 shadow-xl ring-1 ring-slate-100 sm:space-y-2.5 sm:p-5">
              <p className="text-sm font-bold text-drawlead-dark sm:text-base">Start to Build</p>
              {['Name', 'Phone', 'Business Name', 'Industry'].map((f) => (
                <div key={f} className="flex h-7 items-center rounded-md border border-slate-200 px-2.5 text-[11px] text-slate-400 sm:h-9 sm:text-xs">
                  {f}
                </div>
              ))}
              <div className="flex h-7 items-center justify-center rounded-md bg-drawlead text-[11px] font-semibold text-white sm:h-9 sm:text-xs">
                Create workspace
              </div>
            </div>
          </div>
        </Media>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ 5 */

const DASH_POINTS: { icon: LucideIcon; title: string; sub: string }[] = [
  { icon: LayoutDashboard, title: 'Industry overview', sub: 'Each industry OS adds its own overview to the workspace dashboard.' },
  { icon: BarChart3, title: 'Charts that drill down', sub: 'Pipeline and status charts open the list filtered to what you clicked.' },
  { icon: ScrollText, title: 'Monthly management view', sub: 'Management reports and projects in one department.' },
];

function Dashboards() {
  const bars = [38, 62, 48, 80, 56, 92, 70];
  return (
    <Section
      id="dashboards"
      eyebrow="Dashboards"
      title="See your whole business"
      accent="at a glance."
      intro="Every workspace opens on a dashboard built from your own data, so the numbers you need are the first thing you see."
      className="bg-white"
    >
      <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
        <Media video={SECTION_VIDEOS.dashboards} label="Workspace dashboard illustration">
          <div className="flex h-full flex-col gap-2 bg-slate-50 p-3 sm:gap-3 sm:p-5">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {['Leads', 'Invoices', 'Tasks'].map((k, i) => (
                <div key={k} className={cn('rounded-xl p-2 sm:p-3', TONES[i].card)}>
                  <p className="text-[10px] font-medium text-slate-500 sm:text-xs">{k}</p>
                  <div className="mt-1.5 h-2.5 w-2/3 rounded bg-white/90 sm:h-3.5" />
                </div>
              ))}
            </div>
            <div className="flex flex-1 items-end gap-1.5 rounded-xl bg-white p-3 ring-1 ring-slate-100 sm:gap-3 sm:p-4">
              {bars.map((h, i) => (
                <div key={i} className="flex-1 rounded-t-md bg-gradient-to-t from-drawlead to-drawlead-light" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </Media>

        <div className="space-y-5">
          {DASH_POINTS.map((p, i) => (
            <div key={p.title} className="flex gap-4">
              <IconTile icon={p.icon} tone={TONES[i].icon} />
              <div>
                <h3 className="font-bold text-neutral-950">{p.title}</h3>
                <p className="mt-0.5 text-sm text-slate-600">{p.sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ 6 */

const SECURITY: { icon: LucideIcon; title: string; sub: string }[] = [
  { icon: Database, title: 'Tenant isolation', sub: 'Every query is scoped to your business, backed by PostgreSQL Row-Level Security.' },
  { icon: KeyRound, title: 'Secure sign-in', sub: 'Passwords hashed with bcrypt, short-lived access tokens and hashed refresh tokens.' },
  { icon: ShieldCheck, title: 'Roles & permissions', sub: 'Team members get roles, and each role carries exactly the permissions it needs.' },
  { icon: FileLock2, title: 'Audit logging', sub: 'Important actions are recorded, so you can see who changed what.' },
];

function Security() {
  return (
    <Section
      id="security"
      eyebrow="Security"
      title="Your data stays"
      accent="your data."
      intro="Drawlead OS is multi-tenant by design, with isolation in the application and again in the database."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SECURITY.map((s) => (
          <article key={s.title} className="rounded-2xl bg-drawlead-dark p-6 text-white">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10">
              <s.icon className="h-5 w-5 text-drawlead-light" strokeWidth={1.9} />
            </span>
            <h3 className="mt-5 text-lg font-bold">{s.title}</h3>
            <p className="mt-1 text-sm text-white/70">{s.sub}</p>
          </article>
        ))}
      </div>
      {SECTION_VIDEOS.security && (
        <div className="mt-10">
          <Media video={SECTION_VIDEOS.security} label="Drawlead OS security">
            {null}
          </Media>
        </div>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ 7 */

function GetStarted() {
  return (
    <section id="get-started" aria-labelledby="get-started-title" className="scroll-mt-16 px-4 pb-10 pt-20 sm:px-6 lg:pt-28">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-neutral-950 px-6 py-16 text-center sm:px-12 lg:py-20">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-drawlead/40 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-drawlead-light/25 blur-3xl" />
        <h2 id="get-started-title" className="relative text-balance text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
          One OS. <span className="text-drawlead-light">Every Business.</span>
        </h2>
        <p className="relative mx-auto mt-5 max-w-xl text-pretty text-base text-white/70 sm:text-lg">
          The complete Business Operating System. Start with your industry today.
        </p>
        <StartCta className="relative mt-9 h-12 bg-drawlead px-8 text-base hover:bg-drawlead-light" />
      </div>

      <footer className="mx-auto mt-10 flex max-w-7xl flex-col items-center justify-between gap-4 border-t border-slate-200 pt-8 sm:flex-row">
        <Wordmark />
        <p className="text-sm text-slate-500">© {new Date().getFullYear()} Drawlead. All rights reserved.</p>
      </footer>
    </section>
  );
}

/** Sections 2 to 7 of the main page; section 1 is the hero in main-page.tsx. */
export function LandingSections() {
  return (
    <>
      <Industries />
      <Modules />
      <HowItWorks />
      <Dashboards />
      <Security />
      <GetStarted />
    </>
  );
}
