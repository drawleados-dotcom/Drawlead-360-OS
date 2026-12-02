'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { apiGlobal } from '@/lib/api';
import { SessionProvider, useSession } from '@/lib/session';
import { PlatformShell } from '@/components/platform-shell';
import { Sidebar } from '@/components/sidebar';
import { Topbar } from '@/components/topbar';
import { NavStateProvider } from '@/lib/nav-state';

/**
 * Sample data for every login: make sure the opened business has its sample
 * leads, campaigns and operations data before rendering (checked once per
 * business per browser session; the API decides whether anything is added).
 * Returns true when the page can render.
 */
function useSampleData(userId: string | undefined, businessId: string | null) {
  const key = businessId ? `dl_demo_ready_v4_${businessId}` : null;
  const done = () => {
    try {
      return !!key && sessionStorage.getItem(key) === '1';
    } catch {
      return false;
    }
  };
  const [readyFor, setReadyFor] = useState<string | null>(null);

  useEffect(() => {
    if (!userId || !businessId || !key || done()) return;
    let cancelled = false;
    apiGlobal('/auth/demo/ensure', { method: 'POST', body: { businessId } })
      .then(() => {
        try {
          sessionStorage.setItem(key, '1');
        } catch {
          /* private mode: just re-check next time */
        }
      })
      .catch(() => undefined) // never block the app on sample data
      .finally(() => !cancelled && setReadyFor(businessId));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, businessId, key]);

  return !userId || !businessId || readyFor === businessId || done();
}

function AppFrame({ children }: { children: React.ReactNode }) {
  const { ready, user, activeBusinessId } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const isPlatformAdmin = !!user?.isSuperAdmin;
  // Platform admins don't work inside a business: no sample data for them.
  const demoReady = useSampleData(
    isPlatformAdmin ? undefined : user?.id,
    isPlatformAdmin ? null : activeBusinessId,
  );
  const onAdminPage = pathname.startsWith('/admin');

  useEffect(() => {
    if (ready && !user) router.replace('/Landingpage#signin');
    // Platform admins only use the Super Admin area.
    else if (ready && isPlatformAdmin && !onAdminPage) router.replace('/admin');
  }, [ready, user, isPlatformAdmin, onAdminPage, router]);

  if (ready && isPlatformAdmin) {
    return onAdminPage ? <PlatformShell>{children}</PlatformShell> : null;
  }

  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-400">
        Loading workspace…
      </div>
    );
  }
  if (!user) return null;

  return (
    <NavStateProvider>
    <div className="flex h-screen overflow-hidden print:block print:h-auto print:overflow-visible">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden print:block print:overflow-visible">
        <Topbar />
        <main className="flex-1 overflow-y-auto bg-slate-50 p-4 md:p-6 print:overflow-visible print:bg-white print:p-0">
          {demoReady ? (
            children
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-slate-500">
              <span className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
              Preparing sample data…
            </div>
          )}
        </main>
      </div>
    </div>
    </NavStateProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider>
      <AppFrame>{children}</AppFrame>
    </SessionProvider>
  );
}
