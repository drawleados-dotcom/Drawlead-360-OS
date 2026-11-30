// Car & Motorcycle OS — API shapes and labels (mirrors apps/api/src/automotive).

export type VehicleType = 'CAR' | 'MOTORCYCLE' | 'SCOOTER' | 'COMMERCIAL';
export type JobStatus =
  | 'RECEIVED'
  | 'INSPECTION'
  | 'ESTIMATE_SENT'
  | 'APPROVED'
  | 'REJECTED'
  | 'IN_PROGRESS'
  | 'WAITING_PARTS'
  | 'QUALITY_CHECK'
  | 'READY'
  | 'DELIVERED'
  | 'CANCELLED';
export type ApptStatus = 'BOOKED' | 'CONFIRMED' | 'CHECKED_IN' | 'NO_SHOW' | 'CANCELLED';

export const VEHICLE_LABEL: Record<VehicleType, string> = { CAR: 'Car', MOTORCYCLE: 'Motorcycle', SCOOTER: 'Scooter', COMMERCIAL: 'Commercial' };

export const JOB_LABEL: Record<JobStatus, string> = {
  RECEIVED: 'Received',
  INSPECTION: 'Inspection',
  ESTIMATE_SENT: 'Awaiting approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  IN_PROGRESS: 'In progress',
  WAITING_PARTS: 'Waiting for parts',
  QUALITY_CHECK: 'Quality check',
  READY: 'Ready for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

/** Tailwind classes per job status (chip + board column accent). */
export const JOB_TONE: Record<JobStatus, { chip: string; dot: string }> = {
  RECEIVED: { chip: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  INSPECTION: { chip: 'bg-indigo-50 text-indigo-700', dot: 'bg-indigo-500' },
  ESTIMATE_SENT: { chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500' },
  APPROVED: { chip: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500' },
  REJECTED: { chip: 'bg-red-50 text-red-700', dot: 'bg-red-500' },
  IN_PROGRESS: { chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-600' },
  WAITING_PARTS: { chip: 'bg-orange-50 text-orange-700', dot: 'bg-orange-500' },
  QUALITY_CHECK: { chip: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500' },
  READY: { chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  DELIVERED: { chip: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-700' },
  CANCELLED: { chip: 'bg-slate-100 text-slate-400 line-through', dot: 'bg-slate-300' },
};

/** The workflow, in order, for the progress stepper. */
export const FLOW: { key: string; label: string; statuses: JobStatus[] }[] = [
  { key: 'in', label: 'Check-in', statuses: ['RECEIVED', 'INSPECTION'] },
  { key: 'est', label: 'Estimate', statuses: ['ESTIMATE_SENT', 'REJECTED'] },
  { key: 'ok', label: 'Approved', statuses: ['APPROVED'] },
  { key: 'work', label: 'Repair', statuses: ['IN_PROGRESS', 'WAITING_PARTS'] },
  { key: 'qc', label: 'Quality check', statuses: ['QUALITY_CHECK'] },
  { key: 'ready', label: 'Ready', statuses: ['READY'] },
  { key: 'done', label: 'Delivered', statuses: ['DELIVERED'] },
];
export const flowIndex = (s: JobStatus) => FLOW.findIndex((f) => f.statuses.includes(s));

export const APPT_LABEL: Record<ApptStatus, string> = { BOOKED: 'Booked', CONFIRMED: 'Confirmed', CHECKED_IN: 'Checked in', NO_SHOW: 'No-show', CANCELLED: 'Cancelled' };
export const APPT_TONE: Record<ApptStatus, string> = {
  BOOKED: 'bg-slate-100 text-slate-700',
  CONFIRMED: 'bg-sky-50 text-sky-700',
  CHECKED_IN: 'bg-emerald-50 text-emerald-700',
  NO_SHOW: 'bg-red-50 text-red-700',
  CANCELLED: 'bg-slate-100 text-slate-400 line-through',
};

export interface ServiceType {
  name: string;
  labour: number;
  minutes: number;
}
export interface AutoSettings {
  services: ServiceType[];
  labourRate: number;
  taxRate: number;
  requireApproval: boolean;
  bays: number;
  slotMinutes: number;
  openHour: number;
  closeHour: number;
  serviceIntervalDays: number;
  qcChecklist: string[];
  paymentInstructions: string;
}

export interface Person {
  id: string;
  name: string;
  role: string;
  roleSlug: string;
  openJobs: number;
}

export interface VehicleLite {
  id: string;
  regNumber: string;
  type: VehicleType;
  make: string;
  model: string;
}

export interface Vehicle extends VehicleLite {
  customerId: string;
  variant: string | null;
  year: number | null;
  fuel: string | null;
  transmission: string | null;
  color: string | null;
  vin: string | null;
  engineNumber: string | null;
  odometer: number;
  insuranceExpiry: string | null;
  lastServiceAt: string | null;
  nextServiceDate: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface VehicleRow extends Vehicle {
  customer: { id: string; name: string; phone: string | null };
  openJob: { id: string; number: string; status: JobStatus } | null;
  visits: number;
}

export interface CustomerRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  createdAt: string;
  autoVehicles: VehicleLite[];
  jobCards: number;
  lastVisit: string | null;
  outstanding: number;
  hasPortal: boolean;
}

export interface JobLine {
  id: string;
  kind: 'LABOUR' | 'PART';
  description: string;
  itemId: string | null;
  quantity: number;
  rate: number;
  amount: number;
  issuedQty: number;
  done: boolean;
  item: { id: string; name: string; sku: string | null; quantity: number; unit: string } | null;
}

export interface JobEvent {
  id: string;
  action: string;
  status: string | null;
  note: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface JobRow {
  id: string;
  number: string;
  status: JobStatus;
  createdAt: string;
  promisedAt: string | null;
  total: number;
  complaints: string;
  vehicle: VehicleLite;
  customer: { id: string; name: string; phone: string | null };
  mechanic: string | null;
  advisor: string | null;
  tasks: { total: number; done: number };
  overdue: boolean;
  invoice: { id: string; number: string; status: string; total: number; amountPaid: number } | null;
}

export interface JobCard {
  id: string;
  number: string;
  status: JobStatus;
  statusLabel: string;
  odometerIn: number;
  fuelLevel: string | null;
  complaints: string;
  inspectionNotes: string | null;
  advisorUserId: string | null;
  mechanicUserId: string | null;
  promisedAt: string | null;
  discount: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  estimateRevision: number;
  approvedAt: string | null;
  approvedBy: string | null;
  qc: { items: { label: string; ok: boolean }[]; remarks: string | null; passed: boolean } | null;
  qcAt: string | null;
  completedAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  vehicle: Vehicle;
  customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null };
  appointment: { id: string; scheduledAt: string; service: string } | null;
  lines: JobLine[];
  events: JobEvent[];
  invoice: {
    id: string;
    number: string;
    status: string;
    issueDate: string;
    total: number;
    amountPaid: number;
    payments: { id: string; amount: number; date: string; method: string | null; reference: string | null }[];
  } | null;
  mechanic: string | null;
  advisor: string | null;
  qcBy: string | null;
  deliveredBy: string | null;
  outstanding: number;
  requireApproval: boolean;
  qcChecklist: string[];
  workshop: { name: string; phone: string | null; address: string | null; paymentInstructions: string };
}

export interface Appointment {
  id: string;
  scheduledAt: string;
  service: string;
  notes: string | null;
  status: ApptStatus;
  source: 'STAFF' | 'PORTAL';
  advisor: string | null;
  customer: { id: string; name: string; phone: string | null };
  vehicle: VehicleLite;
  jobCard: { id: string; number: string; status: JobStatus } | null;
}

export interface Slots {
  date: string;
  bays: number;
  slotMinutes: number;
  slots: { time: string; at: string; booked: number; free: number; past: boolean }[];
}

export interface Part {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCost: number;
  isActive: boolean;
  value: number;
  lowStock: boolean;
  outOfStock: boolean;
  used30d: number;
}

export const isBike = (t: VehicleType) => t === 'MOTORCYCLE' || t === 'SCOOTER';

/** "TN37CK4521" → "TN 37 CK 4521" for display. */
export function fmtReg(reg: string): string {
  const m = /^([A-Z]{2})(\d{1,2})([A-Z]{0,3})(\d{1,4})$/.exec(reg);
  return m ? [m[1], m[2], m[3], m[4]].filter(Boolean).join(' ') : reg;
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function ago(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}
