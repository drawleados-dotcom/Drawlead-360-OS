'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, EventRegistration, QUEUE_LABEL, sourceLabel } from '@/lib/events';
import { Button, Card, Modal } from '@/components/ui';
import { AdminTable, FilterSelect, ListState, Pager, SearchBox, cellClass, formatDay, rowClass, usePagedList } from '../admin-kit';
import { UsersTable } from '../users/users-table';
import { RegistrationModal } from './registration-modal';
import { CopyUrl } from './copy-url';

const STATUS_OPTIONS = [
  { value: '', label: 'All registrations' },
  ...(Object.entries(QUEUE_LABEL) as [string, string][]).map(([value, label]) => ({ value, label })),
];

/**
 * Everyone: visitors registered on the event tablet (a row opens its activity
 * history), then everyone else who signed up, e.g. on the website.
 * With `demo`, only those from before the scheduled go-live.
 */
export function RegistrationsTab({ demo = false, goLiveAt }: { demo?: boolean; goLiveAt?: string | null }) {
  // Without a schedule, nobody on the website counts as "before go-live".
  const showUsers = !demo || !!goLiveAt;
  return (
    <div className="space-y-4">
      <TabletRegistrations demo={demo} hideWhenEmpty={showUsers} />
      {showUsers && (
        <>
          <h3 className="text-sm font-bold text-slate-900">Website users</h3>
          {/* View only: real customers are listed too, so they are managed on the Users page. */}
          <UsersTable readOnly filters={{ noEvent: 'true', createdBefore: (demo && goLiveAt) || '' }} />
        </>
      )}
    </div>
  );
}

function TabletRegistrations({ demo, hideWhenEmpty }: { demo: boolean; hideWhenEmpty: boolean }) {
  const [status, setStatus] = useState('');
  const list = usePagedList<EventRegistration>(`${EVENT_API}/registrations`, { status, demo: demo ? 'true' : '' });
  const [open, setOpen] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EventRegistration[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const rows = list.data?.rows ?? [];
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => { setSelected(new Set()); }, [list.page, list.q, status, demo]);
  const selectedRows = rows.filter((r) => selected.has(r.id));
  const allSelected = rows.length > 0 && selectedRows.length === rows.length;
  const noun = demo ? 'demo users' : 'registrations';
  // No one at all (not just no match for a search or filter).
  const [none, setNone] = useState(false);
  const filtered = !!list.q || !!status;
  useEffect(() => {
    if (list.data && !filtered) setNone(list.data.total === 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new result can change this
  }, [list.data]);

  function closeDelete() {
    if (deleting) return;
    setToDelete([]);
    setDeleteError(null);
  }

  async function confirmDelete() {
    if (!toDelete.length) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      for (const reg of toDelete) {
        await apiGlobal<void>(`${EVENT_API}/registrations/${encodeURIComponent(reg.code)}`, { method: 'DELETE' });
        setToDelete((remaining) => remaining.filter((r) => r.id !== reg.id));
        setSelected((prev) => { const next = new Set(prev); next.delete(reg.id); return next; });
      }
      setToDelete([]);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete the registration.');
    } finally {
      setDeleting(false);
      list.reload();
    }
  }

  if (none && hideWhenEmpty) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search registration ID, unique ID, name, business or source…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={allSelected} disabled={!rows.length || deleting}
            onChange={() => setSelected(allSelected ? new Set() : new Set(rows.map((r) => r.id)))} />
          Select all on this page
        </label>
        <button type="button" title="Permanently delete selected registrations" aria-label="Permanently delete selected registrations"
          disabled={!selectedRows.length || deleting} onClick={() => setToDelete(selectedRows)}
          className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-40">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <Card>
        <ListState
          loading={list.loading && !list.data}
          error={list.error}
          empty={rows.length === 0}
          emptyText={list.q || status ? `No ${noun} match these filters.` : `No ${noun} yet.`}
          onRetry={list.reload}
        >
          <AdminTable
            minWidth={1100}
            head={[
              'Select',
              'Registration ID',
              'Unique ID',
              'Name',
              'Business Name',
              'Industry',
              'Source',
              'Registered',
              'Preview Link',
              '',
            ]}
          >
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={() => setOpen(r.code)}
                className={`${rowClass} cursor-pointer hover:bg-slate-50`}
              >
                <td className={cellClass} onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`Select ${r.code}`} checked={selected.has(r.id)} disabled={deleting}
                    onChange={() => setSelected((prev) => { const next = new Set(prev); if (next.has(r.id)) next.delete(r.id); else next.add(r.id); return next; })} />
                </td>
                <td className={`${cellClass} whitespace-nowrap font-mono font-semibold text-slate-900`}>{r.code}</td>
                <td className={`${cellClass} whitespace-nowrap font-mono text-slate-700`}>{r.uniqueId}</td>
                <td className={`${cellClass} font-medium text-slate-800`}>{r.customerName}</td>
                <td className={`${cellClass} text-slate-700`}>{r.businessName}</td>
                <td className={`${cellClass} text-slate-700`}>{r.industryLabel}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{sourceLabel(r.source)}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-500`}>
                  <div>{formatDay(r.submittedAt)}</div>
                  <div className="text-xs text-slate-400">
                    {new Date(r.submittedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                  </div>
                </td>
                <td className={`${cellClass} max-w-[260px]`}>
                  <CopyUrl url={r.previewUrl} copy={r.shareUrl} />
                </td>
                <td className={`${cellClass} text-right`}>
                  <button
                    type="button"
                    disabled={deleting}
                    title={`Permanently delete ${r.code}`}
                    aria-label={`Delete ${r.code}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setToDelete([r]);
                    }}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </AdminTable>
          {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
        </ListState>
      </Card>
      <RegistrationModal code={open} onClose={() => setOpen(null)} onChanged={list.reload} />

      <Modal
        open={toDelete.length > 0}
        onClose={closeDelete}
        title="Permanently delete registrations?"
        footer={
          <>
            <Button variant="secondary" onClick={closeDelete} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete'}
            </Button>
          </>
        }
      >
        {toDelete.length > 0 && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Permanently delete {toDelete.length} selected {toDelete.length === 1 ? 'registration' : 'registrations'}?
            </p>
            <p>This cannot be undone. {deleteNote(toDelete)}</p>
            {deleteError && <p className="text-red-600">{deleteError}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}

/** Only demo registrations (DEMO-…) take their test workspace with them. */
function deleteNote(regs: EventRegistration[]): string {
  if (regs.every((r) => r.isDemo)) return 'Their test Business OS workspaces are deleted too.';
  const kept = 'Existing Business OS workspaces and previously synced leads are retained.';
  return regs.some((r) => r.isDemo) ? `${kept} For DEMO registrations, the test workspace is deleted too.` : kept;
}
