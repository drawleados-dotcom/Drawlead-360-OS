// Advertising & Marketing OS — API shapes and display helpers.

export type ClientStatus = 'PROSPECT' | 'ACTIVE' | 'ON_HOLD' | 'CHURNED';
export type CampaignStatus = 'PLANNING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
export type Objective = 'AWARENESS' | 'TRAFFIC' | 'ENGAGEMENT' | 'LEADS' | 'SALES' | 'APP_INSTALLS' | 'VIDEO_VIEWS';
export type Platform = 'INSTAGRAM' | 'FACEBOOK' | 'LINKEDIN' | 'X' | 'YOUTUBE' | 'PINTEREST' | 'THREADS' | 'GOOGLE_BUSINESS';
export type PostStatus = 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED' | 'SCHEDULED' | 'PUBLISHED' | 'CANCELLED';
export type ApprovalStatus = 'DRAFT' | 'IN_REVIEW' | 'CHANGES_REQUESTED' | 'APPROVED';
export type CreativeKind = 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'AUDIO' | 'OTHER';
export type Specialty =
  | 'ACCOUNT_MANAGER' | 'MARKETING_MANAGER' | 'SOCIAL_MEDIA_MANAGER' | 'GRAPHIC_DESIGNER' | 'CONTENT_WRITER'
  | 'VIDEO_EDITOR' | 'PERFORMANCE_MARKETER' | 'SEO_SPECIALIST' | 'SALES_EXECUTIVE' | 'STRATEGIST' | 'OTHER';
export type Availability = 'AVAILABLE' | 'BUSY' | 'ON_LEAVE';
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

export const OBJECTIVES: Objective[] = ['AWARENESS', 'TRAFFIC', 'ENGAGEMENT', 'LEADS', 'SALES', 'APP_INSTALLS', 'VIDEO_VIEWS'];
export const PLATFORMS: Platform[] = ['INSTAGRAM', 'FACEBOOK', 'LINKEDIN', 'X', 'YOUTUBE', 'PINTEREST', 'THREADS', 'GOOGLE_BUSINESS'];
export const SPECIALTIES: Specialty[] = [
  'ACCOUNT_MANAGER', 'MARKETING_MANAGER', 'SOCIAL_MEDIA_MANAGER', 'GRAPHIC_DESIGNER', 'CONTENT_WRITER',
  'VIDEO_EDITOR', 'PERFORMANCE_MARKETER', 'SEO_SPECIALIST', 'SALES_EXECUTIVE', 'STRATEGIST', 'OTHER',
];

export const PLATFORM_LABEL: Record<Platform, string> = {
  INSTAGRAM: 'Instagram', FACEBOOK: 'Facebook', LINKEDIN: 'LinkedIn', X: 'X', YOUTUBE: 'YouTube',
  PINTEREST: 'Pinterest', THREADS: 'Threads', GOOGLE_BUSINESS: 'Google Business',
};
/** Chip colours per platform (dot + soft background). */
export const PLATFORM_TINT: Record<Platform, string> = {
  INSTAGRAM: 'bg-pink-50 text-pink-700', FACEBOOK: 'bg-blue-50 text-blue-700', LINKEDIN: 'bg-sky-50 text-sky-800',
  X: 'bg-slate-100 text-slate-800', YOUTUBE: 'bg-red-50 text-red-700', PINTEREST: 'bg-rose-50 text-rose-700',
  THREADS: 'bg-zinc-100 text-zinc-700', GOOGLE_BUSINESS: 'bg-emerald-50 text-emerald-700',
};
export const PLATFORM_DOT: Record<Platform, string> = {
  INSTAGRAM: 'bg-pink-500', FACEBOOK: 'bg-blue-600', LINKEDIN: 'bg-sky-700', X: 'bg-slate-800', YOUTUBE: 'bg-red-600',
  PINTEREST: 'bg-rose-600', THREADS: 'bg-zinc-700', GOOGLE_BUSINESS: 'bg-emerald-600',
};
export const OBJECTIVE_LABEL: Record<Objective, string> = {
  AWARENESS: 'Awareness', TRAFFIC: 'Traffic', ENGAGEMENT: 'Engagement', LEADS: 'Leads', SALES: 'Sales',
  APP_INSTALLS: 'App installs', VIDEO_VIEWS: 'Video views',
};
export const SPECIALTY_LABEL: Record<Specialty, string> = {
  ACCOUNT_MANAGER: 'Account manager', MARKETING_MANAGER: 'Marketing manager', SOCIAL_MEDIA_MANAGER: 'Social media manager',
  GRAPHIC_DESIGNER: 'Graphic designer', CONTENT_WRITER: 'Content writer', VIDEO_EDITOR: 'Video editor',
  PERFORMANCE_MARKETER: 'Performance marketer', SEO_SPECIALIST: 'SEO specialist', SALES_EXECUTIVE: 'Sales executive',
  STRATEGIST: 'Strategist', OTHER: 'Other',
};
export const POST_STATUS_LABEL: Record<PostStatus, string> = {
  DRAFT: 'Draft', IN_REVIEW: 'In review', CHANGES_REQUESTED: 'Changes requested', APPROVED: 'Approved',
  SCHEDULED: 'Scheduled', PUBLISHED: 'Published', CANCELLED: 'Cancelled',
};

export interface AgencySettings {
  channels: string[];
  expenseCategories: string[];
  assetCategories: string[];
  postTypes: string[];
  clientIndustries: string[];
  budgetAlertPct: number;
  deadlineReminderDays: number;
  taskReminderHours: number;
  postReminderMinutes: number;
  approvalRequired: boolean;
  retainerTaxRate: number;
  paymentInstructions: string;
}

export interface Totals {
  impressions: number;
  reach: number;
  clicks: number;
  leads: number;
  conversions: number;
  revenue: number;
}
export interface Kpis {
  ctr: number | null;
  conversionRate: number | null;
  cpc: number | null;
  cpl: number | null;
  cpa: number | null;
  roas: number | null;
  roi: number | null;
}

export interface MemberRef { id: string; name: string; color: string }
export interface ClientOption { id: string; code: string; name: string; customerId: string; accountManagerId: string | null }
export interface CampaignOption { id: string; code: string; name: string; status: CampaignStatus; clientId: string; clientName: string; budget: number }
export interface TeamOption { id: string; name: string; color: string; specialty: Specialty; userId: string | null; availability: Availability }
export interface Person { id: string; firstName: string; lastName: string; email: string; role: string; color: string | null; specialty: Specialty | null }

export interface ClientRow {
  id: string;
  code: string;
  status: ClientStatus;
  industry: string | null;
  website: string | null;
  contactPerson: string | null;
  contactRole: string | null;
  retainerFee: number;
  contractStart: string | null;
  contractEnd: string | null;
  tags: string[];
  customer: { id: string; name: string; email: string | null; phone: string | null; userId: string | null };
  accountManager: MemberRef | null;
  _count: { campaigns: number; socialAccounts: number };
  activeCampaigns: number;
  activeBudget: number;
  lastInteraction: { occurredAt: string; type: string; subject: string } | null;
  billing: { billed: number; paid: number; outstanding: number };
}

export interface Interaction {
  id: string;
  type: 'CALL' | 'EMAIL' | 'MEETING' | 'WHATSAPP' | 'NOTE';
  subject: string;
  notes: string | null;
  occurredAt: string;
  followUpAt: string | null;
  actor: string | null;
}

export interface SocialAccount {
  id: string;
  platform: Platform;
  handle: string;
  profileUrl: string | null;
  followers: number;
  isActive: boolean;
  notes: string | null;
  client: { id: string; code: string; name: string };
  last30: { posts: number; reach: number; impressions: number; likes: number; comments: number; shares: number; saves: number; clicks: number; engagement: { total: number; rate: number | null } };
  scheduled: number;
}

export interface ClientDetail extends Omit<ClientRow, 'customer' | 'billing' | 'lastInteraction' | 'activeCampaigns' | 'activeBudget'> {
  customer: { id: string; name: string; email: string | null; phone: string | null; address: string | null; notes: string | null; userId: string | null; company: string | null };
  accountManager: (MemberRef & { email: string | null; phone: string | null }) | null;
  brandColors: { name: string; hex: string }[];
  brandFonts: string | null;
  brandVoice: string | null;
  brandDos: string | null;
  brandDonts: string | null;
  interactions: Interaction[];
  socialAccounts: (Omit<SocialAccount, 'client' | 'last30' | 'scheduled'> & { _count: { posts: number } })[];
  campaigns: { id: string; code: string; name: string; status: CampaignStatus; objective: Objective; budget: number; progress: number; startDate: string | null; endDate: string | null; manager: MemberRef | null; spent: number }[];
  assets: { id: string; code: string; title: string; kind: CreativeKind; category: string; file: { id: string; name: string; mimeType: string; url: string; downloadUrl: string } | null }[];
  invoices: { id: string; number: string; issueDate: string; dueDate: string | null; status: string; total: number; amountPaid: number; category: string | null }[] | null;
  billing: { billed: number; paid: number; outstanding: number } | null;
  leads: { id: string; name: string; stage: string; value: number | null; createdAt: string }[];
}

export interface CampaignRow {
  id: string;
  code: string;
  name: string;
  status: CampaignStatus;
  objective: Objective;
  channels: string[];
  startDate: string | null;
  endDate: string | null;
  budget: number;
  progress: number;
  description: string | null;
  targetAudience: string | null;
  targets: Partial<Totals>;
  client: { id: string; code: string; name: string };
  manager: MemberRef | null;
  team: MemberRef[];
  spent: number | null;
  budgetUsedPct: number | null;
  totals: Totals;
  kpis: Kpis;
  daysLeft: number | null;
  _count: { posts: number; assets: number; tasks: number };
}

export interface Metric { id: string; date: string; channel: string; impressions: number; reach: number; clicks: number; leads: number; conversions: number; revenue: number }

export interface CampaignDetail extends CampaignRow {
  members: (MemberRef & { seatId: string; role: string | null; specialty: Specialty; userId: string | null; availability: Availability })[];
  metrics: Metric[];
  daily: (Totals & { date: string })[];
  channelBreakdown: (Totals & { channel: string; ctr: number | null })[];
  expenses: { id: string; category: string; amount: number; date: string; vendor: string | null; description: string | null; paymentMethod: string | null }[] | null;
  spendByCategory: [string, number][] | null;
  posts: { id: string; title: string | null; caption: string; postType: string; status: PostStatus; scheduledAt: string | null; publishedAt: string | null; likes: number; comments: number; shares: number; reach: number; account: { platform: Platform; handle: string } }[];
  assets: { id: string; code: string; title: string; kind: CreativeKind; category: string; status: ApprovalStatus; version: number; dueDate: string | null; thumbUrl: string | null }[];
  projects: { id: string; code: string; name: string; status: string; progress: number; endDate: string | null }[];
  tasks: Partial<Record<TaskStatus, number>>;
}

export interface Review {
  id: string;
  decision: 'SUBMITTED' | 'COMMENT' | 'CHANGES_REQUESTED' | 'APPROVED';
  comment: string | null;
  version: number | null;
  byName: string | null;
  byClient: boolean;
  createdAt: string;
}

export interface Post {
  id: string;
  accountId: string;
  campaignId: string | null;
  assetId: string | null;
  ownerId: string | null;
  postType: string;
  title: string | null;
  caption: string;
  hashtags: string | null;
  scheduledAt: string | null;
  status: PostStatus;
  needsClientOk: boolean;
  approvedAt: string | null;
  approvedByUserId: string | null;
  publishedAt: string | null;
  postUrl: string | null;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  clicks: number;
  metricsAt: string | null;
  account: { id: string; platform: Platform; handle: string };
  client: { id: string; code: string; name: string };
  campaign: { id: string; code: string; name: string } | null;
  owner: (MemberRef & { userId: string | null }) | null;
  asset: { id: string; code: string; title: string; kind: CreativeKind; thumbUrl: string | null } | null;
  engagement: { total: number; rate: number | null };
  awaitingClient: boolean;
  reviews?: Review[];
}

export interface CreativeFile { id: string; name: string; mimeType: string; size: number; version: number; createdAt: string; url: string; downloadUrl: string; note?: string | null; uploadedBy?: string | null }

export interface Asset {
  id: string;
  code: string;
  title: string;
  kind: CreativeKind;
  category: string;
  clientId: string | null;
  campaignId: string | null;
  ownerId: string | null;
  status: ApprovalStatus;
  version: number;
  needsClientOk: boolean;
  isBrandAsset: boolean;
  dueDate: string | null;
  description: string | null;
  tags: string[];
  approvedAt: string | null;
  updatedAt: string;
  client: { id: string; code: string; name: string } | null;
  campaign: { id: string; code: string; name: string } | null;
  owner: MemberRef | null;
  file: CreativeFile | null;
  awaitingClient: boolean;
  _count: { reviews: number; posts: number; files: number };
}

export interface AssetDetail extends Asset {
  versions: CreativeFile[];
  reviews: Review[];
  posts: { id: string; title: string | null; caption: string; status: PostStatus; scheduledAt: string | null; account: { platform: Platform; handle: string } }[];
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  completedAt: string | null;
  projectId: string | null;
  campaignId: string | null;
  assigneeUserId: string | null;
  assignee: { id: string; firstName: string; lastName: string } | null;
  project: { id: string; code: string; name: string } | null;
  campaign: { id: string; code: string; name: string; clientName: string } | null;
  overdue: boolean;
}

export interface Project {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
  priority: Priority;
  startDate: string | null;
  endDate: string | null;
  contractValue: number;
  progress: number;
  campaignId: string | null;
  managerUserId: string | null;
  client: { id: string; code: string; name: string } | null;
  campaign: { id: string; code: string; name: string } | null;
  manager: { id: string; firstName: string; lastName: string } | null;
  tasks: { total: number; done: number; open: number; overdue: number };
}

export interface Member {
  id: string;
  userId: string | null;
  employeeId: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  specialty: Specialty;
  title: string | null;
  color: string;
  availability: Availability;
  availableFrom: string | null;
  weeklyCapacity: number;
  skills: string[];
  isActive: boolean;
  user: { id: string; email: string } | null;
  activeCampaigns: number;
  clients: number;
  tasks: { open: number; overdue: number; done30: number; onTimePct: number | null };
  posts30: number;
  approved30: number;
  loadPct: number | null;
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  date: string;
  vendor: string | null;
  description: string | null;
  paymentMethod: string | null;
  campaignId: string | null;
  campaign: { id: string; code: string; name: string; clientName: string } | null;
}

export interface MonthRow { label: string; revenue: number; expenses: number; media: number; overheads: number; net: number }

export interface BudgetOverview {
  range: { from: string; to: string };
  alertPct: number;
  campaigns: { id: string; code: string; name: string; status: CampaignStatus; budget: number; startDate: string | null; endDate: string | null; client: { id: string; name: string }; spent: number; remaining: number; usedPct: number | null; alert: 'NEAR' | 'OVER' | null }[];
  totals: { budget: number; spentActive: number; overBudget: number; nearBudget: number };
  summary: { revenue: number; invoiced: number; outstanding: number; overdue: number; campaignSpend: number; overheads: number; expenses: number; net: number; margin: number | null };
  campaignSpendByCategory: [string, number][];
  overheadsByCategory: [string, number][];
  monthly: MonthRow[];
}

export interface Deadline { kind: 'campaign' | 'task' | 'creative'; id: string; title: string; sub: string; date: string; link: string; overdue?: boolean }

export interface Dashboard {
  me: { id: string; name: string } | null;
  seeAll: boolean;
  clients: { total: number; active: number; prospects: number };
  campaigns: { active: number; planning: number; paused: number; completed: number };
  performance: Totals & Kpis & { spent: number | null };
  activeCampaigns: { id: string; code: string; name: string; budget: number; progress: number; endDate: string | null; objective: Objective; clientName: string; totals: Totals; spent: number | null; usedPct: number | null; kpis: Kpis }[];
  finance: { revenueThisMonth: number; expensesThisMonth: number; revenueTotal6m: number; expensesTotal6m: number; monthly: MonthRow[] } | null;
  deadlines: Deadline[];
  upcomingPosts: { id: string; title: string | null; caption: string; scheduledAt: string; status: PostStatus; postType: string; account: { platform: Platform; handle: string } }[];
  approvals: { creatives: number; posts: number };
  leads: { open: number; pipeline: number; won: number; conversionRate: number | null } | null;
  activity: { id: string; action: string; metadata: Record<string, unknown> | null; createdAt: string; actor: string }[];
}

export interface Reports {
  range: { from: string; to: string };
  campaigns: (Omit<CampaignRow, 'client' | 'manager' | 'team' | 'budgetUsedPct' | 'daysLeft' | '_count' | 'description' | 'targetAudience' | 'targets' | 'progress' | 'startDate' | 'endDate'> & { clientName: string; clientId: string })[];
  performance: Totals & Kpis & { spent: number | null };
  channels: (Totals & { channel: string; ctr: number | null })[];
  trend: (Totals & { label: string })[];
  clients: { id: string; code: string; name: string; retainerFee: number; campaigns: number; totals: Totals; spent: number | null; billed: number | null; paid: number | null; roas: number | null }[];
  social: { posts: number; platforms: { platform: Platform; posts: number; reach: number; impressions: number; engagements: number; clicks: number; rate: number | null }[]; topPosts: { id: string; title: string | null; caption: string; postType: string; publishedAt: string; postUrl: string | null; platform: Platform; handle: string; clientName: string; reach: number; engagement: { total: number; rate: number | null } }[] };
  leads: {
    total: number; won: number; wonValue: number; conversionRate: number | null; byStage: [string, number][];
    bySource: { name: string; total: number; won: number; value: number; rate: number | null }[];
    byOwner: { name: string; total: number; won: number; value: number; rate: number | null }[];
  } | null;
  finance: { revenue: number; expenses: number; net: number; margin: number | null; monthly: (MonthRow & { label: string })[]; byCategory: [string, number][] } | null;
  roi: { mediaSpend: number; attributedRevenue: number; roas: number | null; roi: number | null } | null;
}

// ── Formatting ────────────────────────────────────────────────────────────────
export function compact(n: number | null | undefined): string {
  if (n == null) return '—';
  if (n >= 10_000_000) return `${trim(n / 10_000_000)}Cr`;
  if (n >= 100_000) return `${trim(n / 100_000)}L`;
  if (n >= 1_000) return `${trim(n / 1_000)}K`;
  return String(n);
}
const trim = (x: number) => (Math.round(x * 10) / 10).toString();

export function pctLabel(n: number | null | undefined, digits = 1): string {
  return n == null ? '—' : `${n.toFixed(digits).replace(/\.0+$/, '')}%`;
}

export function roasLabel(n: number | null | undefined): string {
  return n == null ? '—' : `${n.toFixed(2)}x`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function fmtShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ago(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 60) return `${Math.max(m, 1)}m ago`;
  if (m < 1440) return `${Math.round(m / 60)}h ago`;
  return `${Math.round(m / 1440)}d ago`;
}

/** "2026-11-28T18:30" for <input type="datetime-local"> from an ISO string. */
export function localDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const personName = (p: { firstName: string; lastName: string } | null | undefined) => (p ? `${p.firstName} ${p.lastName}`.trim() : 'Unassigned');

export const ACTIVITY_LABEL: Record<string, string> = {
  'agency.client_created': 'added client',
  'agency.client_updated': 'updated client',
  'agency.interaction_logged': 'logged a client conversation',
  'agency.campaign_created': 'created campaign',
  'agency.campaign_updated': 'updated campaign',
  'agency.campaign_status_changed': 'changed campaign status',
  'agency.metrics_recorded': 'recorded campaign results',
  'agency.post_created': 'drafted a post',
  'agency.post_submit': 'sent a post for approval',
  'agency.post_approve': 'approved a post',
  'agency.post_request_changes': 'asked for changes on a post',
  'agency.post_schedule': 'scheduled a post',
  'agency.post_publish': 'published a post',
  'agency.creative_created': 'added creative',
  'agency.creative_version_uploaded': 'uploaded a new version',
  'agency.creative_submitted': 'sent a creative for approval',
  'agency.creative_approved': 'approved a creative',
  'agency.creative_changes_requested': 'asked for changes on a creative',
  'agency.client_approved': 'client approved',
  'agency.client_changes_requested': 'client asked for changes',
  'agency.retainer_invoiced': 'raised a retainer invoice',
  'task.created': 'created task',
  'task.updated': 'updated task',
  'project.created': 'created project',
  'lead.created': 'added lead',
};
