import type { Metadata } from 'next';
import { LoginForm } from '@/components/login-form';
import { manrope } from '@/lib/fonts';
import { AlreadySignedIn } from './already-signed-in';

export const metadata: Metadata = {
  title: 'Admin — Drawlead 360 OS',
  robots: { index: false, follow: false },
};

/** Sign-in for Drawlead platform administrators; opens the Super Admin dashboard (or the event screen in ?next=). */
export default async function SuperAdminLoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  // Only event screens may be returned to, so the link can't send an admin anywhere else.
  const redirectTo = typeof next === 'string' && /^\/event\/[a-z0-9-/]+$/.test(next) ? next : '/admin';
  return (
    <main
      className={`${manrope.className} flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 [&_*]:font-[inherit]`}
    >
      <AlreadySignedIn redirectTo={redirectTo} />
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl sm:p-8 [&_.h-10]:h-11 [&_h2]:text-center [&_h2]:font-extrabold [&_h2+p]:text-center">
        <LoginForm
          title="Admin"
          subtitle="Powered by DRAWLEAD"
          redirectTo={redirectTo}
          superAdminOnly
          footer={
            <p className="mt-6 text-center text-xs text-slate-400">
              Restricted to Drawlead platform administrators.
            </p>
          }
        />
      </div>
    </main>
  );
}
