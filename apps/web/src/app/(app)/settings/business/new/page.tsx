'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Business } from '@/lib/types';
import { Button, Card, Input, Label } from '@/components/ui';
import { PageHeader } from '@/components/page-header';
import { IndustryPicker } from '@/components/industry-picker';

export default function NewBusinessPage() {
  const router = useRouter();
  const { accounts, refresh, setActiveBusiness } = useSession();
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [name, setName] = useState('');
  const [industryKey, setIndustryKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const business = await api<Business>('/businesses', {
        method: 'POST',
        body: {
          accountId: accountId || accounts[0]?.id,
          name,
          industryKey: industryKey || undefined,
        },
      });
      await refresh();
      await setActiveBusiness(business.id);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create business');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <PageHeader
        title="New business"
        subtitle="Spin up another business under your account."
      />

      <Card className="p-6">
        <form onSubmit={create} className="space-y-4">
          {accounts.length > 1 && (
            <div>
              <Label htmlFor="account">Account</Label>
              <select
                id="account"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <Label htmlFor="name">Business name</Label>
            <Input
              id="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Sunrise Dental Care"
            />
          </div>

          <div>
            <Label>Industry</Label>
            <IndustryPicker value={industryKey} onChange={setIndustryKey} />
            <p className="mt-1 text-xs text-slate-400">
              Your 360° dashboard adapts to this industry.
            </p>
          </div>

          {error && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          )}

          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving ? 'Creating…' : 'Create business'}
            </Button>
            <Button type="button" variant="secondary" onClick={() => router.back()}>
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
