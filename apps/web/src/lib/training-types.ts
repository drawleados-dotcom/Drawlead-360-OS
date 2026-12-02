// Training & Coaching OS: shared types, labels and the operations menu.
// Mirrors apps/api/src/training (keep in sync).

export type Mode = 'ONLINE' | 'OFFLINE' | 'HYBRID';
export type EnquiryStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL' | 'WON' | 'LOST';
export type LearnerStatus = 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'DISCONTINUED';
export type CourseStatus = 'DRAFT' | 'PUBLISHED' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
export type SessionStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'RESCHEDULED' | 'CANCELLED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
export type ProgressStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'UNDER_REVIEW' | 'COMPLETED';
export type ResultStatus = 'PENDING' | 'SUBMITTED' | 'EVALUATED' | 'PASSED' | 'FAILED' | 'CERTIFIED';
export type PayStatus = 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED';

export const ENQUIRY_LABEL: Record<EnquiryStatus, string> = {
  NEW: 'New Enquiry',
  CONTACTED: 'Follow Up',
  QUALIFIED: 'Demo Scheduled',
  PROPOSAL: 'Interested',
  WON: 'Admission Confirmed',
  LOST: 'Not Interested',
};
export const ENQUIRY_ORDER: EnquiryStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'];
export const LEARNER_LABEL: Record<LearnerStatus, string> = { ACTIVE: 'Active', ON_HOLD: 'On Hold', COMPLETED: 'Completed', DISCONTINUED: 'Discontinued' };
export const COURSE_LABEL: Record<CourseStatus, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ACTIVE: 'Active', COMPLETED: 'Completed', ARCHIVED: 'Archived' };
export const SESSION_LABEL: Record<SessionStatus, string> = { SCHEDULED: 'Scheduled', IN_PROGRESS: 'In Progress', COMPLETED: 'Completed', RESCHEDULED: 'Rescheduled', CANCELLED: 'Cancelled' };
export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = { PRESENT: 'Present', ABSENT: 'Absent', LATE: 'Late', EXCUSED: 'Excused' };
export const PROGRESS_LABEL: Record<ProgressStatus, string> = { NOT_STARTED: 'Not Started', IN_PROGRESS: 'In Progress', UNDER_REVIEW: 'Under Review', COMPLETED: 'Completed' };
export const RESULT_LABEL: Record<ResultStatus, string> = { PENDING: 'Pending', SUBMITTED: 'Submitted', EVALUATED: 'Evaluated', PASSED: 'Passed', FAILED: 'Failed', CERTIFIED: 'Certified' };
export const PAY_LABEL: Record<PayStatus, string> = { UNPAID: 'Unpaid', PARTIALLY_PAID: 'Partially Paid', PAID: 'Paid', REFUNDED: 'Refunded' };
export const MODE_LABEL: Record<Mode, string> = { ONLINE: 'Online', OFFLINE: 'Offline', HYBRID: 'Hybrid' };
export const BATCH_LABEL: Record<string, string> = { PLANNED: 'Planned', ONGOING: 'Ongoing', COMPLETED: 'Completed', CANCELLED: 'Cancelled' };
export const KIND_LABEL: Record<string, string> = { CLASS: 'Class', COACHING: '1:1 Coaching', DEMO: 'Demo', COUNSELLING: 'Counselling', ASSESSMENT: 'Assessment' };
export const EMPLOYMENT_LABEL: Record<string, string> = { FULL_TIME: 'Full-time', PART_TIME: 'Part-time', VISITING: 'Visiting', FREELANCE: 'Freelance' };
export const FEE_KIND_LABEL: Record<string, string> = { COURSE_FEE: 'Course fee', ADMISSION_FEE: 'Admission fee', INSTALLMENT: 'Instalment', SESSION: 'Session charge', CORPORATE: 'Corporate training', ADVANCE: 'Advance', OTHER: 'Other' };
export const PROGRESS_KIND_LABEL: Record<string, string> = { ASSIGNMENT: 'Assignment', MODULE: 'Module', GOAL: 'Learning goal', MILESTONE: 'Milestone', ACTION_PLAN: 'Action plan' };
export const MATERIAL_KIND_LABEL: Record<string, string> = { DOCUMENT: 'Document', VIDEO: 'Video', LINK: 'Link', PRESENTATION: 'Slides', WORKSHEET: 'Worksheet' };
export const ASSESSMENT_KIND_LABEL: Record<string, string> = { TEST: 'Test', ASSIGNMENT: 'Assignment', PRACTICAL: 'Practical', SKILL: 'Skill assessment', FINAL: 'Final' };
export const PAY_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer'] as const;

/** Chip colours (Tailwind) per status. */
export const TONE: Record<string, string> = {
  NEW: 'bg-sky-50 text-sky-700', CONTACTED: 'bg-amber-50 text-amber-700', QUALIFIED: 'bg-violet-50 text-violet-700', PROPOSAL: 'bg-indigo-50 text-indigo-700', WON: 'bg-emerald-50 text-emerald-700', LOST: 'bg-slate-100 text-slate-500',
  ACTIVE: 'bg-emerald-50 text-emerald-700', ON_HOLD: 'bg-amber-50 text-amber-700', COMPLETED: 'bg-blue-50 text-blue-700', DISCONTINUED: 'bg-red-50 text-red-600',
  DRAFT: 'bg-slate-100 text-slate-600', PUBLISHED: 'bg-sky-50 text-sky-700', ARCHIVED: 'bg-slate-200 text-slate-500',
  PLANNED: 'bg-slate-100 text-slate-600', ONGOING: 'bg-emerald-50 text-emerald-700', CANCELLED: 'bg-red-50 text-red-600',
  SCHEDULED: 'bg-sky-50 text-sky-700', IN_PROGRESS: 'bg-amber-50 text-amber-700', RESCHEDULED: 'bg-violet-50 text-violet-700',
  PRESENT: 'bg-emerald-50 text-emerald-700', ABSENT: 'bg-red-50 text-red-600', LATE: 'bg-amber-50 text-amber-700', EXCUSED: 'bg-slate-100 text-slate-600',
  NOT_STARTED: 'bg-slate-100 text-slate-600', UNDER_REVIEW: 'bg-violet-50 text-violet-700',
  PENDING: 'bg-slate-100 text-slate-600', SUBMITTED: 'bg-sky-50 text-sky-700', EVALUATED: 'bg-violet-50 text-violet-700', PASSED: 'bg-emerald-50 text-emerald-700', FAILED: 'bg-red-50 text-red-600', CERTIFIED: 'bg-indigo-50 text-indigo-700',
  UNPAID: 'bg-red-50 text-red-600', PARTIALLY_PAID: 'bg-amber-50 text-amber-700', PAID: 'bg-emerald-50 text-emerald-700', REFUNDED: 'bg-slate-200 text-slate-600',
  ISSUED: 'bg-emerald-50 text-emerald-700', REVOKED: 'bg-red-50 text-red-600',
  INACTIVE: 'bg-slate-100 text-slate-500', ON_LEAVE: 'bg-amber-50 text-amber-700',
  ONLINE: 'bg-sky-50 text-sky-700', OFFLINE: 'bg-stone-100 text-stone-700', HYBRID: 'bg-teal-50 text-teal-700',
  INDIVIDUAL: 'bg-slate-100 text-slate-600', CORPORATE: 'bg-fuchsia-50 text-fuchsia-700',
};

export const ALL_LABELS: Record<string, string> = {
  ...COURSE_LABEL, ...SESSION_LABEL, ...ATTENDANCE_LABEL, ...PROGRESS_LABEL, ...RESULT_LABEL, ...PAY_LABEL, ...LEARNER_LABEL, ...MODE_LABEL, ...BATCH_LABEL,
  ISSUED: 'Issued', REVOKED: 'Revoked', INACTIVE: 'Inactive', ON_LEAVE: 'On leave', INDIVIDUAL: 'Individual', CORPORATE: 'Corporate',
};

// ── Operations menu ───────────────────────────────────────────────────────────
export type BuiltinOp = 'dashboard' | 'enquiries' | 'learners' | 'courses' | 'schedule' | 'trainers' | 'learning' | 'assessments' | 'fees';

export interface OperationConfig {
  id: string;
  type: 'builtin' | 'shortcut' | 'link';
  key: string;
  label: string;
  enabled: boolean;
  url?: string;
}

export interface OpMeta {
  label: string;
  href: string;
  icon: string;
  permission: string;
  blurb: string;
}

export const BUILTIN_OPS: Record<BuiltinOp, OpMeta> = {
  dashboard: { label: 'Dashboard', href: '/training', icon: 'LayoutDashboard', permission: 'training.dashboard.view', blurb: 'Learners, enquiries, admissions, attendance, completion, revenue and monthly charts' },
  enquiries: { label: 'Enquiries & Admissions', href: '/training/enquiries', icon: 'UserPlus', permission: 'training.enquiry.read', blurb: 'Enquiries, follow-ups, demo & counselling sessions, admissions' },
  learners: { label: 'Learners & Clients', href: '/training/learners', icon: 'Users', permission: 'training.learner.read', blurb: 'Individual and corporate learners with full history' },
  courses: { label: 'Courses & Programs', href: '/training/courses', icon: 'BookOpen', permission: 'training.course.read', blurb: 'Courses, curriculum, pricing, packages and batches' },
  schedule: { label: 'Scheduling & Attendance', href: '/training/schedule', icon: 'CalendarDays', permission: 'training.schedule.read', blurb: 'Calendar, classes, 1:1 coaching, learner & trainer attendance' },
  trainers: { label: 'Trainers & Team', href: '/training/trainers', icon: 'UsersRound', permission: 'training.staff.read', blurb: 'Trainer profiles, availability, workload, performance, feedback' },
  learning: { label: 'Learning & Progress', href: '/training/learning', icon: 'GraduationCap', permission: 'training.learning.read', blurb: 'Materials, assignments, goals, action plans and progress' },
  assessments: { label: 'Assessments & Certification', href: '/training/assessments', icon: 'Award', permission: 'training.assessment.read', blurb: 'Tests, evaluations, results and certificates' },
  fees: { label: 'Fees, Billing & Reports', href: '/training/fees', icon: 'Receipt', permission: 'training.billing.read', blurb: 'Invoices, instalments, payments, refunds, expenses and reports' },
};
export const BUILTIN_ORDER = Object.keys(BUILTIN_OPS) as BuiltinOp[];

export const SHORTCUT_OPS: Record<string, OpMeta> = {
  sales: { label: 'Sales pipeline', href: '/sales', icon: 'TrendingUp', permission: 'sales.dashboard.view', blurb: 'Leads board and customers' },
  marketing: { label: 'Marketing campaigns', href: '/marketing', icon: 'Megaphone', permission: 'marketing.dashboard.view', blurb: 'Campaigns and lead sources' },
  website: { label: 'Website', href: '/website', icon: 'Globe', permission: 'website.view', blurb: 'Your public website and blog' },
  tasks: { label: 'Tasks', href: '/operations/tasks', icon: 'ListChecks', permission: 'operations.task.read', blurb: 'Team to-dos and follow-ups' },
  finance: { label: 'Finance', href: '/finance', icon: 'Wallet', permission: 'finance.dashboard.view', blurb: 'All invoices, payments and expenses' },
  hr: { label: 'HR & Payroll', href: '/hr', icon: 'UsersRound', permission: 'hr.dashboard.view', blurb: 'Employees, attendance and payroll' },
  management: { label: 'Management reports', href: '/management', icon: 'BarChart3', permission: 'management.dashboard.view', blurb: 'Executive overview' },
};

/** Where an operation lives, its icon and the permission needed to see it. */
export function opMeta(o: OperationConfig): (OpMeta & { external?: boolean }) | null {
  if (o.type === 'builtin') return BUILTIN_OPS[o.key as BuiltinOp] ?? null;
  if (o.type === 'shortcut') return SHORTCUT_OPS[o.key] ?? null;
  if (o.type === 'link' && o.url) return { label: o.label, href: o.url, icon: 'ExternalLink', permission: '', blurb: o.url, external: true };
  return null;
}

/** The built-in operation a /training path belongs to (null for settings / unknown). */
export function opForPath(pathname: string): BuiltinOp | null {
  if (pathname === '/training') return 'dashboard';
  const seg = pathname.split('/')[2];
  return (BUILTIN_ORDER as string[]).includes(seg) ? (seg as BuiltinOp) : null;
}

export interface TrainingSettings {
  operations: OperationConfig[];
  assessmentsEnabled: boolean;
  certificatesEnabled: boolean;
  taxRate: number;
  minAttendance: number;
  certificatePrefix: string;
  rooms: string[];
  categories: string[];
  sessionMinutes: number;
  paymentInstructions: string;
  subcategory: string;
  subcategoryName: string;
}

export interface Options {
  courses: { id: string; code: string; name: string; status: CourseStatus; fee: number; admissionFee: number; taxRate: number; deliveryMode: Mode; format: string; capacity: number; modules: string[] }[];
  batches: { id: string; code: string; name: string; courseId: string; status: string; capacity: number; trainerId: string | null; deliveryMode: Mode; venue: string | null; meetingLink: string | null }[];
  staff: { id: string; code: string; name: string; kind: 'TRAINER' | 'STAFF'; role: string; status: string; userId: string | null }[];
  sources: { id: string; name: string }[];
  rooms: string[];
  categories: string[];
  taxRate: number;
  sessionMinutes: number;
  assessmentsEnabled: boolean;
  certificatesEnabled: boolean;
  myStaffIds: string[] | null;
}

export interface Paged<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

// ── Formatting helpers ────────────────────────────────────────────────────────
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}
export function pct(n: number | null | undefined) {
  return n == null ? '—' : `${n}%`;
}
/** yyyy-mm-ddThh:mm for <input type="datetime-local"> in local time. */
export function localDateTime(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export function initials(name: string) {
  return name.replace(/^(Dr|Prof|Col)\.?\s*/, '').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase();
}
/** Builds a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}
