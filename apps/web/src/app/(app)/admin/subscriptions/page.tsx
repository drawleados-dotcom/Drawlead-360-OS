'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { AdminBoard, AdminBusiness, AdminPlan } from '@/lib/types';
import { Button, Card, Input, Label, Modal, Textarea } from '@/components/ui';
import { AdminTable, FilterSelect, ListState, Pager, SearchBox, StatusChip, cellClass, formatDay, rowClass, useIndustryOptions, usePagedList } from '../admin-kit';
import { DEPARTMENTS, SUBSCRIPTION_OPTIONS, SubscriptionEditor, Toggle, formatMoney, usePlatformMe } from '../portal-kit';

type PlanForm = {
  id?: string;
  key: string;
  name: string;
  description: string;
  priceMonthly: string;
  priceYearly: string;
  currency: string;
  trialDays: string;
  maxUsers: string;
  maxBranches: string;
  departments: string[];
  isActive: boolean;
  sortOrder: string;
};

const blank: PlanForm = {
  key: '', name: '', description: '', priceMonthly: '0', priceYearly: '0', currency: 'INR', trialDays: '14',
  maxUsers: '', maxBranches: '', departments: DEPARTMENTS.map((d) => d.key), isActive: true, sortOrder: '0',
};

function KPI({ label, value, detail }: { label: string; value: string | number; detail?: string }) {
  return (
    <Card className="p-5">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="mt-1 text-2xl font-bold text-slate-900">{value}</div>
      {detail && <div className="mt-1 text-xs text-slate-500">{detail}</div>}
    </Card>
  );
}

/** Subscriptions (platform Super Admin): plans and every business's subscription. */
export default function AdminSubscriptionsPage() {
  const { can } = usePlatformMe();
  const [plans, setPlans] = useState<AdminPlan[] | null>(null);
  const [board, setBoard] = useState<AdminBoard | null>(null);
  const [form, setForm] = useState<PlanForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [plan, setPlan] = useState('');
  const [subscription, setSubscription] = useState('');
  const [industry, setIndustry] = useState('');
  const industries = useIndustryOptions();
  const list = usePagedList<AdminBusiness>('/admin/businesses', { plan, subscription, industry });
  const [editing, setEditing] = useState<AdminBusiness | null>(null);

  const load = useCallback(() => {
    apiGlobal<AdminPlan[]>('/admin/plans').then(setPlans).catch(() => setPlans([]));
    apiGlobal<AdminBoard>('/admin/board').then(setBoard).catch(() => setBoard(null));
  }, []);
  useEffect(load, [load]);

  function openPlan(p?: AdminPlan) {
    setFormError(null);
    setForm(
      p
        ? {
            id: p.id, key: p.key, name: p.name, description: p.description ?? '', priceMonthly: String(p.priceMonthly),
            priceYearly: String(p.priceYearly), currency: p.currency, trialDays: String(p.trialDays),
            maxUsers: p.maxUsers == null ? '' : String(p.maxUsers), maxBranches: p.maxBranches == null ? '' : String(p.maxBranches),
            departments: p.departments.length ? p.departments : DEPARTMENTS.map((d) => d.key), isActive: p.isActive, sortOrder: String(p.sortOrder),
          }
        : { ...blank, sortOrder: String(plans?.length ?? 0) },
    );
  }

  async function savePlan() {
    if (!form) return;
    setSaving(true);
    setFormError(null);
    const body = {
      key: form.key.trim(),
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      priceMonthly: Number(form.priceMonthly || 0),
      priceYearly: Number(form.priceYearly || 0),
      currency: form.currency.trim().toUpperCase() || 'INR',
      trialDays: Number(form.trialDays || 0),
      maxUsers: form.maxUsers ? Number(form.maxUsers) : null,
      maxBranches: form.maxBranches ? Number(form.maxBranches) : null,
      departments: form.departments,
      isActive: form.isActive,
      sortOrder: Number(form.sortOrder || 0),
    };
    try {
      await apiGlobal(form.id ? `/admin/plans/${form.id}` : '/admin/plans', { method: form.id ? 'PUT' : 'POST', body });
      setForm(null);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not save the plan');
    } finally {
      setSaving(false);
    }
  }

  async function deletePlan() {
    if (!form?.id) return;
    setSaving(true);
    try {
      await apiGlobal(`/admin/plans/${form.id}`, { method: 'DELETE' });
      setForm(null);
      load();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not delete the plan');
    } finally {
      setSaving(false);
    }
  }

  const mrr = board ? Object.entries(board.totals.mrr) : [];
  const rows = list.data?.rows ?? [];
  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  return (
    <div className="space-y-6">
      {board && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KPI label="Monthly recurring revenue" value={mrr.length ? mrr.map(([c, v]) => formatMoney(v, c)).join(' + ') : formatMoney(0)} detail="Active and past-due subscriptions" />
          <KPI label="Paying businesses" value={board.totals.paying} detail={`of ${board.totals.businesses} businesses`} />
          <KPI label="On trial" value={board.totals.trial} detail={`${board.trialsEnding.length} ending within 7 days`} />
          <KPI label="Past due" value={board.totals.pastDue} detail={`${board.renewals.length} renewals in the next 14 days`} />
        </div>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Plans</h2>
          {can('billing') && (
            <Button size="sm" onClick={() => openPlan()}>
              <Plus className="mr-1 h-4 w-4" /> New plan
            </Button>
          )}
        </div>
        {!plans ? (
          <Card className="p-6 text-center text-sm text-slate-400">Loading…</Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {plans.map((p) => (
              <Card key={p.id} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-400">{p.key}{p.isActive ? '' : ' · switched off'}</div>
                  </div>
                  {can('billing') && (
                    <button type="button" onClick={() => openPlan(p)} className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={`Edit ${p.name}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="mt-2 text-xl font-bold text-slate-900">
                  {formatMoney(p.priceMonthly, p.currency)}<span className="text-xs font-normal text-slate-500">/month</span>
                </div>
                <div className="text-xs text-slate-500">{formatMoney(p.priceYearly, p.currency)}/year · {p.trialDays}-day trial</div>
                <div className="mt-2 text-xs text-slate-600">
                  {p.maxUsers ?? 'Unlimited'} users · {p.maxBranches ?? 'Unlimited'} branches
                </div>
                <div className="mt-1 text-xs text-slate-500">
                  {(p.departments.length ? p.departments : DEPARTMENTS.map((d) => d.key)).map((k) => DEPARTMENTS.find((d) => d.key === k)?.name ?? k).join(', ')}
                </div>
                <div className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">{p._count.businesses}</span> business{p._count.businesses === 1 ? '' : 'es'}
                </div>
              </Card>
            ))}
            {plans.length === 0 && <Card className="p-6 text-sm text-slate-400">No plans yet.</Card>}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">Subscribed businesses</h2>
        <div className="flex flex-wrap items-center gap-3">
          <SearchBox value={list.q} onChange={list.setQ} placeholder="Search business or owner email…" />
          <FilterSelect label="Plan" value={plan} onChange={setPlan} options={[{ value: '', label: 'All plans' }, { value: 'none', label: 'No plan' }, ...(plans ?? []).map((p) => ({ value: p.key, label: p.name }))]} />
          <FilterSelect label="Subscription" value={subscription} onChange={setSubscription} options={[{ value: '', label: 'All subscriptions' }, ...SUBSCRIPTION_OPTIONS]} />
          <FilterSelect label="Industry" value={industry} onChange={setIndustry} options={industries} />
        </div>
        <Card>
          <ListState loading={list.loading && !list.data} error={list.error} empty={rows.length === 0} emptyText="No businesses match these filters." onRetry={list.reload}>
            <AdminTable minWidth={760} head={['Business', 'Industry', 'Plan', 'Status', 'Trial ends', 'Renews', '']}>
              {rows.map((b) => (
                <tr key={b.id} className={rowClass}>
                  <td className={cellClass}>
                    <div className="font-medium text-slate-800">{b.name}</div>
                    <div className="text-xs text-slate-400">{b.account.name}</div>
                  </td>
                  <td className={`${cellClass} text-slate-600`}>{b.industry ?? '—'}</td>
                  <td className={cellClass}>
                    {b.plan ? (
                      <>
                        <div className="text-slate-700">{b.plan.name}</div>
                        <div className="text-xs text-slate-400">
                          {b.billingCycle === 'YEARLY' ? `${formatMoney(b.plan.priceYearly, b.plan.currency)}/year` : `${formatMoney(b.plan.priceMonthly, b.plan.currency)}/month`}
                        </div>
                      </>
                    ) : (
                      <span className="text-slate-400">No plan</span>
                    )}
                  </td>
                  <td className={cellClass}><StatusChip status={b.subscriptionStatus} /></td>
                  <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{b.trialEndsAt ? formatDay(b.trialEndsAt) : '—'}</td>
                  <td className={`${cellClass} whitespace-nowrap text-slate-500`}>{b.renewsAt ? formatDay(b.renewsAt) : '—'}</td>
                  <td className={`${cellClass} text-right`}>
                    <Button size="sm" variant="secondary" onClick={() => setEditing(b)}>{can('billing') ? 'Manage' : 'View'}</Button>
                  </td>
                </tr>
              ))}
            </AdminTable>
            {list.data && <Pager page={list.page} pageSize={list.data.pageSize} total={list.data.total} onPage={list.setPage} />}
          </ListState>
        </Card>
      </section>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing ? `Subscription · ${editing.name}` : ''}>
        {editing && (
          <SubscriptionEditor
            businessId={editing.id}
            value={{ planId: editing.plan?.id ?? null, subscriptionStatus: editing.subscriptionStatus, billingCycle: editing.billingCycle, trialEndsAt: editing.trialEndsAt, renewsAt: editing.renewsAt }}
            canEdit={can('billing')}
            onSaved={() => {
              list.reload();
              load();
            }}
          />
        )}
      </Modal>

      <Modal
        open={!!form}
        onClose={() => !saving && setForm(null)}
        title={form?.id ? 'Edit plan' : 'New plan'}
        footer={
          <>
            {form?.id && (
              <Button variant="ghost" className="mr-auto text-red-600" onClick={() => void deletePlan()} disabled={saving}>Delete</Button>
            )}
            <Button variant="secondary" onClick={() => setForm(null)} disabled={saving}>Cancel</Button>
            <Button onClick={() => void savePlan()} disabled={saving || !form?.name.trim() || !form?.key.trim()}>{saving ? 'Saving…' : 'Save plan'}</Button>
          </>
        }
      >
        {form && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><Label>Name</Label><Input value={form.name} onChange={(e) => set('name', e.target.value)} /></div>
              <div><Label>Key (lowercase-with-dashes)</Label><Input value={form.key} onChange={(e) => set('key', e.target.value.toLowerCase())} /></div>
              <div><Label>Price per month</Label><Input type="number" min={0} value={form.priceMonthly} onChange={(e) => set('priceMonthly', e.target.value)} /></div>
              <div><Label>Price per year</Label><Input type="number" min={0} value={form.priceYearly} onChange={(e) => set('priceYearly', e.target.value)} /></div>
              <div><Label>Currency</Label><Input value={form.currency} maxLength={3} onChange={(e) => set('currency', e.target.value.toUpperCase())} /></div>
              <div><Label>Trial days</Label><Input type="number" min={0} value={form.trialDays} onChange={(e) => set('trialDays', e.target.value)} /></div>
              <div><Label>Max users (empty = unlimited)</Label><Input type="number" min={1} value={form.maxUsers} onChange={(e) => set('maxUsers', e.target.value)} /></div>
              <div><Label>Max branches (empty = unlimited)</Label><Input type="number" min={1} value={form.maxBranches} onChange={(e) => set('maxBranches', e.target.value)} /></div>
            </div>
            <div><Label>Description</Label><Textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} /></div>
            <div>
              <Label>Departments included</Label>
              <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {DEPARTMENTS.map((d) => (
                  <label key={d.key} className="flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.departments.includes(d.key)}
                      onChange={(e) => set('departments', e.target.checked ? [...form.departments, d.key] : form.departments.filter((k) => k !== d.key))}
                    />
                    {d.name}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-3 text-sm text-slate-700">
              <Toggle on={form.isActive} onChange={(v) => set('isActive', v)} label="Plan available" /> Available for new subscriptions
            </div>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
