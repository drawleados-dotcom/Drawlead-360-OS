'use client';

import { useState } from 'react';
import { apiGlobal } from '@/lib/api';
import { AccountType, AdminAccount, AdminAccountDetail, displayEmail } from '@/lib/types';
import { Button, Card, Modal } from '@/components/ui';
import {
  ActivityFeed,
  AdminTable,
  ConfirmAction,
  Facts,
  FilterSelect,
  ListState,
  Pager,
  SearchBox,
  StatusChip,
  cellClass,
  formatDateTime,
  formatDay,
  rowClass,
  useIndustryOptions,
  usePagedList,
  useRecord,
} from '../admin-kit';

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'TRIAL', label: 'Trial' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  STANDARD: 'Standard',
  QUICK_START: 'Quick start',
  DEMO: 'Demo',
  PLATFORM: 'Platform',
};

type Pending = { account: Pick<AdminAccount, 'id' | 'name' | 'status'>; to: 'ACTIVE' | 'SUSPENDED' };

export default function AdminAccountsPage() {
  const [status, setStatus] = useState('');
  const [industry, setIndustry] = useState('');
  const industries = useIndustryOptions();
  const list = usePagedList<AdminAccount>('/admin/accounts', { status, industry });
  const [openId, setOpenId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const detail = useRecord<AdminAccountDetail>(openId ? `/admin/accounts/${openId}` : null);

  async function changeStatus(reason: string) {
    if (!pending) return;
    await apiGlobal(`/admin/accounts/${pending.account.id}/status`, {
      method: 'PATCH',
      body: { status: pending.to, ...(reason ? { reason } : {}) },
    });
    list.patchRow((r) => r.id === pending.account.id, { status: pending.to });
    if (openId === pending.account.id) detail.reload();
  }

  const statusButton = (a: Pick<AdminAccount, 'id' | 'name' | 'status' | 'type'>) =>
    a.type === 'PLATFORM' ? null : a.status === 'SUSPENDED' ? (
      <Button size="sm" variant="secondary" onClick={() => setPending({ account: a, to: 'ACTIVE' })}>
        Activate
      </Button>
    ) : (
      <Button
        size="sm"
        variant="secondary"
        className="border-red-200 text-red-600 hover:bg-red-50"
        onClick={() => setPending({ account: a, to: 'SUSPENDED' })}
      >
        Suspend
      </Button>
    );

  const rows = list.data?.rows ?? [];
  const d = detail.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search workspace, owner name or email…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <FilterSelect label="Industry" value={industry} onChange={setIndustry} options={industries} />
      </div>

      <Card>
        <ListState
          loading={list.loading && !list.data}
          error={list.error}
          empty={rows.length === 0}
          emptyText={list.q || status || industry ? 'No accounts match these filters.' : 'No accounts yet.'}
          onRetry={list.reload}
        >
          <AdminTable head={['Workspace', 'Owner', 'Type', 'Industry', 'Businesses', 'Members', 'Status', 'Created', '']}>
            {rows.map((a) => (
              <tr key={a.id} className={rowClass}>
                <td className={cellClass}>
                  <button type="button" onClick={() => setOpenId(a.id)} className="text-left font-medium text-slate-800 hover:text-brand-600 hover:underline">
                    {a.name}
                  </button>
                </td>
                <td className={cellClass}>
                  <div className="text-slate-700">
                    {a.owner.firstName} {a.owner.lastName}
                  </div>
                  <div className="text-xs text-slate-400">{displayEmail(a.owner.email)}</div>
                </td>
                <td className={`${cellClass} text-slate-600`}>{ACCOUNT_TYPE_LABEL[a.type]}</td>
                <td className={`${cellClass} text-slate-600`}>{a.industry ?? '—'}</td>
                <td className={`${cellClass} text-slate-600`}>{a._count.businesses}</td>
                <td className={`${cellClass} text-slate-600`}>{a._count.memberships}</td>
                <td className={cellClass}>
                  <StatusChip status={a.status} />
                </td>
                <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{formatDay(a.createdAt)}</td>
                <td className={`${cellClass} text-right`}>{statusButton(a)}</td>
              </tr>
            ))}
          </AdminTable>
          {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
        </ListState>
      </Card>

      <Modal open={!!openId} onClose={() => setOpenId(null)} title={d?.name ?? 'Account'} size="lg" footer={d ? statusButton(d) : undefined}>
        {detail.error ? (
          <p className="text-sm text-red-600">{detail.error}</p>
        ) : !d ? (
          <p className="py-6 text-center text-sm text-slate-400">Loading…</p>
        ) : (
          <div className="space-y-5">
            <Facts
              items={[
                ['Status', <StatusChip key="s" status={d.status} />],
                ['Account type', ACCOUNT_TYPE_LABEL[d.type]],
                ['Owner', `${d.owner.firstName} ${d.owner.lastName}`],
                ['Owner contact', `${displayEmail(d.owner.email)}${d.owner.phone ? ` · ${d.owner.phone}` : ''}`],
                ['Owner last login', d.owner.lastLoginAt ? formatDateTime(d.owner.lastLoginAt) : 'Never'],
                ['Created', formatDateTime(d.createdAt)],
                ['Members', d._count.memberships],
                ['Roles', d._count.roles],
              ]}
            />
            <section>
              <h4 className="mb-2 text-sm font-semibold text-slate-700">Businesses ({d.businesses.length})</h4>
              <ul className="divide-y divide-slate-50 rounded-lg border border-slate-100">
                {d.businesses.map((b) => (
                  <li key={b.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">{b.name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {b.industry ?? 'No industry'} · {b._count.branches} branch{b._count.branches === 1 ? '' : 'es'}
                      </p>
                    </div>
                    <StatusChip status={b.status} />
                  </li>
                ))}
                {d.businesses.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">No businesses.</li>}
              </ul>
            </section>
            <section>
              <h4 className="mb-1 text-sm font-semibold text-slate-700">Recent activity</h4>
              <ActivityFeed items={d.activity} />
            </section>
          </div>
        )}
      </Modal>

      <ConfirmAction
        open={!!pending}
        onClose={() => setPending(null)}
        title={pending?.to === 'SUSPENDED' ? 'Suspend account?' : 'Activate account?'}
        danger={pending?.to === 'SUSPENDED'}
        withReason
        confirmLabel={pending?.to === 'SUSPENDED' ? 'Suspend account' : 'Activate account'}
        message={
          pending?.to === 'SUSPENDED' ? (
            <p>
              Everyone in <span className="font-semibold text-slate-900">{pending.account.name}</span> loses access to its businesses
              until you activate it again. No data is deleted.
            </p>
          ) : (
            <p>
              <span className="font-semibold text-slate-900">{pending?.account.name}</span> and its businesses become usable again.
            </p>
          )
        }
        onConfirm={changeStatus}
      />
    </div>
  );
}
