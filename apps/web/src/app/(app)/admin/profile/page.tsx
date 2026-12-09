'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, CircleUser, KeyRound, ShieldCheck } from 'lucide-react';
import { apiGlobal, tokens } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Label, PasswordInput } from '@/components/ui';

type Tab = 'account' | 'security';

const TABS: { key: Tab; label: string; icon: typeof CircleUser }[] = [
  { key: 'account', label: 'Account details', icon: CircleUser },
  { key: 'security', label: 'Security', icon: KeyRound },
];

function errorText(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

function Notice({ tone, children }: { tone: 'ok' | 'error'; children: React.ReactNode }) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cn(
        'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm',
        tone === 'ok'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
          : 'border-rose-200 bg-rose-50 text-rose-700',
      )}
    >
      {tone === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
      {children}
    </div>
  );
}

function AccountDetails() {
  const { user, refresh } = useSession();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setFirstName(user?.firstName ?? '');
    setLastName(user?.lastName ?? '');
    setPhone(user?.phone ?? '');
  }, [user]);

  const dirty =
    firstName.trim() !== (user?.firstName ?? '') ||
    lastName.trim() !== (user?.lastName ?? '') ||
    phone.trim() !== (user?.phone ?? '');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await apiGlobal('/me', { method: 'PATCH', body: { firstName, lastName, phone } });
      await refresh();
      setNotice({ tone: 'ok', text: 'Account details saved.' });
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-slate-900">Account details</h2>
      <p className="mt-1 text-sm text-slate-500">Your name and contact details on Drawlead OS.</p>
      <form onSubmit={save} className="mt-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="firstName">First name</Label>
            <Input id="firstName" value={firstName} onChange={(e) => setFirstName(e.target.value)} required maxLength={80} />
          </div>
          <div>
            <Label htmlFor="lastName">Last name</Label>
            <Input id="lastName" value={lastName} onChange={(e) => setLastName(e.target.value)} required maxLength={80} />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="email">Email (sign-in)</Label>
            <Input id="email" value={user?.email ?? ''} disabled readOnly />
          </div>
          <div>
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="Optional" />
          </div>
        </div>
        <div>
          <Label>Role</Label>
          <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
            <ShieldCheck className="h-3.5 w-3.5" /> Super Admin
          </div>
        </div>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <div className="flex justify-end border-t border-slate-100 pt-4">
          <Button type="submit" disabled={saving || !dirty}>
            {saving ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Security() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const tooShort = next.length > 0 && next.length < 8;
  const mismatch = confirm.length > 0 && next !== confirm;
  const sameAsOld = next.length > 0 && next === current;
  const canSubmit = current.length > 0 && next.length >= 8 && next === confirm && !sameAsOld && !saving;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSaving(true);
    setNotice(null);
    try {
      await apiGlobal('/me/password', {
        method: 'POST',
        body: { currentPassword: current, newPassword: next, refreshToken: tokens.refresh() ?? undefined },
      });
      setCurrent('');
      setNext('');
      setConfirm('');
      setNotice({
        tone: 'ok',
        text: 'Password changed. Use the new password next time you sign in. Other devices have been signed out.',
      });
    } catch (err) {
      setNotice({ tone: 'error', text: errorText(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold text-slate-900">Change password</h2>
      <p className="mt-1 text-sm text-slate-500">
        Enter your current password, then choose a new one of at least 8 characters.
      </p>
      <form onSubmit={submit} className="mt-6 max-w-md space-y-4">
        <div>
          <Label htmlFor="currentPassword">Current password</Label>
          <PasswordInput id="currentPassword" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required maxLength={72} />
        </div>
        <div>
          <Label htmlFor="newPassword">New password</Label>
          <PasswordInput id="newPassword" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={72} />
          {tooShort && <p className="mt-1 text-xs text-rose-600">Use at least 8 characters.</p>}
          {sameAsOld && <p className="mt-1 text-xs text-rose-600">Choose a password different from the current one.</p>}
        </div>
        <div>
          <Label htmlFor="confirmPassword">Confirm new password</Label>
          <PasswordInput id="confirmPassword" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required maxLength={72} />
          {mismatch && <p className="mt-1 text-xs text-rose-600">Passwords don’t match.</p>}
        </div>
        {notice && <Notice tone={notice.tone}>{notice.text}</Notice>}
        <div className="flex justify-end border-t border-slate-100 pt-4">
          <Button type="submit" disabled={!canSubmit}>
            {saving ? 'Updating…' : 'Update password'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function AdminProfilePage() {
  const { user } = useSession();
  const [tab, setTab] = useState<Tab>('account');
  const initials = `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}`.toUpperCase() || '?';

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-900 text-lg font-semibold text-white">
          {initials}
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {user?.firstName} {user?.lastName}
          </h1>
          <p className="text-sm text-slate-500">{user?.email} · Super Admin</p>
        </div>
      </div>

      <nav className="flex gap-1 border-b border-slate-200" role="tablist">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              '-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors',
              tab === key
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </nav>

      {tab === 'account' ? <AccountDetails /> : <Security />}
    </div>
  );
}
