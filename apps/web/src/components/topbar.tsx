'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, LogOut, Menu, Search } from 'lucide-react';
import { useSession } from '@/lib/session';
import { NotificationBell } from './notification-bell';
import { TimeClock } from './time-clock';
import { useNavState } from '@/lib/nav-state';

export function Topbar() {
  const { user, logout } = useSession();
  const { setMobileOpen } = useNavState();
  const pathname = usePathname();
  // Super Admin area: no workspace switcher, search, clock or notifications.
  const adminArea = !!user?.isSuperAdmin && (pathname === '/admin' || pathname.startsWith('/admin/'));
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const initials =
    `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}`.toUpperCase() || '?';
  // Demo logins (/demoac) all use @drawlead.os addresses; the super-admin may too.
  const isDemo = !!user?.email.endsWith('@drawlead.os') && !user.isSuperAdmin;

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 md:gap-4 md:px-6 print:hidden">
      <div className="flex min-w-0 items-center gap-2 md:gap-4">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {!adminArea && (<>
        <div className="relative hidden lg:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            placeholder="Search…"
            className="h-9 w-64 rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm focus:border-brand-400 focus:bg-white focus:outline-none"
          />
        </div>

        <TimeClock />

        <NotificationBell />
        </>)}

        {adminArea ? (
        // Sign out is at the bottom of the sidebar here.
        <Link
          href="/admin/profile"
          title="My profile"
          className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-semibold text-slate-900 hover:bg-slate-100"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
            {initials}
          </span>
          {user?.firstName} {user?.lastName}
        </Link>
        ) : (
        <div className="relative" ref={ref}>
          <button
            onClick={() => setOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-500 text-sm font-semibold text-white"
          >
            {initials}
          </button>
          {open && (
            <div className="absolute right-0 z-20 mt-2 w-56 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
              <div className="border-b border-slate-100 px-4 py-3">
                <div className="text-sm font-semibold text-slate-900">
                  {user?.firstName} {user?.lastName}
                </div>
                <div className="truncate text-xs text-slate-500">
                  {/* Workspaces created from the main page have a placeholder email. */}
                  {user?.email.endsWith('@nologin.drawlead.invalid') ? user.phone : user?.email}
                </div>
              </div>
              {isDemo && (
                <button
                  onClick={() => void logout('/demoac')}
                  className="flex w-full items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
                >
                  <LayoutGrid className="h-4 w-4" /> Exit demo
                </button>
              )}
              <button
                onClick={() => void logout()}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </div>
          )}
        </div>
        )}
      </div>
    </header>
  );
}
