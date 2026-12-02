import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import { LoginForm } from '@/components/login-form';
import { AlreadySignedIn } from './already-signed-in';

export const metadata: Metadata = {
  title: 'Super Admin — Drawlead 360 OS',
  robots: { index: false, follow: false },
};

/** Sign-in for Drawlead platform administrators; opens the Super Admin dashboard. */
export default function SuperAdminLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10">
      <AlreadySignedIn />
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl sm:p-8 [&_.h-10]:h-11">
        <div className="mb-2 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-xs font-semibold text-white">
            PLATFORM
          </span>
        </div>
        <LoginForm
          title="Super Admin"
          subtitle="Sign in with your administrator User ID (email) and password."
          redirectTo="/admin"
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
