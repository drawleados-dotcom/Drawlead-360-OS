'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { TechPackage } from '@/lib/tech-types';
import { Button, Card, Input, Modal, Textarea } from '@/components/ui';
import { ErrorNote, Field, StateCard, useAction, useApiData, useMoney } from '@/components/kit';
import { PageTitle } from '@/components/tech/shared';
import { useCan } from '@/components/tech/work';

/** Creative Studio OS: the studio's service packages (price list for quotes). */
export default function TechPackagesPage() {
  const can = useCan();
  const money = useMoney();
  const manage = can('tech.settings.manage');
  const [all, setAll] = useState(false);
  const { data, loading, error, forbidden, reload } = useApiData<TechPackage[]>(`/tech/packages${all ? '?all=1' : ''}`);
  const [edit, setEdit] = useState<TechPackage | 'new' | null>(null);
  return (
    <div className="space-y-4">
      <PageTitle title="Packages" sub="Your services and prices: pick them when you write a quote">
        {manage && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={all} onChange={(e) => setAll(e.target.checked)} /> Show switched-off</label>}
        {manage && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4" /> Add package</Button>}
      </PageTitle>
      {!data ? <StateCard loading={loading} error={error} forbidden={forbidden} /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((p) => (
            <Card key={p.id} className={`p-4 ${manage ? 'cursor-pointer transition-shadow hover:shadow-md' : ''} ${p.isActive ? '' : 'opacity-50'}`} onClick={() => manage && setEdit(p)}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="font-semibold text-slate-900">{p.name}</div><div className="text-xs text-slate-400">{p.category}</div></div>
                <div className="text-right"><div className="font-bold tabular-nums text-slate-900">{money(p.price)}</div><div className="text-[11px] text-slate-400">per {p.unit}</div></div>
              </div>
              {p.deliverables.length > 0 && <ul className="mt-3 space-y-0.5 text-sm text-slate-600">{p.deliverables.map((d) => <li key={d}>• {d}</li>)}</ul>}
              <div className="mt-3 text-xs text-slate-500">{p.revisions ? `${p.revisions} revision round${p.revisions === 1 ? '' : 's'}` : 'No revisions'} · {p.turnaroundDays} day{p.turnaroundDays === 1 ? '' : 's'}</div>
            </Card>
          ))}
        </div>
      )}
      {edit && <PackageModal pkg={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}
    </div>
  );
}

function PackageModal({ pkg, onClose, onSaved }: { pkg: TechPackage | null; onClose: () => void; onSaved: () => void }) {
  const act = useAction();
  const [f, setF] = useState({
    name: pkg?.name ?? '', category: pkg?.category ?? '', price: pkg ? String(pkg.price) : '', unit: pkg?.unit ?? 'package', revisions: String(pkg?.revisions ?? 2),
    turnaroundDays: String(pkg?.turnaroundDays ?? 7), deliverables: pkg?.deliverables.join('\n') ?? '', description: pkg?.description ?? '', isActive: pkg?.isActive ?? true,
  });
  async function save() {
    const body = {
      name: f.name.trim(), category: f.category.trim() || null, price: Math.round(Number(f.price)), unit: f.unit.trim() || 'package', revisions: Math.round(Number(f.revisions) || 0),
      turnaroundDays: Math.round(Number(f.turnaroundDays) || 0), deliverables: f.deliverables.split('\n').map((x) => x.trim()).filter(Boolean), description: f.description.trim() || null,
      ...(pkg ? { isActive: f.isActive } : {}),
    };
    const r = await act.run(() => api(pkg ? `/tech/packages/${pkg.id}` : '/tech/packages', { method: pkg ? 'PATCH' : 'POST', body }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title={pkg ? `Edit ${pkg.name}` : 'Add package'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!f.name.trim() || f.price === '' || act.busy} onClick={() => void save()}>Save</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} /></Field>
        <Field label="Price *"><Input type="number" min={0} value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></Field>
        <Field label="Per"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="package, hour, photo, page…" /></Field>
        <Field label="Revision rounds included"><Input type="number" min={0} value={f.revisions} onChange={(e) => setF({ ...f, revisions: e.target.value })} /></Field>
        <Field label="Turnaround (days)"><Input type="number" min={0} value={f.turnaroundDays} onChange={(e) => setF({ ...f, turnaroundDays: e.target.value })} /></Field>
        <Field label="Deliverables" hint="One per line" className="sm:col-span-2"><Textarea rows={4} value={f.deliverables} onChange={(e) => setF({ ...f, deliverables: e.target.value })} /></Field>
        <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {pkg && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" className="h-4 w-4 rounded border-slate-300" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} /> Offered</label>}
      </div>
      <div className="mt-3"><ErrorNote error={act.error} /></div>
    </Modal>
  );
}
