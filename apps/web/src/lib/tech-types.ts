// Computer & Programming OS: API shapes (mirror apps/api/src/tech).

import type { TechProduct } from './tech-products';

export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

export const TECH_EVENT_LABELS: Record<string, string> = {
  leadCreated: 'New leads',
  leadAssigned: 'Lead assignments',
  leadFollowUp: 'Lead follow-up reminders',
  customerCreated: 'New customers',
  projectCreated: 'New projects',
  projectDeadline: 'Project deadlines',
  taskAssigned: 'Task assignments',
  taskDeadline: 'Task deadlines',
  employeeActivity: 'Employee activities',
  timesheetApproval: 'Timesheet approvals',
  invoiceCreated: 'Invoice creation',
  paymentUpdate: 'Payment updates',
  paymentOverdue: 'Outstanding payments',
  subscriptionRenewal: 'Subscription renewals',
};

export interface TechWorkspace {
  organization: {
    id: string;
    name: string;
    legalName: string | null;
    currency: string;
    timezone: string;
    industryKey: string | null;
    status: string;
    logoUrl: string | null;
  };
  product: TechProduct;
  category: string;
  modules: { key: string; label: string; permission: string; allowed: boolean }[];
  access: {
    roles: { name: string; slug: string; scope: string; branch: string | null }[];
    dataScope: 'ALL' | 'DEPARTMENT' | 'OWN';
    permissionCount: number;
  };
}

export interface TechSettings {
  organization: { name: string; legalName: string; currency: string; timezone: string; industryKey: string | null };
  product: TechProduct;
  logoUrl: string | null;
  profile: { email: string; phone: string; website: string; addressLine: string; city: string; state: string; postalCode: string; country: string; taxId: string };
  tax: { taxName: string; defaultRate: number; pricesIncludeTax: boolean; rates: { name: string; rate: number }[] };
  invoice: { prefix: string; paymentTermsDays: number; terms: string; footer: string; paymentInstructions: string };
  customer: { codePrefix: string; categories: string[] };
  project: { codePrefix: string; defaultPriority: Priority; budgetAlertPct: number };
  task: { categories: string[]; defaultPriority: Priority; remindOverdue: boolean };
  lead: { lostReasons: string[]; followUpDays: number; sources: string[] };
  employee: { idPrefix: string; workHoursPerDay: number; workDays: number[]; leaveTypes: { name: string; daysPerYear: number }[] };
  expense: { categories: string[]; approvalRequired: boolean; autoApproveBelow: number };
  subscription: { renewalReminderDays: number };
  notifications: Record<string, boolean>;
  workspace: { dateFormat: string; fiscalYearStartMonth: number; weekStart: number };
}

// ── Phase 2: dashboard, CRM, leads, projects, tasks ───────────────────────────
export type CustomerType = 'COMPANY' | 'INDIVIDUAL';
export type CustomerStatus = 'PROSPECT' | 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
export type LeadStatus = 'NEW' | 'CONTACTED' | 'QUALIFIED' | 'PROPOSAL' | 'NEGOTIATION' | 'CONVERTED' | 'LOST';
export type ProjectStatus = 'PLANNING' | 'NOT_STARTED' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE' | 'CANCELLED';
export type ActivityKind = 'NOTE' | 'CALL' | 'EMAIL' | 'MEETING' | 'MESSAGE' | 'SYSTEM';
export type EntityType = 'CUSTOMER' | 'LEAD' | 'PROJECT' | 'TASK';

export interface StatusDef<T extends string> { value: T; label: string; tone: string }

export const CUSTOMER_STATUS: StatusDef<CustomerStatus>[] = [
  { value: 'ACTIVE', label: 'Active', tone: 'bg-emerald-50 text-emerald-700' },
  { value: 'PROSPECT', label: 'Prospect', tone: 'bg-sky-50 text-sky-700' },
  { value: 'INACTIVE', label: 'Inactive', tone: 'bg-slate-100 text-slate-500' },
  { value: 'BLOCKED', label: 'Blocked', tone: 'bg-red-50 text-red-600' },
];
export const LEAD_STATUS: StatusDef<LeadStatus>[] = [
  { value: 'NEW', label: 'New', tone: 'bg-slate-100 text-slate-700' },
  { value: 'CONTACTED', label: 'Contacted', tone: 'bg-sky-50 text-sky-700' },
  { value: 'QUALIFIED', label: 'Qualified', tone: 'bg-indigo-50 text-indigo-700' },
  { value: 'PROPOSAL', label: 'Proposal', tone: 'bg-violet-50 text-violet-700' },
  { value: 'NEGOTIATION', label: 'Negotiation', tone: 'bg-amber-50 text-amber-700' },
  { value: 'CONVERTED', label: 'Converted', tone: 'bg-emerald-50 text-emerald-700' },
  { value: 'LOST', label: 'Lost', tone: 'bg-red-50 text-red-600' },
];
export const PROJECT_STATUS: StatusDef<ProjectStatus>[] = [
  { value: 'PLANNING', label: 'Planning', tone: 'bg-slate-100 text-slate-700' },
  { value: 'NOT_STARTED', label: 'Not started', tone: 'bg-slate-100 text-slate-500' },
  { value: 'IN_PROGRESS', label: 'In progress', tone: 'bg-blue-50 text-blue-700' },
  { value: 'ON_HOLD', label: 'On hold', tone: 'bg-amber-50 text-amber-700' },
  { value: 'COMPLETED', label: 'Completed', tone: 'bg-emerald-50 text-emerald-700' },
  { value: 'CANCELLED', label: 'Cancelled', tone: 'bg-red-50 text-red-600' },
];
export const TASK_STATUS: StatusDef<TaskStatus>[] = [
  { value: 'TODO', label: 'To do', tone: 'bg-slate-100 text-slate-700' },
  { value: 'IN_PROGRESS', label: 'In progress', tone: 'bg-blue-50 text-blue-700' },
  { value: 'IN_REVIEW', label: 'In review', tone: 'bg-violet-50 text-violet-700' },
  { value: 'DONE', label: 'Done', tone: 'bg-emerald-50 text-emerald-700' },
  { value: 'CANCELLED', label: 'Cancelled', tone: 'bg-slate-100 text-slate-400' },
];
export const PRIORITIES: StatusDef<Priority>[] = [
  { value: 'HIGH', label: 'High', tone: 'bg-red-50 text-red-700' },
  { value: 'MEDIUM', label: 'Medium', tone: 'bg-amber-50 text-amber-700' },
  { value: 'LOW', label: 'Low', tone: 'bg-slate-100 text-slate-600' },
];
export const FOLLOW_UP_MODES = ['CALL', 'EMAIL', 'MEETING', 'WHATSAPP', 'VISIT'] as const;

export interface Person { id: string; name: string; email: string; roles: string[] }
export interface Named { id: string; name: string }
export interface Paged<T> { rows: T[]; total: number; page: number; pageSize: number; pages: number; counts: Record<string, number> }

export interface CustomerRow {
  id: string; code: string | null; name: string; company: string | null; email: string | null; phone: string | null;
  type: CustomerType; category: string | null; status: CustomerStatus; owner: Named | null;
  primaryContact: { name: string; phone: string | null; email: string | null } | null;
  projects: number; leads: number; createdAt: string;
}
export interface Contact { id: string; name: string; designation: string | null; email: string | null; phone: string | null; isPrimary: boolean; notes: string | null }
export interface Address { id: string; label: string; line1: string; line2: string | null; city: string | null; state: string | null; postalCode: string | null; country: string | null; isDefault: boolean }
export interface CustomerDetail {
  id: string; code: string | null; name: string; company: string | null; email: string | null; phone: string | null;
  type: CustomerType; category: string | null; status: CustomerStatus; owner: Named | null; createdAt: string;
  address: string | null; notes: string | null; industry: string | null; website: string | null; taxId: string | null; tags: string[];
  branchId: string | null; createdBy: string | null; updatedAt: string;
  contacts: Contact[]; addresses: Address[];
  projects: { id: string; code: string; name: string; status: ProjectStatus; progress: number; endDate: string | null; priority: Priority; budget: number }[];
  leads: { id: string; name: string; status: LeadStatus; value: number | null; createdAt: string; convertedAt: string | null }[];
  transactions: null | {
    invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number }[];
    payments: { id: string; amount: number; date: string; method: string | null; reference: string | null; invoice: { number: string } | null }[];
    billed: number; paid: number; outstanding: number;
  };
}

export interface LeadRow {
  id: string; name: string; company: string | null; email: string | null; phone: string | null; value: number | null;
  status: LeadStatus; priority: Priority; source: Named | null; owner: Named | null; followUpAt: string | null; overdue: boolean;
  expectedCloseAt: string | null; customer: Named | null; lostReason: string | null; createdAt: string;
}
export interface FollowUp {
  id: string; dueAt: string; mode: string; note: string | null; status: 'PENDING' | 'DONE' | 'CANCELLED'; overdue: boolean; outcome: string | null;
  assignee: Named | null; completedAt: string | null; completedBy: string | null; createdBy: string | null;
}
export interface LeadDetail extends LeadRow { notes: string | null; branchId: string | null; convertedAt: string | null; lostAt: string | null; createdBy: string | null; updatedAt: string; followUps: FollowUp[] }
export interface GroupStat { name: string; total: number; converted: number; lost: number; open: number; value: number; wonValue: number; conversionRate: number | null }
export interface LeadAnalytics {
  from: string; to: string;
  totals: { leads: number; open: number; converted: number; lost: number; conversionRate: number | null; pipelineValue: number; wonValue: number; avgDaysToConvert: number | null };
  byStatus: { status: LeadStatus; label: string; count: number; value: number }[];
  bySource: GroupStat[]; byOwner: GroupStat[];
  lostReasons: { reason: string; count: number }[];
  monthly: { month: string; label: string; created: number; converted: number }[];
}

export interface ProjectRow {
  id: string; code: string; name: string; status: ProjectStatus; priority: Priority; customer: Named | null; manager: Named | null;
  startDate: string | null; endDate: string | null; actualEndDate: string | null; budget: number; progress: number; members: number;
  tasks: { total: number; open: number; done: number; overdue: number }; overdue: boolean; branchId: string | null; createdAt: string;
}
export interface ProjectDetail extends Omit<ProjectRow, 'members' | 'customer'> {
  description: string | null; createdBy: string | null; updatedAt: string;
  customer: { id: string; name: string; company: string | null; email: string | null; phone: string | null } | null;
  members: { id: string; userId: string; role: string | null; name: string; email: string; addedAt: string }[];
  taskStatus: Record<TaskStatus, number>; taskProgress: number | null; estimateHours: number;
  finance: null | { spent: number; invoiced: number; received: number; budgetUsedPct: number | null };
}

export interface TaskRow {
  id: string; title: string; status: TaskStatus; priority: Priority; category: string | null;
  project: { id: string; code: string; name: string } | null; assignees: Named[];
  startDate: string | null; dueDate: string | null; estimateHours: number | null; overdue: boolean; comments: number; completedAt: string | null; createdAt: string;
}
export interface TaskComment { id: string; body: string; author: Named; mine: boolean; createdAt: string; edited: boolean }
export interface TaskDetail extends Omit<TaskRow, 'comments'> {
  description: string | null; createdBy: string | null; projectManager: string | null; updatedAt: string; comments: TaskComment[];
}

export interface Activity {
  id: string; entityType: EntityType; entityId: string; kind: ActivityKind; subject: string | null; content: string | null;
  actor: Named | null; mine: boolean; occurredAt: string; createdAt: string;
}
export interface Attachment { id: string; name: string; mimeType: string; size: number; uploadedBy: string | null; mine: boolean; createdAt: string; url: string; downloadUrl: string }

export interface TechDashboard {
  generatedAt: string;
  dataScope: 'ALL' | 'DEPARTMENT' | 'OWN';
  counts: {
    customers: number | null; leads: number | null; openLeads: number | null; followUpsDue: number | null;
    projects: number | null; activeProjects: number | null; completedProjects: number | null;
    pendingTasks: number | null; overdueTasks: number | null; myTasksDueSoon: number | null; employees: number | null;
  };
  revenue: null | { thisMonth: number; lastMonth: number; outstanding: number; overdueInvoices: number };
  expenses: null | { thisMonth: number; lastMonth: number; byCategory: { category: string; amount: number }[] };
  chart: null | { month: string; label: string; revenue: number | null; expenses: number | null }[];
  deadlines: { kind: 'TASK' | 'PROJECT' | 'FOLLOW_UP'; id: string; title: string; sub: string | null; due: string; who: string | null; link: string; mine: boolean; overdue: boolean }[];
  projectPerformance: null | { id: string; code: string; name: string; status: ProjectStatus; progress: number; timeUsed: number | null; endDate: string | null; tasks: { total: number; done: number; overdue: number }; health: 'ON_TRACK' | 'AT_RISK' | 'DELAYED' }[];
  employeePerformance: null | { id: string; name: string; completed: number; onTime: number; open: number; overdue: number; onTimeRate: number | null }[];
  recentActivity: { id: string; entityType: EntityType; entityId: string; title: string | null; kind: ActivityKind; subject: string | null; content: string | null; actor: string | null; occurredAt: string }[];
}

// ── Creative Studio OS: packages, quotes, proofs ──────────────────────────────
export interface TechPackage {
  id: string; name: string; category: string | null; price: number; unit: string; deliverables: string[];
  revisions: number; turnaroundDays: number; description: string | null; isActive: boolean;
}
export type QuoteStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED';
export interface QuoteLine { packageId?: string; description: string; quantity: number; rate: number; amount: number; revisions?: number }
export interface TechQuote {
  id: string; number: string; title: string; status: QuoteStatus; items: QuoteLine[]; subtotal: number; discount: number; taxRate: number; taxAmount: number; total: number;
  validUntil: string | null; sentAt: string | null; acceptedAt: string | null; acceptedBy: string | null; declineReason: string | null; notes: string | null; createdAt: string;
  createdBy: string | null;
  customer: { id: string; name: string; company: string | null; email: string | null; phone: string | null };
  project: { id: string; code: string; name: string } | null;
}
export interface TechQuoteRow { id: string; number: string; title: string; status: QuoteStatus; total: number; validUntil: string | null; createdAt: string; lines: number; customer: { id: string; name: string }; project: { id: string; code: string } | null }
export interface TechProofList {
  revisionsIncluded: number | null;
  revisionsUsed: number;
  proofs: { id: string; version: number; title: string; link: string | null; note: string | null; status: 'PENDING' | 'APPROVED' | 'CHANGES'; feedback: string | null; decidedAt: string | null; decidedBy: string | null; recordedBy: string | null; createdAt: string; file: { id: string; name: string; url: string; downloadUrl: string } | null }[];
}
