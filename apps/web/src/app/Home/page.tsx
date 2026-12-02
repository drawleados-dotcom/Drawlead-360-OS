import type { Metadata } from 'next';
import Link from 'next/link';
import { Lexend } from 'next/font/google';
import {
  BarChart3,
  Briefcase,
  Megaphone,
  Settings2,
  Users,
  Wallet,
} from 'lucide-react';
import { RegisterForm } from '@/components/register-form';

const lexend = Lexend({ subsets: ['latin'], weight: ['300', '400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: 'Drawlead 360 OS — Build your Business Overview',
  description:
    'Sales, Marketing, Operations, Finance, HR and Management — one connected operating system, configured for your industry.',
};

const NAV = [
  { label: 'About', href: '#about' },
  { label: 'Service', href: '#service' },
  { label: 'Contact', href: '#contact' },
];

const SERVICES = [
  { icon: BarChart3, name: 'Sales', text: 'Leads, deals, quotes and orders in one pipeline.' },
  { icon: Megaphone, name: 'Marketing', text: 'Campaigns, enquiries and follow-ups that turn into customers.' },
  { icon: Settings2, name: 'Operations', text: 'Jobs, schedules, stock and delivery, configured for your industry.' },
  { icon: Wallet, name: 'Finance', text: 'Invoices, payments, expenses and billing at a glance.' },
  { icon: Users, name: 'HR', text: 'Employees, teams, attendance and timesheets.' },
  { icon: Briefcase, name: 'Management', text: 'A 360° overview of every business you run.' },
];

export default function HomePage() {
  return (
    <div className={`${lexend.className} min-h-screen bg-white text-slate-900`}>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-400 via-teal-600 to-indigo-500 text-white">
        {/* Diagonal light bands */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'repeating-linear-gradient(115deg, rgba(255,255,255,0.07) 0 140px, rgba(255,255,255,0) 140px 280px)',
          }}
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-8">
          <header className="flex flex-wrap items-center justify-between gap-4 py-6 sm:py-8">
            <Link href="/Home" className="text-[28px] font-semibold leading-none tracking-tight sm:text-[38px]">
              Drawlead <span className="font-light">360 OS</span>
            </Link>
            <nav className="flex items-center gap-6 sm:gap-9">
              {NAV.map((n) => (
                <a
                  key={n.href}
                  href={n.href}
                  className="text-[14px] font-normal text-white/90 transition hover:text-white"
                >
                  {n.label}
                </a>
              ))}
            </nav>
          </header>

          <div className="grid items-center gap-10 pb-16 pt-8 lg:grid-cols-[1fr_440px] lg:gap-16 lg:pb-24 lg:pt-12">
            <div>
              <h1 className="text-[32px] font-bold leading-tight sm:text-[45px]">
                Build your Business Overview
              </h1>
              <p className="mt-5 max-w-xl text-base font-light leading-relaxed text-white/90 sm:text-lg">
                Sales, Marketing, Operations, Finance, HR and Management — one connected operating
                system, configured for your industry.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href="#about"
                  className="rounded-full border-2 border-white px-6 py-2.5 text-sm font-medium uppercase tracking-wide transition hover:bg-white hover:text-teal-700"
                >
                  Learn more
                </a>
                <Link
                  href="/login"
                  className="rounded-full px-6 py-2.5 text-sm font-medium uppercase tracking-wide text-white/90 underline-offset-4 hover:underline"
                >
                  Sign in
                </Link>
              </div>
              <div className="mt-10 grid max-w-md grid-cols-3 gap-3 text-center">
                {[
                  ['6', 'Departments'],
                  ['400+', 'Industries'],
                  ['1', 'Platform'],
                ].map(([value, label]) => (
                  <div key={label} className="rounded-xl bg-white/10 p-3 backdrop-blur-sm">
                    <div className="text-xl font-semibold">{value}</div>
                    <div className="text-xs text-white/75">{label}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl bg-slate-50 p-6 font-sans text-slate-900 shadow-2xl sm:p-8">
              <RegisterForm />
            </div>
          </div>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-4 px-4 py-20 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-medium uppercase tracking-widest text-teal-600">About</p>
          <h2 className="mt-3 text-3xl font-semibold">One OS. Every Business.</h2>
          <p className="mt-5 font-light leading-relaxed text-slate-600">
            Drawlead 360 OS is a business operating system for 400+ industries. Pick your industry
            and your workspace is set up with the modules, workflows and dashboards that fit how you
            work, so every department runs on the same connected data.
          </p>
        </div>
      </section>

      {/* Service */}
      <section id="service" className="scroll-mt-4 bg-slate-50 px-4 py-20 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <p className="text-sm font-medium uppercase tracking-widest text-teal-600">Service</p>
            <h2 className="mt-3 text-3xl font-semibold">Every department, connected</h2>
          </div>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map(({ icon: Icon, name, text }) => (
              <div key={name} className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-500 text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-medium">{name}</h3>
                <p className="mt-1 text-sm font-light text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section id="contact" className="scroll-mt-4 px-4 py-20 sm:px-8">
        <div className="mx-auto max-w-3xl rounded-3xl bg-gradient-to-br from-emerald-400 via-teal-600 to-indigo-500 px-6 py-12 text-center text-white sm:px-12">
          <p className="text-sm font-medium uppercase tracking-widest text-white/80">Contact</p>
          <h2 className="mt-3 text-3xl font-semibold">Ready to run your business on one OS?</h2>
          <p className="mt-4 font-light text-white/90">
            Create your workspace in minutes, or sign in to continue where you left off.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/register"
              className="rounded-full bg-white px-6 py-2.5 text-sm font-medium text-teal-700 transition hover:bg-white/90"
            >
              Create account
            </Link>
            <Link
              href="/login"
              className="rounded-full border-2 border-white px-6 py-2.5 text-sm font-medium transition hover:bg-white hover:text-teal-700"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} Drawlead. All rights reserved.
      </footer>
    </div>
  );
}
