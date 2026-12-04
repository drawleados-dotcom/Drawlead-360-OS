'use client';

import { useState } from 'react';
import { EVENT_API, EventRegistration, QUEUE_LABEL, formatSeconds, sourceLabel } from '@/lib/events';
import { Card } from '@/components/ui';
import { AdminTable, FilterSelect, ListState, Pager, SearchBox, cellClass, formatDay, rowClass, usePagedList } from '../admin-kit';
import { RegistrationModal } from './registration-modal';
import { CopyUrl } from './copy-url';

const STATUS_OPTIONS = [
  { value: '', label: 'All registrations' },
  ...(Object.entries(QUEUE_LABEL) as [string, string][]).map(([value, label]) => ({ value, label })),
];

/** Every visitor registered at the event; a row opens its full activity history. */
export function RegistrationsTab() {
  const [status, setStatus] = useState('');
  const list = usePagedList<EventRegistration>(`${EVENT_API}/registrations`, { status });
  const [open, setOpen] = useState<string | null>(null);
  const rows = list.data?.rows ?? [];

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
          emptyText={list.q || status ? 'No registrations match these filters.' : 'No registrations yet.'}
          onRetry={list.reload}
        >
          <AdminTable
            minWidth={1100}
            head={['Registered', 'Registration ID', 'Unique ID', 'Form Time', 'Name', 'Phone Number', 'Business Name', 'Industry', 'Host', 'Preview Link']}
          >
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={() => setOpen(r.code)}
                className={`${rowClass} cursor-pointer hover:bg-slate-50`}
              >
                <td className={`${cellClass} whitespace-nowrap text-slate-500`}>
                  <div>{formatDay(r.submittedAt)}</div>
                  <div className="text-xs text-slate-400">
                    {new Date(r.submittedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                  </div>
                </td>
                <td className={`${cellClass} whitespace-nowrap font-mono font-semibold text-slate-900`}>{r.code}</td>
                <td className={`${cellClass} whitespace-nowrap font-mono text-slate-700`}>{r.uniqueId}</td>
                <td className={`${cellClass} whitespace-nowrap tabular-nums text-slate-700`}>{formatSeconds(r.formSeconds)}</td>
                <td className={`${cellClass} font-medium text-slate-800`}>{r.customerName}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{r.phone}</td>
                <td className={`${cellClass} text-slate-700`}>{r.businessName}</td>
                <td className={`${cellClass} text-slate-700`}>{r.industryLabel}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{sourceLabel(r.source)}</td>
                <td className={`${cellClass} max-w-[200px]`}>
                  <CopyUrl url={r.previewUrl} copy={r.shareUrl} short />
                </td>
              </tr>
            ))}
          </AdminTable>
          {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
        </ListState>
      </Card>
      <RegistrationModal code={open} onClose={() => setOpen(null)} onChanged={list.reload} />
    </div>
  );
}
