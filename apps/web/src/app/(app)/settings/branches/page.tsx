'use client';

import { useEffect, useState, useCallback } from 'react';
import { Plus, Star } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Branch } from '@/lib/types';
import { Button, Card, Input, Label, Badge } from '@/components/ui';
import { PageHeader } from '@/components/page-header';

export default function BranchesPage() {
  const { activeBusinessId, hasPermission } = useSession();
  const canManage = hasPermission('platform.branch.manage');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: '', code: '', city: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<Branch[]>('/branches')
      .then(setBranches)
      .catch(() => setBranches([]))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  useEffect(() => load(), [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/branches', { method: 'POST', body: form });
      setForm({ name: '', code: '', city: '' });
      setAdding(false);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create branch');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branches"
        subtitle="Locations operating under this business."
        action={
          canManage && (
            <Button onClick={() => setAdding((v) => !v)}>
              <Plus className="h-4 w-4" /> Add branch
            </Button>
          )
        }
      />

      {adding && (
        <Card className="p-5">
          <form onSubmit={create} className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Coimbatore Branch"
              />
            </div>
            <div>
              <Label htmlFor="code">Code</Label>
              <Input
                id="code"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                placeholder="CBE"
              />
            </div>
            <div>
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder="Coimbatore"
              />
            </div>
            {error && (
              <p className="sm:col-span-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex gap-2 sm:col-span-3">
              <Button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Create branch'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : branches.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No branches yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Code</th>
                  <th className="px-5 py-3 font-medium">City</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => (
                  <tr key={b.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">
                      <span className="inline-flex items-center gap-1.5">
                        {b.isPrimary && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
                        {b.name}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{b.code}</td>
                    <td className="px-5 py-3 text-slate-600">{b.city ?? '—'}</td>
                    <td className="px-5 py-3">
                      <Badge
                        className={
                          b.status === 'ACTIVE'
                            ? 'bg-green-50 text-green-700'
                            : 'bg-slate-100 text-slate-500'
                        }
                      >
                        {b.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
