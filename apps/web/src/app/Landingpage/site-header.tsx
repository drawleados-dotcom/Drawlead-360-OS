'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';

const NAV = [
  { label: 'About', href: '#about' },
  { label: 'Service', href: '#service' },
  { label: 'Contact', href: '#contact' },
];

/** Brand and section links. The links collapse behind a menu button below md. */
export function SiteHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header className="bg-teal-700 px-4 text-white sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 py-4 md:py-7 2xl:max-w-[1440px]">
        <Link
          href="/Landingpage"
          className="text-2xl font-semibold leading-none tracking-tight sm:text-3xl lg:text-[38px]"
        >
          Drawlead <span className="font-light">360 OS</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="site-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          className="-mr-2.5 flex h-11 w-11 items-center justify-center rounded-lg hover:bg-teal-800 md:hidden"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
        <nav
          id="site-nav"
          aria-label="Main"
          className={`${open ? 'flex' : 'hidden'} w-full flex-col pt-2 md:-mr-2 md:flex md:w-auto md:flex-row md:gap-5 md:pt-0`}
        >
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center rounded-lg px-2 text-base hover:bg-teal-800 md:text-[15px]"
            >
              {n.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
