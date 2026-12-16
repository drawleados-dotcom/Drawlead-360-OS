import type { Metadata } from 'next';
import { LoginForm } from '@/components/login-form';

export const metadata: Metadata = {
  title: 'Sign in — Drawlead 360 OS',
  robots: { index: false, follow: false },
};

/**
 * Customer sign-in. Event visitors use their Unique ID (e.g. boss2026-5041) as
 * the user ID and the phone number they registered with as the password.
 * ?id= prefills the user ID (Super Admin: BOSS Events > registration > Login).
 */
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams;
  return (
    <LoginForm
      subtitle="Sign in with your email, or the User ID from your BOSS registration."
      defaultEmail={typeof id === 'string' ? id.slice(0, 254) : ''}
      allowUserId
      tone="landing"
      footer={null}
    />
  );
}
