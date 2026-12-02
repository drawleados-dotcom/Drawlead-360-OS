import { VisitTracker } from './Landingpage/visit-tracker';
import { FloatingCards, Glows, Underlined } from './page-decor';
import { StartToBuild } from './start-to-build';

export default function IndexPage() {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-white px-4 py-16">
      <VisitTracker />
      <Glows />

      <FloatingCards />

      {/* Centre content */}
      <section className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        <h1 className="text-balance text-[32px] font-semibold leading-tight tracking-tight text-drawlead-dark sm:text-5xl">
          Build Your{' '}
          <Underlined>Business Overview</Underlined>
        </h1>

        <p className="mt-7 max-w-md text-pretty text-base text-slate-500 sm:text-lg">
          One OS for your whole business: sales, operations, finance and your team, all in one place.
        </p>

        <StartToBuild />
      </section>
    </main>
  );
}
