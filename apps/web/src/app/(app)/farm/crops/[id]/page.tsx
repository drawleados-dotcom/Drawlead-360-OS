'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, Leaf, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import {
  ACTIVITY_LABEL,
  ACTIVITY_TINT,
  ActivityRow,
  ActivityType,
  Economics,
  InvoiceRef,
  LatLng,
  SEASON_LABEL,
  SEASON_STATUS_LABEL,
  STAGES,
  SeasonRow,
  SeasonStatus,
  acres,
  fmtDay,
  fmtDayYear,
  qty,
  relDay,
} from '@/lib/agri-types';
import { inrShort } from '@/lib/real-estate-types';
import { Button, Card, Select } from '@/components/ui';
import { ErrorNote, SectionTitle, StateCard, StatusBadge, Table, Td, humanize, useAction, useApiData } from '@/components/kit';
import { FarmMap } from '@/components/agri/farm-map';
import { HBars, SeverityBadge } from '@/components/agri/shared';
import { ActivityModal, CompleteActivityModal, HarvestModal, SaleModal, SeasonModal } from '@/components/agri/modals';
import { cn } from '@/lib/cn';

interface SeasonDetail extends Omit<SeasonRow, 'field' | keyof Economics | 'profit' | 'plannedActivities' | 'daysSinceSowing' | 'growthPct' | 'yieldPerAcre' | 'expectedPerAcre'> {
  field: { id: string; code: string; name: string; area: number; boundary: LatLng[] | null; latitude: number | null; longitude: number | null; farm: { id: string; name: string; latitude: number | null; longitude: number | null } };
  activities: (Omit<ActivityRow, 'field' | 'season' | 'assignee' | 'overdue'> & { assignee: string | null })[];
  harvests: { id: string; date: string; quantity: number; unit: string; grade: string | null; storage: string | null; recordedBy: string | null }[];
  sales: { id: string; number: string; date: string; quantity: number; unit: string; rate: number; amount: number; customer: { id: string; name: string }; invoice: InvoiceRef | null }[];
  economics: Economics & {
    profit: number; costPerAcre: number | null; yieldPerAcre: number | null; expectedPerAcre: number | null; expectedRevenue: number;
    soldQty: number; unsoldQty: number; budgetUsedPct: number | null; costByType: { type: ActivityType; amount: number }[];
  };
}

const NEXT: Partial<Record<SeasonStatus, { to: SeasonStatus; label: string }[]>> = {
  PLANNED: [{ to: 'GROWING', label: 'Sown / planted' }],
  GROWING: [{ to: 'HARVESTING', label: 'Start harvest' }, { to: 'FAILED', label: 'Crop failed' }],
  HARVESTING: [{ to: 'COMPLETED', label: 'Harvest complete' }],
  COMPLETED: [{ to: 'HARVESTING', label: 'Reopen' }],
  FAILED: [{ to: 'GROWING', label: 'Reopen' }],
};

export default function CropPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const { data: s, loading, error, forbidden, reload } = useApiData<SeasonDetail>(`/farm/crops/${id}`);
  const [modal, setModal] = useState<'edit' | 'job' | 'harvest' | 'sale' | null>(null);
  const [completing, setCompleting] = useState<ActivityRow | null>(null);
  const act = useAction();
  const canManage = hasPermission('agri.crop.manage');
  const showMoney = hasPermission('agri.sale.read') || hasPermission('agri.report.read');
  const done = () => { setModal(null); setCompleting(null); void reload(); };

  async function setStatus(status: SeasonStatus, stage?: string) {
    const res = await act.run(() => api(`/farm/crops/${id}/status`, { method: 'POST', body: { status, ...(stage !== undefined ? { stage } : {}) } }));
    if (res) void reload();
  }
  async function remove() {
    if (!confirm('Delete this crop plan and its planned jobs?')) return;
    const res = await act.run(() => api(`/farm/crops/${id}`, { method: 'DELETE' }));
    if (res) router.push('/farm/crops');
  }

  const e = s?.economics;
  const planned = s?.activities.filter((a) => a.status === 'PLANNED') ?? [];
  const history = s?.activities.filter((a) => a.status !== 'PLANNED').reverse() ?? [];

  return (
    <div className="space-y-5">
      <Link href="/farm/crops" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Crop plans</Link>
      <StateCard loading={loading && !s} error={error} forbidden={forbidden}>
        {s && e && (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-slate-900">{s.crop}{s.variety ? ` · ${s.variety}` : ''}</h1>
                  <StatusBadge status={s.status === 'GROWING' ? 'ACTIVE' : s.status === 'HARVESTING' ? 'IN_PROGRESS' : s.status === 'PLANNED' ? 'PENDING' : s.status} label={SEASON_STATUS_LABEL[s.status]} />
                  {s.isOrganic && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700"><Leaf className="h-3 w-3" /> Organic</span>}
                </div>
                <p className="mt-0.5 text-sm text-slate-500">
                  {s.code} · {SEASON_LABEL[s.season]} {s.year} · <Link href={`/farm/fields/${s.field.id}`} className="text-emerald-700 hover:underline">{s.field.farm.name} / {s.field.name}</Link> · {acres(s.area)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {canManage && (NEXT[s.status] ?? []).map((n) => (
                  <Button key={n.to} variant={n.to === 'FAILED' ? 'ghost' : 'secondary'} className={n.to === 'FAILED' ? 'text-red-600' : ''} onClick={() => setStatus(n.to)} disabled={act.busy}>{n.label}</Button>
                ))}
                {hasPermission('agri.harvest.manage') && s.status !== 'PLANNED' && <Button variant="secondary" onClick={() => setModal('harvest')}><Plus className="h-4 w-4" /> Harvest</Button>}
                {hasPermission('agri.sale.manage') && s.status !== 'PLANNED' && <Button variant="secondary" onClick={() => setModal('sale')}><Plus className="h-4 w-4" /> Sale</Button>}
                {hasPermission('agri.activity.manage') && <Button onClick={() => setModal('job')}><Plus className="h-4 w-4" /> Plan job</Button>}
                {canManage && <Button variant="ghost" onClick={() => setModal('edit')}><Pencil className="h-4 w-4" /></Button>}
                {canManage && <Button variant="ghost" className="text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /></Button>}
              </div>
            </div>
            <ErrorNote error={act.error} />

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="p-4">
                <div className="text-xs text-slate-500">Timeline</div>
                <div className="text-sm font-semibold text-slate-800">Sown {fmtDayYear(s.sowingDate)}</div>
                <div className="text-xs text-slate-500">{s.completedAt ? `Closed ${fmtDayYear(s.completedAt)}` : s.expectedHarvestDate ? `Harvest ${relDay(s.expectedHarvestDate).toLowerCase()} (${fmtDay(s.expectedHarvestDate)})` : 'Harvest date not set'}</div>
                {canManage && ['GROWING', 'HARVESTING'].includes(s.status) && (
                  <Select className="mt-2 h-8 text-xs" value={s.stage ?? ''} onChange={(ev) => setStatus(s.status, ev.target.value)}>
                    <option value="">Stage: —</option>
                    {[...new Set([...(s.stage ? [s.stage] : []), ...STAGES])].map((x) => <option key={x} value={x}>Stage: {x}</option>)}
                  </Select>
                )}
                {!canManage && s.stage && <div className="mt-1 text-xs font-medium text-emerald-700">{s.stage}</div>}
              </Card>
              <Card className="p-4">
                <div className="text-xs text-slate-500">Yield</div>
                <div className="text-sm font-semibold text-slate-800">{qty(e.harvested, s.yieldUnit)} harvested</div>
                <div className="text-xs text-slate-500">of {qty(s.expectedYield, s.yieldUnit)} expected{e.yieldPerAcre != null && e.harvested > 0 ? ` · ${qty(e.yieldPerAcre)}/ac` : e.expectedPerAcre != null ? ` · ${qty(e.expectedPerAcre)}/ac planned` : ''}</div>
                {s.expectedYield > 0 && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-orange-500" style={{ width: `${Math.min(100, (e.harvested / s.expectedYield) * 100)}%` }} /></div>
                )}
              </Card>
              <Card className="p-4">
                <div className="text-xs text-slate-500">Cost so far</div>
                <div className="text-sm font-semibold text-slate-800">{inrShort(e.cost)}{e.costPerAcre != null ? <span className="font-normal text-slate-500"> · {inrShort(e.costPerAcre)}/ac</span> : ''}</div>
                <div className="text-xs text-slate-500">Labour {inrShort(e.labour)} · inputs {inrShort(e.inputs)} · other {inrShort(e.other)}</div>
                {e.budgetUsedPct != null && <div className={cn('mt-1 text-xs', e.budgetUsedPct > 100 ? 'font-semibold text-red-600' : 'text-slate-500')}>{e.budgetUsedPct}% of {inrShort(s.budget)} budget</div>}
              </Card>
              {showMoney ? (
                <Card className="p-4">
                  <div className="text-xs text-slate-500">Sales · profit</div>
                  <div className="text-sm font-semibold text-slate-800">{inrShort(e.revenue)} <span className={cn('font-semibold', e.profit >= 0 ? 'text-emerald-700' : 'text-red-600')}>· {e.profit >= 0 ? '+' : ''}{inrShort(e.profit)}</span></div>
                  <div className="text-xs text-slate-500">Sold {qty(e.soldQty, s.yieldUnit)} · {qty(e.unsoldQty, s.yieldUnit)} unsold</div>
                  {e.expectedRevenue > 0 && <div className="text-xs text-slate-400">Planned revenue {inrShort(e.expectedRevenue)}</div>}
                </Card>
              ) : (
                <Card className="p-4"><div className="text-xs text-slate-500">Jobs</div><div className="text-sm font-semibold text-slate-800">{planned.length} planned · {history.length} done</div></Card>
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                <div>
                  <SectionTitle>Planned work</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {planned.length === 0 && <p className="p-5 text-center text-sm text-slate-400">Nothing planned for this crop.</p>}
                    {planned.map((a) => {
                      const overdue = new Date(a.scheduledDate) < new Date(new Date().toDateString());
                      return (
                        <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                          <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-semibold', ACTIVITY_TINT[a.type])}>{ACTIVITY_LABEL[a.type]}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-slate-800">{a.title}</div>
                            <div className="text-xs text-slate-500">{a.assignee ?? 'Unassigned'}{a.inputs.length ? ` · ${a.inputs.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(', ')}` : ''}</div>
                          </div>
                          <span className={cn('text-xs', overdue ? 'font-semibold text-red-600' : 'text-slate-500')}>{relDay(a.scheduledDate)}</span>
                          {hasPermission('agri.activity.complete') && (
                            <Button size="sm" variant="secondary" onClick={() => setCompleting({ ...a, assignee: null, overdue, field: { id: s.field.id, code: s.field.code, name: s.field.name, area: s.field.area, farm: s.field.farm }, season: { id: s.id, code: s.code, crop: s.crop, stage: s.stage } })}>
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Done
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </Card>
                </div>

                <div>
                  <SectionTitle>Work done</SectionTitle>
                  <StateCard empty={!history.length} emptyText="No work recorded yet.">
                    <Table head={['Date', 'Job', 'Done by', 'Inputs', 'Cost', 'Observation']}>
                      {history.map((a) => (
                        <tr key={a.id} className={a.status === 'SKIPPED' ? 'opacity-50' : ''}>
                          <Td className="whitespace-nowrap">{fmtDay(a.completedAt ?? a.scheduledDate)}</Td>
                          <Td><span className={cn('mr-2 rounded px-1.5 py-0.5 text-[10px] font-semibold', ACTIVITY_TINT[a.type])}>{ACTIVITY_LABEL[a.type]}</span><span className="text-slate-800">{a.title}</span>{a.status === 'SKIPPED' && <span className="ml-1 text-xs text-slate-400">(skipped)</span>}</Td>
                          <Td>{a.doneBy ?? '—'}{a.workers ? <div className="text-xs text-slate-400">{a.workers} workers</div> : null}</Td>
                          <Td className="max-w-[220px] text-xs">{a.inputs.length ? a.inputs.map((i) => `${i.name} ${i.quantity} ${i.unit}`).join(', ') : '—'}</Td>
                          <Td className="tabular-nums">{a.cost ? inrShort(a.cost) : '—'}</Td>
                          <Td className="max-w-[240px] text-xs">{a.observation ? <span className="inline-flex items-center gap-1.5"><SeverityBadge severity={a.severity} /> {a.observation}</span> : '—'}</Td>
                        </tr>
                      ))}
                    </Table>
                  </StateCard>
                </div>
              </div>

              <div className="space-y-6">
                {(s.field.boundary || s.field.latitude != null) && (
                  <FarmMap height={220} fields={[{ id: s.field.id, name: s.field.name, status: s.status === 'HARVESTING' ? 'HARVESTING' : s.status === 'PLANNED' ? 'PREPARING' : s.status === 'GROWING' ? 'PLANTED' : 'FALLOW', boundary: s.field.boundary, latitude: s.field.latitude, longitude: s.field.longitude, crop: s.crop, highlight: true }]} />
                )}
                {e.costByType.length > 0 && (
                  <div>
                    <SectionTitle>Cost by job</SectionTitle>
                    <Card className="p-4"><HBars data={e.costByType.map((c) => [ACTIVITY_LABEL[c.type], c.amount])} format={inrShort} color="bg-amber-400" /></Card>
                  </div>
                )}
                <div>
                  <SectionTitle>Harvests</SectionTitle>
                  <Card className="divide-y divide-slate-100">
                    {s.harvests.length === 0 && <p className="p-5 text-center text-sm text-slate-400">No harvest recorded.</p>}
                    {s.harvests.map((h) => (
                      <div key={h.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                        <span className="text-slate-600">{fmtDay(h.date)}{h.grade ? ` · ${h.grade}` : ''}{h.storage ? <span className="text-xs text-slate-400"> · {h.storage}</span> : ''}</span>
                        <span className="font-semibold text-slate-800">{qty(h.quantity, h.unit)}</span>
                      </div>
                    ))}
                  </Card>
                </div>
                {showMoney && (
                  <div>
                    <SectionTitle>Sales</SectionTitle>
                    <Card className="divide-y divide-slate-100">
                      {s.sales.length === 0 && <p className="p-5 text-center text-sm text-slate-400">Nothing sold yet.</p>}
                      {s.sales.map((x) => (
                        <div key={x.id} className="px-4 py-2.5 text-sm">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-slate-700">{x.customer.name}</span>
                            <span className="font-semibold text-slate-800">{inrShort(x.amount)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                            <span>{fmtDay(x.date)} · {qty(x.quantity, x.unit)} @ ₹{x.rate.toLocaleString('en-IN')}</span>
                            {x.invoice && <StatusBadge status={x.invoice.status} label={`${x.invoice.number} · ${humanize(x.invoice.status)}`} />}
                          </div>
                        </div>
                      ))}
                    </Card>
                  </div>
                )}
                {s.notes && <Card className="p-4 text-sm text-slate-600"><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Notes</div>{s.notes}</Card>}
              </div>
            </div>
          </>
        )}
      </StateCard>

      {modal === 'edit' && s && <SeasonModal season={{ ...s, fieldId: s.field.id } as unknown as SeasonRow} onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'job' && s && <ActivityModal activity={null} defaults={{ fieldId: s.field.id, seasonId: s.id }} onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'harvest' && <HarvestModal seasonId={id} onClose={() => setModal(null)} onSaved={done} />}
      {modal === 'sale' && s && <SaleModal seasonId={id} crop={s.crop} unit={s.yieldUnit} onClose={() => setModal(null)} onSaved={done} />}
      {completing && <CompleteActivityModal activity={completing} onClose={() => setCompleting(null)} onSaved={done} />}
    </div>
  );
}
