'use client';

import { useState } from 'react';
import { EVENT_API, EventRegistration, QUEUE_LABEL, WHATSAPP_LABEL } from '@/lib/events';
import { Card } from '@/components/ui';
import { AdminTable, FilterSelect, ListState, Pager, SearchBox, StatusChip, cellClass, formatDay, rowClass, usePagedList } from '../admin-kit';
import { QUEUE_TONE, RegistrationModal } from './registration-modal';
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
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search registration ID, name, business or phone…" />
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
            head={['Registration ID', 'Customer', 'Phone', 'Email', 'Industry', 'Source', 'Registered', 'Preview URL', 'Status']}
          >
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={() => setOpen(r.code)}
                className={`${rowClass} cursor-pointer hover:bg-slate-50`}
              >
                <td className={`${cellClass} whitespace-nowrap font-mono font-semibold text-slate-900`}>{r.code}</td>
                <td className={cellClass}>
                  <div className="font-medium text-slate-800">{r.customerName}</div>
                  <div className="text-xs text-slate-500">{r.businessName}</div>
                </td>
                <td className={`${cellClass} whitespace-nowrap text-slate-700`}>{r.phone}</td>
                <td className={`${cellClass} text-slate-500`}>{r.email ?? '—'}</td>
                <td className={`${cellClass} text-slate-700`}>{r.industryLabel}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{r.source === 'tablet' ? 'Event tablet' : r.source}</td>
                <td className={`${cellClass} whitespace-nowrap text-slate-500`}>
                  <div>{formatDay(r.submittedAt)}</div>
                  <div className="text-xs text-slate-400">
                    {new Date(r.submittedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
                  </div>
                </td>
                <td className={`${cellClass} max-w-[260px]`}>
                  <CopyUrl url={r.previewUrl} />
                </td>
                <td className={cellClass}>
                  <div className="flex flex-col items-start gap-1">
                    <StatusChip status={QUEUE_TONE[r.queueStatus]} label={QUEUE_LABEL[r.queueStatus]} />
                    {r.waStatus !== 'NONE' && (
                      <span className="whitespace-nowrap text-xs text-slate-500">WhatsApp: {WHATSAPP_LABEL[r.waStatus]}</span>
                    )}
                  </div>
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
