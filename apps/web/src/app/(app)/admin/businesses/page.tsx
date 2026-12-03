'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { apiGlobal } from '@/lib/api';
import { AdminBoard, AdminBusiness, AdminBusinessDetail, displayEmail } from '@/lib/types';
import { ModuleEditor, SubscriptionEditor, SUBSCRIPTION_OPTIONS, formatMoney, usePlatformMe } from '../portal-kit';
import { Button, Card, Modal } from '@/components/ui';
import { CopyUrl } from '../boss-events/copy-url';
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
  { value: 'ONBOARDING', label: 'Onboarding' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'ARCHIVED', label: 'Archived' },
];

type Target = 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED';
type Pending = { business: { id: string; name: string }; to: Target };

const COPY: Record<Target, { title: string; label: string; text: string }> = {
  ACTIVE: { title: 'Activate business?', label: 'Activate', text: 'becomes usable again for its team.' },
  SUSPENDED: { title: 'Suspend business?', label: 'Suspend business', text: 'is locked for its team until you activate it. No data is deleted.' },
  ARCHIVED: { title: 'Archive business?', label: 'Archive business', text: 'is closed for its team and hidden from daily use. No data is deleted; you can activate it again.' },
};

export default function AdminBusinessesPage() {
  const [status, setStatus] = useState('');
  const [industry, setIndustry] = useState('');
  const [subscription, setSubscription] = useState('');
  const industries = useIndustryOptions();
  const list = usePagedList<AdminBusiness>('/admin/businesses', { status, industry, subscription });
  const [board, setBoard] = useState<AdminBoard | null>(null);
  const [tab, setTab] = useState<'details' | 'subscription' | 'modules'>('details');
  const { can } = usePlatformMe();
  const [openId, setOpenIdRaw] = useState<string | null>(null);
  const setOpenId = (id: string | null) => {
    setTab('details');
    setOpenIdRaw(id);
  };
  useEffect(() => {
    apiGlobal<AdminBoard>('/admin/board').then(setBoard).catch(() => setBoard(null));
  }, []);
  const [pending, setPending] = useState<Pending | null>(null);
  const detail = useRecord<AdminBusinessDetail>(openId ? `/admin/businesses/${openId}` : null);

  async function changeStatus(reason: string) {
    if (!pending) return;
    await apiGlobal(`/admin/businesses/${pending.business.id}/status`, {
      method: 'PATCH',
      body: { status: pending.to, ...(reason ? { reason } : {}) },
    });
    list.patchRow((r) => r.id === pending.business.id, { status: pending.to });
    if (openId === pending.business.id) detail.reload();
  }

  const actions = (b: { id: string; name: string; status: string }) =>
    !can('customers') ? null : b.status === 'SUSPENDED' || b.status === 'ARCHIVED' ? (
      <Button size="sm" variant="secondary" onClick={() => setPending({ business: b, to: 'ACTIVE' })}>
        Activate
      </Button>
    ) : (
      <Button
        size="sm"
        variant="secondary"
        className="border-red-200 text-red-600 hover:bg-red-50"
        onClick={() => setPending({ business: b, to: 'SUSPENDED' })}
      >
        Suspend
      </Button>
    );

  const rows = list.data?.rows ?? [];
  const d = detail.data;

  return (
    <div className="space-y-4">
      {board && board.categories.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setIndustry('')}
            className={cn('rounded-lg border px-3 py-1.5 text-sm', !industry ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300')}
          >
            All categories <span className="font-semibold">{board.totals.businesses}</span>
          </button>
          {board.categories.filter((c) => c.slug !== 'none').map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => setIndustry(industry === c.slug ? '' : c.slug)}
              title={`${c.active} active · ${c.trial} on trial · ${c.paying} paying · ${c.users} team members`}
              className={cn('rounded-lg border px-3 py-1.5 text-sm', industry === c.slug ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300')}
            >
              {c.name} <span className="font-semibold">{c.businesses}</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={list.q} onChange={list.setQ} placeholder="Search business, workspace or owner email…" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <FilterSelect label="Industry" value={industry} onChange={setIndustry} options={industries} />
        <FilterSelect
          label="Subscription"
          value={subscription}
          onChange={setSubscription}
          options={[{ value: '', label: 'All subscriptions' }, ...SUBSCRIPTION_OPTIONS]}
        />
      </div>

      <Card>
        <ListState
          loading={list.loading && !list.data}
          error={list.error}
          empty={rows.length === 0}
          emptyText={list.q || status || industry ? 'No businesses match these filters.' : 'No businesses yet.'}
          onRetry={list.reload}
        >
          <AdminTable head={['Business', 'Owner', 'Industry', 'Plan', 'Team', 'Status', 'Registered', '']}>
            {rows.map((b) => (
              <tr key={b.id} className={rowClass}>
                <td className={cellClass}>
                  <button type="button" onClick={() => setOpenId(b.id)} className="text-left font-medium text-slate-800 hover:text-brand-600 hover:underline">
                    {b.name}
                  </button>
                  <div className="text-xs text-slate-400">{b.account.name}</div>
                  {b.account.workspaceUrl && <CopyUrl url={b.account.workspaceUrl} />}
                </td>
                <td className={cellClass}>
                  <div className="text-slate-700">
                    {b.account.owner.firstName} {b.account.owner.lastName}
                  </div>
                  <div className="text-xs text-slate-400">{displayEmail(b.account.owner.email)}</div>
                </td>
                <td className={`${cellClass} text-slate-600`}>{b.industry ?? '—'}</td>
                <td className={cellClass}>
                  <div className="text-slate-700" title={b.plan ? `${formatMoney(b.plan.priceMonthly, b.plan.currency)}/month` : undefined}>
                    {b.plan ? b.plan.name : <span className="text-slate-400">No plan</span>}
                  </div>
                  <StatusChip status={b.subscriptionStatus} />
                </td>
                <td className={`${cellClass} text-slate-600`}>
                  {b._count.memberships}
                  <div className="text-xs text-slate-400">{b._count.branches} branch{b._count.branches === 1 ? '' : 'es'}</div>
                </td>
                <td className={cellClass}>
                  <StatusChip status={b.status} />
                  {b.account.status === 'SUSPENDED' && b.status !== 'SUSPENDED' && (
                    <div className="mt-1 text-xs text-red-600">Account suspended</div>
                  )}
                </td>
                <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{formatDay(b.createdAt)}</td>
                <td className={`${cellClass} text-right`}>{actions(b)}</td>
              </tr>
            ))}
          </AdminTable>
          {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
        </ListState>
      </Card>

      <Modal
        open={!!openId}
        onClose={() => setOpenId(null)}
        title={d?.name ?? 'Business'}
        size="lg"
        footer={
          d ? (
            <>
              {d.status !== 'ARCHIVED' && (
                <Button size="sm" variant="ghost" onClick={() => setPending({ business: d, to: 'ARCHIVED' })}>
                  Archive
                </Button>
              )}
              {actions(d)}
            </>
          ) : undefined
        }
      >
        {detail.error ? (
          <p className="text-sm text-red-600">{detail.error}</p>
        ) : !d ? (
          <p className="py-6 text-center text-sm text-slate-400">Loading…</p>
        ) : (
          <div className="space-y-5">
            <div className="flex gap-1 border-b border-slate-100">
              {(['details', 'subscription', 'modules'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={cn('-mb-px border-b-2 px-3 py-2 text-sm font-medium capitalize', tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800')}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab === 'subscription' && (
              <SubscriptionEditor
                businessId={d.id}
                value={{ planId: d.planId, subscriptionStatus: d.subscriptionStatus, billingCycle: d.billingCycle, trialEndsAt: d.trialEndsAt, renewsAt: d.renewsAt }}
                canEdit={can('billing')}
                onSaved={list.reload}
              />
            )}
            {tab === 'modules' && <ModuleEditor businessId={d.id} canEdit={can('catalog')} />}
            {tab === 'details' && (<>
            <Facts
              items={[
                ['Status', <StatusChip key="s" status={d.status} />],
                ['Industry', d.industry ?? '—'],
                ['Workspace', `${d.account.name} (${d.account.status.toLowerCase()})`],
                ['Workspace URL', d.account.workspaceUrl ? <CopyUrl key="u" url={d.account.workspaceUrl} /> : '—'],
                ['Owner', `${d.account.owner.firstName} ${d.account.owner.lastName}`],
                ['Owner contact', `${displayEmail(d.account.owner.email)}${d.account.owner.phone ? ` · ${d.account.owner.phone}` : ''}`],
                ['Legal name', d.legalName ?? '—'],
                ['Region', `${d.country} · ${d.currency} · ${d.timezone}`],
                ['Registered', formatDateTime(d.createdAt)],
                [
                  'OS',
                  d.os
                    ? `${d.os.name} · v${d.os.pinnedVersion}${d.os.pinnedVersion < d.os.publishedVersion ? ` (v${d.os.publishedVersion} available)` : ''}${d.os.isEnabled ? '' : ' · disabled'}`
                    : 'Built-in OS',
                ],
                ['Team · customers · leads', `${d._count.memberships} · ${d._count.customers} · ${d._count.leads}`],
              ]}
            />
            <section>
              <h4 className="mb-2 text-sm font-semibold text-slate-700">Branches ({d.branches.length})</h4>
              <ul className="divide-y divide-slate-50 rounded-lg border border-slate-100">
                {d.branches.map((br) => (
                  <li key={br.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="text-slate-800">
                      {br.name} <span className="text-xs text-slate-400">{br.code}{br.city ? ` · ${br.city}` : ''}{br.isPrimary ? ' · primary' : ''}</span>
                    </span>
                    <StatusChip status={br.status} />
                  </li>
                ))}
                {d.branches.length === 0 && <li className="px-3 py-2 text-sm text-slate-400">No branches.</li>}
              </ul>
            </section>
            <section>
              <h4 className="mb-1 text-sm font-semibold text-slate-700">Recent activity</h4>
              <ActivityFeed items={d.activity} />
            </section>
            </>)}
          </div>
        )}
      </Modal>

      <ConfirmAction
        open={!!pending}
        onClose={() => setPending(null)}
        title={pending ? COPY[pending.to].title : ''}
        danger={pending?.to !== 'ACTIVE'}
        withReason
        confirmLabel={pending ? COPY[pending.to].label : ''}
        message={
          pending && (
            <p>
              <span className="font-semibold text-slate-900">{pending.business.name}</span> {COPY[pending.to].text}
            </p>
          )
        }
        onConfirm={changeStatus}
      />
    </div>
  );
}
