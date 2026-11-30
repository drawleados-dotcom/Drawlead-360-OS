'use client';

import { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, dateInput, localDay, useAction } from '@/components/kit';
import {
  ACTIVITY_LABEL,
  ACTIVITY_TYPES,
  ActivityRow,
  ActivityType,
  FarmRow,
  FieldRow,
  InputLine,
  SEASON_LABEL,
  STAGES,
  SeasonRow,
  SeasonType,
  Severity,
} from '@/lib/agri-types';
import { useAgriSettings, useBuyers, useFarmOptions, usePeople, useStockItems } from './shared';

const s = (v: string | number | null | undefined) => (v == null ? '' : String(v));
const orNull = (v: string) => (v.trim() ? v.trim() : null);
const num = (v: string) => (v.trim() === '' ? undefined : Number(v));

function Footer({ busy, onClose, form, label = 'Save' }: { busy: boolean; onClose: () => void; form: string; label?: string }) {
  return (
    <>
      <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" form={form} disabled={busy}>{busy ? 'Saving…' : label}</Button>
    </>
  );
}

function DatalistInput({ id, options, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { id: string; options: string[] }) {
  return (
    <>
      <Input list={id} {...props} />
      <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}

// ── Farm ──────────────────────────────────────────────────────────────────────
export function FarmModal({ farm, onClose, onSaved }: { farm: FarmRow | null; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useAgriSettings();
  const people = usePeople();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    name: s(farm?.name), village: s(farm?.village), district: s(farm?.district), state: s(farm?.state),
    latitude: s(farm?.latitude), longitude: s(farm?.longitude), area: s(farm?.area), soilType: s(farm?.soilType), waterSource: s(farm?.waterSource),
    ownership: farm?.ownership ?? 'OWNED', leaseRent: s(farm?.leaseRent || ''), leaseEnd: dateInput(farm?.leaseEnd), managerUserId: s(farm?.managerUserId), notes: s(farm?.notes),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const [locating, setLocating] = useState(false);
  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setF((x) => ({ ...x, latitude: p.coords.latitude.toFixed(6), longitude: p.coords.longitude.toFixed(6) }));
        setLocating(false);
      },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name.trim(), village: orNull(f.village), district: orNull(f.district), state: orNull(f.state),
      latitude: f.latitude ? Number(f.latitude) : null, longitude: f.longitude ? Number(f.longitude) : null, area: num(f.area) ?? 0,
      soilType: orNull(f.soilType), waterSource: orNull(f.waterSource), ownership: f.ownership,
      leaseRent: f.ownership === 'LEASED' ? num(f.leaseRent) ?? 0 : 0, leaseEnd: f.ownership === 'LEASED' && f.leaseEnd ? f.leaseEnd : null,
      managerUserId: orNull(f.managerUserId), notes: orNull(f.notes),
    };
    const res = await run(() => (farm ? api<{ id: string }>(`/farm/farms/${farm.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/farm/farms', { method: 'POST', body })));
    if (res) onSaved(res.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={farm ? 'Edit farm' : 'Add farm'} footer={<Footer busy={busy} onClose={onClose} form="farm-form" />}>
      <form id="farm-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Farm name" className="sm:col-span-2"><Input required value={f.name} onChange={set('name')} placeholder="e.g. Main Farm" /></Field>
        <Field label="Village"><Input value={f.village} onChange={set('village')} /></Field>
        <Field label="District"><Input value={f.district} onChange={set('district')} /></Field>
        <Field label="State"><Input value={f.state} onChange={set('state')} /></Field>
        <Field label="Total land (acres)"><Input type="number" step="0.01" min="0" value={f.area} onChange={set('area')} /></Field>
        <Field label="Latitude" hint="Used for the map and weather"><Input type="number" step="0.000001" value={f.latitude} onChange={set('latitude')} placeholder="10.6612" /></Field>
        <Field label="Longitude">
          <div className="flex gap-2">
            <Input type="number" step="0.000001" value={f.longitude} onChange={set('longitude')} placeholder="77.0046" />
            <Button type="button" variant="secondary" onClick={locate} disabled={locating} title="Use this device's location">{locating ? '…' : 'Here'}</Button>
          </div>
        </Field>
        <Field label="Soil type"><DatalistInput id="farm-soil" options={settings?.soilTypes ?? []} value={f.soilType} onChange={set('soilType')} /></Field>
        <Field label="Water source"><Input value={f.waterSource} onChange={set('waterSource')} placeholder="Borewell, canal, river…" /></Field>
        <Field label="Ownership">
          <Select value={f.ownership} onChange={set('ownership')}><option value="OWNED">Owned</option><option value="LEASED">Leased</option></Select>
        </Field>
        <Field label="Farm manager">
          <Select value={f.managerUserId} onChange={set('managerUserId')}>
            <option value="">—</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
          </Select>
        </Field>
        {f.ownership === 'LEASED' && (
          <>
            <Field label="Lease rent per year (₹)"><Input type="number" min="0" value={f.leaseRent} onChange={set('leaseRent')} /></Field>
            <Field label="Lease ends"><Input type="date" value={f.leaseEnd} onChange={set('leaseEnd')} /></Field>
          </>
        )}
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Field ─────────────────────────────────────────────────────────────────────
export function FieldModal({ field, farmId, onClose, onSaved }: { field: FieldRow | null; farmId?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useAgriSettings();
  const farms = useFarmOptions();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    farmId: field?.farmId ?? farmId ?? '', name: s(field?.name), area: s(field?.area), soilType: s(field?.soilType), irrigation: s(field?.irrigation), notes: s(field?.notes),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { farmId: f.farmId, name: f.name.trim(), area: num(f.area) ?? 0, soilType: orNull(f.soilType), irrigation: orNull(f.irrigation), notes: orNull(f.notes) };
    const res = await run(() => (field ? api<{ id: string }>(`/farm/fields/${field.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/farm/fields', { method: 'POST', body })));
    if (res) onSaved(res.id);
  }
  async function remove() {
    if (!field || !confirm(`Delete ${field.name}? Its crop plans and activities are deleted too.`)) return;
    const res = await run(() => api(`/farm/fields/${field.id}`, { method: 'DELETE' }));
    if (res) onSaved('');
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={field ? 'Edit field' : 'Add field'}
      footer={
        <>
          {field && <Button type="button" variant="ghost" className="mr-auto text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>}
          <Footer busy={busy} onClose={onClose} form="field-form" />
        </>
      }
    >
      <form id="field-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Farm" className="sm:col-span-2">
          <Select required value={f.farmId} onChange={set('farmId')}>
            <option value="">Choose a farm</option>
            {farms.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </Select>
        </Field>
        <Field label="Field name"><Input required value={f.name} onChange={set('name')} placeholder="e.g. North Block" /></Field>
        <Field label="Area (acres)" hint="Drawing the boundary on the map sets this for you"><Input type="number" step="0.01" min="0" value={f.area} onChange={set('area')} /></Field>
        <Field label="Soil type"><DatalistInput id="field-soil" options={settings?.soilTypes ?? []} value={f.soilType} onChange={set('soilType')} /></Field>
        <Field label="Irrigation"><DatalistInput id="field-irr" options={settings?.irrigationTypes ?? []} value={f.irrigation} onChange={set('irrigation')} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Crop plan ─────────────────────────────────────────────────────────────────
export function SeasonModal({ season, fieldId, onClose, onSaved }: { season: SeasonRow | null; fieldId?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const settings = useAgriSettings();
  const farms = useFarmOptions();
  const { busy, error, run } = useAction();
  const fields = useMemo(() => farms.flatMap((farm) => farm.fields.map((x) => ({ ...x, farm: farm.name }))), [farms]);
  const [f, setF] = useState({
    fieldId: season?.fieldId ?? fieldId ?? '', crop: s(season?.crop), variety: s(season?.variety), season: (season?.season ?? 'KHARIF') as SeasonType,
    area: s(season?.area), sowingDate: dateInput(season?.sowingDate), expectedHarvestDate: dateInput(season?.expectedHarvestDate),
    expectedYield: s(season?.expectedYield || ''), yieldUnit: season?.yieldUnit ?? 'quintal', expectedPrice: s(season?.expectedPrice || ''), budget: s(season?.budget || ''),
    stage: s(season?.stage), isOrganic: season?.isOrganic ?? false, notes: s(season?.notes),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const fieldArea = fields.find((x) => x.id === f.fieldId)?.area;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      fieldId: f.fieldId, crop: f.crop.trim(), variety: orNull(f.variety), season: f.season, area: num(f.area) ?? fieldArea,
      sowingDate: f.sowingDate || null, expectedHarvestDate: f.expectedHarvestDate || null, expectedYield: num(f.expectedYield) ?? 0, yieldUnit: f.yieldUnit,
      expectedPrice: num(f.expectedPrice) ?? 0, budget: num(f.budget) ?? 0, stage: orNull(f.stage), isOrganic: f.isOrganic, notes: orNull(f.notes),
      ...(season ? {} : { year: Number((f.sowingDate || localDay()).slice(0, 4)) }),
    };
    const res = await run(() => (season ? api<{ id: string }>(`/farm/crops/${season.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/farm/crops', { method: 'POST', body })));
    if (res) onSaved(res.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={season ? `Edit ${season.code}` : 'Plan a crop'} footer={<Footer busy={busy} onClose={onClose} form="season-form" />}>
      <form id="season-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Field" className="sm:col-span-2">
          <Select required value={f.fieldId} onChange={set('fieldId')}>
            <option value="">Choose a field</option>
            {fields.map((x) => <option key={x.id} value={x.id}>{x.farm} · {x.name} ({x.area} ac)</option>)}
          </Select>
        </Field>
        <Field label="Crop"><DatalistInput id="season-crop" required options={settings?.crops ?? []} value={f.crop} onChange={set('crop')} /></Field>
        <Field label="Variety"><Input value={f.variety} onChange={set('variety')} placeholder="e.g. CO-51" /></Field>
        <Field label="Season">
          <Select value={f.season} onChange={set('season')}>{(Object.keys(SEASON_LABEL) as SeasonType[]).map((k) => <option key={k} value={k}>{SEASON_LABEL[k]}</option>)}</Select>
        </Field>
        <Field label="Area (acres)"><Input type="number" step="0.01" min="0" value={f.area} onChange={set('area')} placeholder={fieldArea != null ? String(fieldArea) : ''} /></Field>
        <Field label="Sowing / planting date" hint="A past date starts the crop as growing"><Input type="date" value={f.sowingDate} onChange={set('sowingDate')} /></Field>
        <Field label="Expected harvest"><Input type="date" value={f.expectedHarvestDate} onChange={set('expectedHarvestDate')} /></Field>
        <Field label="Expected yield (total)"><Input type="number" step="0.01" min="0" value={f.expectedYield} onChange={set('expectedYield')} /></Field>
        <Field label="Yield unit">
          <Select value={f.yieldUnit} onChange={set('yieldUnit')}>{(settings?.yieldUnits ?? ['quintal']).map((u) => <option key={u} value={u}>{u}</option>)}</Select>
        </Field>
        <Field label={`Expected price (₹ per ${f.yieldUnit})`}><Input type="number" min="0" value={f.expectedPrice} onChange={set('expectedPrice')} /></Field>
        <Field label="Cost budget (₹)"><Input type="number" min="0" value={f.budget} onChange={set('budget')} /></Field>
        {season && <Field label="Stage"><DatalistInput id="season-stage" options={STAGES} value={f.stage} onChange={set('stage')} /></Field>}
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.isOrganic} onChange={(e) => setF({ ...f, isOrganic: e.target.checked })} className="h-4 w-4 rounded border-slate-300" /> Organic crop
        </label>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Inputs editor (seed, fertiliser, sprays from stock) ──────────────────────
function InputsEditor({ lines, onChange }: { lines: InputLine[]; onChange: (l: InputLine[]) => void }) {
  const items = useStockItems();
  const setLine = (i: number, patch: Partial<InputLine>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2">
      {lines.map((l, i) => {
        const item = items.find((x) => x.id === l.itemId);
        return (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_90px_90px_32px] items-center gap-2">
            {items.length ? (
              <Select
                value={l.itemId ?? `name:${l.name}`}
                onChange={(e) => {
                  const it = items.find((x) => x.id === e.target.value);
                  setLine(i, it ? { itemId: it.id, name: it.name, unit: it.unit, cost: Math.round(l.quantity * it.unitCost) } : { itemId: null });
                }}
              >
                {!l.itemId && <option value={`name:${l.name}`}>{l.name || 'Choose an item'}</option>}
                {items.map((it) => <option key={it.id} value={it.id}>{it.name} ({Math.round(it.quantity * 100) / 100} {it.unit} in stock){it.lowStock ? ' ⚠' : ''}</option>)}
              </Select>
            ) : (
              <Input value={l.name} onChange={(e) => setLine(i, { name: e.target.value })} placeholder="Input name" />
            )}
            <Input
              type="number"
              step="0.01"
              min="0"
              value={l.quantity || ''}
              onChange={(e) => {
                const q = Number(e.target.value) || 0;
                setLine(i, { quantity: q, cost: item ? Math.round(q * item.unitCost) : l.cost });
              }}
              placeholder={item?.unit ?? 'Qty'}
              title={item?.unit}
            />
            <Input type="number" min="0" value={l.cost || ''} onChange={(e) => setLine(i, { cost: Number(e.target.value) || 0 })} placeholder="₹ cost" />
            <button type="button" onClick={() => onChange(lines.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600" aria-label="Remove"><X className="h-4 w-4" /></button>
          </div>
        );
      })}
      <button
        type="button"
        onClick={() => onChange([...lines, { itemId: items[0]?.id ?? null, name: items[0]?.name ?? '', quantity: 0, unit: items[0]?.unit ?? 'unit', cost: 0 }])}
        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
      >
        <Plus className="h-3.5 w-3.5" /> Add input
      </button>
      {lines.some((l) => l.itemId) && <p className="text-[11px] text-slate-400">Items from stock are issued from inventory when the job is marked done.</p>}
    </div>
  );
}

// ── Field activity ────────────────────────────────────────────────────────────
export function ActivityModal({
  activity,
  defaults,
  onClose,
  onSaved,
}: {
  activity: ActivityRow | null;
  defaults?: { fieldId?: string; seasonId?: string; type?: ActivityType; date?: string };
  onClose: () => void;
  onSaved: () => void;
}) {
  const settings = useAgriSettings();
  const farms = useFarmOptions();
  const people = usePeople();
  const { busy, error, run } = useAction();
  const fields = useMemo(() => farms.flatMap((farm) => farm.fields.map((x) => ({ ...x, farm: farm.name }))), [farms]);
  const [f, setF] = useState({
    fieldId: activity?.fieldId ?? defaults?.fieldId ?? '', seasonId: activity?.seasonId ?? defaults?.seasonId ?? '', type: (activity?.type ?? defaults?.type ?? 'IRRIGATION') as ActivityType,
    title: s(activity?.title), scheduledDate: dateInput(activity?.scheduledDate) || defaults?.date || localDay(), assigneeUserId: s(activity?.assigneeUserId),
    workers: s(activity?.workers || ''), otherCost: s(activity?.otherCost || ''), notes: s(activity?.notes),
  });
  const [inputs, setInputs] = useState<InputLine[]>(activity?.inputs ?? []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const seasons = fields.find((x) => x.id === f.fieldId)?.seasons ?? [];
  const labour = (Number(f.workers) || 0) * (settings?.labourRate ?? 0);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      fieldId: f.fieldId, seasonId: orNull(f.seasonId), type: f.type, title: f.title.trim(), scheduledDate: f.scheduledDate, assigneeUserId: orNull(f.assigneeUserId),
      workers: num(f.workers) ?? 0, labourCost: labour, otherCost: num(f.otherCost) ?? 0, notes: orNull(f.notes),
      inputs: inputs.filter((l) => l.name && l.quantity > 0).map((l) => ({ itemId: l.itemId ?? undefined, name: l.name, quantity: l.quantity, unit: l.unit, cost: l.cost })),
    };
    const res = await run(() => (activity ? api(`/farm/activities/${activity.id}`, { method: 'PATCH', body }) : api('/farm/activities', { method: 'POST', body })));
    if (res) onSaved();
  }
  async function remove() {
    if (!activity || !confirm('Delete this planned job?')) return;
    const res = await run(() => api(`/farm/activities/${activity.id}`, { method: 'DELETE' }));
    if (res) onSaved();
  }
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={activity ? 'Edit field job' : 'Plan a field job'}
      footer={
        <>
          {activity && <Button type="button" variant="ghost" className="mr-auto text-red-600" onClick={remove}><Trash2 className="h-4 w-4" /> Delete</Button>}
          <Footer busy={busy} onClose={onClose} form="activity-form" />
        </>
      }
    >
      <form id="activity-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Field">
          <Select required value={f.fieldId} onChange={(e) => setF({ ...f, fieldId: e.target.value, seasonId: '' })}>
            <option value="">Choose a field</option>
            {fields.map((x) => <option key={x.id} value={x.id}>{x.farm} · {x.name}</option>)}
          </Select>
        </Field>
        <Field label="Crop plan">
          <Select value={f.seasonId} onChange={set('seasonId')}>
            <option value="">— (field work only)</option>
            {seasons.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.crop}</option>)}
          </Select>
        </Field>
        <Field label="Job type">
          <Select value={f.type} onChange={set('type')}>{ACTIVITY_TYPES.map((t) => <option key={t} value={t}>{ACTIVITY_LABEL[t]}</option>)}</Select>
        </Field>
        <Field label="Date"><Input type="date" required value={f.scheduledDate} onChange={set('scheduledDate')} /></Field>
        <Field label="Title" className="sm:col-span-2"><Input value={f.title} onChange={set('title')} placeholder={`e.g. ${ACTIVITY_LABEL[f.type]} – ${seasons[0]?.crop ?? 'crop'}`} /></Field>
        <Field label="Assigned to">
          <Select value={f.assigneeUserId} onChange={set('assigneeUserId')}>
            <option value="">Unassigned</option>
            {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
          </Select>
        </Field>
        <Field label="Workers" hint={labour ? `Labour ≈ ₹${labour.toLocaleString('en-IN')} at ₹${settings?.labourRate}/day` : undefined}><Input type="number" min="0" value={f.workers} onChange={set('workers')} /></Field>
        <Field label="Machinery / other cost (₹)"><Input type="number" min="0" value={f.otherCost} onChange={set('otherCost')} placeholder="Tractor hire, fuel…" /></Field>
        <Field label="Inputs" className="sm:col-span-2"><InputsEditor lines={inputs} onChange={setInputs} /></Field>
        <Field label="Instructions" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

/** Mark a job done: confirm what was used, labour and what was seen in the field. */
export function CompleteActivityModal({ activity, onClose, onSaved }: { activity: ActivityRow; onClose: () => void; onSaved: () => void }) {
  const settings = useAgriSettings();
  const { hasPermission } = useSession();
  const { busy, error, run } = useAction();
  const [f, setF] = useState({
    workers: s(activity.workers || ''), labourCost: s(activity.labourCost || ''), otherCost: s(activity.otherCost || ''),
    observation: s(activity.observation), severity: (activity.severity ?? '') as Severity | '', notes: s(activity.notes), stage: '',
  });
  const [inputs, setInputs] = useState<InputLine[]>(activity.inputs);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const suggested = (Number(f.workers) || 0) * (settings?.labourRate ?? 0);
  const canStock = hasPermission('operations.inventory.read');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      workers: num(f.workers) ?? 0,
      labourCost: num(f.labourCost) ?? suggested,
      otherCost: num(f.otherCost) ?? 0,
      observation: orNull(f.observation),
      severity: f.severity || null,
      notes: orNull(f.notes),
      ...(f.stage ? { stage: f.stage } : {}),
      ...(canStock ? { inputs: inputs.filter((l) => l.name && l.quantity > 0).map((l) => ({ itemId: l.itemId ?? undefined, name: l.name, quantity: l.quantity, unit: l.unit, cost: l.cost })) } : {}),
    };
    const res = await run(() => api(`/farm/activities/${activity.id}/complete`, { method: 'POST', body }));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title={`Done: ${activity.title}`} footer={<Footer busy={busy} onClose={onClose} form="done-form" label="Mark done" />}>
      <form id="done-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
        <p className="text-sm text-slate-500 sm:col-span-3">{activity.field.farm.name} · {activity.field.name}{activity.season ? ` · ${activity.season.crop}` : ''}</p>
        <Field label="Workers"><Input type="number" min="0" value={f.workers} onChange={set('workers')} /></Field>
        <Field label="Labour cost (₹)" hint={suggested ? `Suggested ₹${suggested.toLocaleString('en-IN')}` : undefined}><Input type="number" min="0" value={f.labourCost} onChange={set('labourCost')} placeholder={suggested ? String(suggested) : ''} /></Field>
        <Field label="Machinery / other (₹)"><Input type="number" min="0" value={f.otherCost} onChange={set('otherCost')} /></Field>
        {canStock ? (
          <Field label="Inputs used" className="sm:col-span-3"><InputsEditor lines={inputs} onChange={setInputs} /></Field>
        ) : (
          inputs.length > 0 && (
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 sm:col-span-3">
              Inputs: {inputs.map((l) => `${l.name} ${l.quantity} ${l.unit}`).join(', ')}
            </div>
          )
        )}
        <Field label="What did you see in the field?" className="sm:col-span-2"><Input value={f.observation} onChange={set('observation')} placeholder="Pests, disease, water, growth…" /></Field>
        <Field label="Severity">
          <Select value={f.severity} onChange={set('severity')}><option value="">—</option><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></Select>
        </Field>
        {activity.season && (
          <Field label="Crop stage now" className="sm:col-span-1">
            <Select value={f.stage} onChange={set('stage')}>
              <option value="">No change{activity.season.stage ? ` (${activity.season.stage})` : ''}</option>
              {STAGES.map((x) => <option key={x} value={x}>{x}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Notes" className={activity.season ? 'sm:col-span-2' : 'sm:col-span-3'}><Input value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Harvest ───────────────────────────────────────────────────────────────────
export function HarvestModal({ seasonId, onClose, onSaved }: { seasonId?: string; onClose: () => void; onSaved: () => void }) {
  const farms = useFarmOptions();
  const settings = useAgriSettings();
  const { busy, error, run } = useAction();
  const seasons = useMemo(() => farms.flatMap((farm) => farm.fields.flatMap((x) => x.seasons.filter((p) => p.status !== 'PLANNED').map((p) => ({ ...p, field: x.name, farm: farm.name })))), [farms]);
  const [f, setF] = useState({ seasonId: seasonId ?? '', date: localDay(), quantity: '', unit: '', grade: '', storage: '', notes: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { seasonId: f.seasonId, date: f.date, quantity: Number(f.quantity), ...(f.unit ? { unit: f.unit } : {}), grade: orNull(f.grade), storage: orNull(f.storage), notes: orNull(f.notes) };
    const res = await run(() => api('/farm/harvests', { method: 'POST', body }));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Record harvest" footer={<Footer busy={busy} onClose={onClose} form="harvest-form" />}>
      <form id="harvest-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Crop plan" className="sm:col-span-2">
          <Select required value={f.seasonId} onChange={set('seasonId')}>
            <option value="">Choose a crop</option>
            {seasons.map((p) => <option key={p.id} value={p.id}>{p.crop} · {p.farm} / {p.field} ({p.code})</option>)}
          </Select>
        </Field>
        <Field label="Date"><Input type="date" required value={f.date} onChange={set('date')} /></Field>
        <Field label="Quantity"><Input type="number" required step="0.001" min="0.001" value={f.quantity} onChange={set('quantity')} /></Field>
        <Field label="Unit" hint="Defaults to the crop's yield unit">
          <Select value={f.unit} onChange={set('unit')}>
            <option value="">Crop default</option>
            {(settings?.yieldUnits ?? []).map((u) => <option key={u} value={u}>{u}</option>)}
          </Select>
        </Field>
        <Field label="Grade"><Input value={f.grade} onChange={set('grade')} placeholder="A, B, export…" /></Field>
        <Field label="Stored at" className="sm:col-span-2"><Input value={f.storage} onChange={set('storage')} placeholder="Farm store, cold storage, sent to market…" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Produce sale ──────────────────────────────────────────────────────────────
export function SaleModal({ seasonId, crop, unit, onClose, onSaved }: { seasonId?: string; crop?: string; unit?: string; onClose: () => void; onSaved: () => void }) {
  const farms = useFarmOptions();
  const settings = useAgriSettings();
  const { data: buyers } = useBuyers();
  const { hasPermission } = useSession();
  const { busy, error, run } = useAction();
  const seasons = useMemo(() => farms.flatMap((farm) => farm.fields.flatMap((x) => x.seasons.map((p) => ({ ...p, field: x.name, farm: farm.name })))), [farms]);
  const [newBuyer, setNewBuyer] = useState(false);
  const [f, setF] = useState({
    seasonId: seasonId ?? '', customerId: '', buyerName: '', buyerPhone: '', crop: crop ?? '', date: localDay(), quantity: '', unit: unit ?? 'quintal', rate: '',
    invoice: hasPermission('finance.invoice.manage') || hasPermission('agri.sale.manage'), paidNow: '', paymentMethod: 'Cash', notes: '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const amount = Math.round((Number(f.quantity) || 0) * (Number(f.rate) || 0));
  function pickSeason(id: string) {
    const p = seasons.find((x) => x.id === id);
    setF({ ...f, seasonId: id, crop: p?.crop ?? f.crop });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      seasonId: orNull(f.seasonId), crop: f.crop.trim(), date: f.date, quantity: Number(f.quantity), unit: f.unit, rate: Number(f.rate), notes: orNull(f.notes),
      ...(newBuyer ? { buyerName: f.buyerName.trim(), buyerPhone: f.buyerPhone.trim() || undefined } : { customerId: f.customerId }),
      invoice: f.invoice, ...(f.invoice && num(f.paidNow) ? { paidNow: num(f.paidNow), paymentMethod: f.paymentMethod } : {}),
    };
    const res = await run(() => api('/farm/sales', { method: 'POST', body }));
    if (res) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title="Record a produce sale" footer={<Footer busy={busy} onClose={onClose} form="sale-form" />}>
      <form id="sale-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Buyer" className="sm:col-span-2">
          {newBuyer ? (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
              <Input required value={f.buyerName} onChange={set('buyerName')} placeholder="Trader / mill / company name" />
              <Input value={f.buyerPhone} onChange={set('buyerPhone')} placeholder="Phone" />
              <Button type="button" variant="ghost" onClick={() => setNewBuyer(false)}>Pick existing</Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Select required value={f.customerId} onChange={set('customerId')}>
                <option value="">Choose a buyer</option>
                {(buyers ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}{b.bought ? ` · ${b.bought.sales} sales` : ''}</option>)}
              </Select>
              <Button type="button" variant="secondary" onClick={() => setNewBuyer(true)}><Plus className="h-4 w-4" /> New</Button>
            </div>
          )}
        </Field>
        <Field label="From crop plan">
          <Select value={f.seasonId} onChange={(e) => pickSeason(e.target.value)}>
            <option value="">— (not linked)</option>
            {seasonId && crop && !seasons.some((p) => p.id === seasonId) && <option value={seasonId}>{crop} (this crop plan)</option>}
            {seasons.map((p) => <option key={p.id} value={p.id}>{p.crop} · {p.field} ({p.code})</option>)}
          </Select>
        </Field>
        <Field label="Crop"><DatalistInput id="sale-crop" required options={settings?.crops ?? []} value={f.crop} onChange={set('crop')} /></Field>
        <Field label="Date"><Input type="date" required value={f.date} onChange={set('date')} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Quantity"><Input type="number" required step="0.001" min="0.001" value={f.quantity} onChange={set('quantity')} /></Field>
          <Field label="Unit"><Select value={f.unit} onChange={set('unit')}>{(settings?.yieldUnits ?? ['quintal']).map((u) => <option key={u} value={u}>{u}</option>)}</Select></Field>
        </div>
        <Field label={`Rate (₹ per ${f.unit})`}><Input type="number" required min="0" value={f.rate} onChange={set('rate')} /></Field>
        <div className="flex items-end pb-2 text-sm text-slate-600">Amount: <span className="ml-1.5 text-base font-semibold text-slate-900">₹{amount.toLocaleString('en-IN')}</span></div>
        <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" checked={f.invoice} onChange={(e) => setF({ ...f, invoice: e.target.checked })} className="h-4 w-4 rounded border-slate-300" />
          Raise an invoice for the buyer (Finance)
        </label>
        {f.invoice && (
          <>
            <Field label="Paid now (₹)" hint="Cash or UPI received on the spot"><Input type="number" min="0" max={amount || undefined} value={f.paidNow} onChange={set('paidNow')} /></Field>
            <Field label="Payment method"><Select value={f.paymentMethod} onChange={set('paymentMethod')}>{['Cash', 'UPI', 'Bank transfer', 'Cheque'].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
          </>
        )}
        <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={set('notes')} placeholder="Vehicle no., grade, mandi…" /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}
