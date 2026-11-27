// Real Estate OS — API shapes and display helpers.

export type PropertyCategory = 'RESIDENTIAL' | 'COMMERCIAL' | 'INDUSTRIAL' | 'LAND';
export type PropertyStatus = 'AVAILABLE' | 'RESERVED' | 'SOLD' | 'RENTED' | 'OFF_MARKET';
export type ListingType = 'SALE' | 'RENT';
export type VisitStatus = 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type DealType = 'SALE' | 'RENTAL';
export type DealStatus = 'BOOKED' | 'AGREEMENT' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
export type InstallmentState = 'UPCOMING' | 'INVOICED' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'VOID';

export const CATEGORIES: PropertyCategory[] = ['RESIDENTIAL', 'COMMERCIAL', 'INDUSTRIAL', 'LAND'];
export const STATUSES: PropertyStatus[] = ['AVAILABLE', 'RESERVED', 'SOLD', 'RENTED', 'OFF_MARKET'];
export const AREA_UNITS = ['sq ft', 'sq m', 'sq yd', 'acre', 'cent', 'ground', 'hectare'];
export const FURNISHING = ['Unfurnished', 'Semi-furnished', 'Furnished'];
export const FACING = ['North', 'South', 'East', 'West', 'North-East', 'North-West', 'South-East', 'South-West'];
export const DOC_CATEGORIES = [
  'Floor plan', 'Ownership', 'Title deed', 'Approval / RERA', 'Tax receipt', 'Sale agreement',
  'Rental agreement', 'Booking form', 'KYC', 'Receipt', 'Other',
];

export interface AgentRef { id: string; name: string; color?: string; phone?: string | null; email?: string | null }

export interface PropertyCard {
  id: string;
  code: string;
  title: string;
  category: PropertyCategory;
  propertyType: string;
  listingType: ListingType;
  status: PropertyStatus;
  price: number;
  rent: number;
  deposit: number;
  area: number | null;
  areaUnit: string;
  bedrooms: number | null;
  bathrooms: number | null;
  furnishing: string | null;
  locality: string | null;
  city: string | null;
  featured: boolean;
  listedAt: string;
  coverUrl: string | null;
  agent: AgentRef | null;
  _count: { visits: number; deals: number; files: number };
}

export interface PropertyList {
  items: PropertyCard[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
  cities: string[];
}

export interface EstateFile {
  id: string;
  kind: 'IMAGE' | 'DOCUMENT';
  category: string;
  name: string;
  mimeType: string;
  size: number;
  url: string;
  downloadUrl: string;
  sharedWithClient: boolean;
  expiresOn: string | null;
  createdAt: string;
  propertyId: string | null;
  dealId: string | null;
  customerId: string | null;
  property?: { id: string; code: string; title: string } | null;
  deal?: { id?: string; number: string } | null;
  customer?: { id: string; name: string } | null;
  uploadedBy?: string | null;
}

export interface PropertyDetail extends Omit<PropertyCard, '_count' | 'agent'> {
  description: string | null;
  maintenance: number;
  parking: number | null;
  floor: string | null;
  facing: string | null;
  ageYears: number | null;
  amenities: string[];
  address: string | null;
  state: string | null;
  pincode: string | null;
  latitude: number | null;
  longitude: number | null;
  reraNumber: string | null;
  ownerName: string | null;
  ownerPhone: string | null;
  ownerEmail: string | null;
  agentId: string | null;
  branchId: string | null;
  coverFileId: string | null;
  closedAt: string | null;
  daysOnMarket: number;
  agent: AgentRef | null;
  photos: EstateFile[];
  documents: EstateFile[];
  visits: Visit[];
  deals: (DealRow & { customer: { id: string; name: string } })[];
}

export interface PropertyOption {
  id: string;
  code: string;
  title: string;
  status: PropertyStatus;
  listingType: ListingType;
  price: number;
  rent: number;
  deposit: number;
  agentId: string | null;
  locality: string | null;
  city: string | null;
}

export interface AgentOption { id: string; name: string; color: string; commissionRate: number; userId: string | null }

export interface Visit {
  id: string;
  propertyId: string;
  agentId: string | null;
  leadId: string | null;
  customerId: string | null;
  visitorName: string;
  visitorPhone: string | null;
  scheduledAt: string;
  durationMin: number;
  status: VisitStatus;
  notes: string | null;
  feedback: string | null;
  interest: 'HOT' | 'WARM' | 'COLD' | null;
  property?: { id: string; code: string; title: string; locality: string | null; city?: string | null; address?: string | null; status?: PropertyStatus };
  agent?: AgentRef | null;
  customer?: { id: string; name: string; phone: string | null } | null;
  lead?: { id: string; name: string; phone: string | null; stage: string } | null;
}

export interface ScheduleSummary { scheduled: number; invoiced: number; received: number; outstanding: number; overdue: number }

export interface DealRow extends ScheduleSummary {
  id: string;
  number: string;
  type: DealType;
  status: DealStatus;
  price: number;
  value: number;
  bookingAmount: number;
  deposit: number;
  bookingDate: string;
  agreementDate: string | null;
  completionDate: string | null;
  leaseStart: string | null;
  leaseEnd: string | null;
  commissionRate: number;
  property: { id: string; code: string; title: string; locality: string | null; city: string | null };
  customer: { id: string; name: string; phone: string | null };
  agent: AgentRef | null;
}

export interface Installment {
  id: string;
  label: string;
  dueDate: string;
  amount: number;
  invoiceId: string | null;
  state: InstallmentState;
  invoice: { id: string; number: string; status: string; total: number; amountPaid: number; taxAmount: number; issueDate: string } | null;
}

export interface Commission {
  id: string;
  rate: number;
  amount: number;
  status: 'PENDING' | 'APPROVED' | 'PAID' | 'CANCELLED';
  approvedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  agent: AgentRef;
  deal?: {
    id: string; number: string; type: DealType; status: DealStatus; price: number;
    property: { code: string; title: string }; customer: { name: string };
  };
}

export interface DealDetail extends Omit<DealRow, 'property' | 'customer'> {
  notes: string | null;
  cancelReason: string | null;
  rentDueDay: number | null;
  escalationPct: number | null;
  property: PropertyDetail & { coverUrl: string | null };
  customer: { id: string; name: string; phone: string | null; email: string | null; address: string | null; userId: string | null };
  agent: (AgentRef & { commissionRate: number }) | null;
  lead: { id: string; name: string; stage: string } | null;
  installments: Installment[];
  summary: ScheduleSummary;
  commissions: Commission[];
  payments: { id: string; amount: number; date: string; method: string | null; reference: string | null; note: string | null; invoice: { id: string; number: string } | null }[];
  files: EstateFile[];
  business: { name: string; legalName: string | null; currency: string; branch: { address: string | null; city: string | null; phone: string | null } | null; paymentInstructions: string };
}

export interface ClientPreferences {
  purpose?: 'BUY' | 'RENT' | 'INVEST' | 'SELL' | 'LEASE_OUT';
  types?: string[];
  budgetMin?: number | null;
  budgetMax?: number | null;
  locations?: string;
  bedrooms?: number | null;
  mustHave?: string;
  // Legacy lead intake fields copied on conversion.
  propertyType?: string;
  bhk?: string;
  budgetRange?: string;
  locationPreference?: string;
}

export interface ClientRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  preferences: ClientPreferences | null;
  hasPortal: boolean;
  purchases: number;
  rentals: number;
  createdAt: string;
  _count: { leads: number; siteVisits: number; deals: number; files: number };
}

export interface ClientDetail {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  address: string | null;
  notes: string | null;
  preferences: ClientPreferences | null;
  hasPortal: boolean;
  portalEmail: string | null;
  createdAt: string;
  leads: {
    id: string; name: string; stage: string; value: number | null; createdAt: string; customFields: Record<string, unknown> | null;
    source: { name: string } | null; owner: { firstName: string; lastName: string } | null;
    activities: { id: string; type: string; content: string | null; createdAt: string; actor: { firstName: string; lastName: string } | null }[];
  }[];
  siteVisits: (Visit & { property: { id: string; code: string; title: string }; agent: { name: string } | null })[];
  deals: (DealRow & { overdueCount: number })[];
  files: EstateFile[];
  payments: { id: string; amount: number; date: string; method: string | null; reference: string | null; invoice: { number: string } | null }[];
  summary: ScheduleSummary;
}

export interface AgentRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  licenseNo: string | null;
  commissionRate: number;
  monthlyTarget: number;
  color: string;
  isActive: boolean;
  employeeId: string | null;
  branchId: string | null;
  user: { id: string; email: string } | null;
  employee: { id: string; name: string; code: string | null } | null;
  activeListings: number;
  _count: { properties: number };
  stats: {
    deals: number; closed: number; value: number; monthDeals: number; monthValue: number; visits: number; visitsDone: number;
    upcomingVisits: number; conversion: number; commissionEarned: number | null; commissionDue: number | null;
  };
}

export interface EstateSettings {
  propertyTypes: string[];
  amenities: string[];
  defaultCommission: number;
  defaultRentalCommission: number;
  visitReminderHours: number[];
  paymentReminderDays: number;
  agreementExpiryDays: number;
  rentTaxRate: number;
  paymentInstructions: string;
}

export interface EstateDashboard {
  properties: { total: number; available: number; reserved: number; sold: number; rented: number; offMarket: number };
  activeLeads: number;
  clients: number;
  revenue: { thisMonth: number; series: { label: string; collected: number; booked: number; deals: number }[] } | null;
  bookingsThisMonth: number;
  upcomingVisits: Visit[];
  payments: { overdue: number; dueSoon: number; items: { id: string; label: string; dueDate: string; amount: number; state: InstallmentState; deal: { id: string; number: string; customer: { name: string } } }[] };
  expiringLeases: { id: string; number: string; leaseEnd: string; price: number; property: { code: string; title: string }; customer: { name: string } }[];
  recentActivity: { id: string; action: string; entityType: string; entityId: string | null; metadata: Record<string, unknown> | null; createdAt: string; actor: string }[];
  featured: { id: string; code: string; title: string; listingType: ListingType; price: number; rent: number; locality: string | null; city: string | null; bedrooms: number | null; area: number | null; areaUnit: string; coverUrl: string | null }[];
  myAgent: { id: string; name: string } | null;
  seeAll: boolean;
}

export interface EstateReports {
  period: { year: number; month: number | null };
  properties: {
    byCategory: Record<string, { total: number; available: number; reserved: number; sold: number; rented: number }>;
    total: number; listedInPeriod: number; closedInPeriod: number; avgDaysOnMarket: number | null;
    top: { id: string; code: string; title: string; status: PropertyStatus; visits: number; deals: number; days: number }[];
  };
  sales: { booked: number; value: number; registered: number; cancelled: number; monthly: { label: string; value: number; count: number }[] };
  rentals: { newLeases: number; activeLeases: number; rentRoll: number; occupancy: number | null; monthly: { label: string; due: number; collected: number }[] };
  leads: { total: number; won: number; conversion: number; stages: Record<string, number>; bySource: { name: string; total: number; won: number; rate: number }[] };
  agents: { id: string; name: string; color: string; deals: number; value: number; visits: number; visitsDone: number; conversion: number; commission: number; target: number }[];
  finance: {
    revenue: number; expenses: number;
    monthly: { label: string; revenue: number; expenses: number }[];
    revenueByType: Record<string, number>;
    expensesByCategory: Record<string, number>;
  } | null;
}

export interface RealEstatePortalView {
  business: { name: string; currency: string; paymentInstructions: string };
  customers: { id: string; name: string }[];
  deals: {
    id: string; number: string; type: DealType; status: DealStatus; price: number; value: number; bookingAmount: number; deposit: number;
    bookingDate: string; agreementDate: string | null; completionDate: string | null; leaseStart: string | null; leaseEnd: string | null; rentDueDay: number | null;
    property: { id: string; code: string; title: string; propertyType: string; address: string | null; locality: string | null; city: string | null; area: number | null; areaUnit: string; bedrooms: number | null; bathrooms: number | null; coverUrl: string | null };
    agent: { name: string; phone: string | null; email: string | null } | null;
    installments: { id: string; label: string; dueDate: string; amount: number; state: InstallmentState; invoice: { id: string; number: string; status: string; total: number; amountPaid: number } | null }[];
    summary: ScheduleSummary;
  }[];
  visits: { id: string; scheduledAt: string; status: VisitStatus; property: { title: string; locality: string | null; city: string | null }; agent: { name: string; phone: string | null } | null }[];
  payments: { id: string; amount: number; date: string; method: string | null; reference: string | null; invoice: { number: string } | null }[];
  documents: { id: string; name: string; category: string; mimeType: string; size: number; createdAt: string; dealId: string | null; url: string }[];
  summary: ScheduleSummary;
}

// ── Display helpers ───────────────────────────────────────────────────────────
/** Indian short form: 1.25 Cr, 85 L, 32,000. */
export function inrShort(n: number | null | undefined): string {
  if (n == null) return '—';
  if (n >= 10_000_000) return `₹${trim(n / 10_000_000)} Cr`;
  if (n >= 100_000) return `₹${trim(n / 100_000)} L`;
  return `₹${n.toLocaleString('en-IN')}`;
}
const trim = (x: number) => (Math.round(x * 100) / 100).toString();

export function priceLabel(p: { listingType: ListingType; price: number; rent: number }): string {
  return p.listingType === 'RENT' ? `${inrShort(p.rent)}/mo` : inrShort(p.price);
}

export function areaLabel(p: { area: number | null; areaUnit: string }): string {
  return p.area ? `${p.area.toLocaleString('en-IN')} ${p.areaUnit}` : '—';
}

export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function humanizeStatus(s: string): string {
  return s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, ' ');
}

export const CATEGORY_LABEL: Record<PropertyCategory, string> = {
  RESIDENTIAL: 'Residential',
  COMMERCIAL: 'Commercial',
  INDUSTRIAL: 'Industrial',
  LAND: 'Land',
};

export const DEAL_STATUS_LABEL: Record<DealType, Partial<Record<DealStatus, string>>> = {
  SALE: { BOOKED: 'Booked', AGREEMENT: 'Agreement signed', COMPLETED: 'Registered', CANCELLED: 'Cancelled' },
  RENTAL: { BOOKED: 'Booked', ACTIVE: 'Lease active', COMPLETED: 'Lease ended', CANCELLED: 'Cancelled' },
};

/** Next status moves offered in the UI (mirrors the API's FLOW). */
export const NEXT_STATUS: Record<DealType, Partial<Record<DealStatus, { to: DealStatus; label: string }[]>>> = {
  SALE: {
    BOOKED: [{ to: 'AGREEMENT', label: 'Mark agreement signed' }, { to: 'COMPLETED', label: 'Mark registered' }],
    AGREEMENT: [{ to: 'COMPLETED', label: 'Mark registered' }],
  },
  RENTAL: {
    BOOKED: [{ to: 'ACTIVE', label: 'Start lease' }],
    ACTIVE: [{ to: 'COMPLETED', label: 'End lease' }],
  },
};

export const ACTIVITY_LABEL: Record<string, string> = {
  'property.created': 'listed a property',
  'property.updated': 'updated a property',
  'property.status_changed': 'changed property status',
  'property.deleted': 'deleted a property',
  'property.cover_changed': 'changed a cover photo',
  'deal.booked': 'booked a deal',
  'deal.status_changed': 'moved a deal',
  'deal.updated': 'updated a deal',
  'deal.invoice_raised': 'raised an invoice',
  'deal.installment_added': 'added a payment',
  'visit.scheduled': 'scheduled a site visit',
  'visit.updated': 'updated a site visit',
  'file.uploaded': 'uploaded a file',
  'file.deleted': 'deleted a file',
  'file.downloaded': 'downloaded a file',
  'commission.approved': 'approved a commission',
  'commission.paid': 'paid a commission',
  'agent.created': 'added an agent',
  'agent.updated': 'updated an agent',
  'client.updated': 'updated a client',
  'lead.created': 'added an enquiry',
  'lead.assigned': 'assigned an enquiry',
  'lead.converted': 'converted an enquiry',
  'payment.recorded': 'recorded a payment',
};

/** One-line summary of what a client is looking for. */
export function prefSummary(p: ClientPreferences | null): string {
  if (!p) return '—';
  const parts = [
    p.purpose ? { BUY: 'Buy', RENT: 'Rent', INVEST: 'Invest', SELL: 'Sell', LEASE_OUT: 'Lease out' }[p.purpose] : null,
    p.bedrooms ? `${p.bedrooms} BHK` : p.bhk,
    (p.types?.length ? p.types.join('/') : p.propertyType) ?? null,
    p.budgetMin || p.budgetMax ? `${inrShort(p.budgetMin ?? 0)}–${inrShort(p.budgetMax ?? 0)}` : p.budgetRange,
    p.locations ?? p.locationPreference,
  ];
  return parts.filter(Boolean).join(' · ') || '—';
}
