// Health OS types (mirror the API responses under /health/*).

export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
export type ApptStatus = 'SCHEDULED' | 'CONFIRMED' | 'CHECKED_IN' | 'IN_CONSULTATION' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type ApptType = 'CONSULTATION' | 'FOLLOW_UP' | 'PROCEDURE' | 'TELECONSULT';
export type LabFlag = 'NORMAL' | 'LOW' | 'HIGH' | 'ABNORMAL' | 'CRITICAL';
export type LabStatus = 'ORDERED' | 'SAMPLE_COLLECTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type BedStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'MAINTENANCE';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const GENDER_LABEL: Record<Gender, string> = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other', UNKNOWN: '—' };
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface PatientRow {
  id: string;
  uhid: string;
  name: string;
  dob: string | null;
  age: number | null;
  gender: Gender;
  phone: string | null;
  bloodGroup: string | null;
  lastVisitAt: string | null;
  hasPortal: boolean;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface PatientDetail extends PatientRow {
  email: string | null;
  address: string | null;
  allergies: string | null;
  chronicConditions: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  abhaNumber: string | null;
  insurer: string | null;
  policyNumber: string | null;
  tpa: string | null;
  anonymizedAt: string | null;
  createdAt: string;
  user: { id: string; email: string } | null;
  consentState: Record<string, { granted: boolean; recordedAt: string }>;
  consents: { id: string; type: string; granted: boolean; method: string | null; recordedAt: string; withdrawnAt: string | null }[];
  upcoming: (Appointment & { doctor: { id: string; name: string; specialization: string | null } })[];
  activeAdmission: { id: string; number: string; admittedAt: string; bed: { label: string; ward: { name: string } } | null; doctor: { name: string } | null } | null;
  outstanding: number;
  _count: { appointments: number; encounters: number; admissions: number; labOrders: number; prescriptions: number };
}

export interface Doctor {
  id: string;
  name: string;
  specialization: string | null;
  qualification: string | null;
  registrationNo: string | null;
  phone: string | null;
  email: string | null;
  consultationFee: number;
  followUpFee: number;
  slotMinutes: number;
  color: string;
  isActive: boolean;
  availability: { day: number; start: string; end: string }[];
  user: { id: string; email: string } | null;
}

export interface Appointment {
  id: string;
  startAt: string;
  endAt: string;
  status: ApptStatus;
  type: ApptType;
  reason: string | null;
  token: number | null;
  notes: string | null;
  patient: { id: string; uhid: string; name: string; phone: string | null; gender: Gender; dob: string | null };
  doctor: { id: string; name: string; specialization: string | null; color: string };
}

export interface Encounter {
  id: string;
  patientId: string;
  doctorId: string;
  appointmentId: string | null;
  visitAt: string;
  chiefComplaint: string | null;
  history: string | null;
  examination: string | null;
  diagnosis: string | null;
  plan: string | null;
  followUpDate: string | null;
  status: 'DRAFT' | 'SIGNED';
  signedAt: string | null;
  doctor?: { id: string; name: string; specialization?: string | null; registrationNo?: string | null };
  patient?: { id: string; uhid: string; name: string; dob: string | null; gender: Gender; allergies: string | null; bloodGroup: string | null };
  prescriptions?: Prescription[];
  labOrders?: LabOrder[];
}

export interface Vital {
  id: string;
  recordedAt: string;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  temperature: number | null;
  spo2: number | null;
  respRate: number | null;
  weightKg: number | null;
  heightCm: number | null;
  bloodSugar: number | null;
  note: string | null;
}

export interface RxItem {
  medicineId?: string;
  name: string;
  dose?: string;
  frequency?: string;
  durationDays?: number;
  quantity?: number;
  instructions?: string;
}

export interface Prescription {
  id: string;
  number: string;
  issuedAt: string;
  items: RxItem[];
  advice: string | null;
  status: 'ACTIVE' | 'PARTIALLY_DISPENSED' | 'DISPENSED' | 'CANCELLED';
  doctor?: { name: string; registrationNo?: string | null; qualification?: string | null };
  patient?: { id: string; uhid: string; name: string; allergies?: string | null };
}

export interface LabTest {
  id: string;
  code: string;
  name: string;
  category: string | null;
  sampleType: string | null;
  unit: string | null;
  normalRange: string | null;
  price: number;
  turnaroundHours: number;
  isActive: boolean;
}

export interface LabOrder {
  id: string;
  number: string;
  status: LabStatus;
  priority: 'ROUTINE' | 'URGENT';
  notes: string | null;
  createdAt: string;
  collectedAt: string | null;
  reportedAt: string | null;
  patient?: { id: string; uhid: string; name: string; dob: string | null; gender: Gender };
  doctor?: { id: string; name: string } | null;
  items: { id: string; name: string; unit: string | null; normalRange: string | null; price: number; result: string | null; flag: LabFlag | null; remarks: string | null }[];
}

export interface Medicine {
  id: string;
  name: string;
  genericName: string | null;
  form: string | null;
  strength: string | null;
  unit: string;
  mrp: number;
  reorderLevel: number;
  isActive: boolean;
  stock: number;
  expiredQty: number;
  nextExpiry: string | null;
  expiringSoon: boolean;
  lowStock: boolean;
  batches: { id: string; batchNo: string; expiryDate: string; quantity: number; costPrice: number; supplier: string | null }[];
}

export interface BedBoardWard {
  id: string;
  name: string;
  type: string;
  floor: string | null;
  dailyRate: number;
  occupied: number;
  beds: {
    id: string;
    label: string;
    status: BedStatus;
    admission: {
      id: string;
      number: string;
      admittedAt: string;
      patient: { id: string; uhid: string; name: string; gender: Gender; dob: string | null };
      doctor: { name: string } | null;
    } | null;
  }[];
}

export interface Admission {
  id: string;
  number: string;
  status: 'ADMITTED' | 'DISCHARGED';
  admittedAt: string;
  dischargedAt: string | null;
  reason?: string | null;
  dischargeSummary?: string | null;
  patient?: { id: string; uhid: string; name: string };
  doctor: { name: string } | null;
  bed: { label: string; ward: { name: string } } | null;
}

export interface MedicalRecord {
  encounters: Encounter[];
  vitals: Vital[];
  prescriptions: Prescription[];
  labOrders: LabOrder[];
  admissions: Admission[];
}

export interface HealthDashboard {
  today: string;
  myDoctor: { id: string; name: string } | null;
  appointments: { total: number; waiting: number; completed: number; noShow: number; byStatus: Record<string, number> };
  patients: { total: number; newToday: number };
  beds: { total: number; occupied: number; available: number; admitted: number };
  lab: { pending: number; urgent: number };
  pharmacy: { pendingPrescriptions: number; lowStock: number; expiring: number };
  revenueToday: number;
  queue: Appointment[];
}

export interface HealthReports {
  days: number;
  patients: { total: number; new: number; gender: Record<string, number>; ageBands: Record<string, number> };
  appointments: {
    total: number;
    byStatus: Record<string, number>;
    noShowRate: number;
    byDoctor: { doctor: { id: string; name: string; specialization: string | null } | null; completed: number }[];
  };
  revenue: { category: string; billed: number; collected: number }[];
  ipd: { admissions: number; discharges: number; avgLengthOfStayDays: number | null };
  lab: { reportsIssued: number };
  topDiagnoses: { diagnosis: string; count: number }[];
}

export interface AuditEntry {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
  actor: { firstName: string; lastName: string; email: string } | null;
}

export interface HealthPortalView {
  business: { name: string; currency: string };
  patient: { uhid: string; name: string; dob: string | null; gender: Gender; bloodGroup: string | null; allergies: string | null; phone: string | null; abhaNumber: string | null } | null;
  appointments?: { id: string; startAt: string; status: ApptStatus; type: ApptType; reason: string | null; token: number | null; doctor: { name: string; specialization: string | null } }[];
  prescriptions?: Prescription[];
  labReports?: { id: string; number: string; reportedAt: string; items: { name: string; result: string | null; unit: string | null; normalRange: string | null; flag: LabFlag | null }[] }[];
  invoices?: { id: string; number: string; issueDate: string; category: string | null; total: number; amountPaid: number; status: string; items: { description: string; quantity: number; rate: number }[] }[];
  doctors?: { id: string; name: string; specialization: string | null; consultationFee: number }[];
  balance?: number;
}

export function ageLabel(p: { age?: number | null; dob?: string | null; gender?: Gender }): string {
  let age = p.age ?? null;
  if (age == null && p.dob) {
    const d = new Date(p.dob);
    const n = new Date();
    age = n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
  }
  const g = p.gender && p.gender !== 'UNKNOWN' ? p.gender[0] : '';
  return [age != null ? `${age}y` : null, g].filter(Boolean).join(' / ') || '—';
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
