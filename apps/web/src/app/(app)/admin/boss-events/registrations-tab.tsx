'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, RefreshCw, Trash2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, EventRegistration, EventRegistrationList, QUEUE_LABEL, WebsiteSignup, formatCount, formatSeconds, hostLabel } from '@/lib/events';
import { Button, Card, Modal } from '@/components/ui';
import { cn } from '@/lib/cn';
import { AdminTable, FilterSelect, ListState, Pager, SearchBox, denseCellClass as cellClass, formatDay, rowClass, stickyRightClass, usePagedList } from '../admin-kit';
import { RegistrationModal } from './registration-modal';
import { CopyUrl } from './copy-url';
import { LoginMessageActions, useLoginTemplate } from './login-message';

const STATUS_OPTIONS = [
  { value: '', label: 'All registrations' },
  ...(Object.entries(QUEUE_LABEL) as [string, string][]).map(([value, label]) => ({ value, label })),
];

/**
 * Visitors registered from go-live on; a row opens its full activity history.
 * With `demo`, all those made before the scheduled go-live, including website
 * sign-ups (view only: they can be real customers, so they are managed in Users).
 */
export function RegistrationsTab({ demo = false, emptyText }: { demo?: boolean; emptyText?: string }) {
  const [status, setStatus] = useState('');
  // Selected host tab: '' = all, '0' = registrations without a host.
  const [host, setHost] = useState('');
  const list = usePagedList<EventRegistration | WebsiteSignup>(`${EVENT_API}/registrations`, { status, host, demo: demo ? 'true' : '' });
  const [open, setOpen] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<EventRegistration[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const rows = list.data?.rows ?? [];
  const template = useLoginTemplate();
  const regs = rows.filter((r) => !('website' in r)) as EventRegistration[];
  const [selected, setSelected] = useState<Set<string>>(new Set());
  useEffect(() => { setSelected(new Set()); }, [list.page, list.q, status, host, demo]);
  const selectedRows = regs.filter((r) => selected.has(r.id));
  const allSelected = regs.length > 0 && selectedRows.length === regs.length;
  const perHost = list.data as EventRegistrationList | null;
  const noun = demo ? 'demo users' : 'registrations';
  // Only Demo User's can delete (test workspaces); real registrations are kept.
  const canDelete = demo;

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

  return (
    <div className="space-y-4">
      <Button variant="secondary" onClick={list.reload} disabled={list.loading || deleting}>
        <RefreshCw className={`h-4 w-4 ${list.loading ? 'animate-spin' : ''}`} /> Refresh
      </Button>
      {perHost && <HostTabs data={perHost} value={host} onChange={setHost} />}
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search registration ID, unique ID, name, business or host…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        {canDelete && (<>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={allSelected} disabled={!regs.length || deleting}
            onChange={() => setSelected(allSelected ? new Set() : new Set(regs.map((r) => r.id)))} />
          Select all on this page
        </label>
        <button type="button" title="Permanently delete selected registrations" aria-label="Permanently delete selected registrations"
          disabled={!selectedRows.length || deleting} onClick={() => setToDelete(selectedRows)}
          className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-40">
          <Trash2 className="h-4 w-4" />
        </button>
        </>)}
      </div>
      <Card>
        <ListState
          loading={list.loading && !list.data}
          error={list.error}
          empty={rows.length === 0}
          emptyText={list.q || status || host ? `No ${noun} match these filters.` : (emptyText ?? `No ${noun} yet.`)}
          onRetry={list.reload}
        >
          <AdminTable
            minWidth={1240}
            dense
            stickyRight={canDelete ? undefined : 'Login message'}
            head={[
              ...(canDelete ? ['Select'] : []),
              'Registered',
              'Registration ID',
              'Unique ID',
              'Form Time',
              'Name',
              'Phone Number',
              'Business Name',
              'Industry',
              'Host',
              'Preview Link',
              'Login message',
              ...(canDelete ? [''] : []),
            ]}
          >
            {rows.map((r) => 'website' in r ? <WebsiteRow key={r.id} user={r} selectable={canDelete} /> : (
              <tr
                key={r.id}
                onClick={() => setOpen(r.code)}
                className={`${rowClass} group cursor-pointer hover:bg-slate-50`}
              >
                {canDelete && <td className={cellClass} onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" aria-label={`Select ${r.code}`} checked={selected.has(r.id)} disabled={deleting}
                    onChange={() => setSelected((prev) => { const next = new Set(prev); if (next.has(r.id)) next.delete(r.id); else next.add(r.id); return next; })} />
                </td>}
                <RegisteredCell at={r.submittedAt} />
                <td className={`${cellClass} whitespace-nowrap font-semibold text-slate-900`}><span className="font-mono">{r.code}</span></td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}><span className="font-mono">{r.uniqueId}</span></td>
                <td className={`${cellClass} whitespace-nowrap tabular-nums text-slate-700`}>{formatSeconds(r.formSeconds)}</td>
                <td className={`${cellClass} font-medium text-slate-800`}>{r.customerName}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{r.phone}</td>
                <td className={`${cellClass} text-slate-700`}>{r.businessName}</td>
                <td className={`${cellClass} text-slate-700`}>{r.industryLabel}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{hostLabel(r)}</td>
                <td className={`${cellClass} max-w-[170px]`}>
                  {demo && <OpenOs query={`code=${encodeURIComponent(r.code)}`} />}
                  <CopyUrl url={r.previewUrl} copy={r.shareUrl} short />
                </td>
                <td className={cn(cellClass, !canDelete && `${stickyRightClass} group-hover:bg-slate-50`)}>
                  <LoginMessageActions reg={r} template={template} compact />
                </td>
                {canDelete && <td className={`${cellClass} text-right`}>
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
                </td>}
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

function RegisteredCell({ at }: { at: string }) {
  return (
    <td className={`${cellClass} whitespace-nowrap text-slate-500`}>
      <div>{formatDay(at)}</div>
      <div className="text-xs text-slate-400">
        {new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
      </div>
    </td>
  );
}

/** Opens the Business OS this person created in a new tab; this browser stays signed in as Super Admin. */
function OpenOs({ query }: { query: string }) {
  return (
    <a
      href={`/event/boss-2026/os-preview?${query}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="flex w-fit items-center gap-1 whitespace-nowrap text-sm font-medium text-brand-600 hover:underline"
    >
      Open OS <ExternalLink className="h-3.5 w-3.5" />
    </a>
  );
}

/** Same columns as a registration; there is no event number or history to open. */
function WebsiteRow({ user, selectable }: { user: WebsiteSignup; selectable: boolean }) {
  const none = <td className={`${cellClass} text-slate-400`}>—</td>;
  return (
    <tr className={rowClass}>
      {selectable && <td className={cellClass} />}
      <RegisteredCell at={user.submittedAt} />
      {none}
      {none}
      {none}
      <td className={`${cellClass} font-medium text-slate-800`}>{user.customerName}</td>
      {user.phone ? <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{user.phone}</td> : none}
      <td className={`${cellClass} text-slate-700`}>{user.businessName}</td>
      <td className={`${cellClass} text-slate-700`}>{user.industryLabel}</td>
      <td className={`${cellClass} whitespace-nowrap text-slate-700`}>Website</td>
      {user.businessId ? <td className={cellClass}><OpenOs query={`user=${user.id}`} /></td> : none}
      {none}
      {selectable && <td className={cellClass} />}
    </tr>
  );
}

/** Registrations per host; a tab lists only that host's. */
function HostTabs({ data, value, onChange }: { data: EventRegistrationList; value: string; onChange: (v: string) => void }) {
  const tabs = [
    { value: '', label: 'All hosts', count: data.hosts.reduce((sum, h) => sum + h.count, data.noHostCount) },
    ...data.hosts
      .filter((h) => h.name || h.count || value === String(h.no))
      .map((h) => ({ value: String(h.no), label: h.name ? `${h.no} - ${h.name}` : `Host ${h.no}`, count: h.count })),
    ...(data.noHostCount || value === '0' ? [{ value: '0', label: 'No host', count: data.noHostCount }] : []),
  ];
  const [all, ...perHost] = tabs;
  const tab = (t: (typeof tabs)[number], big = false) => (
    <button
      key={t.value}
      type="button"
      aria-pressed={value === t.value}
      onClick={() => onChange(t.value)}
      className={cn(
        'rounded-lg border text-left transition-colors',
        big ? 'px-5 py-4 md:w-60 md:shrink-0' : 'min-w-[7.5rem] px-3 py-2',
        value === t.value
          ? 'border-drawlead bg-drawlead text-white'
          : 'border-drawlead/20 bg-drawlead-mint/40 text-drawlead-dark hover:bg-drawlead-mint',
      )}
    >
      <span className={cn('block font-medium', big ? 'text-base' : 'text-xs')}>{t.label}</span>
      <span className={cn('block font-bold tabular-nums', big ? 'mt-1 text-5xl' : 'text-lg')}>{formatCount(t.count)}</span>
    </button>
  );
  return (
    <div role="group" aria-label="Registrations by host" className="flex flex-col gap-2 md:flex-row">
      {tab(all, true)}
      <div className="grid flex-1 grid-cols-2 content-start gap-2 md:flex md:flex-wrap">{perHost.map((t) => tab(t))}</div>
    </div>
  );
}

/** Only demo registrations (DEMO-…) take their test workspace with them. */
function deleteNote(regs: EventRegistration[]): string {
  if (regs.every((r) => r.isDemo)) return 'Their test Business OS workspaces are deleted too.';
  const kept = 'Existing Business OS workspaces and previously synced leads are retained.';
  return regs.some((r) => r.isDemo) ? `${kept} For DEMO registrations, the test workspace is deleted too.` : kept;
}
