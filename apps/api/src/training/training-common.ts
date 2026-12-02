import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma, PrismaClient } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';

export type Db = PrismaClient | Prisma.TransactionClient;

// ── Subcategories ─────────────────────────────────────────────────────────────
// Industry keys "training-and-coaching.<slug>". Assessments and certificates
// are on by default only where the trade normally certifies learners.
export interface SubcategoryDef {
  name: string;
  /** Short code used in certificate numbers. */
  code: string;
  assessments: boolean;
  certificates: boolean;
}

export const SUBCATEGORIES: Record<string, SubcategoryDef> = {
  'business-training-coach': { name: 'Business Training/Coach', code: 'BT', assessments: true, certificates: true },
  'communication-coach': { name: 'Communication Coach', code: 'CC', assessments: true, certificates: true },
  'educational-facility': { name: 'Educational Facility', code: 'EF', assessments: true, certificates: true },
  'education-services-tutor': { name: 'Education Services/Tutor', code: 'TU', assessments: true, certificates: false },
  'language-teaching': { name: 'Language Teaching', code: 'LT', assessments: true, certificates: true },
  'leadership-coach': { name: 'Leadership Coach', code: 'LC', assessments: true, certificates: false },
  'learning-centre': { name: 'Learning Centre', code: 'LN', assessments: true, certificates: true },
  'life-coach': { name: 'Life Coach', code: 'LF', assessments: false, certificates: false },
  'management-coach': { name: 'Management Coach', code: 'MC', assessments: true, certificates: true },
  'online-training': { name: 'Online Training', code: 'OT', assessments: true, certificates: true },
  'sales-training-coach': { name: 'Sales Training/Coach', code: 'ST', assessments: true, certificates: true },
  other: { name: 'Other', code: 'OC', assessments: true, certificates: false },
};

export const subcategoryOf = (industryKey: string | null | undefined): string => {
  const slug = (industryKey ?? '').split('.')[1] ?? 'other';
  return SUBCATEGORIES[slug] ? slug : 'other';
};

// ── Operations menu (per business = per subcategory) ─────────────────────────
export const BUILTIN_OPS = ['dashboard', 'enquiries', 'learners', 'courses', 'schedule', 'trainers', 'learning', 'assessments', 'fees'] as const;
export type BuiltinOp = (typeof BUILTIN_OPS)[number];
export const BUILTIN_LABELS: Record<BuiltinOp, string> = {
  dashboard: 'Dashboard',
  enquiries: 'Enquiries & Admissions',
  learners: 'Learners & Clients',
  courses: 'Courses & Programs',
  schedule: 'Scheduling & Attendance',
  trainers: 'Trainers & Team',
  learning: 'Learning & Progress',
  assessments: 'Assessments & Certification',
  fees: 'Fees, Billing & Reports',
};
/** Other Drawlead modules a subcategory can add to its menu as a shortcut. */
export const SHORTCUT_OPS = ['sales', 'marketing', 'website', 'tasks', 'finance', 'hr', 'management'] as const;

export interface OperationConfig {
  id: string;
  type: 'builtin' | 'shortcut' | 'link';
  /** Built-in operation key, shortcut module key, or "link". */
  key: string;
  label: string;
  enabled: boolean;
  /** External links only (https://…). */
  url?: string;
}

export function defaultOperations(sub: string): OperationConfig[] {
  const def = SUBCATEGORIES[sub] ?? SUBCATEGORIES.other;
  return BUILTIN_OPS.map((key) => ({
    id: key,
    type: 'builtin' as const,
    key,
    label: BUILTIN_LABELS[key],
    // Subcategories without assessments or certificates start with that operation switched off.
    enabled: key === 'assessments' ? def.assessments || def.certificates : true,
  }));
}

export interface TrainingSettings {
  operations: OperationConfig[];
  assessmentsEnabled: boolean;
  certificatesEnabled: boolean;
  /** GST % applied to new courses and fee invoices. */
  taxRate: number;
  /** Default % attendance needed to complete a course (courses can override). */
  minAttendance: number;
  /** Printed at the start of certificate numbers. */
  certificatePrefix: string;
  /** Classrooms, labs and other bookable resources. */
  rooms: string[];
  categories: string[];
  sessionMinutes: number;
  /** Printed on invoices: bank account / UPI details. */
  paymentInstructions: string;
}

export function defaultSettings(industryKey: string | null | undefined): TrainingSettings {
  const sub = subcategoryOf(industryKey);
  const def = SUBCATEGORIES[sub];
  return {
    operations: defaultOperations(sub),
    assessmentsEnabled: def.assessments,
    certificatesEnabled: def.certificates,
    taxRate: 18,
    minAttendance: 75,
    certificatePrefix: 'CERT',
    rooms: ['Room 1', 'Room 2', 'Online (virtual room)'],
    categories: ['Foundation', 'Professional', 'Advanced', 'Workshop', 'Coaching'],
    sessionMinutes: 90,
    paymentInstructions: '',
  };
}

export function readSettings(raw: Prisma.JsonValue | null | undefined, industryKey: string | null | undefined): TrainingSettings {
  const t = ((raw as Record<string, unknown> | null)?.training ?? {}) as Partial<TrainingSettings>;
  const base = defaultSettings(industryKey);
  const merged = { ...base, ...t };
  if (!Array.isArray(merged.operations)) merged.operations = base.operations;
  return merged;
}

/** Validates an operations list sent by the settings page. */
export function validateOperations(ops: OperationConfig[]): OperationConfig[] {
  if (ops.length > 30) throw new BadRequestException('At most 30 operations');
  const ids = new Set<string>();
  const builtins = new Set<string>();
  return ops.map((o) => {
    const label = (o.label ?? '').trim();
    if (!label || label.length > 40) throw new BadRequestException('Each operation needs a name of 1–40 characters');
    if (ids.has(o.id)) throw new BadRequestException('Duplicate operation id');
    ids.add(o.id);
    if (o.type === 'builtin') {
      if (!(BUILTIN_OPS as readonly string[]).includes(o.key)) throw new BadRequestException(`Unknown operation "${o.key}"`);
      if (builtins.has(o.key)) throw new BadRequestException(`"${BUILTIN_LABELS[o.key as BuiltinOp]}" is already in the menu`);
      builtins.add(o.key);
      return { id: o.id, type: 'builtin', key: o.key, label, enabled: !!o.enabled };
    }
    if (o.type === 'shortcut') {
      if (!(SHORTCUT_OPS as readonly string[]).includes(o.key)) throw new BadRequestException(`Unknown module "${o.key}"`);
      return { id: o.id, type: 'shortcut', key: o.key, label, enabled: !!o.enabled };
    }
    if (o.type === 'link') {
      const url = (o.url ?? '').trim();
      if (!/^https?:\/\/[^\s]+$/i.test(url) || url.length > 500) throw new BadRequestException(`"${label}" needs a valid http(s) link`);
      return { id: o.id, type: 'link', key: 'link', label, enabled: !!o.enabled, url };
    }
    throw new BadRequestException('Unknown operation type');
  });
}

// ── Access scope ──────────────────────────────────────────────────────────────
export const seesAll = (tenant: TenantContext, user: AuthUser) => user.isSuperAdmin || tenant.permissions.has('training.data.all');

/**
 * Trainer records linked to this login. null = the user sees everything
 * ("all data"); otherwise sessions / batches / learners are limited to these.
 */
export async function myStaffIds(db: Db, tenant: TenantContext, user: AuthUser): Promise<string[] | null> {
  if (seesAll(tenant, user)) return null;
  const rows = await db.trainingStaff.findMany({ where: { businessId: tenant.businessId, userId: user.id }, select: { id: true } });
  return rows.map((r) => r.id);
}

/** Learners the user may see: everyone, or those in the trainer's batches / one-to-one sessions. */
export function learnerScope(staffIds: string[] | null): Prisma.TrainingLearnerWhereInput {
  if (!staffIds) return {};
  return {
    OR: [
      { enrollments: { some: { batch: { trainerId: { in: staffIds } } } } },
      { sessions: { some: { trainerId: { in: staffIds } } } },
    ],
  };
}

export function requireAny(tenant: TenantContext, user: AuthUser, keys: string[]) {
  if (user.isSuperAdmin || keys.some((k) => tenant.permissions.has(k))) return;
  throw new ForbiddenException(`Missing permission: ${keys.join(' or ')}`);
}

// ── References ────────────────────────────────────────────────────────────────
type RefKind = 'learner' | 'course' | 'batch' | 'staff' | 'enrollment' | 'session' | 'assignment' | 'assessment' | 'lead' | 'source';

/** Checks that every referenced id belongs to the active business. */
export async function assertTrainingRefs(db: Db, tenant: TenantContext, refs: Partial<Record<RefKind, string | null | undefined>>) {
  const businessId = tenant.businessId;
  const where = { businessId };
  const checks: [string, Promise<unknown> | null][] = [
    ['Learner', refs.learner ? db.trainingLearner.findFirst({ where: { id: refs.learner, ...where }, select: { id: true } }) : null],
    ['Course', refs.course ? db.trainingCourse.findFirst({ where: { id: refs.course, ...where }, select: { id: true } }) : null],
    ['Batch', refs.batch ? db.trainingBatch.findFirst({ where: { id: refs.batch, ...where }, select: { id: true } }) : null],
    ['Trainer / team member', refs.staff ? db.trainingStaff.findFirst({ where: { id: refs.staff, ...where }, select: { id: true } }) : null],
    ['Admission', refs.enrollment ? db.trainingEnrollment.findFirst({ where: { id: refs.enrollment, ...where }, select: { id: true } }) : null],
    ['Session', refs.session ? db.trainingSession.findFirst({ where: { id: refs.session, ...where }, select: { id: true } }) : null],
    ['Assignment', refs.assignment ? db.trainingAssignment.findFirst({ where: { id: refs.assignment, ...where }, select: { id: true } }) : null],
    ['Assessment', refs.assessment ? db.trainingAssessment.findFirst({ where: { id: refs.assessment, ...where }, select: { id: true } }) : null],
    ['Enquiry', refs.lead ? db.lead.findFirst({ where: { id: refs.lead, ...where }, select: { id: true } }) : null],
    ['Enquiry source', refs.source ? db.leadSource.findFirst({ where: { id: refs.source, ...where }, select: { id: true } }) : null],
  ];
  for (const [label, p] of checks) {
    if (p && !(await p)) throw new BadRequestException(`${label} does not belong to this business`);
  }
}

// ── Numbering ─────────────────────────────────────────────────────────────────
type CodeModel = 'trainingLearner' | 'trainingCourse' | 'trainingBatch' | 'trainingStaff';

/** Next free code (LRN-0001, CRS-001…) for a model with a `code` column. */
export function nextCode(db: Db, model: CodeModel, businessId: string, prefix: string, width: number) {
  // The four delegates share the same findFirst/count shape for `code`.
  const d = db[model] as unknown as {
    count(args: { where: object }): Promise<number>;
    findFirst(args: { where: object; select: object }): Promise<unknown>;
  };
  const scope = model === 'trainingStaff' ? { businessId, code: { startsWith: prefix } } : { businessId };
  return nextNumber(prefix, width, () => d.count({ where: scope }), async (c) => !!(await d.findFirst({ where: { businessId, code: c }, select: { id: true } })));
}

export function nextAdmissionNumber(db: Db, businessId: string) {
  return nextNumber('ADM-', 4, () => db.trainingEnrollment.count({ where: { businessId } }), async (n) => !!(await db.trainingEnrollment.findFirst({ where: { businessId, number: n }, select: { id: true } })));
}

export function nextInvoiceNumber(db: Db, businessId: string) {
  return nextNumber('INV-', 4, () => db.invoice.count({ where: { businessId } }), async (n) => !!(await db.invoice.findFirst({ where: { businessId, number: n }, select: { id: true } })));
}

/** Retries a create when a concurrent request took the same number (unique violation). */
export async function withFreshNumber<T>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
      throw e;
    }
  }
}

// ── Lists: search, sort, pagination ───────────────────────────────────────────
export interface PageQuery {
  page?: number;
  pageSize?: number;
  sort?: string;
  dir?: 'asc' | 'desc';
}

export function paging(q: PageQuery, defSize = 25) {
  const pageSize = Math.min(Math.max(Number(q.pageSize) || defSize, 1), 200);
  const page = Math.max(Number(q.page) || 1, 1);
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize };
}

export const paged = <T>(rows: T[], total: number, page: number, pageSize: number) => ({
  rows,
  total,
  page,
  pageSize,
  pages: Math.max(1, Math.ceil(total / pageSize)),
});

/** orderBy from ?sort=field&dir=asc, limited to the allowed fields. */
export type Dir = 'asc' | 'desc';
export function sortBy<T>(q: PageQuery, allowed: Record<string, (dir: Dir) => T>, fallback: T): T {
  const dir: Dir = q.dir === 'asc' ? 'asc' : 'desc';
  const make = q.sort ? allowed[q.sort] : undefined;
  return make ? make(dir) : fallback;
}

// ── Money & dates ─────────────────────────────────────────────────────────────
export const DAY_MS = 86_400_000;
export const IST_MS = 330 * 60_000;
export const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
export const optDay = (v: string | null | undefined) => (v === undefined ? undefined : v ? day(v) : null);

/** Today's IST calendar date as YYYY-MM-DD. */
export const todayIso = () => new Date(Date.now() + IST_MS).toISOString().slice(0, 10);
/** Today's IST calendar date for @db.Date columns (UTC midnight of that date). */
export const todayDate = () => day(todayIso());

/** Start of today (IST) as an instant. */
export function startOfTodayIst(): Date {
  const ist = new Date(Date.now() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_MS);
}

/** Invoice totals: subtotal after discount, GST on top. */
export function invoiceTotals(lines: { quantity: number; rate: number }[], discount: number, taxRate: number) {
  const gross = Math.round(lines.reduce((n, l) => n + l.quantity * l.rate, 0));
  const subtotal = Math.max(0, gross - Math.max(0, discount));
  const taxAmount = Math.round((subtotal * taxRate) / 100);
  return { gross, subtotal, taxAmount, total: subtotal + taxAmount };
}

/** Unpaid / Partially paid / Paid / Refunded, from an invoice and its fee link. */
export function paymentStatus(inv: { status: string; total: number; amountPaid: number }, refunded = 0): 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'REFUNDED' {
  if (refunded > 0) return 'REFUNDED';
  if (inv.amountPaid >= inv.total && inv.total > 0) return 'PAID';
  if (inv.amountPaid > 0) return 'PARTIALLY_PAID';
  return 'UNPAID';
}

export const outstandingOf = (inv: { status: string; total: number; amountPaid: number }) =>
  inv.status === 'VOID' || inv.status === 'DRAFT' ? 0 : Math.max(0, inv.total - inv.amountPaid);

/** Attendance % where Late counts as attended and Excused is left out. */
export function attendancePct(rows: { status: string }[]): number | null {
  const counted = rows.filter((r) => r.status !== 'EXCUSED');
  if (!counted.length) return null;
  const attended = counted.filter((r) => r.status === 'PRESENT' || r.status === 'LATE').length;
  return Math.round((attended / counted.length) * 1000) / 10;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
/** Random 10-character code printed on certificates for verification. */
export function verifyCode(): string {
  return Array.from(randomBytes(10), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export function gradeFor(pct: number): string {
  return pct >= 90 ? 'A+' : pct >= 80 ? 'A' : pct >= 70 ? 'B+' : pct >= 60 ? 'B' : pct >= 50 ? 'C' : pct >= 40 ? 'D' : 'F';
}

export async function userNames(db: Db, ids: (string | null | undefined)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((x): x is string => !!x))];
  if (!unique.length) return new Map();
  const users = await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true } });
  return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName === '-' ? '' : u.lastName}`.trim()]));
}

@Injectable()
export class TrainingAudit {
  constructor(private readonly audit: AuditService) {}

  log(tenant: TenantContext, user: AuthUser | null, entityType: string, action: string, id: string, meta?: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType,
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user?.id ?? null,
      metadata,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }
}
