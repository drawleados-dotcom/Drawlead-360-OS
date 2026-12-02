import { Injectable } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { creativeKind, techProductFor } from './tech-products';

export type Db = PrismaClient | Prisma.TransactionClient;
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';

/** In-app notification events an organisation can switch on or off. */
export const TECH_EVENTS = [
  'leadCreated', 'leadAssigned', 'leadFollowUp', 'customerCreated', 'projectCreated', 'projectDeadline',
  'taskAssigned', 'taskDeadline', 'employeeActivity', 'timesheetApproval', 'invoiceCreated',
  'paymentUpdate', 'paymentOverdue', 'subscriptionRenewal',
] as const;
export type TechEvent = (typeof TECH_EVENTS)[number];

export interface TechSettings {
  profile: {
    email: string;
    phone: string;
    website: string;
    addressLine: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
    /** GSTIN / VAT number printed on invoices. */
    taxId: string;
  };
  tax: {
    /** GST, VAT, Sales tax… */
    taxName: string;
    defaultRate: number;
    pricesIncludeTax: boolean;
    rates: { name: string; rate: number }[];
  };
  invoice: {
    prefix: string;
    paymentTermsDays: number;
    terms: string;
    footer: string;
    /** Bank account / UPI details printed on invoices. */
    paymentInstructions: string;
  };
  customer: { codePrefix: string; categories: string[] };
  project: { codePrefix: string; defaultPriority: Priority; budgetAlertPct: number };
  task: { categories: string[]; defaultPriority: Priority; remindOverdue: boolean };
  /** sources: suggestions offered when adding a lead (any new name is kept as a lead source). */
  lead: { lostReasons: string[]; followUpDays: number; sources: string[] };
  employee: {
    idPrefix: string;
    workHoursPerDay: number;
    /** ISO weekdays that are working days (1 = Monday … 7 = Sunday). */
    workDays: number[];
    leaveTypes: { name: string; daysPerYear: number }[];
  };
  expense: { categories: string[]; approvalRequired: boolean; autoApproveBelow: number };
  subscription: { renewalReminderDays: number };
  notifications: Record<TechEvent, boolean>;
  workspace: { dateFormat: string; fiscalYearStartMonth: number; weekStart: number };
}

/** Starter customer categories for products whose customers differ from the usual business mix. */
const CUSTOMER_CATEGORIES: Record<string, string[]> = {
  'computer-retailer': ['Walk-in', 'Corporate', 'Reseller', 'Institution', 'Government', 'Online'],
  'computer-training': ['Student', 'Corporate', 'College / school', 'Government', 'Partner'],
  'portal-and-content-provider': ['Advertiser', 'Content partner', 'Subscriber', 'Sponsor', 'Agency'],
};

/** Starter task categories per product; everything else is the same everywhere. */
const TASK_CATEGORIES: Record<string, string[]> = {
  'app-developer': ['Feature', 'Bug', 'Design', 'Testing', 'Deployment', 'Meeting'],
  'cloud-services': ['Provisioning', 'Migration', 'Monitoring', 'Support ticket', 'Maintenance', 'Meeting'],
  'computer-retailer': ['Order', 'Installation', 'Repair', 'Delivery', 'Follow-up', 'Meeting'],
  'computer-software': ['Feature', 'Bug', 'Implementation', 'Licence', 'Support', 'Meeting'],
  'computer-training': ['Class', 'Course material', 'Assessment', 'Admission', 'Follow-up', 'Meeting'],
  'data-security': ['Assessment', 'Penetration test', 'Remediation', 'Report', 'Incident', 'Meeting'],
  'erp-software': ['Requirement', 'Configuration', 'Data migration', 'Training', 'Support', 'Meeting'],
  'it-and-networks': ['Installation', 'Cabling', 'Configuration', 'Site visit', 'Maintenance', 'Support ticket'],
  'it-consultants': ['Discovery', 'Analysis', 'Proposal', 'Workshop', 'Report', 'Meeting'],
  'portal-and-content-provider': ['Article', 'Editing', 'Design', 'Publishing', 'SEO', 'Meeting'],
  programmer: ['Feature', 'Bug', 'Review', 'Deployment', 'Client call', 'Meeting'],
};

/** Creative Studio OS: task and customer categories by kind of studio. */
const CREATIVE_TASKS: Record<string, string[]> = {
  design: ['Brief', 'Concepts', 'Revisions', 'Final artwork', 'Print-ready files', 'Client call'],
  photo: ['Shoot', 'Culling', 'Editing', 'Retouching', 'Album / prints', 'Delivery'],
  video: ['Pre-production', 'Shoot', 'Editing', 'Colour & sound', 'Revisions', 'Delivery'],
  audio: ['Planning', 'Recording', 'Editing', 'Mixing', 'Publishing', 'Promotion'],
  publishing: ['Manuscript', 'Editing', 'Proofreading', 'Layout', 'Cover design', 'Print / release'],
  web: ['Discovery', 'Design', 'Development', 'Content', 'Testing', 'Launch'],
};
const CREATIVE_CUSTOMERS: Record<string, string[]> = {
  photo: ['Wedding', 'Corporate', 'Product / e-commerce', 'Family & portrait', 'Events', 'Agency'],
  video: ['Corporate', 'Wedding', 'Ad agency', 'YouTube creator', 'Events', 'Brand'],
};

export function defaultSettings(industryKey?: string | null): TechSettings {
  const kind = creativeKind(industryKey);
  const slug = techProductFor(industryKey).slug;
  return {
    profile: { email: '', phone: '', website: '', addressLine: '', city: '', state: '', postalCode: '', country: 'India', taxId: '' },
    tax: { taxName: 'GST', defaultRate: 18, pricesIncludeTax: false, rates: [{ name: 'GST 18%', rate: 18 }, { name: 'GST 12%', rate: 12 }, { name: 'GST 5%', rate: 5 }, { name: 'Exempt', rate: 0 }] },
    invoice: { prefix: 'INV-', paymentTermsDays: 15, terms: 'Payment due within the agreed term. Late payments may attract interest.', footer: 'Thank you for your business.', paymentInstructions: '' },
    customer: { codePrefix: 'CUS-', categories: (kind && CREATIVE_CUSTOMERS[kind]) || CUSTOMER_CATEGORIES[slug] || ['Enterprise', 'SMB', 'Startup', 'Government', 'Education', 'Individual', 'Partner'] },
    project: { codePrefix: 'PRJ-', defaultPriority: 'MEDIUM', budgetAlertPct: 90 },
    task: { categories: (kind && CREATIVE_TASKS[kind]) || TASK_CATEGORIES[slug] || ['General', 'Development', 'Support', 'Meeting', 'Admin'], defaultPriority: 'MEDIUM', remindOverdue: true },
    lead: {
      lostReasons: ['Price too high', 'Chose a competitor', 'No budget', 'No response', 'Not a fit'],
      followUpDays: 3,
      sources: ['Website', 'Referral', 'LinkedIn', 'Google Ads', 'Social media', 'Cold call', 'Email campaign', 'Event', 'Partner', 'Walk-in'],
    },
    employee: {
      idPrefix: 'EMP-',
      workHoursPerDay: 8,
      workDays: [1, 2, 3, 4, 5],
      leaveTypes: [{ name: 'Casual leave', daysPerYear: 12 }, { name: 'Sick leave', daysPerYear: 8 }, { name: 'Earned leave', daysPerYear: 15 }, { name: 'Unpaid leave', daysPerYear: 0 }],
    },
    expense: { categories: ['Software & subscriptions', 'Hardware', 'Cloud & hosting', 'Travel', 'Office & utilities', 'Marketing', 'Training', 'Food & meals', 'Other'], approvalRequired: true, autoApproveBelow: 0 },
    subscription: { renewalReminderDays: 7 },
    notifications: Object.fromEntries(TECH_EVENTS.map((e) => [e, true])) as Record<TechEvent, boolean>,
    workspace: { dateFormat: 'DD/MM/YYYY', fiscalYearStartMonth: 4, weekStart: 1 },
  };
}

type Section = keyof TechSettings;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Stored settings (business.settings.tech) over the defaults, section by section. */
export function readSettings(raw: Prisma.JsonValue | null | undefined, industryKey?: string | null): TechSettings {
  const base = defaultSettings(industryKey);
  const stored = isObj(raw) && isObj(raw.tech) ? raw.tech : {};
  const out = { ...base } as Record<Section, unknown>;
  for (const k of Object.keys(base) as Section[]) {
    if (isObj(stored[k])) out[k] = { ...(base[k] as object), ...(stored[k] as object) };
  }
  return out as unknown as TechSettings;
}

/** Writes audit entries for Computer & Programming OS actions. */
@Injectable()
export class TechAudit {
  constructor(private readonly audit: AuditService) {}

  log(tenant: TenantContext, user: AuthUser | null, entityType: string, action: string, id: string, meta?: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType,
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      branchId: tenant.branchId,
      actorUserId: user?.id ?? null,
      metadata,
      ip: meta?.ip,
      userAgent: meta?.userAgent,
    });
  }
}
