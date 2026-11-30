'use client';

import { useEffect, useState, useCallback } from 'react';
import { UserPlus, Trash2 } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Membership, Role } from '@/lib/types';
import { Button, Card, Input, Label, Badge } from '@/components/ui';
import { PageHeader } from '@/components/page-header';

export default function TeamPage() {
  const { activeBusinessId, hasPermission } = useSession();
  const canManage = hasPermission('platform.member.manage');
  const [members, setMembers] = useState<Membership[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviting, setInviting] = useState(false);
  const [form, setForm] = useState({ email: '', firstName: '', lastName: '', roleId: '', password: '' });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    Promise.all([
      api<Membership[]>('/memberships').catch(() => []),
      api<Role[]>('/rbac/roles').catch(() => []),
    ])
      .then(([m, r]) => {
        setMembers(m);
        setRoles(r);
      })
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  useEffect(() => load(), [load]);

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await api('/memberships', {
        method: 'POST',
        body: {
          email: form.email,
          firstName: form.firstName || undefined,
          lastName: form.lastName || undefined,
          roleId: form.roleId,
          password: form.password || undefined,
        },
      });
      setForm({ email: '', firstName: '', lastName: '', roleId: '', password: '' });
      setInviting(false);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to invite member');
    } finally {
      setSaving(false);
    }
  }

  async function revoke(id: string) {
    await api(`/memberships/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team"
        subtitle="People with access to this business."
        action={
          canManage && (
            <Button onClick={() => setInviting((v) => !v)} disabled={roles.length === 0}>
              <UserPlus className="h-4 w-4" /> Invite member
            </Button>
          )
        }
      />

      {canManage && roles.length === 0 && !loading && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
          You need the “Manage roles” permission to load roles for inviting.
        </p>
      )}

      {inviting && (
        <Card className="p-5">
          <form onSubmit={invite} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="roleId">Role</Label>
              <select
                id="roleId"
                required
                value={form.roleId}
                onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select a role…</option>
                {roles.filter((r) => r.slug !== 'client' && r.slug !== 'patient').map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="firstName">First name</Label>
              <Input
                id="firstName"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="lastName">Last name</Label>
              <Input
                id="lastName"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="password">Starting password (optional)</Label>
              <Input
                id="password"
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Set one to let them sign in right away"
              />
              <p className="mt-1 text-xs text-slate-400">
                Share it with them directly. Clients and patients get portal access from their own record instead.
              </p>
            </div>
            {error && (
              <p className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" disabled={saving}>
                {saving ? 'Inviting…' : 'Send invite'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setInviting(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      )}

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : members.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No members yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Email</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  {canManage && <th className="px-5 py-3" />}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr key={m.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {m.user.firstName} {m.user.lastName}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{m.user.email}</td>
                    <td className="px-5 py-3 text-slate-600">{m.role.name}</td>
                    <td className="px-5 py-3">
                      <Badge
                        className={
                          m.status === 'ACTIVE'
                            ? 'bg-green-50 text-green-700'
                            : m.status === 'INVITED'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-slate-100 text-slate-500'
                        }
                      >
                        {m.status}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3 text-right">
                        {m.status !== 'REVOKED' && (
                          <button
                            onClick={() => revoke(m.id)}
                            className="text-slate-400 hover:text-red-600"
                            title="Revoke access"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    )}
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
