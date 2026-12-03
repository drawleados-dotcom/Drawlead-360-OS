'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, EventRegistration, QUEUE_LABEL, sourceLabel } from '@/lib/events';
import { Button, Card, Modal } from '@/components/ui';
import { AdminTable, FilterSelect, ListState, Pager, SearchBox, cellClass, formatDay, rowClass, usePagedList } from '../admin-kit';
import { RegistrationModal } from './registration-modal';
import { CopyUrl } from './copy-url';

const STATUS_OPTIONS = [
  { value: '', label: 'All registrations' },
  ...(Object.entries(QUEUE_LABEL) as [string, string][]).map(([value, label]) => ({ value, label })),
];

/**
 * Every visitor registered at the event; a row opens its full activity history.
 * With `demo`, the registrations made before the scheduled go-live, each deletable.
 */
export function RegistrationsTab({ demo = false }: { demo?: boolean }) {
  const [status, setStatus] = useState('');
  const list = usePagedList<EventRegistration>(`${EVENT_API}/registrations`, { status, demo: demo ? 'true' : '' });
  const [open, setOpen] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EventRegistration | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const rows = list.data?.rows ?? [];
  const noun = demo ? 'demo users' : 'registrations';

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
      await apiGlobal<void>(`${EVENT_API}/registrations/${encodeURIComponent(toDelete.code)}`, { method: 'DELETE' });
      setToDelete(null);
      list.reload();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Could not delete this demo user.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search registration ID, unique ID, name, business or source…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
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
              'Registration ID',
              'Unique ID',
              'Name',
              'Business Name',
              'Industry',
              'Source',
              'Registered',
              'Preview Link',
              ...(demo ? [''] : []),
            ]}
          >
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={() => setOpen(r.code)}
                className={`${rowClass} cursor-pointer hover:bg-slate-50`}
              >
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
                {demo && (
                  <td className={`${cellClass} text-right`}>
                    <button
                      type="button"
                      title={`Delete ${r.code}`}
                      aria-label={`Delete ${r.code}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setToDelete(r);
                      }}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </AdminTable>
          {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
        </ListState>
      </Card>
      <RegistrationModal code={open} onClose={() => setOpen(null)} onChanged={list.reload} />

      <Modal
        open={!!toDelete}
        onClose={closeDelete}
        title="Delete demo user?"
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
        {toDelete && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Delete <span className="font-mono font-semibold text-slate-900">{toDelete.code}</span> ({toDelete.customerName},{' '}
              {toDelete.businessName})?
            </p>
            <p>Its test Business OS workspace is deleted too. This can&apos;t be undone.</p>
            {deleteError && <p className="text-red-600">{deleteError}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
