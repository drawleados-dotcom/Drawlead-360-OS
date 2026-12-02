import type { Metadata } from 'next';
import { Manrope } from 'next/font/google';
import { LoginForm } from '@/components/login-form';
import { AlreadySignedIn } from './already-signed-in';

const manrope = Manrope({ subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: 'Admin — Drawlead 360 OS',
  robots: { index: false, follow: false },
};

/** Sign-in for Drawlead platform administrators; opens the Super Admin dashboard. */
export default function SuperAdminLoginPage() {
  return (
    <main
      className={`${manrope.className} flex min-h-screen items-center justify-center bg-slate-950 px-4 py-10 [&_*]:font-[inherit]`}
    >
      <AlreadySignedIn />
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl sm:p-8 [&_.h-10]:h-11 [&_h2]:text-center">
        <LoginForm
          title="Admin"
          subtitle=""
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
