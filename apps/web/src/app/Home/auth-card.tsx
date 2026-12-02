'use client';

import { useEffect, useState } from 'react';
import { LoginForm } from '@/components/login-form';
import { RegisterForm } from '@/components/register-form';

type Mode = 'signup' | 'signin';

/**
 * Hero card on the landing page. Switches between sign-up and sign-in in
 * place instead of navigating to /register or /login. Links elsewhere on the
 * page open a mode with #signup / #signin.
 */
export function AuthCard() {
  const [mode, setMode] = useState<Mode>('signup');

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === '#signin') setMode('signin');
      else if (window.location.hash === '#signup') setMode('signup');
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  const switchTo = (next: Mode) => (
    <button
      type="button"
      onClick={() => {
        setMode(next);
        history.replaceState(null, '', `#${next}`);
      }}
      className="font-medium text-brand-600 hover:underline"
    >
      {next === 'signin' ? 'Sign in' : 'Create an account'}
    </button>
  );

  return (
    <div className="relative scroll-mt-6 rounded-3xl bg-slate-50 p-6 font-sans text-slate-900 shadow-2xl sm:p-8">
      {/* Scroll targets for #signup / #signin links */}
      <span id="signup" className="absolute -top-6" aria-hidden />
      <span id="signin" className="absolute -top-6" aria-hidden />

      {mode === 'signup' ? (
        <RegisterForm
          footer={
            <p className="mt-6 text-center text-sm text-slate-500">
              Already have an account? {switchTo('signin')}
            </p>
          }
        />
      ) : (
        <LoginForm
          footer={
            <p className="mt-6 text-center text-sm text-slate-500">
              New to Drawlead OS? {switchTo('signup')}
            </p>
          }
        />
      )}
    </div>
  );
}
