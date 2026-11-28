// Transport & Shipping OS: shared types, labels and formatters.

export type LatLng = [number, number];

export type ShipmentStatus = 'BOOKED' | 'PICKUP_SCHEDULED' | 'PICKED_UP' | 'IN_TRANSIT' | 'AT_HUB' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'FAILED' | 'RETURNED' | 'CANCELLED';
export type TripStatus = 'PLANNED' | 'DISPATCHED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type VehicleStatus = 'AVAILABLE' | 'ON_TRIP' | 'MAINTENANCE' | 'INACTIVE';
export type DriverStatus = 'AVAILABLE' | 'ON_TRIP' | 'OFF_DUTY' | 'ON_LEAVE' | 'INACTIVE';
export type StopType = 'PICKUP' | 'DELIVERY' | 'HUB' | 'WAYPOINT';
export type StopStatus = 'PENDING' | 'ARRIVED' | 'DONE' | 'FAILED' | 'SKIPPED';
export type HubType = 'BRANCH' | 'WAREHOUSE' | 'DEPOT' | 'HUB';
export type Mode = 'ROAD' | 'AIR' | 'SEA' | 'RAIL';
export type FreightStatus = 'ENQUIRY' | 'BOOKED' | 'CARGO_RECEIVED' | 'DEPARTED' | 'IN_TRANSIT' | 'ARRIVED' | 'CUSTOMS_CLEARED' | 'DELIVERED' | 'CANCELLED';
export type MaintenanceStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED';
export type EnquiryStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export const SHIPMENT_STATUSES: ShipmentStatus[] = ['BOOKED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED'];
export const SHIPMENT_LABEL: Record<ShipmentStatus, string> = {
  BOOKED: 'Booked', PICKUP_SCHEDULED: 'Pickup scheduled', PICKED_UP: 'Picked up', IN_TRANSIT: 'In transit', AT_HUB: 'At hub',
  OUT_FOR_DELIVERY: 'Out for delivery', DELIVERED: 'Delivered', FAILED: 'Failed attempt', RETURNED: 'Returned', CANCELLED: 'Cancelled',
};
export const SHIPMENT_TINT: Record<ShipmentStatus, string> = {
  BOOKED: 'bg-slate-100 text-slate-700', PICKUP_SCHEDULED: 'bg-indigo-50 text-indigo-700', PICKED_UP: 'bg-sky-50 text-sky-700',
  IN_TRANSIT: 'bg-blue-50 text-blue-700', AT_HUB: 'bg-violet-50 text-violet-700', OUT_FOR_DELIVERY: 'bg-amber-50 text-amber-700',
  DELIVERED: 'bg-emerald-50 text-emerald-700', FAILED: 'bg-red-50 text-red-700', RETURNED: 'bg-orange-50 text-orange-700', CANCELLED: 'bg-slate-100 text-slate-400',
};
/** Next statuses the office can set (matches the API). */
export const SHIPMENT_NEXT: Record<ShipmentStatus, ShipmentStatus[]> = {
  BOOKED: ['PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'CANCELLED'],
  PICKUP_SCHEDULED: ['BOOKED', 'PICKED_UP', 'CANCELLED'],
  PICKED_UP: ['IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'DELIVERED'],
  IN_TRANSIT: ['AT_HUB', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED'],
  AT_HUB: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED', 'AT_HUB'],
  DELIVERED: [],
  FAILED: ['OUT_FOR_DELIVERY', 'AT_HUB', 'IN_TRANSIT', 'RETURNED', 'DELIVERED'],
  RETURNED: [],
  CANCELLED: ['BOOKED'],
};
export const STAGES: ShipmentStatus[] = ['BOOKED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED'];
export function stageIndex(s: ShipmentStatus): number {
  if (s === 'PICKUP_SCHEDULED') return 0;
  if (s === 'AT_HUB') return 2;
  if (s === 'FAILED') return 3;
  return Math.max(0, STAGES.indexOf(s));
}

export const TRIP_LABEL: Record<TripStatus, string> = { PLANNED: 'Planned', DISPATCHED: 'Dispatched', IN_PROGRESS: 'On the road', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };
export const TRIP_TINT: Record<TripStatus, string> = {
  PLANNED: 'bg-slate-100 text-slate-700', DISPATCHED: 'bg-indigo-50 text-indigo-700', IN_PROGRESS: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700', CANCELLED: 'bg-slate-100 text-slate-400',
};
export const VEHICLE_LABEL: Record<VehicleStatus, string> = { AVAILABLE: 'Available', ON_TRIP: 'On trip', MAINTENANCE: 'In workshop', INACTIVE: 'Inactive' };
export const VEHICLE_TINT: Record<VehicleStatus, string> = { AVAILABLE: 'bg-emerald-50 text-emerald-700', ON_TRIP: 'bg-blue-50 text-blue-700', MAINTENANCE: 'bg-amber-50 text-amber-700', INACTIVE: 'bg-slate-100 text-slate-400' };
export const DRIVER_LABEL: Record<DriverStatus, string> = { AVAILABLE: 'Available', ON_TRIP: 'On trip', OFF_DUTY: 'Off duty', ON_LEAVE: 'On leave', INACTIVE: 'Inactive' };
export const DRIVER_TINT: Record<DriverStatus, string> = { AVAILABLE: 'bg-emerald-50 text-emerald-700', ON_TRIP: 'bg-blue-50 text-blue-700', OFF_DUTY: 'bg-slate-100 text-slate-600', ON_LEAVE: 'bg-amber-50 text-amber-700', INACTIVE: 'bg-slate-100 text-slate-400' };
export const STOP_LABEL: Record<StopType, string> = { PICKUP: 'Pickup', DELIVERY: 'Delivery', HUB: 'Hub', WAYPOINT: 'Via' };
export const STOP_TINT: Record<StopStatus, string> = { PENDING: 'bg-slate-100 text-slate-600', ARRIVED: 'bg-amber-50 text-amber-700', DONE: 'bg-emerald-50 text-emerald-700', FAILED: 'bg-red-50 text-red-700', SKIPPED: 'bg-slate-100 text-slate-400' };
export const HUB_LABEL: Record<HubType, string> = { BRANCH: 'Branch', WAREHOUSE: 'Warehouse', DEPOT: 'Depot', HUB: 'Sorting hub' };
export const MODE_LABEL: Record<Mode, string> = { ROAD: 'Road', AIR: 'Air', SEA: 'Sea', RAIL: 'Rail' };
export const FREIGHT_LABEL: Record<FreightStatus, string> = {
  ENQUIRY: 'Enquiry', BOOKED: 'Booked', CARGO_RECEIVED: 'Cargo received', DEPARTED: 'Departed', IN_TRANSIT: 'In transit',
  ARRIVED: 'Arrived', CUSTOMS_CLEARED: 'Customs cleared', DELIVERED: 'Delivered', CANCELLED: 'Cancelled',
};
export const FREIGHT_TINT: Record<FreightStatus, string> = {
  ENQUIRY: 'bg-slate-100 text-slate-700', BOOKED: 'bg-indigo-50 text-indigo-700', CARGO_RECEIVED: 'bg-sky-50 text-sky-700', DEPARTED: 'bg-blue-50 text-blue-700',
  IN_TRANSIT: 'bg-blue-50 text-blue-700', ARRIVED: 'bg-violet-50 text-violet-700', CUSTOMS_CLEARED: 'bg-teal-50 text-teal-700', DELIVERED: 'bg-emerald-50 text-emerald-700', CANCELLED: 'bg-slate-100 text-slate-400',
};
export const FREIGHT_STATUSES: FreightStatus[] = ['ENQUIRY', 'BOOKED', 'CARGO_RECEIVED', 'DEPARTED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS_CLEARED', 'DELIVERED', 'CANCELLED'];
export const EXPENSE_TYPES = ['FUEL', 'TOLL', 'PARKING', 'LOADING', 'FOOD', 'REPAIR', 'PERMIT', 'FINE', 'OTHER'] as const;
export const EXPENSE_LABEL: Record<string, string> = {
  FUEL: 'Fuel', TOLL: 'Toll', PARKING: 'Parking', LOADING: 'Loading / unloading', FOOD: 'Driver batta', REPAIR: 'Repair', PERMIT: 'Permit / tax', FINE: 'Fine', OTHER: 'Other',
  MAINTENANCE: 'Maintenance', DRIVER_PAY: 'Driver pay', FREIGHT_CARRIER: 'Carrier freight',
};
export const MAINTENANCE_TYPES = ['SERVICE', 'REPAIR', 'TYRES', 'BATTERY', 'INSPECTION', 'BODYWORK', 'OTHER'] as const;
export const MAINT_LABEL: Record<string, string> = { SERVICE: 'Service', REPAIR: 'Repair', TYRES: 'Tyres', BATTERY: 'Battery', INSPECTION: 'Inspection', BODYWORK: 'Body work', OTHER: 'Other' };
export const PAY_TYPES = ['SALARY', 'TRIP_ALLOWANCE', 'BATTA', 'ADVANCE', 'BONUS'] as const;
export const PAY_LABEL: Record<string, string> = { SALARY: 'Salary', TRIP_ALLOWANCE: 'Trip allowance', BATTA: 'Batta', ADVANCE: 'Advance', BONUS: 'Bonus' };
export const DOC_TYPES = ['RC', 'INSURANCE', 'PERMIT', 'FITNESS', 'PUC', 'LICENCE', 'ID_PROOF', 'POD_PHOTO', 'LR', 'EWAY_BILL', 'BL', 'AWB', 'COMMERCIAL_INVOICE', 'PACKING_LIST', 'COO', 'CUSTOMS', 'OTHER'] as const;
export const DOC_LABEL: Record<string, string> = {
  RC: 'Registration (RC)', INSURANCE: 'Insurance', PERMIT: 'Permit', FITNESS: 'Fitness certificate', PUC: 'Pollution (PUC)', LICENCE: 'Driving licence',
  ID_PROOF: 'ID proof', POD_PHOTO: 'Delivery photo', LR: 'Lorry receipt (LR)', EWAY_BILL: 'E-way bill', BL: 'Bill of lading', AWB: 'Air waybill',
  COMMERCIAL_INVOICE: 'Commercial invoice', PACKING_LIST: 'Packing list', COO: 'Certificate of origin', CUSTOMS: 'Customs document', OTHER: 'Other',
};
export const DOCS_FOR: Record<string, string[]> = {
  VEHICLE: ['RC', 'INSURANCE', 'PERMIT', 'FITNESS', 'PUC', 'OTHER'],
  DRIVER: ['LICENCE', 'ID_PROOF', 'OTHER'],
  SHIPMENT: ['LR', 'EWAY_BILL', 'POD_PHOTO', 'COMMERCIAL_INVOICE', 'OTHER'],
  FREIGHT: ['BL', 'AWB', 'COMMERCIAL_INVOICE', 'PACKING_LIST', 'COO', 'CUSTOMS', 'EWAY_BILL', 'OTHER'],
  TRIP: ['LR', 'EWAY_BILL', 'OTHER'],
};
export const CONTAINER_TYPES = ['20GP', '40GP', '40HC', '20RF', '40RF', '20OT', '40FR', 'LCL'];
export const CONTAINER_STATUSES = ['PLANNED', 'STUFFED', 'GATED_IN', 'LOADED', 'DISCHARGED', 'DELIVERED', 'RETURNED'];
export const ENQUIRY_TYPES = ['QUOTE', 'TRACKING', 'PICKUP_REQUEST', 'COMPLAINT', 'CLAIM', 'OTHER'] as const;
export const ENQUIRY_LABEL: Record<string, string> = { QUOTE: 'Quote', TRACKING: 'Tracking', PICKUP_REQUEST: 'Pickup request', COMPLAINT: 'Complaint', CLAIM: 'Claim', OTHER: 'Other' };
export const CHANNELS = ['PHONE', 'EMAIL', 'WHATSAPP', 'WALK_IN', 'PORTAL', 'WEBSITE'] as const;

// ── Shapes ────────────────────────────────────────────────────────────────────
export interface ServiceLevel { name: string; days: number; multiplier: number }
export interface TransportSettings {
  shipmentTypes: string[];
  services: ServiceLevel[];
  vehicleTypes: string[];
  rates: { baseCharge: number; perKg: number; perKm: number; minCharge: number; fuelSurchargePct: number; codFeePct: number; volumetricDivisor: number };
  taxRate: number;
  podRequireSignature: boolean;
  podRequirePhoto: boolean;
  maxAttempts: number;
  deviationKm: number;
  expiryReminderDays: number;
  serviceReminderKm: number;
  invoiceDueDays: number;
  paymentInstructions: string;
  notify: Record<'shipmentUpdates' | 'driverAssignment' | 'deliveryReminders' | 'delays' | 'maintenance' | 'documentExpiry' | 'payments', boolean>;
}

export interface HubOption { id: string; code: string; name: string; type: HubType; city: string | null; latitude: number | null; longitude: number | null; address: string | null }
export interface VehicleOption { id: string; registrationNo: string; type: string; status: VehicleStatus; capacityKg: number; odometerKm: number }
export interface DriverOption { id: string; code: string; name: string; phone: string; status: DriverStatus; vehicleId: string | null }
export interface RouteOption { id: string; code: string; name: string; distanceKm: number | null; durationMin: number | null; standardRate: number }
export interface CustomerOption { id: string; name: string; phone: string | null; company: string | null; address: string | null }
export interface PersonOption { id: string; name: string; role: string | null; roleSlug: string | null }
export interface Options {
  hubs: HubOption[];
  vehicles: VehicleOption[];
  drivers: DriverOption[];
  routes: RouteOption[];
  customers: CustomerOption[];
  people: PersonOption[];
  settings: TransportSettings;
}

export interface ShipmentEvent { id: string; status: ShipmentStatus | null; title: string; note: string | null; location: string | null; lat: number | null; lng: number | null; isPublic: boolean; at: string; by?: string | null }

export interface ShipmentRow {
  id: string; number: string; trackingCode: string; status: ShipmentStatus; type: string; service: string; mode: Mode;
  senderName: string; senderCity: string | null; receiverName: string; receiverCity: string | null; receiverPhone: string | null;
  packages: number; weightKg: number; chargeableKg: number; totalCharge: number; codAmount: number; codCollectedAt: string | null;
  createdAt: string; pickupDate: string | null; expectedDelivery: string | null; deliveredAt: string | null; attempts: number; failReason: string | null;
  delayed: boolean; customer: { id: string; name: string } | null; driver: { id: string; name: string; phone: string } | null;
  trip: { id: string; number: string; status: TripStatus; vehicle: { registrationNo: string } | null } | null;
  currentHub: { id: string; name: string } | null; invoice: { id: string; number: string; status: string } | null;
}

export interface TripStop {
  id: string; seq: number; type: StopType; name: string; address?: string | null; lat: number | null; lng: number | null; status: StopStatus; plannedAt: string | null; arrivedAt?: string | null; completedAt?: string | null; note?: string | null;
  shipment?: { id: string; number: string; status: ShipmentStatus; receiverPhone: string | null; senderPhone: string | null; packages: number; weightKg: number; codAmount: number; codCollectedAt: string | null; instructions: string | null; contents?: string | null } | null;
}

export interface DocumentRow { id: string; entityType: string; entityId: string; docType: string; name: string; number: string | null; expiresOn: string | null; mimeType: string | null; size: number; hasFile: boolean; url: string | null; downloadUrl: string | null; sharedWithClient: boolean; createdAt: string; label?: string; entityLabel?: string | null; uploadedBy?: string | null; daysLeft?: number | null }

// ── Formatters ────────────────────────────────────────────────────────────────
export const kg = (n: number | null | undefined) => (n == null ? '—' : n >= 1000 ? `${(Math.round(n / 100) / 10).toLocaleString('en-IN')} t` : `${Math.round(n * 10) / 10} kg`);
export const km = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n).toLocaleString('en-IN')} km`);
export const durationText = (min: number | null | undefined) => {
  if (min == null) return '—';
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
};
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
export function fmtDay(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
export function fmtDayYear(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export function timeOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}
/** "in 2 h", "15 min ago". */
export function relTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = new Date(iso).getTime() - Date.now();
  const abs = Math.abs(diff) / 60_000;
  const txt = abs < 1 ? 'now' : abs < 60 ? `${Math.round(abs)} min` : abs < 48 * 60 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} days`;
  if (txt === 'now') return 'just now';
  return diff > 0 ? `in ${txt}` : `${txt} ago`;
}
export function daysLeftText(d: number | null | undefined): string {
  if (d == null) return '—';
  if (d < 0) return `expired ${-d} day${d === -1 ? '' : 's'} ago`;
  if (d === 0) return 'expires today';
  return `${d} day${d === 1 ? '' : 's'} left`;
}
export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
export const trackingUrl = (code: string) => (typeof window !== 'undefined' ? `${window.location.origin}/track/${code}` : `/track/${code}`);
