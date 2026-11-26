export interface ApiUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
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
