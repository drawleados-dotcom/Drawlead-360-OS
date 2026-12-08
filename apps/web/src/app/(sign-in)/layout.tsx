import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { CountUp } from '@/components/count-up';
import { INDUSTRY_COUNT } from '@/lib/industry-stats';
import { manrope } from '@/lib/fonts';
import { cn } from '@/lib/cn';
import { Glows, Underlined } from '../page-decor';

const STATS = [
  { to: INDUSTRY_COUNT, label: 'Industries' },
  { to: 6, label: 'Departments' },
  { to: 1, label: 'Platform' },
];

/** Customer sign-in shell, styled like the landing page (mint gradient, green brand, Manrope). */
export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className={cn(
        manrope.className,
        'relative flex min-h-dvh flex-col overflow-hidden bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-[#F7F9F8]',
      )}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] opacity-40 [background-size:22px_22px]"
      />
      <Glows />

      <header className="relative z-10 border-b border-slate-100 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Drawlead OS home">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-drawlead text-lg font-bold text-white">
              D
            </span>
            <span className="text-lg font-extrabold tracking-tight text-neutral-950">
              Drawlead <span className="text-drawlead-light">OS</span>
            </span>
          </Link>
          <Link
            href="/"
            className="inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-slate-700 transition hover:bg-drawlead-mint hover:text-drawlead"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to home
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
        <div className="hidden lg:block">
          <h1 className="text-balance text-5xl font-semibold leading-tight tracking-tight text-drawlead-dark">
            One OS. <Underlined>Every Business.</Underlined>
          </h1>
          <p className="mt-7 max-w-md text-pretty text-lg text-slate-500">
            Sales, marketing, operations, finance, HR and management: one connected operating system, configured for
            your industry.
          </p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {STATS.map((s) => (
              <div
                key={s.label}
                className="rounded-lg bg-white/80 px-4 py-4 text-center shadow-[0_8px_24px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-100 backdrop-blur-sm"
              >
                <p className="text-3xl font-bold text-drawlead">
                  <CountUp to={s.to} />
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-600">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.25)] ring-1 ring-slate-100 sm:p-8">
          {children}
        </div>
      </main>

      <p className="relative z-10 pb-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Drawlead. All rights reserved.
      </p>
    </div>
  );
}
