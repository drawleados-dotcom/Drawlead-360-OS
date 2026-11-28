'use client';

import { useMemo, useState } from 'react';
import { Camera, Plus, Trash2 } from 'lucide-react';
import { api, apiUpload } from '@/lib/api';
import { Button, Input, Modal, Select, Textarea } from '@/components/ui';
import { ErrorNote, Field, dateInput, localDay, useAction } from '@/components/kit';
import {
  CHANNELS,
  CONTAINER_STATUSES,
  CONTAINER_TYPES,
  DOCS_FOR,
  DOC_LABEL,
  ENQUIRY_LABEL,
  ENQUIRY_TYPES,
  EXPENSE_LABEL,
  EXPENSE_TYPES,
  FREIGHT_LABEL,
  FREIGHT_STATUSES,
  FreightStatus,
  HUB_LABEL,
  HubType,
  MAINTENANCE_TYPES,
  MAINT_LABEL,
  MODE_LABEL,
  Mode,
  PAY_LABEL,
  PAY_TYPES,
  SHIPMENT_LABEL,
  SHIPMENT_NEXT,
  ShipmentStatus,
  fromLocalInput,
  toLocalInput,
} from '@/lib/transport-types';
import { LocationPicker, useOptions } from './shared';
import { SignaturePad } from './signature-pad';

const s = (v: string | number | null | undefined) => (v == null ? '' : String(v));
const orNull = (v: string) => (v.trim() ? v.trim() : null);
const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
type Change = React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

function Footer({ busy, onClose, form, label = 'Save' }: { busy: boolean; onClose: () => void; form: string; label?: string }) {
  return (
    <>
      <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
      <Button type="submit" form={form} disabled={busy}>{busy ? 'Saving…' : label}</Button>
    </>
  );
}
type Widen<T> = { [K in keyof T]: T[K] extends boolean ? boolean : string };
function useForm<T extends Record<string, string | boolean>>(init: T) {
  const [f, setF] = useState<Widen<T>>(init as Widen<T>);
  const set = (k: keyof T) => (e: Change) => setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));
  return { f, setF, set };
}
function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-4 w-4 rounded border-slate-300" /> {children}
    </label>
  );
}

// ── Hub / branch / warehouse ──────────────────────────────────────────────────
export interface HubInput { id: string; name: string; type: HubType; address: string | null; city: string | null; state: string | null; pincode: string | null; latitude: number | null; longitude: number | null; phone: string | null; managerUserId: string | null; capacitySqft: number | null; isActive: boolean }
export function HubModal({ hub, onClose, onSaved }: { hub: HubInput | null; onClose: () => void; onSaved: () => void }) {
  const people = useOptions().data?.people ?? [];
  const { busy, error, run } = useAction();
  const { f, set, setF } = useForm({ name: s(hub?.name), type: hub?.type ?? 'BRANCH', address: s(hub?.address), city: s(hub?.city), state: s(hub?.state), pincode: s(hub?.pincode), phone: s(hub?.phone), managerUserId: s(hub?.managerUserId), capacitySqft: s(hub?.capacitySqft), isActive: hub?.isActive ?? true });
  const [loc, setLoc] = useState({ lat: hub?.latitude ?? null, lng: hub?.longitude ?? null });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { name: f.name.trim(), type: f.type, address: orNull(f.address), city: orNull(f.city), state: orNull(f.state), pincode: orNull(f.pincode), phone: orNull(f.phone), managerUserId: orNull(f.managerUserId), capacitySqft: numOrNull(f.capacitySqft), latitude: loc.lat, longitude: loc.lng, isActive: f.isActive };
    const r = await run(() => (hub ? api(`/transport/hubs/${hub.id}`, { method: 'PATCH', body }) : api('/transport/hubs', { method: 'POST', body })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title={hub ? `Edit ${hub.name}` : 'Add branch / warehouse'} footer={<Footer busy={busy} onClose={onClose} form="hub-form" />}>
      <form id="hub-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" className="sm:col-span-2"><Input required value={f.name} onChange={set('name')} placeholder="Chennai Warehouse" /></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}>{(Object.keys(HUB_LABEL) as HubType[]).map((t) => <option key={t} value={t}>{HUB_LABEL[t]}</option>)}</Select></Field>
        <Field label="Manager"><Select value={f.managerUserId} onChange={set('managerUserId')}><option value="">—</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.role ? ` (${p.role})` : ''}</option>)}</Select></Field>
        <Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field>
        <Field label="City"><Input value={f.city} onChange={set('city')} /></Field>
        <Field label="State"><Input value={f.state} onChange={set('state')} /></Field>
        <Field label="PIN code"><Input value={f.pincode} onChange={set('pincode')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Area (sq ft)"><Input type="number" min={0} value={f.capacitySqft} onChange={set('capacitySqft')} /></Field>
        <div className="flex items-end pb-2"><Check checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })}>Active</Check></div>
        <div className="sm:col-span-2"><LocationPicker value={loc} onChange={setLoc} /></div>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Vehicle ───────────────────────────────────────────────────────────────────
export interface VehicleInput {
  id: string; registrationNo: string; type: string; hubId: string | null; make: string | null; model: string | null; year: number | null; capacityKg: number; capacityCbm: number | null;
  fuelType: string; ownership: string; status: string; odometerKm: number; expectedKmpl: number | null; registrationExpiry: string | null; insurancePolicy: string | null;
  insuranceExpiry: string | null; permitExpiry: string | null; fitnessExpiry: string | null; pollutionExpiry: string | null; serviceIntervalKm: number; notes: string | null;
}
export function VehicleModal({ vehicle, onClose, onSaved }: { vehicle: VehicleInput | null; onClose: () => void; onSaved: (id: string) => void }) {
  const opts = useOptions().data;
  const { busy, error, run } = useAction();
  const v = vehicle;
  const { f, set } = useForm({
    registrationNo: s(v?.registrationNo), type: s(v?.type), hubId: s(v?.hubId), make: s(v?.make), model: s(v?.model), year: s(v?.year), capacityKg: s(v?.capacityKg), capacityCbm: s(v?.capacityCbm),
    fuelType: v?.fuelType ?? 'Diesel', ownership: v?.ownership ?? 'OWNED', status: v?.status ?? 'AVAILABLE', odometerKm: s(v?.odometerKm), expectedKmpl: s(v?.expectedKmpl),
    registrationExpiry: dateInput(v?.registrationExpiry), insurancePolicy: s(v?.insurancePolicy), insuranceExpiry: dateInput(v?.insuranceExpiry), permitExpiry: dateInput(v?.permitExpiry),
    fitnessExpiry: dateInput(v?.fitnessExpiry), pollutionExpiry: dateInput(v?.pollutionExpiry), serviceIntervalKm: s(v?.serviceIntervalKm ?? 10000), notes: s(v?.notes),
  });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      registrationNo: f.registrationNo.trim(), type: f.type.trim(), hubId: orNull(f.hubId), make: orNull(f.make), model: orNull(f.model), year: numOrNull(f.year),
      capacityKg: num(f.capacityKg) ?? 0, capacityCbm: numOrNull(f.capacityCbm), fuelType: f.fuelType, ownership: f.ownership, status: f.status, odometerKm: num(f.odometerKm) ?? 0,
      expectedKmpl: numOrNull(f.expectedKmpl), registrationExpiry: f.registrationExpiry || null, insurancePolicy: orNull(f.insurancePolicy), insuranceExpiry: f.insuranceExpiry || null,
      permitExpiry: f.permitExpiry || null, fitnessExpiry: f.fitnessExpiry || null, pollutionExpiry: f.pollutionExpiry || null, serviceIntervalKm: num(f.serviceIntervalKm) ?? 10000, notes: orNull(f.notes),
    };
    const r = await run(() => (v ? api<{ id: string }>(`/transport/vehicles/${v.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/transport/vehicles', { method: 'POST', body })));
    if (r) onSaved(r.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={v ? `Edit ${v.registrationNo}` : 'Register vehicle'} footer={<Footer busy={busy} onClose={onClose} form="veh-form" />}>
      <form id="veh-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <Field label="Registration no."><Input required value={f.registrationNo} onChange={set('registrationNo')} placeholder="TN 38 AB 1234" className="uppercase" /></Field>
        <Field label="Type">
          <Input required list="veh-types" value={f.type} onChange={set('type')} placeholder="Truck (19 ft)" />
          <datalist id="veh-types">{(opts?.settings.vehicleTypes ?? []).map((t) => <option key={t} value={t} />)}</datalist>
        </Field>
        <Field label="Base"><Select value={f.hubId} onChange={set('hubId')}><option value="">—</option>{(opts?.hubs ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
        <Field label="Make"><Input value={f.make} onChange={set('make')} placeholder="Tata" /></Field>
        <Field label="Model"><Input value={f.model} onChange={set('model')} placeholder="LPT 1613" /></Field>
        <Field label="Year"><Input type="number" value={f.year} onChange={set('year')} /></Field>
        <Field label="Capacity (kg)"><Input type="number" min={0} value={f.capacityKg} onChange={set('capacityKg')} /></Field>
        <Field label="Volume (m³)"><Input type="number" min={0} step="any" value={f.capacityCbm} onChange={set('capacityCbm')} /></Field>
        <Field label="Fuel"><Select value={f.fuelType} onChange={set('fuelType')}>{['Diesel', 'Petrol', 'CNG', 'Electric', 'LNG'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Ownership"><Select value={f.ownership} onChange={set('ownership')}><option value="OWNED">Owned</option><option value="LEASED">Leased</option><option value="ATTACHED">Attached (market)</option></Select></Field>
        <Field label="Status"><Select value={f.status} onChange={set('status')}><option value="AVAILABLE">Available</option><option value="ON_TRIP">On trip</option><option value="MAINTENANCE">In workshop</option><option value="INACTIVE">Inactive</option></Select></Field>
        <Field label="Odometer (km)"><Input type="number" min={0} value={f.odometerKm} onChange={set('odometerKm')} /></Field>
        <Field label="Expected mileage (km/l)"><Input type="number" min={0} step="any" value={f.expectedKmpl} onChange={set('expectedKmpl')} /></Field>
        <Field label="Service every (km)"><Input type="number" min={500} value={f.serviceIntervalKm} onChange={set('serviceIntervalKm')} /></Field>
        <Field label="Insurance policy"><Input value={f.insurancePolicy} onChange={set('insurancePolicy')} /></Field>
        <Field label="Insurance expiry"><Input type="date" value={f.insuranceExpiry} onChange={set('insuranceExpiry')} /></Field>
        <Field label="Registration (RC) expiry"><Input type="date" value={f.registrationExpiry} onChange={set('registrationExpiry')} /></Field>
        <Field label="Permit expiry"><Input type="date" value={f.permitExpiry} onChange={set('permitExpiry')} /></Field>
        <Field label="Fitness expiry"><Input type="date" value={f.fitnessExpiry} onChange={set('fitnessExpiry')} /></Field>
        <Field label="Pollution (PUC) expiry"><Input type="date" value={f.pollutionExpiry} onChange={set('pollutionExpiry')} /></Field>
        <Field label="Notes" className="sm:col-span-3"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Driver ────────────────────────────────────────────────────────────────────
export interface DriverInput {
  id: string; name: string; phone: string; email: string | null; address: string | null; licenceNo: string | null; licenceType: string | null; licenceExpiry: string | null;
  joinDate: string | null; emergencyContact: string | null; status: string; vehicleId: string | null; hubId: string | null; userId: string | null; payType: string; payRate: number; notes: string | null;
}
export function DriverModal({ driver, onClose, onSaved }: { driver: DriverInput | null; onClose: () => void; onSaved: (id: string) => void }) {
  const opts = useOptions().data;
  const { busy, error, run } = useAction();
  const d = driver;
  const { f, set } = useForm({
    name: s(d?.name), phone: s(d?.phone), email: s(d?.email), address: s(d?.address), licenceNo: s(d?.licenceNo), licenceType: s(d?.licenceType), licenceExpiry: dateInput(d?.licenceExpiry),
    joinDate: dateInput(d?.joinDate), emergencyContact: s(d?.emergencyContact), status: d?.status ?? 'AVAILABLE', vehicleId: s(d?.vehicleId), hubId: s(d?.hubId), userId: s(d?.userId),
    payType: d?.payType ?? 'MONTHLY', payRate: s(d?.payRate), notes: s(d?.notes),
  });
  const logins = (opts?.people ?? []).filter((p) => p.roleSlug === 'driver' || p.id === d?.userId);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name.trim(), phone: f.phone.trim(), email: orNull(f.email), address: orNull(f.address), licenceNo: orNull(f.licenceNo), licenceType: orNull(f.licenceType),
      licenceExpiry: f.licenceExpiry || null, joinDate: f.joinDate || null, emergencyContact: orNull(f.emergencyContact), status: f.status, vehicleId: orNull(f.vehicleId),
      hubId: orNull(f.hubId), userId: orNull(f.userId), payType: f.payType, payRate: num(f.payRate) ?? 0, notes: orNull(f.notes),
    };
    const r = await run(() => (d ? api<{ id: string }>(`/transport/drivers/${d.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/transport/drivers', { method: 'POST', body })));
    if (r) onSaved(r.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={d ? `Edit ${d.name}` : 'Add driver'} footer={<Footer busy={busy} onClose={onClose} form="drv-form" />}>
      <form id="drv-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <Field label="Name"><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Phone"><Input required value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Licence no."><Input value={f.licenceNo} onChange={set('licenceNo')} /></Field>
        <Field label="Licence class"><Input list="lic-types" value={f.licenceType} onChange={set('licenceType')} placeholder="HMV / Transport" /><datalist id="lic-types">{['LMV', 'LMV / Transport', 'HMV / Transport', 'HGMV / Transport', 'MCWG'].map((x) => <option key={x} value={x} />)}</datalist></Field>
        <Field label="Licence expiry"><Input type="date" value={f.licenceExpiry} onChange={set('licenceExpiry')} /></Field>
        <Field label="Regular vehicle"><Select value={f.vehicleId} onChange={set('vehicleId')}><option value="">—</option>{(opts?.vehicles ?? []).map((v) => <option key={v.id} value={v.id}>{v.registrationNo} · {v.type}</option>)}</Select></Field>
        <Field label="Base"><Select value={f.hubId} onChange={set('hubId')}><option value="">—</option>{(opts?.hubs ?? []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
        <Field label="Status"><Select value={f.status} onChange={set('status')}><option value="AVAILABLE">Available</option><option value="ON_TRIP">On trip</option><option value="OFF_DUTY">Off duty</option><option value="ON_LEAVE">On leave</option><option value="INACTIVE">Inactive</option></Select></Field>
        <Field label="Pay basis"><Select value={f.payType} onChange={set('payType')}><option value="MONTHLY">Monthly salary</option><option value="PER_TRIP">Per trip</option><option value="PER_KM">Per km</option></Select></Field>
        <Field label={f.payType === 'MONTHLY' ? 'Salary (₹/month)' : f.payType === 'PER_TRIP' ? 'Rate (₹/trip)' : 'Rate (₹/km)'}><Input type="number" min={0} value={f.payRate} onChange={set('payRate')} /></Field>
        <Field label="Joined"><Input type="date" value={f.joinDate} onChange={set('joinDate')} /></Field>
        <Field label="Driver app login" hint="Invite the driver as a member with the Driver role first" className="sm:col-span-2">
          <Select value={f.userId} onChange={set('userId')}><option value="">No login</option>{logins.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </Field>
        <Field label="Emergency contact"><Input value={f.emergencyContact} onChange={set('emergencyContact')} /></Field>
        <Field label="Address" className="sm:col-span-3"><Input value={f.address} onChange={set('address')} /></Field>
        <Field label="Notes" className="sm:col-span-3"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Maintenance ───────────────────────────────────────────────────────────────
export interface MaintenanceInput { id: string; vehicleId: string; type: string; title: string; status: string; dueDate: string | null; dueOdometerKm: number | null; vendor: string | null; notes: string | null; cost: number }
export function MaintenanceModal({ job, vehicleId, onClose, onSaved }: { job: MaintenanceInput | null; vehicleId?: string; onClose: () => void; onSaved: () => void }) {
  const vehicles = useOptions().data?.vehicles ?? [];
  const { busy, error, run } = useAction();
  const { f, set } = useForm({ vehicleId: job?.vehicleId ?? vehicleId ?? '', type: job?.type ?? 'SERVICE', title: s(job?.title), status: job?.status ?? 'SCHEDULED', dueDate: dateInput(job?.dueDate), dueOdometerKm: s(job?.dueOdometerKm), vendor: s(job?.vendor), notes: s(job?.notes) });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { vehicleId: f.vehicleId, type: f.type, title: f.title.trim() || MAINT_LABEL[f.type], status: f.status, dueDate: f.dueDate || null, dueOdometerKm: numOrNull(f.dueOdometerKm), vendor: orNull(f.vendor), notes: orNull(f.notes) };
    const r = await run(() => (job ? api(`/transport/maintenance/${job.id}`, { method: 'PATCH', body }) : api('/transport/maintenance', { method: 'POST', body })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={job ? 'Edit maintenance job' : 'Schedule maintenance'} footer={<Footer busy={busy} onClose={onClose} form="mnt-form" />}>
      <form id="mnt-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Vehicle" className="sm:col-span-2"><Select required value={f.vehicleId} onChange={set('vehicleId')}><option value="">Choose…</option>{vehicles.map((v) => <option key={v.id} value={v.id}>{v.registrationNo} · {v.type} · {v.odometerKm.toLocaleString('en-IN')} km</option>)}</Select></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}>{MAINTENANCE_TYPES.map((t) => <option key={t} value={t}>{MAINT_LABEL[t]}</option>)}</Select></Field>
        <Field label="Status"><Select value={f.status} onChange={set('status')}><option value="SCHEDULED">Scheduled</option><option value="IN_PROGRESS">In workshop now</option><option value="CANCELLED">Cancelled</option></Select></Field>
        <Field label="Job" className="sm:col-span-2"><Input value={f.title} onChange={set('title')} placeholder="Periodic service: oil, filters, greasing" /></Field>
        <Field label="Due date"><Input type="date" value={f.dueDate} onChange={set('dueDate')} /></Field>
        <Field label="Due at odometer (km)"><Input type="number" min={0} value={f.dueOdometerKm} onChange={set('dueOdometerKm')} /></Field>
        <Field label="Workshop / vendor" className="sm:col-span-2"><Input value={f.vendor} onChange={set('vendor')} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function CompleteMaintenanceModal({ job, onClose, onSaved }: { job: MaintenanceInput & { vehicle?: { registrationNo: string; odometerKm: number } }; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const { f, set, setF } = useForm({ completedDate: localDay(), odometerKm: s(job.vehicle?.odometerKm), cost: s(job.cost || ''), vendor: s(job.vendor), notes: s(job.notes), recordExpense: true, scheduleNext: job.type === 'SERVICE' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api(`/transport/maintenance/${job.id}/complete`, { method: 'POST', body: { completedDate: f.completedDate, odometerKm: num(f.odometerKm), cost: num(f.cost) ?? 0, vendor: orNull(f.vendor) ?? undefined, notes: orNull(f.notes) ?? undefined, recordExpense: f.recordExpense, scheduleNext: f.scheduleNext } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Complete: ${job.title}`} footer={<Footer busy={busy} onClose={onClose} form="mntc-form" label="Mark done" />}>
      <form id="mntc-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Completed on"><Input type="date" required value={f.completedDate} onChange={set('completedDate')} /></Field>
        <Field label="Odometer (km)"><Input type="number" min={0} value={f.odometerKm} onChange={set('odometerKm')} /></Field>
        <Field label="Cost (₹)"><Input type="number" min={0} required value={f.cost} onChange={set('cost')} /></Field>
        <Field label="Workshop / vendor"><Input value={f.vendor} onChange={set('vendor')} /></Field>
        <Field label="Work done" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="space-y-2 sm:col-span-2">
          <Check checked={f.recordExpense} onChange={(v) => setF({ ...f, recordExpense: v })}>Book the cost in Finance → Expenses</Check>
          {job.type === 'SERVICE' && <Check checked={f.scheduleNext} onChange={(v) => setF({ ...f, scheduleNext: v })}>Schedule the next service (odometer + interval)</Check>}
        </div>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Running cost (fuel, toll…) ────────────────────────────────────────────────
export function ExpenseModal({ vehicleId, tripId, driverApp, onClose, onSaved }: { vehicleId?: string; tripId?: string; driverApp?: boolean; onClose: () => void; onSaved: () => void }) {
  const vehicles = useOptions().data?.vehicles;
  const { busy, error, run } = useAction();
  const { f, set } = useForm({ vehicleId: vehicleId ?? '', type: 'FUEL', amount: '', litres: '', odometerKm: '', date: localDay(), vendor: '', note: '', paymentMethod: 'Cash' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { vehicleId: orNull(f.vehicleId), tripId: tripId ?? null, type: f.type, amount: num(f.amount), litres: f.type === 'FUEL' ? numOrNull(f.litres) : null, odometerKm: numOrNull(f.odometerKm), date: f.date, vendor: orNull(f.vendor), note: orNull(f.note), paymentMethod: f.paymentMethod };
    const r = await run(() => api(driverApp ? '/transport/driver/expenses' : '/transport/expenses', { method: 'POST', body }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Record running cost" footer={<Footer busy={busy} onClose={onClose} form="exp-form" />}>
      <form id="exp-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {!driverApp && !tripId && (
          <Field label="Vehicle" className="sm:col-span-2"><Select required value={f.vehicleId} onChange={set('vehicleId')}><option value="">Choose…</option>{(vehicles ?? []).map((v) => <option key={v.id} value={v.id}>{v.registrationNo} · {v.type}</option>)}</Select></Field>
        )}
        <Field label="Type"><Select value={f.type} onChange={set('type')}>{EXPENSE_TYPES.map((t) => <option key={t} value={t}>{EXPENSE_LABEL[t]}</option>)}</Select></Field>
        <Field label="Amount (₹)"><Input type="number" min={1} required value={f.amount} onChange={set('amount')} /></Field>
        {f.type === 'FUEL' && <Field label="Litres"><Input type="number" min={0} step="any" required value={f.litres} onChange={set('litres')} /></Field>}
        <Field label="Odometer (km)"><Input type="number" min={0} value={f.odometerKm} onChange={set('odometerKm')} /></Field>
        <Field label="Date"><Input type="date" required value={f.date} onChange={set('date')} /></Field>
        <Field label="Paid by"><Select value={f.paymentMethod} onChange={set('paymentMethod')}>{['Cash', 'Fuel card', 'FASTag', 'UPI', 'Company account'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <Field label="Station / vendor" className="sm:col-span-2"><Input value={f.vendor} onChange={set('vendor')} /></Field>
        <Field label="Note" className="sm:col-span-2"><Input value={f.note} onChange={set('note')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Driver payment ────────────────────────────────────────────────────────────
export function DriverPayModal({ driverId, amount, onClose, onSaved }: { driverId?: string; amount?: number; onClose: () => void; onSaved: () => void }) {
  const drivers = useOptions().data?.drivers ?? [];
  const { busy, error, run } = useAction();
  const { f, set } = useForm({ driverId: driverId ?? '', type: 'SALARY', amount: s(amount || ''), date: localDay(), method: 'Bank transfer', reference: '', note: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api('/transport/driver-payments', { method: 'POST', body: { driverId: f.driverId, type: f.type, amount: num(f.amount), date: f.date, method: f.method, reference: orNull(f.reference), note: orNull(f.note) } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Pay driver" footer={<Footer busy={busy} onClose={onClose} form="pay-form" label="Record payment" />}>
      <form id="pay-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Driver" className="sm:col-span-2"><Select required value={f.driverId} onChange={set('driverId')}><option value="">Choose…</option>{drivers.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}</Select></Field>
        <Field label="For"><Select value={f.type} onChange={set('type')}>{PAY_TYPES.map((t) => <option key={t} value={t}>{PAY_LABEL[t]}</option>)}</Select></Field>
        <Field label="Amount (₹)"><Input type="number" min={1} required value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Date"><Input type="date" required value={f.date} onChange={set('date')} /></Field>
        <Field label="Method"><Select value={f.method} onChange={set('method')}>{['Bank transfer', 'UPI', 'Cash', 'Cheque'].map((m) => <option key={m}>{m}</option>)}</Select></Field>
        <Field label="Reference" className="sm:col-span-2"><Input value={f.reference} onChange={set('reference')} placeholder="UTR / cheque no." /></Field>
        <Field label="Note" className="sm:col-span-2"><Input value={f.note} onChange={set('note')} /></Field>
        <p className="text-xs text-slate-500 sm:col-span-2">Also booked as a Finance expense.</p>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Route (lane) ──────────────────────────────────────────────────────────────
export interface RouteInput { id: string; name: string; originName: string; originLat: number | null; originLng: number | null; destName: string; destLat: number | null; destLng: number | null; stops: { name: string; lat?: number | null; lng?: number | null }[]; distanceKm: number | null; durationMin: number | null; distanceSource: string | null; standardRate: number; notes: string | null; isActive: boolean }
export function RouteModal({ route, onClose, onSaved }: { route: RouteInput | null; onClose: () => void; onSaved: () => void }) {
  const hubs = useOptions().data?.hubs ?? [];
  const { busy, error, run } = useAction();
  const { f, set, setF } = useForm({ name: s(route?.name), originName: s(route?.originName), destName: s(route?.destName), standardRate: s(route?.standardRate ?? ''), notes: s(route?.notes), manualKm: route?.distanceSource === 'manual' ? s(route?.distanceKm) : '', isActive: route?.isActive ?? true });
  const [origin, setOrigin] = useState({ lat: route?.originLat ?? null, lng: route?.originLng ?? null });
  const [dest, setDest] = useState({ lat: route?.destLat ?? null, lng: route?.destLng ?? null });
  const [stops, setStops] = useState(route?.stops ?? []);
  const fromHub = (which: 'o' | 'd', id: string) => {
    const h = hubs.find((x) => x.id === id);
    if (!h) return;
    if (which === 'o') { setF((x) => ({ ...x, originName: h.name })); setOrigin({ lat: h.latitude, lng: h.longitude }); }
    else { setF((x) => ({ ...x, destName: h.name })); setDest({ lat: h.latitude, lng: h.longitude }); }
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      name: f.name.trim() || `${f.originName} → ${f.destName}`, originName: f.originName.trim(), originLat: origin.lat, originLng: origin.lng, destName: f.destName.trim(), destLat: dest.lat, destLng: dest.lng,
      stops: stops.filter((x) => x.name.trim()).map((x) => ({ name: x.name.trim(), lat: x.lat ?? null, lng: x.lng ?? null })),
      standardRate: num(f.standardRate) ?? 0, notes: orNull(f.notes), isActive: f.isActive, ...(f.manualKm ? { distanceKm: Number(f.manualKm) } : route?.distanceSource === 'manual' ? { distanceKm: null } : {}),
    };
    const r = await run(() => (route ? api(`/transport/routes/${route.id}`, { method: 'PATCH', body }) : api('/transport/routes', { method: 'POST', body })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} size="lg" title={route ? `Edit ${route.name}` : 'New route'} footer={<Footer busy={busy} onClose={onClose} form="rt-form" label={route ? 'Save & recalculate' : 'Create & calculate distance'} />}>
      <form id="rt-form" onSubmit={submit} className="space-y-4">
        <Field label="Route name"><Input value={f.name} onChange={set('name')} placeholder="Coimbatore → Chennai" /></Field>
        <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
          <Field label="From"><Input required value={f.originName} onChange={set('originName')} /></Field>
          <Field label="Use a branch"><Select value="" onChange={(e) => fromHub('o', e.target.value)}><option value="">—</option>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
          <div className="sm:col-span-2"><LocationPicker value={origin} onChange={setOrigin} label="Origin" /></div>
        </div>
        <div className="space-y-2">
          {stops.map((st, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-slate-200 p-2">
              <Input value={st.name} onChange={(e) => setStops(stops.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder={`Via ${i + 1}`} className="h-8 w-40 text-sm" />
              <LocationPicker value={{ lat: st.lat ?? null, lng: st.lng ?? null }} onChange={(v) => setStops(stops.map((x, j) => (j === i ? { ...x, ...v } : x)))} label="" />
              <button type="button" onClick={() => setStops(stops.filter((_, j) => j !== i))} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <Button type="button" size="sm" variant="ghost" onClick={() => setStops([...stops, { name: '', lat: null, lng: null }])}><Plus className="h-4 w-4" /> Add a stop on the way</Button>
        </div>
        <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
          <Field label="To"><Input required value={f.destName} onChange={set('destName')} /></Field>
          <Field label="Use a branch"><Select value="" onChange={(e) => fromHub('d', e.target.value)}><option value="">—</option>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
          <div className="sm:col-span-2"><LocationPicker value={dest} onChange={setDest} label="Destination" /></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Standard trip rate (₹)"><Input type="number" min={0} value={f.standardRate} onChange={set('standardRate')} /></Field>
          <Field label="Distance (km)" hint="Leave empty to calculate by road"><Input type="number" min={0} value={f.manualKm} onChange={set('manualKm')} /></Field>
          <div className="flex items-end pb-2"><Check checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })}>Active</Check></div>
        </div>
        <Field label="Notes"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

// ── Trip ──────────────────────────────────────────────────────────────────────
export interface TripInput { id: string; routeId: string | null; vehicleId: string | null; driverId: string | null; plannedStart: string | null; plannedEnd: string | null; loadKg: number; freightAmount: number; notes: string | null }
export function TripModal({ trip, shipmentIds, onClose, onSaved }: { trip: TripInput | null; shipmentIds?: string[]; onClose: () => void; onSaved: (id: string) => void }) {
  const opts = useOptions().data;
  const { busy, error, run } = useAction();
  const { f, set, setF } = useForm({
    routeId: s(trip?.routeId), vehicleId: s(trip?.vehicleId), driverId: s(trip?.driverId), plannedStart: toLocalInput(trip?.plannedStart) || toLocalInput(new Date(Date.now() + 3600_000).toISOString()),
    plannedEnd: toLocalInput(trip?.plannedEnd), freightAmount: s(trip?.freightAmount || ''), notes: s(trip?.notes),
  });
  const route = opts?.routes.find((r) => r.id === f.routeId);
  const pickVehicle = (id: string) => {
    const d = opts?.drivers.find((x) => x.vehicleId === id && x.status !== 'ON_LEAVE');
    setF((x) => ({ ...x, vehicleId: id, driverId: x.driverId || d?.id || '' }));
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const end = f.plannedEnd ? fromLocalInput(f.plannedEnd) : route?.durationMin && f.plannedStart ? new Date(new Date(f.plannedStart).getTime() + (route.durationMin + 60) * 60_000).toISOString() : null;
    const body = { routeId: orNull(f.routeId), vehicleId: orNull(f.vehicleId), driverId: orNull(f.driverId), plannedStart: fromLocalInput(f.plannedStart), plannedEnd: end, freightAmount: num(f.freightAmount), notes: orNull(f.notes), ...(trip ? {} : { shipmentIds }) };
    const r = await run(() => (trip ? api<{ id: string }>(`/transport/trips/${trip.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/transport/trips', { method: 'POST', body })));
    if (r) onSaved(r.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={trip ? 'Edit trip' : shipmentIds?.length ? `Plan a trip for ${shipmentIds.length} shipment(s)` : 'Plan a trip'} footer={<Footer busy={busy} onClose={onClose} form="trip-form" />}>
      <form id="trip-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Route (lane)" className="sm:col-span-2" hint={shipmentIds?.length ? 'Optional: stops come from the shipments' : 'Pick a lane, or add shipments to the trip afterwards'}>
          <Select value={f.routeId} onChange={(e) => { const r = opts?.routes.find((x) => x.id === e.target.value); setF((x) => ({ ...x, routeId: e.target.value, freightAmount: x.freightAmount || s(r?.standardRate || '') })); }}>
            <option value="">No fixed route</option>{(opts?.routes ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}{r.distanceKm ? ` · ${Math.round(r.distanceKm)} km` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Vehicle">
          <Select value={f.vehicleId} onChange={(e) => pickVehicle(e.target.value)}>
            <option value="">Assign later</option>
            {(opts?.vehicles ?? []).map((v) => <option key={v.id} value={v.id} disabled={v.status === 'MAINTENANCE'}>{v.registrationNo} · {v.type} · {v.capacityKg.toLocaleString('en-IN')} kg{v.status !== 'AVAILABLE' ? ` (${v.status.toLowerCase().replace('_', ' ')})` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Driver">
          <Select value={f.driverId} onChange={set('driverId')}>
            <option value="">Assign later</option>
            {(opts?.drivers ?? []).map((d) => <option key={d.id} value={d.id} disabled={d.status === 'ON_LEAVE'}>{d.name}{d.status !== 'AVAILABLE' ? ` (${d.status.toLowerCase().replace('_', ' ')})` : ''}</option>)}
          </Select>
        </Field>
        <Field label="Planned start"><Input type="datetime-local" required value={f.plannedStart} onChange={set('plannedStart')} /></Field>
        <Field label="Planned arrival" hint={route?.durationMin ? 'Empty: start + drive time + 1 h' : undefined}><Input type="datetime-local" value={f.plannedEnd} onChange={set('plannedEnd')} /></Field>
        <Field label="Trip freight (₹)" hint="For full-truck jobs billed per trip"><Input type="number" min={0} value={f.freightAmount} onChange={set('freightAmount')} /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Shipment: status, assignment, proof of delivery, failure ─────────────────
export interface ShipmentLite { id: string; number: string; status: ShipmentStatus; receiverName: string; codAmount: number; driver?: { id: string } | null; trip?: { id: string } | null }
export function ShipmentStatusModal({ shipment, onClose, onSaved }: { shipment: ShipmentLite; onClose: () => void; onSaved: () => void }) {
  const hubs = useOptions().data?.hubs ?? [];
  const next = SHIPMENT_NEXT[shipment.status].filter((x) => x !== 'DELIVERED');
  const { busy, error, run } = useAction();
  const { f, set, setF } = useForm({ status: next[0] ?? '', hubId: '', location: '', note: '', failReason: '', internal: false });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api(`/transport/shipments/${shipment.id}/status`, { method: 'POST', body: { status: f.status, hubId: f.status === 'AT_HUB' ? orNull(f.hubId) ?? undefined : undefined, location: orNull(f.location) ?? undefined, note: orNull(f.note) ?? undefined, failReason: f.status === 'FAILED' ? orNull(f.failReason) ?? undefined : undefined, internal: f.internal } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Update ${shipment.number}`} footer={<Footer busy={busy} onClose={onClose} form="st-form" label="Update" />}>
      {next.length === 0 ? <p className="text-sm text-slate-500">No further status changes.</p> : (
        <form id="st-form" onSubmit={submit} className="grid gap-3">
          <Field label="New status"><Select value={f.status} onChange={set('status')}>{next.map((x) => <option key={x} value={x}>{SHIPMENT_LABEL[x]}</option>)}</Select></Field>
          {f.status === 'AT_HUB' && <Field label="At"><Select required value={f.hubId} onChange={set('hubId')}><option value="">Choose…</option>{hubs.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>}
          {f.status === 'FAILED' && <Field label="Reason"><Input required list="fail-reasons" value={f.failReason} onChange={set('failReason')} /><datalist id="fail-reasons">{['Receiver not available', 'Address not found', 'Customer refused', 'COD not ready', 'Premises closed', 'Vehicle breakdown'].map((x) => <option key={x} value={x} />)}</datalist></Field>}
          <Field label="Location (shown on tracking)"><Input value={f.location} onChange={set('location')} placeholder="City / landmark" /></Field>
          <Field label="Note"><Textarea rows={2} value={f.note} onChange={set('note')} /></Field>
          <Check checked={f.internal} onChange={(v) => setF({ ...f, internal: v })}>Internal update (hide from the tracking page)</Check>
          <ErrorNote error={error} />
        </form>
      )}
    </Modal>
  );
}

export function AssignModal({ shipment, onClose, onSaved }: { shipment: ShipmentLite; onClose: () => void; onSaved: () => void }) {
  const drivers = useOptions().data?.drivers ?? [];
  const { busy, error, run } = useAction();
  const [driverId, setDriverId] = useState(shipment.driver?.id ?? '');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api(`/transport/shipments/${shipment.id}/assign`, { method: 'POST', body: { driverId: driverId || null } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Assign ${shipment.number}`} footer={<Footer busy={busy} onClose={onClose} form="as-form" label="Assign" />}>
      <form id="as-form" onSubmit={submit} className="space-y-3">
        <Field label="Driver (pickup / last-mile)"><Select value={driverId} onChange={(e) => setDriverId(e.target.value)}><option value="">Unassigned</option>{drivers.map((d) => <option key={d.id} value={d.id} disabled={d.status === 'ON_LEAVE'}>{d.name} · {d.phone}{d.status !== 'AVAILABLE' ? ` (${d.status.toLowerCase().replace('_', ' ')})` : ''}</option>)}</Select></Field>
        <p className="text-xs text-slate-500">To move it on a truck between cities, add it to a trip from Trips.</p>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

/** Proof of delivery: receiver name, signature, photo, COD. `driverApp` uses the driver routes. */
export function PodModal({ shipment, driverApp, requireSignature = true, requirePhoto = false, onClose, onSaved }: { shipment: ShipmentLite; driverApp?: boolean; requireSignature?: boolean; requirePhoto?: boolean; onClose: () => void; onSaved: () => void }) {
  const { busy, error, setError, run } = useAction();
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [sig, setSig] = useState<string | null>(null);
  const [cod, setCod] = useState(false);
  const [photo, setPhoto] = useState<{ id: string; preview: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const base = driverApp ? '/transport/driver/shipments' : '/transport/shipments';
  async function uploadPhoto(file: File) {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (!driverApp) {
        form.append('entityType', 'SHIPMENT');
        form.append('entityId', shipment.id);
        form.append('docType', 'POD_PHOTO');
        form.append('sharedWithClient', 'true');
      }
      const doc = await apiUpload<{ id: string }>(driverApp ? `/transport/driver/shipments/${shipment.id}/photo` : '/transport/documents', form);
      setPhoto({ id: doc.id, preview: URL.createObjectURL(file) });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }
  function position(): Promise<{ lat?: number; lng?: number }> {
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({});
      navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), () => resolve({}), { timeout: 5000, maximumAge: 60_000 });
    });
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (requireSignature && !sig) return setError('Get the receiver to sign');
    if (requirePhoto && !photo) return setError('Take a delivery photo');
    const at = await position();
    const r = await run(() => api(`${base}/${shipment.id}/deliver`, { method: 'POST', body: { podName: name.trim(), podSignature: sig ?? undefined, podNote: note.trim() || undefined, podPhotoId: photo?.id, codCollected: shipment.codAmount > 0 ? cod : undefined, ...at } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Deliver ${shipment.number}`} footer={<Footer busy={busy || uploading} onClose={onClose} form="pod-form" label="Confirm delivery" />}>
      <form id="pod-form" onSubmit={submit} className="space-y-3">
        <Field label="Received by"><Input required value={name} onChange={(e) => setName(e.target.value)} placeholder={shipment.receiverName} /></Field>
        <Field label={`Signature${requireSignature ? '' : ' (optional)'}`}><SignaturePad onChange={setSig} /></Field>
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Camera className="h-4 w-4" /> {uploading ? 'Uploading…' : photo ? 'Retake photo' : `Delivery photo${requirePhoto ? '' : ' (optional)'}`}
            <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && uploadPhoto(e.target.files[0])} />
          </label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photo && <img src={photo.preview} alt="Delivery" className="h-14 w-14 rounded-lg object-cover" />}
        </div>
        {shipment.codAmount > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <Check checked={cod} onChange={setCod}>Collected cash on delivery: <b>₹{shipment.codAmount.toLocaleString('en-IN')}</b></Check>
          </div>
        )}
        <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Left with security, 2 cartons dented…" /></Field>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

export function FailModal({ shipment, driverApp, onClose, onSaved }: { shipment: ShipmentLite; driverApp?: boolean; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState('Receiver not available');
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => (driverApp
      ? api(`/transport/driver/shipments/${shipment.id}/fail`, { method: 'POST', body: { reason } })
      : api(`/transport/shipments/${shipment.id}/status`, { method: 'POST', body: { status: 'FAILED', failReason: reason } })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={`Couldn't deliver ${shipment.number}`} footer={<Footer busy={busy} onClose={onClose} form="fail-form" label="Record failed attempt" />}>
      <form id="fail-form" onSubmit={submit} className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          {['Receiver not available', 'Address not found', 'Customer refused', 'COD not ready', 'Premises closed', 'Vehicle breakdown'].map((r) => (
            <label key={r} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /> {r}</label>
          ))}
        </div>
        <Field label="Or type the reason"><Input required value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

// ── Freight ───────────────────────────────────────────────────────────────────
export interface FreightInput {
  id: string; customerId: string | null; mode: Mode; direction: string; incoterm: string | null; carrier: string | null; vesselFlight: string | null; voyageNo: string | null; blAwbNo: string | null;
  originPort: string; destinationPort: string; pickupAddress: string | null; deliveryAddress: string | null; cutoffDate: string | null; etd: string | null; eta: string | null; atd: string | null; ata: string | null;
  commodity: string | null; cargoDescription: string | null; hsCode: string | null; packages: number; grossWeightKg: number; volumeCbm: number; hazardous: boolean;
  freightCharge: number; otherCharges: number; costAmount: number; taxRate: number; notes: string | null; status: FreightStatus;
}
export function FreightModal({ booking, onClose, onSaved }: { booking: FreightInput | null; onClose: () => void; onSaved: (id: string) => void }) {
  const customers = useOptions().data?.customers ?? [];
  const { busy, error, run } = useAction();
  const b = booking;
  const { f, set, setF } = useForm({
    customerId: s(b?.customerId), mode: b?.mode ?? 'SEA', direction: b?.direction ?? 'EXPORT', incoterm: s(b?.incoterm), carrier: s(b?.carrier), vesselFlight: s(b?.vesselFlight), voyageNo: s(b?.voyageNo), blAwbNo: s(b?.blAwbNo),
    originPort: s(b?.originPort), destinationPort: s(b?.destinationPort), pickupAddress: s(b?.pickupAddress), deliveryAddress: s(b?.deliveryAddress), cutoffDate: toLocalInput(b?.cutoffDate),
    etd: toLocalInput(b?.etd), eta: toLocalInput(b?.eta), atd: toLocalInput(b?.atd), ata: toLocalInput(b?.ata), commodity: s(b?.commodity), cargoDescription: s(b?.cargoDescription), hsCode: s(b?.hsCode),
    packages: s(b?.packages || ''), grossWeightKg: s(b?.grossWeightKg || ''), volumeCbm: s(b?.volumeCbm || ''), hazardous: b?.hazardous ?? false, freightCharge: s(b?.freightCharge || ''),
    otherCharges: s(b?.otherCharges || ''), costAmount: s(b?.costAmount || ''), taxRate: s(b?.taxRate ?? 18), notes: s(b?.notes), status: b?.status ?? 'BOOKED',
  });
  const t = (v: string) => (v ? fromLocalInput(v) : null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = {
      customerId: orNull(f.customerId), mode: f.mode, direction: f.direction, incoterm: orNull(f.incoterm), carrier: orNull(f.carrier), vesselFlight: orNull(f.vesselFlight), voyageNo: orNull(f.voyageNo),
      blAwbNo: orNull(f.blAwbNo), originPort: f.originPort.trim(), destinationPort: f.destinationPort.trim(), pickupAddress: orNull(f.pickupAddress), deliveryAddress: orNull(f.deliveryAddress),
      cutoffDate: t(f.cutoffDate), etd: t(f.etd), eta: t(f.eta), atd: t(f.atd), ata: t(f.ata), commodity: orNull(f.commodity), cargoDescription: orNull(f.cargoDescription), hsCode: orNull(f.hsCode),
      packages: num(f.packages) ?? 0, grossWeightKg: num(f.grossWeightKg) ?? 0, volumeCbm: num(f.volumeCbm) ?? 0, hazardous: f.hazardous, freightCharge: num(f.freightCharge) ?? 0,
      otherCharges: num(f.otherCharges) ?? 0, costAmount: num(f.costAmount) ?? 0, taxRate: num(f.taxRate) ?? 18, notes: orNull(f.notes), ...(b ? {} : { status: f.status }),
    };
    const r = await run(() => (b ? api<{ id: string }>(`/transport/freight/${b.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/transport/freight', { method: 'POST', body })));
    if (r) onSaved(r.id);
  }
  const air = f.mode === 'AIR';
  return (
    <Modal open onClose={onClose} size="lg" title={b ? `Edit ${b.originPort} → ${b.destinationPort}` : 'New freight booking'} footer={<Footer busy={busy} onClose={onClose} form="frt-form" />}>
      <form id="frt-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <Field label="Customer" className="sm:col-span-2"><Select value={f.customerId} onChange={set('customerId')}><option value="">—</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        {!b && <Field label="Stage"><Select value={f.status} onChange={set('status')}><option value="ENQUIRY">Enquiry / quote</option><option value="BOOKED">Booked</option></Select></Field>}
        <Field label="Mode"><Select value={f.mode} onChange={set('mode')}>{(Object.keys(MODE_LABEL) as Mode[]).map((m) => <option key={m} value={m}>{MODE_LABEL[m]}</option>)}</Select></Field>
        <Field label="Direction"><Select value={f.direction} onChange={set('direction')}><option value="EXPORT">Export</option><option value="IMPORT">Import</option><option value="DOMESTIC">Domestic</option></Select></Field>
        <Field label="Incoterm"><Input list="incoterms" value={f.incoterm} onChange={set('incoterm')} /><datalist id="incoterms">{['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DDP'].map((x) => <option key={x} value={x} />)}</datalist></Field>
        <Field label={air ? 'Origin airport' : 'Port of loading'}><Input required value={f.originPort} onChange={set('originPort')} placeholder={air ? 'Coimbatore (CJB)' : 'Chennai (INMAA)'} /></Field>
        <Field label={air ? 'Destination airport' : 'Port of discharge'}><Input required value={f.destinationPort} onChange={set('destinationPort')} /></Field>
        <Field label="Carrier"><Input value={f.carrier} onChange={set('carrier')} placeholder={air ? 'Emirates SkyCargo' : 'MSC / Maersk'} /></Field>
        <Field label={air ? 'Flight' : 'Vessel'}><Input value={f.vesselFlight} onChange={set('vesselFlight')} /></Field>
        <Field label="Voyage"><Input value={f.voyageNo} onChange={set('voyageNo')} /></Field>
        <Field label={air ? 'AWB no.' : 'BL no.'}><Input value={f.blAwbNo} onChange={set('blAwbNo')} /></Field>
        <Field label="Cut-off"><Input type="datetime-local" value={f.cutoffDate} onChange={set('cutoffDate')} /></Field>
        <Field label="ETD"><Input type="datetime-local" value={f.etd} onChange={set('etd')} /></Field>
        <Field label="ETA"><Input type="datetime-local" value={f.eta} onChange={set('eta')} /></Field>
        {b && <Field label="Actual departure"><Input type="datetime-local" value={f.atd} onChange={set('atd')} /></Field>}
        {b && <Field label="Actual arrival"><Input type="datetime-local" value={f.ata} onChange={set('ata')} /></Field>}
        <Field label="Commodity"><Input value={f.commodity} onChange={set('commodity')} /></Field>
        <Field label="HS code"><Input value={f.hsCode} onChange={set('hsCode')} /></Field>
        <Field label="Packages"><Input type="number" min={0} value={f.packages} onChange={set('packages')} /></Field>
        <Field label="Gross weight (kg)"><Input type="number" min={0} step="any" value={f.grossWeightKg} onChange={set('grossWeightKg')} /></Field>
        <Field label="Volume (m³)"><Input type="number" min={0} step="any" value={f.volumeCbm} onChange={set('volumeCbm')} /></Field>
        <div className="flex items-end pb-2"><Check checked={f.hazardous} onChange={(v) => setF({ ...f, hazardous: v })}>Hazardous (DG)</Check></div>
        <Field label="Cargo description" className="sm:col-span-3"><Textarea rows={2} value={f.cargoDescription} onChange={set('cargoDescription')} /></Field>
        <Field label="Freight charge (₹)"><Input type="number" min={0} value={f.freightCharge} onChange={set('freightCharge')} /></Field>
        <Field label="Other charges (₹)"><Input type="number" min={0} value={f.otherCharges} onChange={set('otherCharges')} /></Field>
        <Field label="GST %"><Input type="number" min={0} max={100} step="any" value={f.taxRate} onChange={set('taxRate')} /></Field>
        <Field label="Carrier cost (₹)" hint="What you pay the line / airline"><Input type="number" min={0} value={f.costAmount} onChange={set('costAmount')} /></Field>
        <Field label="Pickup address" className="sm:col-span-2"><Input value={f.pickupAddress} onChange={set('pickupAddress')} /></Field>
        <Field label="Delivery address" className="sm:col-span-3"><Input value={f.deliveryAddress} onChange={set('deliveryAddress')} /></Field>
        <Field label="Notes" className="sm:col-span-3"><Textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function FreightStatusModal({ bookingId, current, onClose, onSaved }: { bookingId: string; current: FreightStatus; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const idx = FREIGHT_STATUSES.indexOf(current);
  const { f, set } = useForm({ status: FREIGHT_STATUSES[Math.min(idx + 1, FREIGHT_STATUSES.length - 2)], location: '', note: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api(`/transport/freight/${bookingId}/status`, { method: 'POST', body: { status: f.status, location: orNull(f.location) ?? undefined, note: orNull(f.note) ?? undefined } }));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Update booking status" footer={<Footer busy={busy} onClose={onClose} form="fst-form" label="Update" />}>
      <form id="fst-form" onSubmit={submit} className="space-y-3">
        <Field label="Status"><Select value={f.status} onChange={set('status')}>{FREIGHT_STATUSES.filter((x) => x !== current).map((x) => <option key={x} value={x}>{FREIGHT_LABEL[x]}</option>)}</Select></Field>
        <Field label="Location"><Input value={f.location} onChange={set('location')} /></Field>
        <Field label="Note"><Input value={f.note} onChange={set('note')} /></Field>
        <p className="text-xs text-slate-500">The matching milestone is ticked automatically.</p>
        <ErrorNote error={error} />
      </form>
    </Modal>
  );
}

export interface ContainerInput { id: string; number: string; type: string; sealNo: string | null; tareKg: number | null; grossKg: number | null; packages: number | null; status: string }
export function ContainerModal({ bookingId, container, onClose, onSaved }: { bookingId: string; container: ContainerInput | null; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const c = container;
  const { f, set } = useForm({ number: s(c?.number), type: c?.type ?? '40HC', sealNo: s(c?.sealNo), tareKg: s(c?.tareKg), grossKg: s(c?.grossKg), packages: s(c?.packages), status: c?.status ?? 'PLANNED' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { number: f.number.trim(), type: f.type, sealNo: orNull(f.sealNo), tareKg: numOrNull(f.tareKg), grossKg: numOrNull(f.grossKg), packages: numOrNull(f.packages), status: f.status };
    const r = await run(() => (c ? api(`/transport/freight/${bookingId}/containers/${c.id}`, { method: 'PATCH', body }) : api(`/transport/freight/${bookingId}/containers`, { method: 'POST', body })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={c ? `Container ${c.number}` : 'Add container'} footer={<Footer busy={busy} onClose={onClose} form="ctr-form" />}>
      <form id="ctr-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Container no."><Input required value={f.number} onChange={set('number')} placeholder="MSCU1234567" className="uppercase" /></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}>{CONTAINER_TYPES.map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Seal no."><Input value={f.sealNo} onChange={set('sealNo')} /></Field>
        <Field label="Status"><Select value={f.status} onChange={set('status')}>{CONTAINER_STATUSES.map((x) => <option key={x} value={x}>{x.charAt(0) + x.slice(1).toLowerCase().replace('_', ' ')}</option>)}</Select></Field>
        <Field label="Tare (kg)"><Input type="number" min={0} value={f.tareKg} onChange={set('tareKg')} /></Field>
        <Field label="Gross (kg)"><Input type="number" min={0} value={f.grossKg} onChange={set('grossKg')} /></Field>
        <Field label="Packages"><Input type="number" min={0} value={f.packages} onChange={set('packages')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export interface MilestoneInput { id: string; title: string; location: string | null; plannedAt: string | null; actualAt: string | null; note: string | null }
export function MilestoneModal({ bookingId, milestone, onClose, onSaved }: { bookingId: string; milestone: MilestoneInput | null; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const m = milestone;
  const { f, set } = useForm({ title: s(m?.title), location: s(m?.location), plannedAt: toLocalInput(m?.plannedAt), actualAt: toLocalInput(m?.actualAt), note: s(m?.note) });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { title: f.title.trim(), location: orNull(f.location), plannedAt: f.plannedAt ? fromLocalInput(f.plannedAt) : null, actualAt: f.actualAt ? fromLocalInput(f.actualAt) : null, note: orNull(f.note) };
    const r = await run(() => (m ? api(`/transport/freight/${bookingId}/milestones/${m.id}`, { method: 'PATCH', body }) : api(`/transport/freight/${bookingId}/milestones`, { method: 'POST', body })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={m ? 'Edit milestone' : 'Add milestone'} footer={<Footer busy={busy} onClose={onClose} form="ms-form" />}>
      <form id="ms-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Milestone" className="sm:col-span-2"><Input required value={f.title} onChange={set('title')} /></Field>
        <Field label="Planned"><Input type="datetime-local" value={f.plannedAt} onChange={set('plannedAt')} /></Field>
        <Field label="Done at"><Input type="datetime-local" value={f.actualAt} onChange={set('actualAt')} /></Field>
        <Field label="Location" className="sm:col-span-2"><Input value={f.location} onChange={set('location')} /></Field>
        <Field label="Note" className="sm:col-span-2"><Input value={f.note} onChange={set('note')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Enquiry ───────────────────────────────────────────────────────────────────
export interface EnquiryInput { id: string; customerId: string | null; shipmentId: string | null; name: string; phone: string | null; email: string | null; channel: string; type: string; subject: string; message: string | null; priority: string; assignedUserId: string | null }
export function EnquiryModal({ enquiry, preset, onClose, onSaved }: { enquiry: EnquiryInput | null; preset?: { customerId?: string; shipmentId?: string; type?: string }; onClose: () => void; onSaved: (id: string) => void }) {
  const opts = useOptions().data;
  const { busy, error, run } = useAction();
  const q = enquiry;
  const { f, set, setF } = useForm({
    customerId: q?.customerId ?? preset?.customerId ?? '', shipmentId: q?.shipmentId ?? preset?.shipmentId ?? '', name: s(q?.name), phone: s(q?.phone), email: s(q?.email), channel: q?.channel ?? 'PHONE',
    type: q?.type ?? preset?.type ?? 'QUOTE', subject: s(q?.subject), message: s(q?.message), priority: q?.priority ?? 'NORMAL', assignedUserId: s(q?.assignedUserId),
  });
  const pickCustomer = (id: string) => {
    const c = opts?.customers.find((x) => x.id === id);
    setF((x) => ({ ...x, customerId: id, name: x.name || c?.name || '', phone: x.phone || c?.phone || '' }));
  };
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { customerId: orNull(f.customerId), shipmentId: orNull(f.shipmentId), name: f.name.trim(), phone: orNull(f.phone), email: orNull(f.email), channel: f.channel, type: f.type, subject: f.subject.trim(), message: orNull(f.message), priority: f.priority, assignedUserId: orNull(f.assignedUserId) };
    const r = await run(() => (q ? api<{ id: string }>(`/transport/enquiries/${q.id}`, { method: 'PATCH', body }) : api<{ id: string }>('/transport/enquiries', { method: 'POST', body })));
    if (r) onSaved(r.id);
  }
  return (
    <Modal open onClose={onClose} size="lg" title={q ? `Edit ${q.subject}` : 'Log enquiry'} footer={<Footer busy={busy} onClose={onClose} form="enq-form" />}>
      <form id="enq-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <Field label="Customer" className="sm:col-span-2"><Select value={f.customerId} onChange={(e) => pickCustomer(e.target.value)}><option value="">New / walk-in</option>{(opts?.customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Type"><Select value={f.type} onChange={set('type')}>{ENQUIRY_TYPES.map((t) => <option key={t} value={t}>{ENQUIRY_LABEL[t]}</option>)}</Select></Field>
        <Field label="Contact name"><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><Input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Subject" className="sm:col-span-3"><Input required value={f.subject} onChange={set('subject')} /></Field>
        <Field label="Details" className="sm:col-span-3"><Textarea rows={3} value={f.message} onChange={set('message')} /></Field>
        <Field label="Channel"><Select value={f.channel} onChange={set('channel')}>{CHANNELS.map((c) => <option key={c} value={c}>{c.charAt(0) + c.slice(1).toLowerCase().replace('_', '-')}</option>)}</Select></Field>
        <Field label="Priority"><Select value={f.priority} onChange={set('priority')}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option></Select></Field>
        <Field label="Assign to"><Select value={f.assignedUserId} onChange={set('assignedUserId')}><option value="">—</option>{(opts?.people ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <div className="sm:col-span-3"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Warehouse stock ───────────────────────────────────────────────────────────
export interface ItemInput { id: string; hubId: string; customerId: string | null; sku: string; name: string; unit: string; location: string | null; reorderLevel: number; weightKg: number | null; notes: string | null; quantity: number }
export function ItemModal({ item, hubId, onClose, onSaved }: { item: ItemInput | null; hubId?: string; onClose: () => void; onSaved: () => void }) {
  const opts = useOptions().data;
  const { busy, error, run } = useAction();
  const i = item;
  const { f, set } = useForm({ hubId: i?.hubId ?? hubId ?? '', customerId: s(i?.customerId), sku: s(i?.sku), name: s(i?.name), unit: i?.unit ?? 'pcs', location: s(i?.location), reorderLevel: s(i?.reorderLevel || ''), weightKg: s(i?.weightKg), notes: s(i?.notes), openingQty: '' });
  const warehouses = (opts?.hubs ?? []).filter((h) => h.type === 'WAREHOUSE' || h.type === 'DEPOT' || h.id === f.hubId);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { customerId: orNull(f.customerId), sku: f.sku.trim(), name: f.name.trim(), unit: f.unit.trim() || 'pcs', location: orNull(f.location), reorderLevel: num(f.reorderLevel) ?? 0, weightKg: numOrNull(f.weightKg), notes: orNull(f.notes) };
    const r = await run(() => (i ? api(`/transport/warehouse/items/${i.id}`, { method: 'PATCH', body }) : api('/transport/warehouse/items', { method: 'POST', body: { ...body, hubId: f.hubId, openingQty: num(f.openingQty) } })));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title={i ? `Edit ${i.sku}` : 'Add stock item'} footer={<Footer busy={busy} onClose={onClose} form="itm-form" />}>
      <form id="itm-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        {!i && <Field label="Warehouse" className="sm:col-span-2"><Select required value={f.hubId} onChange={set('hubId')}><option value="">Choose…</option>{warehouses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>}
        <Field label="Owner (client)" className="sm:col-span-2"><Select value={f.customerId} onChange={set('customerId')}><option value="">Own stock</option>{(opts?.customers ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="SKU"><Input required value={f.sku} onChange={set('sku')} className="uppercase" /></Field>
        <Field label="Unit"><Input value={f.unit} onChange={set('unit')} list="units" /><datalist id="units">{['pcs', 'carton', 'pallet', 'roll', 'bag', 'kg', 'drum'].map((u) => <option key={u} value={u} />)}</datalist></Field>
        <Field label="Item" className="sm:col-span-2"><Input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Bin / rack"><Input value={f.location} onChange={set('location')} placeholder="A-03-2" /></Field>
        <Field label="Reorder / alert below"><Input type="number" min={0} value={f.reorderLevel} onChange={set('reorderLevel')} /></Field>
        <Field label="Weight per unit (kg)"><Input type="number" min={0} step="any" value={f.weightKg} onChange={set('weightKg')} /></Field>
        {!i && <Field label="Opening quantity"><Input type="number" min={0} step="any" value={f.openingQty} onChange={set('openingQty')} /></Field>}
        <Field label="Notes" className="sm:col-span-2"><Input value={f.notes} onChange={set('notes')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

export function MovementModal({ item, onClose, onSaved }: { item: ItemInput; onClose: () => void; onSaved: () => void }) {
  const { busy, error, run } = useAction();
  const { f, set } = useForm({ type: 'IN', quantity: '', toLocation: '', reference: '', note: '' });
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const r = await run(() => api('/transport/warehouse/movements', { method: 'POST', body: { itemId: item.id, type: f.type, quantity: num(f.quantity) ?? 0, toLocation: orNull(f.toLocation) ?? undefined, reference: orNull(f.reference) ?? undefined, note: orNull(f.note) ?? undefined } }));
    if (r) onSaved();
  }
  const labels: Record<string, string> = { IN: 'Goods received', OUT: 'Goods dispatched', TRANSFER: 'Move to another bin', ADJUST: 'Stock count (set quantity)' };
  return (
    <Modal open onClose={onClose} title={`${item.sku}: ${item.name}`} footer={<Footer busy={busy} onClose={onClose} form="mv-form" label="Record" />}>
      <form id="mv-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <p className="text-sm text-slate-500 sm:col-span-2">In stock: <b className="text-slate-800">{item.quantity} {item.unit}</b>{item.location ? ` · bin ${item.location}` : ''}</p>
        <Field label="Movement" className="sm:col-span-2"><Select value={f.type} onChange={set('type')}>{Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        {f.type !== 'TRANSFER' && <Field label={f.type === 'ADJUST' ? 'Counted quantity' : 'Quantity'}><Input type="number" min={0} step="any" required value={f.quantity} onChange={set('quantity')} /></Field>}
        {f.type === 'TRANSFER' && <Field label="New bin / rack"><Input required value={f.toLocation} onChange={set('toLocation')} /></Field>}
        <Field label="Reference"><Input value={f.reference} onChange={set('reference')} placeholder="GRN / DO no." /></Field>
        <Field label="Note" className="sm:col-span-2"><Input value={f.note} onChange={set('note')} /></Field>
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}

// ── Documents ─────────────────────────────────────────────────────────────────
export function DocumentModal({ entityType, entityId, onClose, onSaved }: { entityType: 'VEHICLE' | 'DRIVER' | 'SHIPMENT' | 'FREIGHT' | 'TRIP'; entityId: string; onClose: () => void; onSaved: () => void }) {
  const types = DOCS_FOR[entityType];
  const { busy, error, run } = useAction();
  const [file, setFile] = useState<File | null>(null);
  const { f, set, setF } = useForm({ docType: types[0], name: '', number: '', expiresOn: '', sharedWithClient: entityType === 'SHIPMENT' || entityType === 'FREIGHT' });
  const expiring = useMemo(() => ['RC', 'INSURANCE', 'PERMIT', 'FITNESS', 'PUC', 'LICENCE', 'EWAY_BILL'].includes(f.docType), [f.docType]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const form = new FormData();
    if (file) form.append('file', file);
    form.append('entityType', entityType);
    form.append('entityId', entityId);
    form.append('docType', f.docType);
    if (f.name.trim()) form.append('name', f.name.trim());
    if (f.number.trim()) form.append('number', f.number.trim());
    if (f.expiresOn) form.append('expiresOn', f.expiresOn);
    form.append('sharedWithClient', String(f.sharedWithClient));
    const r = await run(() => apiUpload('/transport/documents', form));
    if (r) onSaved();
  }
  return (
    <Modal open onClose={onClose} title="Add document" footer={<Footer busy={busy} onClose={onClose} form="doc-form" label="Save" />}>
      <form id="doc-form" onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="Document"><Select value={f.docType} onChange={set('docType')}>{types.map((t) => <option key={t} value={t}>{DOC_LABEL[t]}</option>)}</Select></Field>
        <Field label="Number"><Input value={f.number} onChange={set('number')} /></Field>
        {expiring && <Field label="Valid until" hint="Reminders are sent before it expires"><Input type="date" value={f.expiresOn} onChange={set('expiresOn')} /></Field>}
        <Field label="Title"><Input value={f.name} onChange={set('name')} placeholder="Optional" /></Field>
        <Field label="File (PDF, image, Word, Excel · up to 15 MB)" className="sm:col-span-2" hint="Optional: you can record just the number and expiry">
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-sm file:font-medium" />
        </Field>
        {(entityType === 'SHIPMENT' || entityType === 'FREIGHT') && <div className="sm:col-span-2"><Check checked={f.sharedWithClient} onChange={(v) => setF({ ...f, sharedWithClient: v })}>Show in the client portal</Check></div>}
        <div className="sm:col-span-2"><ErrorNote error={error} /></div>
      </form>
    </Modal>
  );
}
