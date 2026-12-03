'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminUser, displayEmail, formatBuildTime } from '@/lib/types';
import { Button, Card, Modal } from '@/components/ui';
import {
  AdminTable,
  ConfirmAction,
  FilterSelect,
  ListState,
  Pager,
  SearchBox,
  StatusChip,
  cellClass,
  formatDateTime,
  formatDay,
  rowClass,
  usePagedList,
} from '../admin-kit';
import { usePlatformMe } from '../portal-kit';

const STATUS_OPTIONS = [
  { value: '', label: 'All users' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'INVITED', label: 'Invited' },
  { value: 'SUSPENDED', label: 'Deactivated' },
];

type StatusChange = { user: AdminUser; to: 'ACTIVE' | 'SUSPENDED' };

/**
 * Customer users. `full` adds role, status and last login (Users page); BOSS Events uses the compact table.
 * `readOnly` hides the deactivate and delete actions; `filters` narrows the list.
 */
export function UsersTable({
  full = false,
  readOnly = false,
  filters,
}: {
  full?: boolean;
  readOnly?: boolean;
  filters?: Record<string, string>;
}) {
  const { can } = usePlatformMe();
  const [status, setStatus] = useState('');
  const list = usePagedList<AdminUser>('/admin/users', { status, ...filters });
  const [change, setChange] = useState<StatusChange | null>(null);
  const [toDelete, setToDelete] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function changeStatus(reason: string) {
    if (!change) return;
    await apiGlobal(`/admin/users/${change.user.id}/status`, {
      method: 'PATCH',
      body: { status: change.to, ...(reason ? { reason } : {}) },
    });
    list.patchRow((u) => u.id === change.user.id, { status: change.to });
  }

  function closeDelete() {
    if (deleting) return;
    setToDelete(null);
    setDeleteError(null);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiGlobal<void>(`/admin/users/${toDelete.id}`, { method: 'DELETE' });
      setToDelete(null);
      list.reload();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this user.');
    } finally {
      setDeleting(false);
    }
  }

  const rows = list.data?.rows ?? [];
  const workspaces = toDelete?.ownedAccounts.map((a) => a.name) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search name, email or phone…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      </div>

      <Card>
        <ListState
          loading={list.loading && !list.data}
          error={list.error}
          empty={rows.length === 0}
          emptyText={list.q || status ? 'No users match these filters.' : 'No users.'}
          onRetry={list.reload}
        >
          <div className="min-h-[calc(100vh-16rem)]">
          <AdminTable minWidth={0} head={full ? ['Name', 'Contact', 'Business', 'Role', 'Status', 'Last login', 'Created', 'Build time', ''] : ['Name', 'Contact', 'Business', 'Created', 'Build time', '']}>
            {rows.map((u) => {
              const first = u.memberships[0];
              const more = u._count.memberships - u.memberships.length;
              return (
                <tr key={u.id} className={rowClass}>
                  <td className={`${cellClass} font-medium text-slate-800`}>
                    {u.firstName} {u.lastName}
                  </td>
                  <td className={cellClass}>
                    {u.phone ? (
                      <a href={`tel:${u.phone.replace(/\s/g, '')}`} className="whitespace-nowrap text-slate-700 hover:underline">
                        {u.phone}
                      </a>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className={`${cellClass} text-slate-700`}>
                    {first ? (
                      <>
                        {first.business?.name ?? first.account.name}
                        {more > 0 && <span className="text-xs text-slate-400"> +{more} more</span>}
                      </>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  {full && (
                    <>
                      <td className={`${cellClass} text-slate-600`}>{[...new Set(u.memberships.map((m) => m.role.name))].join(', ') || '—'}</td>
                      <td className={cellClass}>
                        <StatusChip status={u.status} label={u.status === 'SUSPENDED' ? 'Deactivated' : undefined} />
                      </td>
                      <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never'}</td>
                    </>
                  )}
                  <td className={`${cellClass} whitespace-nowrap text-slate-500`}>
                    <div>{formatDay(u.createdAt)}</div>
                    <div className="text-xs text-slate-400">
                      {new Date(u.createdAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </div>
                  </td>
                  <td className={`${cellClass} whitespace-nowrap font-medium text-slate-700`}>{formatBuildTime(u.signupSeconds)}</td>
                  <td className={`${cellClass} whitespace-nowrap text-right`}>
                    {!readOnly && !u.isSuperAdmin && (
                      <div className="inline-flex gap-2">
                        {!can('customers') ? null : u.status === 'ACTIVE' ? (
                          <Button size="sm" variant="secondary" onClick={() => setChange({ user: u, to: 'SUSPENDED' })}>
                            Deactivate
                          </Button>
                        ) : (
                          <Button size="sm" variant="secondary" onClick={() => setChange({ user: u, to: 'ACTIVE' })}>
                            Activate
                          </Button>
                        )}
                        {can('customers.delete') && <button
                          type="button"
                          onClick={() => setToDelete(u)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          aria-label={`Delete ${u.firstName} ${u.lastName}`}
                          title="Delete user"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </AdminTable>
          </div>
          {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
        </ListState>
      </Card>

      <ConfirmAction
        open={!!change}
        onClose={() => setChange(null)}
        title={change?.to === 'SUSPENDED' ? 'Deactivate user?' : 'Activate user?'}
        danger={change?.to === 'SUSPENDED'}
        withReason
        confirmLabel={change?.to === 'SUSPENDED' ? 'Deactivate' : 'Activate'}
        message={
          change && (
            <p>
              {change.to === 'SUSPENDED' ? (
                <>
                  <span className="font-semibold text-slate-900">
                    {change.user.firstName} {change.user.lastName}
                  </span>{' '}
                  is signed out everywhere and can&apos;t sign in until you activate them. Their data stays.
                </>
              ) : (
                <>
                  <span className="font-semibold text-slate-900">
                    {change.user.firstName} {change.user.lastName}
                  </span>{' '}
                  can sign in again.
                </>
              )}
            </p>
          )
        }
        onConfirm={changeStatus}
      />

      <Modal
        open={!!toDelete}
        onClose={closeDelete}
        title="Delete user?"
        footer={
          <>
            <Button variant="secondary" onClick={closeDelete} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete user'}
            </Button>
          </>
        }
      >
        {toDelete && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Are you sure you want to delete{' '}
              <span className="font-semibold text-slate-900">
                {toDelete.firstName} {toDelete.lastName}
              </span>{' '}
              ({displayEmail(toDelete.email)})?
            </p>
            {workspaces.length > 0 && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">
                Their workspace{workspaces.length > 1 ? 's' : ''} <span className="font-semibold">{workspaces.join(', ')}</span> and all data
                inside {workspaces.length > 1 ? 'them' : 'it'} will be deleted too.
              </p>
            )}
            <p className="text-slate-500">This can&apos;t be undone.</p>
            {deleteError && <p className="text-red-600">{deleteError}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
