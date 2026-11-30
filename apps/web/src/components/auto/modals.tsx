'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, localDay, useAction, useApiData, useMoney } from '@/components/kit';
import { CustomerRow, Part, Slots, Vehicle, VehicleRow, VehicleType, VEHICLE_LABEL, fmtTime } from '@/lib/auto-types';
import { Plate, VehicleIcon, useAutoSettings, usePeople } from './shared';

const FUELS = ['Petrol', 'Diesel', 'CNG', 'Electric', 'Hybrid'];
const TYPES: VehicleType[] = ['CAR', 'MOTORCYCLE', 'SCOOTER', 'COMMERCIAL'];

// ── Vehicle form fields (shared by "new customer" and "add vehicle") ──────────
interface VehicleForm {
  type: VehicleType;
  regNumber: string;
  make: string;
  model: string;
  variant: string;
  year: string;
  fuel: string;
  transmission: string;
  color: string;
  odometer: string;
  vin: string;
  engineNumber: string;
  insuranceExpiry: string;
}
const emptyVehicle = (): VehicleForm => ({ type: 'CAR', regNumber: '', make: '', model: '', variant: '', year: '', fuel: 'Petrol', transmission: 'Manual', color: '', odometer: '', vin: '', engineNumber: '', insuranceExpiry: '' });
const vehicleForm = (v: Vehicle): VehicleForm => ({
  type: v.type, regNumber: v.regNumber, make: v.make, model: v.model, variant: v.variant ?? '', year: v.year ? String(v.year) : '', fuel: v.fuel ?? '',
  transmission: v.transmission ?? '', color: v.color ?? '', odometer: String(v.odometer), vin: v.vin ?? '', engineNumber: v.engineNumber ?? '', insuranceExpiry: v.insuranceExpiry?.slice(0, 10) ?? '',
});
function vehiclePayload(f: VehicleForm, edit: boolean) {
  const n = (s: string) => (s.trim() ? s.trim() : edit ? null : undefined);
  return {
    type: f.type, regNumber: f.regNumber.trim(), make: f.make.trim(), model: f.model.trim(), variant: n(f.variant), year: f.year ? Number(f.year) : edit ? null : undefined,
    fuel: n(f.fuel), transmission: f.type === 'CAR' || f.type === 'COMMERCIAL' ? n(f.transmission) : edit ? null : undefined, color: n(f.color),
    odometer: f.odometer ? Number(f.odometer) : undefined, vin: n(f.vin), engineNumber: n(f.engineNumber), insuranceExpiry: f.insuranceExpiry || (edit ? null : undefined),
  };
}

function VehicleFields({ f, set }: { f: VehicleForm; set: (p: Partial<VehicleForm>) => void }) {
  const fourWheel = f.type === 'CAR' || f.type === 'COMMERCIAL';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-4 gap-2">
        {TYPES.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => set({ type: t })}
            className={cn('flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-xs font-medium', f.type === t ? 'border-cyan-600 bg-cyan-50 text-cyan-800' : 'border-slate-200 text-slate-600 hover:border-slate-300')}
          >
            <VehicleIcon type={t} className="h-5 w-5" />
            {VEHICLE_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Registration no. *"><Input value={f.regNumber} onChange={(e) => set({ regNumber: e.target.value.toUpperCase() })} placeholder="TN 37 AB 1234" /></Field>
        <Field label="Make *"><Input value={f.make} onChange={(e) => set({ make: e.target.value })} placeholder={fourWheel ? 'Maruti Suzuki' : 'Honda'} /></Field>
        <Field label="Model *"><Input value={f.model} onChange={(e) => set({ model: e.target.value })} placeholder={fourWheel ? 'Swift' : 'Activa 6G'} /></Field>
        <Field label="Variant"><Input value={f.variant} onChange={(e) => set({ variant: e.target.value })} /></Field>
        <Field label="Year"><Input type="number" value={f.year} onChange={(e) => set({ year: e.target.value })} placeholder="2022" /></Field>
        <Field label="Fuel">
          <Select value={f.fuel} onChange={(e) => set({ fuel: e.target.value })}>
            <option value="">—</option>
            {FUELS.map((x) => <option key={x}>{x}</option>)}
          </Select>
        </Field>
        {fourWheel && (
          <Field label="Transmission">
            <Select value={f.transmission} onChange={(e) => set({ transmission: e.target.value })}>
              <option value="">—</option>
              <option>Manual</option>
              <option>Automatic</option>
            </Select>
          </Field>
        )}
        <Field label="Colour"><Input value={f.color} onChange={(e) => set({ color: e.target.value })} /></Field>
        <Field label="Odometer (km)"><Input type="number" value={f.odometer} onChange={(e) => set({ odometer: e.target.value })} /></Field>
        <Field label="Insurance expiry"><Input type="date" value={f.insuranceExpiry} onChange={(e) => set({ insuranceExpiry: e.target.value })} /></Field>
        <Field label={fourWheel ? 'VIN / chassis no.' : 'Chassis no.'}><Input value={f.vin} onChange={(e) => set({ vin: e.target.value.toUpperCase() })} /></Field>
        <Field label="Engine no."><Input value={f.engineNumber} onChange={(e) => set({ engineNumber: e.target.value.toUpperCase() })} /></Field>
      </div>
    </div>
  );
}

// ── Customer ──────────────────────────────────────────────────────────────────
export function CustomerModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null; notes?: string | null } | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [f, setF] = useState({ name: customer?.name ?? '', phone: customer?.phone ?? '', email: customer?.email ?? '', address: customer?.address ?? '', notes: customer?.notes ?? '' });
  const [withVehicle, setWithVehicle] = useState(!customer);
  const [v, setV] = useState(emptyVehicle());
  const { busy, error, setError, run } = useAction();
  const save = () =>
    run(async () => {
      if (!f.name.trim()) return setError('Enter the customer’s name');
      if (withVehicle && (!v.regNumber.trim() || !v.make.trim() || !v.model.trim())) return setError('Enter the registration number, make and model, or untick “Add a vehicle”');
      const body = { name: f.name.trim(), phone: f.phone.trim() || null, email: f.email.trim() || null, address: f.address.trim() || null, notes: f.notes.trim() || null };
      const r = customer
        ? await api<{ id: string }>(`/auto/customers/${customer.id}`, { method: 'PATCH', body })
        : await api<{ id: string }>('/auto/customers', { method: 'POST', body: { ...body, ...(withVehicle ? { vehicle: vehiclePayload(v, false) } : {}) } });
      onSaved(r.id);
    });
  return (
    <Modal open onClose={onClose} size="lg" title={customer ? 'Edit customer' : 'New customer'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name *"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
          <Field label="Mobile"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+91 98xxx xxxxx" /></Field>
          <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Address"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        </div>
        {!customer && (
          <div className="rounded-xl border border-slate-200 p-4">
            <label className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={withVehicle} onChange={(e) => setWithVehicle(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
              Add a vehicle now
            </label>
            {withVehicle && <VehicleFields f={v} set={(p) => setV({ ...v, ...p })} />}
          </div>
        )}
        <ErrorNote error={error} />
      </div>
    </Modal>
  );
}

// ── Vehicle (add for a customer, edit, transfer ownership) ────────────────────
export function VehicleModal({ customerId, vehicle, onClose, onSaved }: { customerId: string; vehicle: Vehicle | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [f, setF] = useState(vehicle ? vehicleForm(vehicle) : emptyVehicle());
  const [owner, setOwner] = useState(customerId);
  const customers = useApiData<CustomerRow[]>(vehicle ? '/auto/customers' : null).data ?? [];
  const { busy, error, setError, run } = useAction();
  const save = () =>
    run(async () => {
      if (!f.regNumber.trim() || !f.make.trim() || !f.model.trim()) return setError('Registration number, make and model are required');
      const body = { ...vehiclePayload(f, !!vehicle), customerId: owner };
      const r = vehicle ? await api<{ id: string }>(`/auto/vehicles/${vehicle.id}`, { method: 'PATCH', body }) : await api<{ id: string }>('/auto/vehicles', { method: 'POST', body });
      onSaved(r.id);
    });
  return (
    <Modal open onClose={onClose} size="lg" title={vehicle ? 'Edit vehicle' : 'Add vehicle'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <div className="space-y-4">
        <VehicleFields f={f} set={(p) => setF({ ...f, ...p })} />
        {vehicle && (
          <Field label="Owner" hint="Change this to transfer the vehicle to another customer. The change is recorded in the audit log.">
            <Select value={owner} onChange={(e) => setOwner(e.target.value)}>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.phone ? ` · ${c.phone}` : ''}</option>)}
            </Select>
          </Field>
        )}
        <ErrorNote error={error} />
      </div>
    </Modal>
  );
}

// ── Vehicle search picker ─────────────────────────────────────────────────────
export function VehiclePicker({ value, onChange }: { value: VehicleRow | null; onChange: (v: VehicleRow | null) => void }) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data, loading } = useApiData<VehicleRow[]>(value ? null : `/auto/vehicles?${new URLSearchParams(debounced ? { q: debounced } : {})}`);
  if (value)
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-cyan-200 bg-cyan-50/50 px-3 py-2">
        <div className="flex items-center gap-2.5">
          <VehicleIcon type={value.type} className="text-cyan-700" />
          <Plate reg={value.regNumber} />
          <span className="text-sm font-medium text-slate-800">{value.make} {value.model}</span>
          <span className="text-xs text-slate-500">· {value.customer.name}</span>
        </div>
        <button className="text-xs font-medium text-cyan-700 hover:underline" onClick={() => onChange(null)}>Change</button>
      </div>
    );
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Registration no., customer name or mobile" className="pl-9" autoFocus />
      </div>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-slate-100">
        {loading && !data ? (
          <p className="p-3 text-center text-xs text-slate-400">Searching…</p>
        ) : !data?.length ? (
          <p className="p-3 text-center text-xs text-slate-400">No vehicles found. Register the customer and vehicle first.</p>
        ) : (
          data.slice(0, 30).map((v) => (
            <button key={v.id} onClick={() => onChange(v)} className="flex w-full items-center gap-2.5 border-b border-slate-50 px-3 py-2 text-left last:border-0 hover:bg-slate-50">
              <VehicleIcon type={v.type} className="text-slate-500" />
              <Plate reg={v.regNumber} />
              <span className="text-sm text-slate-800">{v.make} {v.model}</span>
              <span className="ml-auto truncate text-xs text-slate-500">{v.customer.name}</span>
              {v.openJob && <span className="rounded bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">{v.openJob.number} open</span>}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

// ── Slot picker ───────────────────────────────────────────────────────────────
export function SlotPicker({ path, date, setDate, value, onChange }: { path: string; date: string; setDate: (d: string) => void; value: string | null; onChange: (at: string) => void }) {
  const { data, loading } = useApiData<Slots>(`${path}?date=${date}`);
  const days = useMemo(() => Array.from({ length: 10 }, (_, i) => localDay(new Date(Date.now() + i * 86_400_000))), []);
  return (
    <div className="space-y-3">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {days.map((d) => {
          const dt = new Date(`${d}T00:00:00`);
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDate(d)}
              className={cn('flex min-w-[52px] flex-col items-center rounded-lg border px-2 py-1.5 text-xs', d === date ? 'border-cyan-600 bg-cyan-600 text-white' : 'border-slate-200 text-slate-600 hover:border-slate-300')}
            >
              <span className="font-medium">{dt.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <span className="text-base font-bold leading-tight">{dt.getDate()}</span>
            </button>
          );
        })}
      </div>
      {loading && !data ? (
        <p className="text-xs text-slate-400">Loading slots…</p>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {data?.slots.map((s) => {
              const disabled = s.free <= 0 || s.past;
              return (
                <button
                  key={s.at}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(s.at)}
                  className={cn(
                    'rounded-lg border px-2 py-1.5 text-center text-xs transition-colors',
                    value === s.at ? 'border-cyan-600 bg-cyan-600 text-white' : disabled ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300' : 'border-slate-200 text-slate-700 hover:border-cyan-400',
                  )}
                >
                  <div className="font-semibold">{fmtTime(s.at)}</div>
                  <div className={cn('text-[10px]', value === s.at ? 'text-cyan-100' : '')}>{s.past ? 'Past' : s.free <= 0 ? 'Full' : `${s.free} of ${data.bays} free`}</div>
                </button>
              );
            })}
          </div>
          {data && !data.slots.length && <p className="text-xs text-slate-400">The workshop is closed this day.</p>}
        </>
      )}
    </div>
  );
}

// ── Booking ───────────────────────────────────────────────────────────────────
export function AppointmentModal({ initialDate, onClose, onSaved }: { initialDate?: string; onClose: () => void; onSaved: () => void }) {
  const settings = useAutoSettings();
  const people = usePeople();
  const [vehicle, setVehicle] = useState<VehicleRow | null>(null);
  const [service, setService] = useState('');
  const [date, setDate] = useState(initialDate ?? localDay());
  const [slot, setSlot] = useState<string | null>(null);
  const [advisor, setAdvisor] = useState('');
  const [notes, setNotes] = useState('');
  const { busy, error, setError, run } = useAction();
  const save = () =>
    run(async () => {
      if (!vehicle) return setError('Pick the vehicle');
      if (!service) return setError('Pick the service');
      if (!slot) return setError('Pick a time slot');
      await api('/auto/appointments', { method: 'POST', body: { vehicleId: vehicle.id, service, scheduledAt: slot, notes: notes.trim() || undefined, advisorUserId: advisor || undefined } });
      onSaved();
    });
  return (
    <Modal open onClose={onClose} size="lg" title="Book a service" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Booking…' : 'Book slot'}</Button></>}>
      <div className="space-y-4">
        <Field label="Vehicle"><VehiclePicker value={vehicle} onChange={setVehicle} /></Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Service">
            <Select value={service} onChange={(e) => setService(e.target.value)}>
              <option value="">Choose…</option>
              {settings?.services.map((s) => <option key={s.name}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Service advisor">
            <Select value={advisor} onChange={(e) => setAdvisor(e.target.value)}>
              <option value="">—</option>
              {people.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Date & time"><SlotPicker path="/auto/appointments/slots" date={date} setDate={(d) => { setDate(d); setSlot(null); }} value={slot} onChange={setSlot} /></Field>
        <Field label="Notes"><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Pick-up needed, customer will wait…" /></Field>
        <ErrorNote error={error} />
      </div>
    </Modal>
  );
}

// ── New job card (vehicle check-in) ───────────────────────────────────────────
export function JobCardModal({
  preset,
  onClose,
  onSaved,
}: {
  preset?: { vehicle: VehicleRow; appointmentId?: string; service?: string };
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const settings = useAutoSettings();
  const people = usePeople();
  const money = useMoney();
  const [vehicle, setVehicle] = useState<VehicleRow | null>(preset?.vehicle ?? null);
  const [services, setServices] = useState<string[]>(preset?.service ? [preset.service] : []);
  const [f, setF] = useState({ complaints: '', odometerIn: '', fuelLevel: '1/2', mechanicUserId: '', promisedAt: '' });
  const { busy, error, setError, run } = useAction();
  useEffect(() => {
    if (vehicle && !f.odometerIn) setF((x) => ({ ...x, odometerIn: String(vehicle.odometer) }));
  }, [vehicle, f.odometerIn]);
  const toggle = (s: string) => setServices((xs) => (xs.includes(s) ? xs.filter((x) => x !== s) : [...xs, s]));
  const save = () =>
    run(async () => {
      if (!vehicle) return setError('Pick the vehicle');
      const complaints = f.complaints.trim() || services.join(', ');
      if (!complaints) return setError('Write what the customer reported, or pick a service');
      const r = await api<{ id: string }>('/auto/job-cards', {
        method: 'POST',
        body: {
          vehicleId: vehicle.id, appointmentId: preset?.appointmentId, complaints, services,
          odometerIn: f.odometerIn ? Number(f.odometerIn) : undefined, fuelLevel: f.fuelLevel || undefined,
          mechanicUserId: f.mechanicUserId || undefined, promisedAt: f.promisedAt ? new Date(f.promisedAt).toISOString() : undefined,
        },
      });
      onSaved(r.id);
    });
  const mechanics = people.filter((p) => ['mechanic', 'workshop-manager', 'owner', 'admin'].includes(p.roleSlug) || p.role.toLowerCase().includes('mechanic'));
  return (
    <Modal open onClose={onClose} size="lg" title="Vehicle check-in · new job card" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Opening…' : 'Open job card'}</Button></>}>
      <div className="space-y-4">
        <Field label="Vehicle"><VehiclePicker value={vehicle} onChange={setVehicle} /></Field>
        {vehicle?.openJob && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">This vehicle already has job card {vehicle.openJob.number} open.</p>}
        <Field label="Services requested" hint="Each one is added to the estimate with its standard labour charge.">
          <div className="flex flex-wrap gap-1.5">
            {settings?.services.map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => toggle(s.name)}
                className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs', services.includes(s.name) ? 'border-cyan-600 bg-cyan-50 font-medium text-cyan-800' : 'border-slate-200 text-slate-600 hover:border-slate-300')}
              >
                {services.includes(s.name) && <Check className="h-3 w-3" />}
                {s.name} <span className="text-slate-400">{money(s.labour)}</span>
              </button>
            ))}
          </div>
        </Field>
        <Field label="Customer-reported problems"><Textarea rows={3} value={f.complaints} onChange={(e) => setF({ ...f, complaints: e.target.value })} placeholder="Noise from the front wheel when braking; AC not cooling…" /></Field>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Odometer (km)"><Input type="number" value={f.odometerIn} onChange={(e) => setF({ ...f, odometerIn: e.target.value })} /></Field>
          <Field label="Fuel level">
            <Select value={f.fuelLevel} onChange={(e) => setF({ ...f, fuelLevel: e.target.value })}>
              {['E', '1/4', '1/2', '3/4', 'F'].map((x) => <option key={x}>{x}</option>)}
            </Select>
          </Field>
          <Field label="Mechanic">
            <Select value={f.mechanicUserId} onChange={(e) => setF({ ...f, mechanicUserId: e.target.value })}>
              <option value="">Assign later</option>
              {(mechanics.length ? mechanics : people).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.openJobs} open)</option>)}
            </Select>
          </Field>
          <Field label="Promised by"><Input type="datetime-local" value={f.promisedAt} onChange={(e) => setF({ ...f, promisedAt: e.target.value })} /></Field>
        </div>
        <ErrorNote error={error} />
      </div>
    </Modal>
  );
}

// ── Spare parts ───────────────────────────────────────────────────────────────
export function PartModal({ part, onClose, onSaved }: { part: Part | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: part?.name ?? '', sku: part?.sku ?? '', category: part?.category ?? '', unit: part?.unit ?? 'pcs', reorderLevel: String(part?.reorderLevel ?? 2), unitCost: String(part?.unitCost ?? ''), openingQty: '' });
  const { busy, error, setError, run } = useAction();
  const save = () =>
    run(async () => {
      if (!f.name.trim()) return setError('Enter the part name');
      const body = { name: f.name.trim(), sku: f.sku.trim() || null, category: f.category.trim() || null, unit: f.unit.trim() || 'pcs', reorderLevel: Number(f.reorderLevel) || 0, unitCost: Number(f.unitCost) || 0 };
      if (part) await api(`/auto/parts/${part.id}`, { method: 'PATCH', body });
      else await api('/auto/parts', { method: 'POST', body: { ...body, openingQty: Number(f.openingQty) || undefined } });
      onSaved();
    });
  return (
    <Modal open onClose={onClose} title={part ? 'Edit spare part' : 'New spare part'} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Part name *" className="col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        <Field label="Part no. / SKU"><Input value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value.toUpperCase() })} /></Field>
        <Field label="Category"><Input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Filters, Brakes…" /></Field>
        <Field label="Unit"><Input value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
        <Field label="Purchase cost / unit"><Input type="number" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>
        <Field label="Reorder at"><Input type="number" value={f.reorderLevel} onChange={(e) => setF({ ...f, reorderLevel: e.target.value })} /></Field>
        {!part && <Field label="Opening stock"><Input type="number" value={f.openingQty} onChange={(e) => setF({ ...f, openingQty: e.target.value })} /></Field>}
        <div className="col-span-2"><ErrorNote error={error} /></div>
      </div>
    </Modal>
  );
}

export function StockModal({ part, onClose, onSaved }: { part: Part; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState<'IN' | 'ADJUST'>('IN');
  const [f, setF] = useState({ quantity: '', unitCost: String(part.unitCost), supplier: '', note: '' });
  const { busy, error, setError, run } = useAction();
  const save = () =>
    run(async () => {
      const qty = Number(f.quantity);
      if (!qty) return setError('Enter the quantity');
      await api(`/auto/parts/${part.id}/stock`, { method: 'POST', body: { type, quantity: qty, unitCost: type === 'IN' ? Number(f.unitCost) || 0 : undefined, supplier: f.supplier.trim() || undefined, note: f.note.trim() || undefined } });
      onSaved();
    });
  return (
    <Modal open onClose={onClose} title={`Stock: ${part.name}`} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}>
      <div className="space-y-3">
        <p className="text-sm text-slate-500">On hand: <b className="text-slate-800">{part.quantity} {part.unit}</b></p>
        <div className="flex gap-2">
          {(['IN', 'ADJUST'] as const).map((t) => (
            <button key={t} onClick={() => setType(t)} className={cn('flex-1 rounded-lg border px-3 py-2 text-sm font-medium', type === t ? 'border-cyan-600 bg-cyan-50 text-cyan-800' : 'border-slate-200 text-slate-600')}>
              {t === 'IN' ? 'Stock in (purchase)' : 'Count correction'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={type === 'IN' ? 'Quantity received' : 'Correction (+ / −)'}><Input type="number" value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} autoFocus /></Field>
          {type === 'IN' && <Field label="Cost / unit"><Input type="number" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>}
          {type === 'IN' && <Field label="Supplier" className="col-span-2"><Input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} /></Field>}
          <Field label="Note" className="col-span-2"><Input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={type === 'IN' ? 'Bill no. 4521' : 'Stock count on Saturday'} /></Field>
        </div>
        <ErrorNote error={error} />
      </div>
    </Modal>
  );
}
