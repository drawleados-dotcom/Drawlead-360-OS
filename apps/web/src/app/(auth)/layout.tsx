import { CountUp } from "@/components/count-up";
import { INDUSTRY_COUNT } from "@/lib/industry-stats";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <div className="hidden flex-1 flex-col justify-between bg-slate-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold">
            D
          </div>
          <span className="text-lg font-semibold">Drawlead OS</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-3xl font-bold leading-tight">
            One OS. Every Business.
          </h1>
          <p className="mt-4 text-slate-300">
            Sales, Marketing, Operations, Finance, HR and Management — one
            connected operating system, configured for your industry.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3 text-center text-xs text-slate-400">
            <div className="rounded-lg bg-slate-800 p-3">
              <div className="text-xl font-bold text-white">
                <CountUp to={6} />
              </div>
              Departments
            </div>
            <div className="rounded-lg bg-slate-800 p-3">
              <div className="text-xl font-bold text-white">
                <CountUp to={INDUSTRY_COUNT} />
              </div>
              Industries
            </div>
            <div className="rounded-lg bg-slate-800 p-3">
              <div className="text-xl font-bold text-white">
                <CountUp to={1} />
              </div>
              Platform
            </div>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          © {new Date().getFullYear()} Drawlead. All rights reserved.
        </p>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
