'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Plus } from 'lucide-react';
import { Paged, RecordRow, RecordSchema, displayValue, TONE_DOT, useConsultingWorkspace } from '@/lib/consulting';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';
import { Button, Select } from '@/components/ui';
import { ErrorNote, fmtDate, Pagination, StateCard, Table, Td, useApiData, useMoney } from '@/components/kit';
import { ExportButtons, OpGate, OpTitle, PersonSelect, SearchBox, StatusPill, useDebounced, useLookups } from '@/components/consulting/shared';
import { RecordFormModal } from '@/components/consulting/record-form';
import { RecordDrawer } from '@/components/consulting/record-drawer';

type ListResponse = Paged<RecordRow> & {
  operation: { key: string; label: string; icon: string; description: string | null; schema: RecordSchema };
  statusCounts: Record<string, number>;
  overdue: number;
};

export default function RecordsPage() {
  const { key } = useParams<{ key: string }>();
  return (
    <OpGate opKey={key}>
      {(op) => (
        <Suspense fallback={null}>
          <RecordsView opKey={op.key} label={op.label} icon={op.icon} description={op.description} />
        </Suspense>
      )}
    </OpGate>
  );
}

function RecordsView({ opKey, label, icon, description }: { opKey: string; label: string; icon: string; description: string | null }) {
  const { workspace } = useConsultingWorkspace();
  const { hasPermission } = useSession();
  const { lookups } = useLookups();
  const money = useMoney();
  const router = useRouter();
  const params = useSearchParams();
  const schema = workspace?.schemas[opKey];

  const [q, setQ] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [state, setState] = useState<'' | 'open' | 'closed' | 'overdue'>('');
  const [clientId, setClientId] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [sort, setSort] = useState('updated');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(params.get('open'));
  const [exportError, setExportError] = useState<string | null>(null);
  const term = useDebounced(q);

  useEffect(() => setPage(1), [term, status, state, clientId, ownerId, sort]);
  useEffect(() => setOpenId(params.get('open')), [params]);

  const path = useMemo(() => {
    const sp = new URLSearchParams({ page: String(page), pageSize: '25', sort });
    if (term.trim()) sp.set('q', term.trim());
    if (status) sp.set('status', status);
    if (state === 'open' || state === 'closed') sp.set('state', state);
    if (state === 'overdue') sp.set('overdue', '1');
    if (clientId) sp.set('clientId', clientId);
    if (ownerId) sp.set('ownerId', ownerId);
    return `/consulting/ops/${opKey}/records?${sp}`;
  }, [opKey, page, sort, term, status, state, clientId, ownerId]);
  // The register export uses the same filters, every page.
  const exportPath = useMemo(() => {
    const sp = new URLSearchParams(path.split('?')[1]);
    sp.delete('page');
    sp.delete('pageSize');
    return `/consulting/ops/${opKey}/records/export?${sp}`;
  }, [opKey, path]);
  const { data, loading, error, forbidden, reload } = useApiData<ListResponse>(path);
  const sch = data?.operation.schema ?? schema;
  const columns = sch?.fields.filter((f) => f.column).slice(0, 4) ?? [];
  const employmentActivities = (workspace?.industryKey.startsWith('employment-activities.') || workspace?.industryKey.startsWith('organizations-and-others.') || workspace?.industryKey.startsWith('repair.')) ?? false;
  const allCount = data ? Object.values(data.statusCounts).reduce((a, b) => a + b, 0) : 0;

  function open(id: string | null) {
    setOpenId(id);
    router.replace(id ? `/consulting/m/${opKey}?open=${id}` : `/consulting/m/${opKey}`, { scroll: false });
  }

  return (
    <div>
      {employmentActivities && (
        <nav aria-label="Breadcrumb" className="mb-2 flex items-center gap-2 text-xs text-slate-500">
          <Link href="/consulting" className="hover:text-slate-800">Dashboard</Link>
          <span aria-hidden="true">/</span>
          <span>Operations</span>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="font-medium text-slate-700">{label}</span>
        </nav>
      )}
      <OpTitle
        op={{ label, icon, description }}
        action={sch && (hasPermission('consult.record.create') || hasPermission('consult.report.export')) ? (
          <>
            {hasPermission('consult.report.export') && <ExportButtons path={exportPath} fileBase={`${label}-${new Date().toISOString().slice(0, 10)}`.replace(/[^a-z0-9-]+/gi, '-')} onError={setExportError} />}
            {hasPermission('consult.record.create') && <Button onClick={() => setCreating(true)} className="print:hidden"><Plus className="h-4 w-4" /> New {sch.titleLabel.toLowerCase()}</Button>}
          </>
        ) : undefined}
      />
      <ErrorNote error={exportError} />

      {sch && data && (
        <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200 [scrollbar-width:none]">
          <Tab active={!status && !state} onClick={() => { setStatus(''); setState(''); }}>All <Count n={allCount} /></Tab>
          {sch.statuses.map((s) => (
            <Tab key={s.key} active={status === s.key} onClick={() => { setStatus(s.key); setState(''); }}>
              <span className={cn('h-2 w-2 rounded-full', TONE_DOT[s.tone])} /> {s.label} <Count n={data.statusCounts[s.key] ?? 0} />
            </Tab>
          ))}
          {data.overdue > 0 && (
            <Tab active={state === 'overdue'} onClick={() => { setState('overdue'); setStatus(''); }}>
              <span className="text-red-600">Overdue</span> <Count n={data.overdue} />
            </Tab>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder={`Search ${label.toLowerCase()}…`} />
        {sch?.client !== 'none' && (
          <Select value={clientId} onChange={(e) => setClientId(e.target.value)} className="h-9 w-full sm:w-48">
            <option value="">All clients</option>
            {lookups?.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
        <div className="w-full sm:w-48 [&_select]:h-9">
          <PersonSelect value={ownerId} onChange={setOwnerId} placeholder="All owners" />
        </div>
        <Select value={state === 'overdue' ? '' : state} onChange={(e) => setState(e.target.value as 'open' | 'closed' | '')} className="h-9 w-full sm:w-36">
          <option value="">Open & finished</option>
          <option value="open">Open only</option>
          <option value="closed">Finished only</option>
        </Select>
        <Select value={sort} onChange={(e) => setSort(e.target.value)} className="h-9 w-full sm:w-44">
          <option value="updated">Recently updated</option>
          <option value="created">Newest first</option>
          {sch?.dueLabel && <option value="due">{sch.dueLabel} (soonest)</option>}
          <option value="title">{sch?.titleLabel ?? 'Title'} A–Z</option>
          <option value="number">Number</option>
        </Select>
      </div>

      <StateCard loading={loading && !data} error={error} forbidden={forbidden} empty={!!data && data.total === 0} emptyText={term || status || state || clientId || ownerId ? 'No records match these filters.' : `No ${label.toLowerCase()} yet.`}>
        {data && sch && (
          <div className="space-y-3">
            <Table head={['Ref', sch.titleLabel, ...(sch.client !== 'none' ? ['Client'] : []), ...columns.map((c) => c.label), 'Owner', ...(sch.dueLabel ? [sch.dueLabel] : []), 'Status']}>
              {data.rows.map((r) => (
                <tr key={r.id} onClick={() => open(r.id)} className="cursor-pointer hover:bg-slate-50">
                  <Td className="whitespace-nowrap font-mono text-xs text-slate-500">{r.ref}</Td>
                  <Td className="max-w-[260px] truncate font-medium text-slate-800">{r.title}</Td>
                  {sch.client !== 'none' && <Td className="max-w-[180px] truncate">{r.customer?.name ?? '—'}</Td>}
                  {columns.map((c) => <Td key={c.key} className="max-w-[180px] truncate">{displayValue(c, r.data[c.key], money)}</Td>)}
                  <Td className="whitespace-nowrap">{r.owner?.name ?? '—'}</Td>
                  {sch.dueLabel && <Td className={cn('whitespace-nowrap', r.overdue && 'font-medium text-red-600')}>{fmtDate(r.dueDate)}</Td>}
                  <Td><StatusPill schema={sch} status={r.status} /></Td>
                </tr>
              ))}
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
          </div>
        )}
      </StateCard>

      {creating && sch && (
        <RecordFormModal opKey={opKey} opLabel={label} schema={sch} onClose={() => setCreating(false)} onSaved={(id) => { setCreating(false); void reload(); open(id); }} />
      )}
      {openId && <RecordDrawer id={openId} onClose={() => open(null)} onChanged={() => void reload()} />}
    </div>
  );
}

function Tab({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium', active ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}
    >
      {children}
    </button>
  );
}

function Count({ n }: { n: number }) {
  return <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-600">{n}</span>;
}
