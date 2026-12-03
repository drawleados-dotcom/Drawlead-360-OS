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
  /** customIndustry: typed by the owner who chose "Other" (with or without a category). */
  settings?: { customIndustry?: string } | null;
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
    activeIndustries: number;
  };
  businessesByStatus: Record<string, number>;
  /** Real signups by review status: PENDING / APPROVED / REJECTED. */
  signupReviews: Record<string, number>;
  recentActivity: AdminActivity[];
  growth: {
    /** Workspaces (accounts) created by real signups. */
    workspaces: { total: number; last30: number };
    signups: { total: number; today: number; last7: number; last30: number };
    visits: {
      total: number;
      today: number;
      last7: number;
      last30: number;
      uniqueVisitors30: number;
    };
    /** Last 30 days, oldest first; day is YYYY-MM-DD in platform time. */
    daily: { day: string; signups: number; visits: number; workspaces: number; totalWorkspaces: number }[];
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
  signupReview: SignupReview;
  signupReviewedAt: string | null;
  signupReviewNote: string | null;
  accounts: {
    id: string;
    name: string;
    status: string;
    createdAt: string;
    /** Registration number and URL ("…/Boss/001/name"); null for older workspaces. */
    workspaceNo: number | null;
    workspaceUrl: string | null;
    businesses: {
      id: string;
      name: string;
      industryKey: string | null;
      industryLabel: string | null;
      createdAt: string;
    }[];
  }[];
}

export type SignupReview = 'PENDING' | 'APPROVED' | 'REJECTED';

/** One page of a platform directory. */
export interface Paged<T> {
  total: number;
  page: number;
  pageSize: number;
  rows: T[];
}

/** An audit entry shown in Super Admin activity feeds. */
export interface AdminActivity {
  id: string;
  action: string;
  entityType: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: string;
  workspace: string | null;
  business: string | null;
}

export type AccountType = 'STANDARD' | 'QUICK_START' | 'DEMO' | 'PLATFORM';

export interface AdminAccount {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  type: AccountType;
  industry: string | null;
  owner: { id: string; firstName: string; lastName: string; email: string };
  _count: { businesses: number; memberships: number };
}

export interface AdminAccountDetail {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  type: AccountType;
  owner: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    status: string;
    lastLoginAt: string | null;
  };
  businesses: {
    id: string;
    name: string;
    industryKey: string | null;
    industry: string | null;
    status: string;
    createdAt: string;
    _count: { branches: number; memberships: number };
  }[];
  _count: { memberships: number; roles: number };
  activity: AdminActivity[];
}

export interface AdminBusiness {
  id: string;
  name: string;
  industryKey: string | null;
  industry: string | null;
  status: string;
  createdAt: string;
  account: {
    id: string;
    name: string;
    status: string;
    workspaceUrl: string | null;
    owner: { firstName: string; lastName: string; email: string };
  };
  _count: { branches: number; memberships: number };
  subscriptionStatus: SubscriptionStatus;
  billingCycle: 'MONTHLY' | 'YEARLY';
  trialEndsAt: string | null;
  renewsAt: string | null;
  plan: { id: string; key: string; name: string; priceMonthly: number; priceYearly: number; currency: string } | null;
}

export interface AdminBusinessDetail {
  id: string;
  name: string;
  legalName: string | null;
  industryKey: string | null;
  industry: string | null;
  status: string;
  timezone: string;
  currency: string;
  country: string;
  createdAt: string;
  account: {
    id: string;
    name: string;
    status: string;
    workspaceUrl: string | null;
    owner: { firstName: string; lastName: string; email: string; phone: string | null };
  };
  branches: { id: string; name: string; code: string; city: string | null; status: string; isPrimary: boolean }[];
  _count: { memberships: number; customers: number; leads: number; projects: number; employees: number };
  os: { name: string; publishedVersion: number; isEnabled: boolean; pinnedVersion: number } | null;
  activity: AdminActivity[];
  subscriptionStatus: SubscriptionStatus;
  billingCycle: 'MONTHLY' | 'YEARLY';
  trialEndsAt: string | null;
  renewsAt: string | null;
  planId: string | null;
}

// ── Super Admin portal ──
export type PlatformRole = 'OWNER' | 'ADMIN' | 'SUPPORT' | 'BILLING' | 'VIEWER';
export type PlatformCapability = 'view' | 'customers' | 'customers.delete' | 'catalog' | 'billing' | 'staff';
export type SubscriptionStatus = 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';

export interface PlatformMe {
  role: PlatformRole;
  roleName: string;
  can: PlatformCapability[];
  roles: { key: PlatformRole; name: string; description: string; can: PlatformCapability[] }[];
}

export interface AdminPlan {
  id: string;
  key: string;
  name: string;
  description: string | null;
  priceMonthly: number;
  priceYearly: number;
  currency: string;
  trialDays: number;
  maxUsers: number | null;
  maxBranches: number | null;
  departments: string[];
  isActive: boolean;
  sortOrder: number;
  _count: { businesses: number };
}

export interface AdminBoard {
  totals: { businesses: number; categories: number; paying: number; trial: number; pastDue: number; mrr: Record<string, number> };
  categories: { slug: string; name: string; businesses: number; active: number; trial: number; paying: number; suspended: number; users: number; new30: number }[];
  subscriptionsByStatus: Record<string, number>;
  plans: { key: string; name: string; businesses: number; mrr: number; currency: string }[];
  products: { key: string; count: number }[];
  trialsEnding: { id: string; name: string; trialEndsAt: string; industry: string | null }[];
  renewals: { id: string; name: string; renewsAt: string; plan: string | null }[];
}

export interface ModuleCatalog {
  businesses: number;
  departments: { key: string; name: string; on: number; overridden: number }[];
  products: { key: string; categories: string[]; industryKeys: number; on: number; overridden: number; byIndustry: number }[];
}

export interface BusinessModules {
  id: string;
  name: string;
  industryKey: string | null;
  plan: { name: string } | null;
  defaults: { departments: string[]; products: string[] };
  overrides: { departments: Record<string, boolean>; products: Record<string, boolean> };
  effective: { departments: string[]; products: string[] };
}

export interface RoleTemplateRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  permissionsEditedAt: string | null;
  permissions: number;
  businesses: number;
  products: string[];
}

export interface RoleTemplateDetail {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  permissionsEditedAt: string | null;
  permissions: string[];
  catalog: { key: string; department: string; description: string | null }[];
}

export interface PlatformStaff {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  platformRole: PlatformRole;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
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
  /** First few active memberships: role and where it applies. */
  memberships: { role: { name: string }; account: { name: string }; business: { name: string } | null }[];
  _count: { memberships: number };
}

export interface AdminIndustry {
  key: string;
  category: string;
  categorySlug: string;
  subIndustry: string;
  label: string;
  description: string | null;
  aliases: string[];
  sortOrder: number;
  isActive: boolean;
  businessCount: number;
  workspaceCount: number;
  os: { industryKey: string; name: string; publishedVersion: number; isEnabled: boolean } | null;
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
