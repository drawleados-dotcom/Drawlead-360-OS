import type { Metadata } from 'next';
import type { StaticImageData } from 'next/image';
import localFont from 'next/font/local';
import { CATEGORY_COUNT, INDUSTRY_COUNT } from '@/lib/industry-stats';
import { AuthCard } from './auth-card';
import { DepartmentsDiagram, IndustriesDiagram } from './diagrams';
import { SiteHeader } from './site-header';
import { VisitTracker } from './visit-tracker';
import agriculture from './images/agriculture.webp';
import construction from './images/construction.webp';
import healthcare from './images/healthcare.webp';
import manufacturing from './images/manufacturing.webp';
import retail from './images/retail.webp';
import technology from './images/technology.webp';

const lexend = localFont({ src: './fonts/Lexend.ttf', weight: '100 900', display: 'swap' });

export const metadata: Metadata = {
  title: 'Drawlead 360 OS — One OS. Every Industry.',
  description:
    'A universal business operating system that connects people, departments, processes and business operations within a single platform.',
};

const STATS: [number, string][] = [
  [CATEGORY_COUNT, 'Categories'],
  [INDUSTRY_COUNT, 'Industries'],
  [1, 'Operating System'],
];

const USE_CASES: { name: string; text: string; image: StaticImageData; alt: string }[] = [
  {
    name: 'Construction',
    text: 'Project planning, site operations, workforce, materials and contractor management.',
    image: construction,
    alt: 'Workers on a construction site',
  },
  {
    name: 'Hospital & Healthcare',
    text: 'Patient management, appointments, treatments, doctors and billing.',
    image: healthcare,
    alt: 'Beds in a hospital ward',
  },
  {
    name: 'Manufacturing',
    text: 'Production, inventory, suppliers and quality management.',
    image: manufacturing,
    alt: 'Robots on a factory assembly line',
  },
  {
    name: 'Retail & Commerce',
    text: 'Products, sales, customers and stock management.',
    image: retail,
    alt: 'Interior of a clothing store',
  },
  {
    name: 'Agriculture',
    text: 'Farm operations, resources and expense management.',
    image: agriculture,
    alt: 'Crop field with the sun on the horizon',
  },
  {
    name: 'Technology',
    text: 'Projects, teams, clients and service management.',
    image: technology,
    alt: 'Software team working on laptops',
  },
];

const CONTAINER = 'mx-auto max-w-7xl 2xl:max-w-[1440px]';
const SECTION = 'px-4 py-16 sm:px-8 lg:py-24';
const H2 = 'text-balance text-[28px] font-semibold leading-tight sm:text-4xl';
const LEAD = 'mt-5 font-light leading-relaxed text-slate-600 sm:text-lg';

export default function LandingPage() {
  return (
    <div className={`${lexend.className} min-h-screen bg-white text-slate-900`}>
      <SiteHeader />

      <main>
        {/* 01 — One OS. Every Industry. */}
        <section className="bg-teal-700 px-4 pb-16 pt-6 text-white sm:px-8 lg:pb-24 lg:pt-10">
          <div className={`${CONTAINER} grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-16`}>
            <div className="lg:pt-12">
              <h1 className="text-4xl font-bold leading-tight sm:text-5xl xl:text-6xl">
                One OS. <br />
                Every Industry.
              </h1>
              <p className="mt-5 max-w-xl font-light leading-relaxed sm:text-lg">
                Drawlead 360 OS is a universal business operating system designed to connect people,
                departments, processes and business operations within a single platform.
              </p>
              <dl className="mt-8 grid max-w-lg grid-cols-3 gap-3 text-center sm:mt-10">
                {STATS.map(([value, label]) => (
                  <div key={label} className="flex flex-col-reverse justify-end rounded-xl bg-teal-800 px-2 py-4">
                    <dt className="text-xs leading-tight text-teal-50 sm:text-sm">{label}</dt>
                    <dd className="text-2xl font-semibold sm:text-3xl">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <AuthCard />
            <VisitTracker />
          </div>
        </section>

        {/* 02 — Different Industries. One Operating System. */}
        <section id="about" className={SECTION}>
          <div className={CONTAINER}>
            <div className="mx-auto max-w-4xl text-center">
              <h2 className={H2}>Different Industries. One Operating System.</h2>
              <p className={LEAD}>
                Every industry has unique operational requirements, workflows and business structures.
              </p>
              <p className={LEAD}>
                Instead of developing separate software for every industry, Drawlead 360 OS is designed
                to adapt its modules, workflows and workspace based on the nature of each business.
              </p>
            </div>
            <div className="mt-12">
              <IndustriesDiagram />
            </div>
            <p className="mt-12 text-center text-lg font-medium text-teal-700 sm:text-xl">
              One Technology. Multiple Industries. One Platform.
            </p>
          </div>
        </section>

        {/* 03 — Built for Every Industry */}
        <section id="service" className={`${SECTION} bg-slate-50`}>
          <div className={CONTAINER}>
            <div className="mx-auto max-w-3xl text-center">
              <h2 className={H2}>Built for Every Industry</h2>
              <p className={LEAD}>
                From construction companies to hospitals, Drawlead 360 OS brings industry-specific
                business operations into one connected platform.
              </p>
            </div>
            <h3 className="mt-12 text-lg font-medium text-teal-700">Use cases</h3>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {USE_CASES.map(({ name, text, image, alt }) => (
                <li key={name} className="overflow-hidden rounded-2xl bg-white">
                  <img
                    src={image.src}
                    width={image.width}
                    height={image.height}
                    alt={alt}
                    loading="lazy"
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <div className="p-6">
                    <h4 className="text-lg font-medium">{name}</h4>
                    <p className="mt-1.5 font-light leading-relaxed text-slate-600">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-12 text-center text-lg font-medium text-teal-700 sm:text-xl">
              Explore {INDUSTRY_COUNT} industries across {CATEGORY_COUNT} business categories.
            </p>
          </div>
        </section>

        {/* 04 — Connect Every Department */}
        <section className={SECTION}>
          <div className={`${CONTAINER} grid items-center gap-12 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16`}>
            <div className="mx-auto max-w-3xl text-center lg:mx-0 lg:text-left">
              <h2 className={H2}>Connect Every Department</h2>
              <p className={LEAD}>
                A unified operating system connecting six core business departments.
              </p>
              <p className={LEAD}>
                Each department operates within a connected environment, bringing business activities,
                information and decision-making together in one workspace.
              </p>
            </div>
            <DepartmentsDiagram />
          </div>
        </section>

        {/* 05 — Your Industry. Your Workspace. Your OS. */}
        <section id="contact" className="px-4 pb-16 sm:px-8 lg:pb-24">
          <div className={`${CONTAINER} rounded-3xl bg-teal-700 px-6 py-14 text-center text-white sm:px-12 lg:py-20`}>
            <h2 className={H2}>Your Industry. Your Workspace. Your OS.</h2>
            <p className="mx-auto mt-5 max-w-2xl font-light leading-relaxed sm:text-lg">
              Every business deserves an operating system that understands how it works.
            </p>
            <p className="mx-auto mt-3 max-w-2xl font-light leading-relaxed sm:text-lg">
              Select your industry, configure your organization and access a workspace designed around
              your business operations.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <a
                href="#signup"
                className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-white bg-white px-7 font-medium text-teal-700 transition-colors hover:bg-teal-50"
              >
                Create a Workspace
              </a>
              <a
                href="#signin"
                className="inline-flex min-h-12 items-center justify-center rounded-full border-2 border-white px-7 font-medium transition-colors hover:bg-white hover:text-teal-700"
              >
                Sign In
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
        © 2026 Drawlead. All rights reserved.
      </footer>
    </div>
  );
}
