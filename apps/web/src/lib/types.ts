export interface ApiUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  isSuperAdmin: boolean;
  status?: string;
}

export interface Account {
  id: string;
  name: string;
  slug: string;
  status: string;
}

export interface Business {
  id: string;
  name: string;
  slug: string;
  industryKey: string | null;
  status: string;
  accountId: string;
  currency?: string;
  account?: { id: string; name: string };
}

export interface Branch {
  id: string;
  businessId: string;
  name: string;
  code: string;
  city: string | null;
  state: string | null;
  isPrimary: boolean;
  status: string;
}

export interface Membership {
  id: string;
  status: string;
  scope: string;
  user: { id: string; email: string; firstName: string; lastName: string; status: string };
  role: { id: string; name: string; slug: string };
  branch?: { id: string; name: string; code: string } | null;
}

export interface Role {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  permissions: { permission: { key: string } }[];
  _count?: { memberships: number };
}

export interface TenantContextDto {
  accountId: string;
  businessId: string;
  branchId: string | null;
  allowedBranchIds: string[] | null;
  permissions: string[];
  industryKey?: string | null;
  products?: string[];
}

export interface SessionResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  user: ApiUser;
  defaultBusinessId?: string;
}

export interface MeResponse {
  user: ApiUser;
  accounts: Account[];
  businesses: Business[];
}

// ── Sales ─────────────────────────────────────────────────────────────────────

export type LeadStage =
  | 'NEW'
  | 'CONTACTED'
  | 'QUALIFIED'
  | 'PROPOSAL'
  | 'WON'
  | 'LOST';

export interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
}

export interface LeadSource {
  id: string;
  name: string;
  isActive: boolean;
  _count?: { leads: number };
}

export interface Lead {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  stage: LeadStage;
  value: number | null;
  notes: string | null;
  customFields?: Record<string, unknown> | null;
  lostReason: string | null;
  sourceId: string | null;
  ownerUserId: string | null;
  customerId: string | null;
  convertedAt: string | null;
  createdAt: string;
  source?: { id: string; name: string } | null;
  owner?: PersonRef | null;
  branch?: { id: string; name: string; code: string } | null;
  customer?: { id: string; name: string } | null;
  activities?: Activity[];
  _count?: { activities: number };
}

export interface Activity {
  id: string;
  type: string;
  content: string | null;
  createdAt: string;
  actor?: PersonRef | null;
}

export interface Customer {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  address?: string | null;
  createdAt: string;
  portalUser?: { id: string; email: string } | null;
  _count?: { leads: number; projects?: number; invoices?: number };
}

// ── Website ──────────────────────────────────────────────────────────────────

export interface Site {
  id: string;
  slug: string;
  published: boolean;
  headline: string | null;
  tagline: string | null;
  about: string | null;
  primaryColor: string;
  contactEmail: string | null;
  contactPhone: string | null;
  connectedDomain: string | null;
  shopifyDomain: string | null;
  _count?: { posts: number; products: number };
}

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string | null;
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  active: boolean;
}

export interface PageListItem {
  id: string;
  name: string;
  slug: string;
  seoTitle: string | null;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Page extends PageListItem {
  seoDescription: string | null;
  html: string | null;
}

export interface PublicSite {
  slug: string;
  headline: string | null;
  tagline: string | null;
  about: string | null;
  primaryColor: string;
  contactEmail: string | null;
  contactPhone: string | null;
  connectedDomain: string | null;
  shopifyDomain: string | null;
  business: { name: string };
  posts: { id: string; title: string; slug: string; excerpt: string | null; publishedAt: string | null }[];
  products: Product[];
  pages: { id: string; name: string; slug: string }[];
}

// ── Super Admin ────────────────────────────────────────────────────────────────

export interface AdminOverview {
  counts: {
    accounts: number;
    businesses: number;
    users: number;
    leads: number;
    customers: number;
    industries: number;
  };
  businessesByStatus: Record<string, number>;
  growth: {
    signups: { total: number; today: number; last7: number; last30: number };
    visits: {
      total: number;
      today: number;
      last7: number;
      last30: number;
      uniqueVisitors30: number;
    };
    /** Last 30 days, oldest first; day is YYYY-MM-DD in platform time. */
    daily: { day: string; signups: number; visits: number }[];
    activeUsers7: number;
    /** Counted from when visit tracking began (or 30 days ago, if later). */
    conversion: { since: string; signups: number; uniqueVisitors: number; rate: number | null };
    recentSignups: {
      id: string;
      name: string;
      email: string;
      phone: string | null;
      createdAt: string;
      workspace: string | null;
      business: string | null;
      industry: string | null;
    }[];
    topIndustries: { label: string; count: number }[];
    trafficSources: { source: string; count: number }[];
  };
}

/** A real person who created a workspace (demo logins and admins excluded). */
export interface AdminSignup {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  signupSeconds: number | null;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
  accounts: {
    id: string;
    name: string;
    status: string;
    createdAt: string;
    businesses: {
      id: string;
      name: string;
      industryKey: string | null;
      industryLabel: string | null;
      createdAt: string;
    }[];
  }[];
}

export interface AdminAccount {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  owner?: { firstName: string; lastName: string; email: string } | null;
  _count: { businesses: number; memberships: number };
}

export interface AdminBusiness {
  id: string;
  name: string;
  industryKey: string | null;
  status: string;
  createdAt: string;
  account?: { id: string; name: string } | null;
  _count: { branches: number; memberships: number; leads: number };
}

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  /** Seconds from opening the signup form to creating the workspace. */
  signupSeconds: number | null;
  status: string;
  isSuperAdmin: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  /** Workspaces this user owns; deleting the user deletes these too. */
  ownedAccounts: { name: string }[];
  _count: { memberships: number };
}

export interface AdminIndustry {
  key: string;
  category: string;
  subIndustry: string;
  label: string;
  businessCount: number;
}

export interface SalesOverview {
  totals: {
    total: number;
    open: number;
    won: number;
    lost: number;
    openValue: number;
    wonValue: number;
    conversionRate: number;
  };
  byStage: Record<LeadStage, { count: number; value: number }>;
  bySource?: { name: string; count: number; value: number }[];
  recent: Lead[];
}

/** Quick "Start to Build" signups get a placeholder address with no inbox. */
export function displayEmail(email: string): string {
  return email.endsWith('@nologin.drawlead.invalid') ? 'Quick signup (no email)' : email;
}

/** "42 sec", "2 min 5 sec", or "—" when not recorded (older signups). */
export function formatBuildTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  if (seconds < 60) return `${seconds} sec`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m >= 60) return `${Math.floor(m / 60)} hr ${m % 60} min`;
  return s ? `${m} min ${s} sec` : `${m} min`;
}

/** Whole seconds since a Date.now() timestamp, for the signup build-time stat. */
export function secondsSince(startedAt: number): number {
  return Math.min(86_400, Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
}
