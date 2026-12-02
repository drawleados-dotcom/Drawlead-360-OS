'use client';

import { useEffect, useRef, useState } from 'react';
import { LoginForm } from '@/components/login-form';
import { RegisterForm } from '@/components/register-form';

type Mode = 'signup' | 'signin';

/**
 * Hero card on the landing page. Opens on sign-in and switches between sign-in
 * and sign-up in place without leaving /Landingpage. Links elsewhere on the
 * page open a mode with #signup / #signin.
 */
export function AuthCard() {
  const [mode, setMode] = useState<Mode>('signin');
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === '#signin') setMode('signin');
      else if (window.location.hash === '#signup') setMode('signup');
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  // The forms differ a lot in height: switching from the bottom of sign-up
  // must not leave the shorter sign-in form scrolled out of view.
  useEffect(() => {
    if (card.current && card.current.getBoundingClientRect().top < 0) {
      card.current.scrollIntoView({ block: 'start' });
    }
  }, [mode]);

  const switchTo = (next: Mode) => (
    <button
      type="button"
      onClick={() => {
        setMode(next);
        history.replaceState(null, '', `#${next}`);
      }}
      className="inline-flex min-h-11 items-center px-1 font-medium text-brand-600 hover:underline"
    >
      {next === 'signin' ? 'Sign In' : 'Create a Workspace'}
    </button>
  );

  return (
    // [&_.h-10]:h-11 gives the shared fields and buttons a 44px touch target here.
    <div
      ref={card}
      className="relative mx-auto w-full max-w-xl scroll-mt-4 rounded-3xl bg-white p-6 font-sans text-slate-900 shadow-xl sm:p-8 lg:max-w-none [&_.h-10]:h-11"
    >
      {/* Scroll targets for #signup / #signin links */}
      <span id="signup" className="absolute -top-4" aria-hidden />
      <span id="signin" className="absolute -top-4" aria-hidden />

      {mode === 'signup' ? (
        <RegisterForm
          footer={
            <p className="mt-3 text-center text-sm text-slate-500">
              Already have an account? {switchTo('signin')}
            </p>
          }
        />
      ) : (
        <LoginForm
          footer={
            <p className="mt-3 text-center text-sm text-slate-500">
              Don&apos;t have an account? {switchTo('signup')}
            </p>
          }
        />
      )}
    </div>
  );
}
