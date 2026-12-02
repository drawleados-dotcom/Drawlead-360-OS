'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminUser, displayEmail, formatBuildTime } from '@/lib/types';
import { Badge, Button, Card, Modal } from '@/components/ui';

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export default function AdminUsersPage() {
  const [rows, setRows] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGlobal<AdminUser[]>('/admin/users')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  function closeDialog() {
    if (deleting) return;
    setPending(null);
    setError(null);
  }

  async function confirmDelete() {
    if (!pending) return;
    setDeleting(true);
    setError(null);
    try {
      await apiGlobal<void>(`/admin/users/${pending.id}`, { method: 'DELETE' });
      setRows((r) => r.filter((u) => u.id !== pending.id));
      setPending(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete this user.');
    } finally {
      setDeleting(false);
    }
  }

  const workspaces = pending?.ownedAccounts.map((a) => a.name) ?? [];

  return (
    <>
      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">No users.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th
                    className="px-5 py-3 font-medium"
                    title="Seconds from opening the signup form to creating the workspace"
                  >
                    Build time
                  </th>
                  <th className="px-5 py-3 font-medium">Memberships</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Last login</th>
                  <th className="px-5 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.id} className="border-b border-slate-50 align-top last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">
                      {u.firstName} {u.lastName}
                      {u.isSuperAdmin && (
                        <Badge className="ml-2 bg-slate-900 text-white">Admin</Badge>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="text-slate-700">{displayEmail(u.email)}</div>
                      <div className="text-slate-500">
                        {u.phone ? (
                          <a href={`tel:${u.phone.replace(/\s/g, '')}`} className="hover:underline">
                            {u.phone}
                          </a>
                        ) : (
                          '—'
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-700">
                      {formatBuildTime(u.signupSeconds)}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{u._count.memberships}</td>
                    <td className="px-5 py-3">
                      <Badge
                        className={
                          u.status === 'ACTIVE'
                            ? 'bg-green-50 text-green-700'
                            : 'bg-slate-100 text-slate-500'
                        }
                      >
                        {u.status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-slate-400">
                      {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {!u.isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setPending(u)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                          aria-label={`Delete ${u.firstName} ${u.lastName}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!pending}
        onClose={closeDialog}
        title="Delete user?"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={closeDialog} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete user'}
            </Button>
          </div>
        }
      >
        {pending && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">
                {pending.firstName} {pending.lastName}
              </span>{' '}
              ({displayEmail(pending.email)})?
            </p>
            {workspaces.length > 0 && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">
                Their workspace{workspaces.length > 1 ? 's' : ''}{' '}
                <span className="font-semibold">{workspaces.join(', ')}</span> and all data inside{' '}
                {workspaces.length > 1 ? 'them' : 'it'} will be deleted too.
              </p>
            )}
            <p className="text-slate-500">This can&apos;t be undone.</p>
            {error && <p className="text-red-600">{error}</p>}
          </div>
        )}
      </Modal>
    </>
  );
}
