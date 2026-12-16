'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { activeBusiness, apiGlobal, tokens } from '@/lib/api';
import { SessionResponse } from '@/lib/types';
import { Button, Input, Label, PasswordInput } from '@/components/ui';
import { cn } from '@/lib/cn';

/** Email + password sign-in form shared by /sign-in, /superadmin and /demoac/[industry]. */
export function LoginForm({
  title = 'Welcome back',
  subtitle = 'Sign in to your workspace.',
  defaultEmail = '',
  defaultPassword = '',
  footer,
  redirectTo = '/dashboard',
  superAdminOnly = false,
  allowUserId = false,
  tone = 'brand',
}: {
  title?: string;
  subtitle?: string;
  defaultEmail?: string;
  defaultPassword?: string;
  /** Shown under the form; pass null to show nothing. Defaults to a Create account link. */
  footer?: React.ReactNode;
  redirectTo?: string;
  /** Reject (and sign straight out of) any account that isn't a platform admin. */
  superAdminOnly?: boolean;
  /** Also accept an event visitor's Unique ID (e.g. boss2026-5041) in place of the email. */
  allowUserId?: boolean;
  /** 'landing' uses the landing page's green Drawlead colours. */
  tone?: 'brand' | 'landing';
}) {
  const router = useRouter();
  const [email, setEmail] = useState(defaultEmail);
  const [password, setPassword] = useState(defaultPassword);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiGlobal<SessionResponse>('/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      tokens.set(res.accessToken, res.refreshToken);
      if (superAdminOnly && !res.user.isSuperAdmin) {
        // Revoke the session we just got; this login is for admins only.
        await apiGlobal('/auth/logout', {
          method: 'POST',
          body: { refreshToken: res.refreshToken },
        }).catch(() => {});
        tokens.clear();
        throw new Error('This account does not have Super Admin access.');
      }
      if (res.defaultBusinessId) activeBusiness.set(res.defaultBusinessId);
      router.replace(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  const landing = tone === 'landing';
  const field = landing
    ? 'h-11 rounded-xl border-slate-200 focus:border-drawlead focus:ring-drawlead-mint'
    : undefined;

  return (
    <div>
      <h2 className={cn('text-2xl font-bold', landing ? 'tracking-tight text-drawlead-dark' : 'text-slate-900')}>
        {title}
      </h2>
      {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        <div>
          <Label htmlFor="email">{allowUserId ? 'Email or User ID' : 'Email'}</Label>
          <Input
            id="email"
            type={allowUserId ? 'text' : 'email'}
            autoComplete={allowUserId ? 'username' : 'email'}
            autoCapitalize="none"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={allowUserId ? 'you@company.com or boss2026-1234' : 'you@company.com'}
            className={field}
          />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className={field}
          />
        </div>

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <Button
          type="submit"
          disabled={loading}
          className={cn(
            'w-full',
            landing &&
              'h-11 rounded-full bg-drawlead text-white shadow-lg shadow-drawlead/20 hover:bg-drawlead-dark focus-visible:ring-drawlead-mint',
          )}
        >
          {loading ? 'Signing in…' : 'Sign In'}
        </Button>
      </form>

      {footer !== undefined ? footer : (
        <p className="mt-6 text-center text-sm text-slate-500">
          New to Drawlead OS?{' '}
          <Link href="/register" className="font-medium text-brand-600 hover:underline">
            Create an account
          </Link>
        </p>
      )}
    </div>
  );
}
