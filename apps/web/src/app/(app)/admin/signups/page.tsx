'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminSignup, SignupReview, displayEmail, formatBuildTime } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Modal } from '@/components/ui';
import { ConfirmAction, StatusChip, formatDateTime } from '../admin-kit';
import { CopyUrl } from '../boss-events/copy-url';

const REVIEW_TABS: { value: SignupReview | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
];

/** One flat row per signup, used for both search and the CSV export. */
function flatten(s: AdminSignup) {
  const businesses = s.accounts.flatMap((a) => a.businesses);
  return {
    name: `${s.firstName} ${s.lastName}`,
    email: displayEmail(s.email),
    phone: s.phone ?? '',
    workspace: s.accounts.map((a) => a.name).join('; '),
    workspaceUrl: s.accounts.map((a) => a.workspaceUrl ?? '').filter(Boolean).join('; '),
    business: businesses.map((b) => b.name).join('; '),
    industry: businesses.map((b) => b.industryLabel ?? '').filter(Boolean).join('; '),
    createdAt: s.createdAt,
    buildTime: formatBuildTime(s.signupSeconds),
    lastLoginAt: s.lastLoginAt ?? '',
    review: s.signupReview,
  };
}

function downloadCsv(rows: AdminSignup[]) {
  const header = ['Name', 'Email', 'Phone', 'Workspace', 'Workspace URL', 'Business', 'Industry', 'Created at', 'Build time', 'Last login', 'Review'];
  // Quote every cell; a leading ' stops spreadsheets running =/+/-/@ as formulas.
  const cell = (v: string) => `"${(/^[=+\-@]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
  const lines = rows.map((s) => {
    const f = flatten(s);
    return [f.name, f.email, f.phone, f.workspace, f.workspaceUrl, f.business, f.industry, f.createdAt, f.buildTime, f.lastLoginAt, f.review]
      .map(cell)
      .join(',');
  });
  const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drawlead-signups-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminSignupsPage() {
  const [rows, setRows] = useState<AdminSignup[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [review, setReview] = useState<SignupReview | ''>('');
  const [decision, setDecision] = useState<{ signup: AdminSignup; to: 'APPROVED' | 'REJECTED' } | null>(null);
  const [toDelete, setToDelete] = useState<AdminSignup | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    apiGlobal<AdminSignup[]>('/admin/signups')
      .then(setRows)
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load signups'))
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { '': rows.length, PENDING: 0, APPROVED: 0, REJECTED: 0 };
    for (const r of rows) c[r.signupReview] += 1;
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (s) =>
        (!review || s.signupReview === review) &&
        (!q || Object.values(flatten(s)).some((v) => v.toLowerCase().includes(q))),
    );
  }, [rows, query, review]);

  /** Mirrors the server: rejecting suspends their workspaces; re-approving restores them. */
  async function decide(note: string) {
    if (!decision) return;
    const { signup, to } = decision;
    await apiGlobal(`/admin/signups/${signup.id}/review`, {
      method: 'PATCH',
      body: { status: to, ...(note ? { note } : {}) },
    });
    const nextStatus = (status: string) =>
      to === 'REJECTED' && (status === 'ACTIVE' || status === 'TRIAL')
        ? 'SUSPENDED'
        : to === 'APPROVED' && signup.signupReview === 'REJECTED' && status === 'SUSPENDED'
          ? 'ACTIVE'
          : status;
    setRows((all) =>
      all.map((r) =>
        r.id === signup.id
          ? {
              ...r,
              signupReview: to,
              signupReviewedAt: new Date().toISOString(),
              signupReviewNote: note || null,
              accounts: r.accounts.map((a) => ({ ...a, status: nextStatus(a.status) })),
            }
          : r,
      ),
    );
  }

  function closeDelete() {
    if (deleting) return;
    setToDelete(null);
    setDeleteError(null);
  }

  /** Permanently deletes the person and the workspaces they own (same endpoint as the Users tab). */
  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await apiGlobal<void>(`/admin/users/${toDelete.id}`, { method: 'DELETE' });
      const id = toDelete.id;
      setRows((all) => all.filter((r) => r.id !== id));
      setToDelete(null);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this signup.');
    } finally {
      setDeleting(false);
    }
  }

  const deleteWorkspaces = toDelete?.accounts.map((a) => a.name) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Review status">
        {REVIEW_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={review === t.value}
            onClick={() => setReview(t.value)}
            className={cn(
              'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
              review === t.value
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
            )}
          >
            {t.label}{' '}
            <span className={review === t.value ? 'text-slate-300' : 'text-slate-400'}>{counts[t.value]}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            className="pl-9"
            placeholder="Search name, email, phone, business…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <span className="text-sm text-slate-500">
          {filtered.length} of {rows.length} signups
        </span>
        <button
          type="button"
          onClick={() => downloadCsv(filtered)}
          disabled={filtered.length === 0}
          className="ml-auto inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : loadError ? (
          <div className="p-8 text-center text-sm text-red-600">{loadError}</div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {rows.length === 0 ? 'No one has created a workspace yet.' : 'No signups match these filters.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1240px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Name</th>
                  <th className="px-5 py-3 font-medium">Contact</th>
                  <th className="px-5 py-3 font-medium">Workspace</th>
                  <th className="px-5 py-3 font-medium">Business · Industry</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 font-medium">Build time</th>
                  <th className="px-5 py-3 font-medium">Last login</th>
                  <th className="px-5 py-3 font-medium">Review</th>
                  <th className="px-5 py-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const businesses = s.accounts.flatMap((a) => a.businesses);
                  return (
                    <tr key={s.id} className="border-b border-slate-50 align-top last:border-0">
                      <td className="px-5 py-3 font-medium text-slate-800">
                        {s.firstName} {s.lastName}
                      </td>
                      <td className="px-5 py-3">
                        <div className="text-slate-700">{displayEmail(s.email)}</div>
                        <div className="text-slate-500">
                          {s.phone ? (
                            <a href={`tel:${s.phone.replace(/\s/g, '')}`} className="hover:underline">
                              {s.phone}
                            </a>
                          ) : (
                            '—'
                          )}
                        </div>
                      </td>
                      <td className="max-w-[320px] px-5 py-3 text-slate-700">
                        {s.accounts.length === 0
                          ? '—'
                          : s.accounts.map((a) => (
                              <div key={a.id}>
                                <div>{a.name}</div>
                                {a.workspaceUrl && <CopyUrl url={a.workspaceUrl} />}
                              </div>
                            ))}
                      </td>
                      <td className="px-5 py-3">
                        {businesses.length === 0
                          ? '—'
                          : businesses.map((b) => (
                              <div key={b.id}>
                                <span className="text-slate-700">{b.name}</span>
                                {b.industryLabel && (
                                  <span className="text-slate-400"> · {b.industryLabel}</span>
                                )}
                              </div>
                            ))}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                        {formatDateTime(s.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-slate-700">
                        {formatBuildTime(s.signupSeconds)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-slate-400">
                        {s.lastLoginAt ? formatDateTime(s.lastLoginAt) : '—'}
                      </td>
                      <td className="px-5 py-3">
                        <StatusChip status={s.signupReview} />
                        {s.signupReviewNote && (
                          <div
                            className="mt-1 max-w-[12rem] truncate text-xs text-slate-400"
                            title={s.signupReviewNote}
                          >
                            {s.signupReviewNote}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <div className="inline-flex gap-2">
                          {s.signupReview !== 'APPROVED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="border-green-200 text-green-700 hover:bg-green-50"
                              onClick={() => setDecision({ signup: s, to: 'APPROVED' })}
                            >
                              Approve
                            </Button>
                          )}
                          {s.signupReview !== 'REJECTED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              className="border-red-200 text-red-600 hover:bg-red-50"
                              onClick={() => setDecision({ signup: s, to: 'REJECTED' })}
                            >
                              Reject
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => setToDelete(s)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-xs font-medium text-red-600 hover:bg-red-50"
                            aria-label={`Permanently delete ${s.firstName} ${s.lastName}`}
                            title="Permanently delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmAction
        open={!!decision}
        onClose={() => setDecision(null)}
        title={decision?.to === 'APPROVED' ? 'Approve signup?' : 'Reject signup?'}
        danger={decision?.to === 'REJECTED'}
        withReason
        confirmLabel={decision?.to === 'APPROVED' ? 'Approve' : 'Reject and suspend'}
        message={decision && <ReviewMessage signup={decision.signup} to={decision.to} />}
        onConfirm={decide}
      />

      <Modal
        open={!!toDelete}
        onClose={closeDelete}
        title="Permanently delete signup?"
        footer={
          <>
            <Button variant="secondary" onClick={closeDelete} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete permanently'}
            </Button>
          </>
        }
      >
        {toDelete && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-slate-900">
                {toDelete.firstName} {toDelete.lastName}
              </span>{' '}
              ({displayEmail(toDelete.email)})?
            </p>
            {deleteWorkspaces.length > 0 && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">
                Their workspace{deleteWorkspaces.length > 1 ? 's' : ''}{' '}
                <span className="font-semibold">{deleteWorkspaces.join(', ')}</span> and all data inside{' '}
                {deleteWorkspaces.length > 1 ? 'them' : 'it'} will be deleted too.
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

function ReviewMessage({ signup, to }: { signup: AdminSignup; to: 'APPROVED' | 'REJECTED' }) {
  const name = (
    <span className="font-semibold text-slate-900">
      {signup.firstName} {signup.lastName}
    </span>
  );
  if (to === 'APPROVED') {
    return signup.signupReview === 'REJECTED' ? (
      <p>{name} is approved and their suspended workspace is activated again.</p>
    ) : (
      <p>{name} is marked as approved. Their access does not change.</p>
    );
  }
  const workspaces = signup.accounts.map((a) => a.name).join(', ');
  return (
    <p>
      Rejecting {name} suspends {workspaces ? <span className="font-semibold">{workspaces}</span> : 'their workspace'}.
      No data is deleted, and approving later restores access.
    </p>
  );
}
