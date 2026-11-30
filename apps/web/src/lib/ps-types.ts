// Property Services OS — API shapes and labels (mirrors apps/api/src/property-services).

export type PsStatus = 'REQUESTED' | 'QUOTED' | 'ACCEPTED' | 'DECLINED' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export const PS_LABEL: Record<PsStatus, string> = {
  REQUESTED: 'New request',
  QUOTED: 'Quote sent',
  ACCEPTED: 'Accepted',
  DECLINED: 'Declined',
  SCHEDULED: 'Scheduled',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export const PS_TONE: Record<PsStatus, { chip: string; dot: string; bar: string }> = {
  REQUESTED: { chip: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400', bar: 'border-l-slate-400' },
  QUOTED: { chip: 'bg-amber-50 text-amber-800', dot: 'bg-amber-500', bar: 'border-l-amber-500' },
  ACCEPTED: { chip: 'bg-sky-50 text-sky-700', dot: 'bg-sky-500', bar: 'border-l-sky-500' },
  DECLINED: { chip: 'bg-red-50 text-red-700', dot: 'bg-red-500', bar: 'border-l-red-500' },
  SCHEDULED: { chip: 'bg-violet-50 text-violet-700', dot: 'bg-violet-500', bar: 'border-l-violet-500' },
  IN_PROGRESS: { chip: 'bg-blue-50 text-blue-700', dot: 'bg-blue-600', bar: 'border-l-blue-600' },
  COMPLETED: { chip: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500', bar: 'border-l-emerald-500' },
  CANCELLED: { chip: 'bg-slate-100 text-slate-400 line-through', dot: 'bg-slate-300', bar: 'border-l-slate-300' },
};

export const PS_FLOW: { label: string; statuses: PsStatus[] }[] = [
  { label: 'Request', statuses: ['REQUESTED'] },
  { label: 'Quote', statuses: ['QUOTED', 'DECLINED'] },
  { label: 'Accepted', statuses: ['ACCEPTED'] },
  { label: 'Scheduled', statuses: ['SCHEDULED'] },
  { label: 'On site', statuses: ['IN_PROGRESS'] },
  { label: 'Completed', statuses: ['COMPLETED'] },
];
export const psFlowIndex = (s: PsStatus) => PS_FLOW.findIndex((f) => f.statuses.includes(s));

export const SITE_TYPES = ['Home', 'Apartment', 'Villa', 'Office', 'Shop', 'Warehouse', 'Land', 'Other'];
export const UNITS = ['job', 'sq ft', 'room', 'visit', 'hour', 'trip', 'window', 'seat', 'unit', 'property', 'document', 'month', 'lot'];

export interface ServiceDef {
  name: string;
  unit: string;
  rate: number;
  minutes: number;
  checklist: string[];
}
export interface PsSettings {
  jobLabel: string;
  services: ServiceDef[];
  taxRate: number;
  requireQuote: boolean;
  quoteValidDays: number;
  openHour: number;
  closeHour: number;
  paymentInstructions: string;
}
export interface PsPerson {
  id: string;
  name: string;
  role: string;
  roleSlug: string;
}

export interface PsJobRow {
  id: string;
  number: string;
  status: PsStatus;
  service: string;
  description: string;
  siteAddress: string;
  siteType: string | null;
  source: 'STAFF' | 'PORTAL';
  createdAt: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  total: number;
  rating: number | null;
  customer: { id: string; name: string; phone: string | null };
  lead: string | null;
  team: string[];
  checklistDone: number;
  checklistTotal: number;
  invoice: { id: string; number: string; status: string; total: number; amountPaid: number } | null;
}

export interface PsJob {
  id: string;
  number: string;
  status: PsStatus;
  statusLabel: string;
  jobLabel: string;
  service: string;
  description: string;
  siteAddress: string;
  siteType: string | null;
  siteArea: number | null;
  source: 'STAFF' | 'PORTAL';
  preferredDate: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  leadUserId: string | null;
  teamUserIds: string[];
  discount: number;
  taxRate: number;
  subtotal: number;
  taxAmount: number;
  total: number;
  quoteRevision: number;
  quotedAt: string | null;
  quoteValidUntil: string | null;
  acceptedAt: string | null;
  acceptedBy: string | null;
  checklist: { label: string; done: boolean }[] | null;
  remarks: string | null;
  startedAt: string | null;
  completedAt: string | null;
  rating: number | null;
  feedback: string | null;
  createdAt: string;
  customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null };
  lines: { id: string; description: string; quantity: number; unit: string; rate: number; amount: number }[];
  events: { id: string; action: string; status: string | null; note: string | null; actorName: string | null; createdAt: string }[];
  invoice: { id: string; number: string; status: string; total: number; amountPaid: number; payments: { id: string; amount: number; date: string; method: string | null; reference: string | null }[] } | null;
  lead: string | null;
  team: { id: string; name: string }[];
  completedBy: string | null;
  outstanding: number;
  requireQuote: boolean;
  paymentInstructions: string;
}

export interface ScheduleItem {
  id: string;
  number: string;
  status: PsStatus;
  service: string;
  siteAddress: string;
  scheduledStart: string;
  scheduledEnd: string;
  customer: { name: string; phone: string | null };
  members: { id: string; name: string }[];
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
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
}
export const initials = (n: string) => n.split(' ').map((x) => x[0]).join('').slice(0, 2).toUpperCase();
