// Types for the department modules (Operations, HR, Finance, Marketing,
// Management) and the Construction OS client portal.

export type ProjectStatus = 'PLANNING' | 'ACTIVE' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type MilestoneStatus = 'PENDING' | 'IN_PROGRESS' | 'DONE';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type MovementType = 'IN' | 'OUT' | 'ADJUST';
export type WageType = 'MONTHLY' | 'DAILY' | 'HOURLY';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE';
export type InvoiceStatus = 'DRAFT' | 'SENT' | 'PARTIAL' | 'PAID' | 'VOID';
export type CampaignStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export const PROJECT_STATUSES: ProjectStatus[] = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'];
export const COST_CATEGORIES = ['Materials', 'Labour', 'Equipment', 'Subcontract', 'Overheads', 'Other'];
export const EXPENSE_CATEGORIES = [...COST_CATEGORIES, 'Transport', 'Permits & fees', 'Rent', 'Utilities', 'Salaries', 'Marketing'];
export const PAYMENT_METHODS = ['Bank transfer', 'UPI', 'Cash', 'Cheque', 'Card'];

export interface Ref { id: string; name: string; code?: string }
export interface PersonRef { id: string; firstName: string; lastName: string; email?: string }

export interface ProjectListItem {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  progress: number;
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  contractValue: number | null;
  budget: number | null;
  actualCost: number | null;
  customer: { id: string; name: string } | null;
  manager: PersonRef | null;
  _count: { milestones: number; tasks: number; employees: number };
}

export interface Milestone {
  id: string;
  name: string;
  status: MilestoneStatus;
  dueDate: string | null;
  completedAt: string | null;
  billingAmount: number | null;
  sortOrder: number;
}

export interface ProjectDetail extends Omit<ProjectListItem, 'budget' | 'actualCost' | '_count'> {
  description: string | null;
  customerId: string | null;
  managerUserId: string | null;
  customFields: Record<string, unknown> | null;
  customer: { id: string; name: string; email: string | null; phone: string | null } | null;
  branch: { id: string; name: string; code: string } | null;
  milestones: Milestone[];
  budgetLines: { id: string; category: string; amount: number }[];
  employees: { id: string; name: string; designation: string | null; phone: string | null }[];
  openTasks: number;
  financials: {
    contractValue: number;
    budget: number;
    actualCost: number;
    costByCategory: Record<string, number>;
    invoiced: number;
    received: number;
    outstanding: number;
    margin: number;
  } | null;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  completedAt: string | null;
  project: { id: string; name: string; code: string } | null;
  assignee: { id: string; firstName: string; lastName: string } | null;
}

export interface InventoryItem {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  unit: string;
  quantity: number;
  reorderLevel: number;
  unitCost: number;
  isActive: boolean;
  stockValue: number;
  lowStock: boolean;
}

export interface StockMovement {
  id: string;
  type: MovementType;
  quantity: number;
  unitCost: number;
  totalCost: number;
  supplier: string | null;
  note: string | null;
  date: string;
  item: { id: string; name: string; unit: string };
  project: { id: string; name: string; code: string } | null;
}

export interface OperationsOverview {
  projects: Partial<Record<ProjectStatus, number>>;
  tasks: { open: number; overdue: number; mine: number };
  lowStock: { id: string; name: string; quantity: number; reorderLevel: number; unit: string }[];
  upcomingMilestones: (Milestone & { project: { id: string; name: string; code: string } })[];
}

export interface Employee {
  id: string;
  code: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  designation: string | null;
  department: string | null;
  wageType: WageType;
  wageRate: number;
  joinDate: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  projectId: string | null;
  project: { id: string; name: string; code: string } | null;
  user: { id: string; email: string; status: string } | null;
}

export interface RosterRow {
  id: string;
  name: string;
  designation: string | null;
  projectId: string | null;
  project: { id: string; name: string; code: string } | null;
  record: { status: AttendanceStatus; projectId: string | null; overtimeHours: number; note: string | null } | null;
}

export interface PayrollRow {
  employee: { id: string; name: string; designation: string | null; status: string };
  PRESENT: number;
  ABSENT: number;
  HALF_DAY: number;
  LEAVE: number;
  overtimeHours: number;
  paidDays: number;
  wageType?: WageType;
  wageRate?: number;
  gross?: number;
}

export interface HrOverview {
  employees: { active: number; inactive: number };
  today: Record<AttendanceStatus, number> & { notMarked: number };
  byDesignation: { designation: string; count: number }[];
  trend?: { date: string; present: number; absent: number }[];
  month?: { presentDays: number; overtimeHours: number; wages: number | null };
  bySite?: { project: { id: string; code: string; name: string } | null; count: number }[];
}

export interface InvoiceItem { description: string; quantity: number; rate: number }

export interface Invoice {
  id: string;
  number: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string | null;
  items: InvoiceItem[];
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  notes: string | null;
  customer: { id: string; name: string; email: string | null; phone: string | null; address: string | null };
  project: { id: string; name: string; code: string } | null;
  payments?: Payment[];
  business?: { name: string; legalName: string | null; currency: string };
}

export interface Payment {
  id: string;
  amount: number;
  date: string;
  method: string | null;
  reference: string | null;
  note: string | null;
  customer?: { id: string; name: string };
  project?: { id: string; name: string; code: string } | null;
  invoice?: { id: string; number: string } | null;
}

export interface Expense {
  id: string;
  category: string;
  amount: number;
  date: string;
  vendor: string | null;
  description: string | null;
  paymentMethod: string | null;
  project: { id: string; name: string; code: string } | null;
}

export interface BudgetRow {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  contractValue: number;
  budget: number;
  actual: number;
  variance: number;
  usedPct: number | null;
}

export interface BudgetDetail {
  project: { id: string; code: string; name: string; contractValue: number };
  lines: { category: string; budget: number; actual: number; variance: number }[];
  totals: { budget: number; actual: number; variance: number };
}

export interface FinanceOverview {
  month: { invoiced: number; received: number; expenses: number };
  receivables: { amount: number; count: number };
  overdue: { amount: number; count: number };
  expensesByCategory: { category: string; amount: number }[];
  recentPayments: Payment[];
  trend?: { month: string; invoiced: number; received: number; expenses: number }[];
  aging?: { current: number; d1_30: number; d31_60: number; d61_90: number; d90: number };
  openInvoices?: {
    id: string;
    number: string;
    status: InvoiceStatus;
    dueDate: string | null;
    balance: number;
    total: number;
    customer: { id: string; name: string };
    project: { id: string; code: string } | null;
  }[];
}

export interface Campaign {
  id: string;
  name: string;
  channel: string;
  status: CampaignStatus;
  startDate: string | null;
  endDate: string | null;
  budget: number;
  spent: number;
  notes: string | null;
  sourceId: string | null;
  source: { id: string; name: string } | null;
  results: { leads: number; won: number; wonValue: number; costPerLead: number | null; roi: number | null } | null;
}

export interface MarketingOverview {
  activeCampaigns: number;
  campaignsByStatus?: Record<CampaignStatus, number>;
  campaigns?: Pick<Campaign, 'id' | 'name' | 'channel' | 'status' | 'budget' | 'spent' | 'notes' | 'startDate' | 'endDate' | 'source' | 'results'>[];
  spend: { spent: number; budget: number };
  sources: {
    source: { id: string | null; name: string };
    leads: number;
    won: number;
    wonValue: number;
    spent: number;
    conversionRate: number;
    costPerLead: number | null;
  }[];
}

export interface ManagementOverview {
  business: { name: string; industryKey: string | null; currency: string; products: string[] };
  sales: { openLeads: number; pipelineValue: number; wonThisMonth: number; wonValueThisMonth: number };
  operations: { projects: Partial<Record<ProjectStatus, number>>; openTasks: number; overdueTasks: number; lowStock: number; stockValue: number };
  finance: { receivables: number; receivedThisMonth: number; expensesThisMonth: number };
  hr: { activeEmployees: number; presentToday: number };
  activeProjects: {
    id: string;
    code: string;
    name: string;
    progress: number;
    contractValue: number;
    endDate: string | null;
    location: string | null;
    customer: { name: string } | null;
    budget: number;
    actualCost: number;
    budgetUsedPct: number | null;
    overdue: boolean;
  }[];
}

export interface ProjectReportRow {
  id: string;
  code: string;
  name: string;
  status: ProjectStatus;
  progress: number;
  contractValue: number;
  customer: { name: string } | null;
  budget: number;
  actualCost: number;
  costByCategory: Record<string, number>;
  invoiced: number;
  received: number;
  outstanding: number;
  grossMargin: number;
  marginPct: number | null;
}

export interface MonthlyRow {
  month: string;
  invoiced: number;
  received: number;
  expenses: number;
  materials: number;
  labour: number;
  costs: number;
  net: number;
}

export interface PortalView {
  business: { name: string; currency: string } | null;
  customers: { id: string; name: string }[];
  projects: {
    id: string;
    code: string;
    name: string;
    status: ProjectStatus;
    progress: number;
    location: string | null;
    startDate: string | null;
    endDate: string | null;
    contractValue: number;
    manager: { firstName: string; lastName: string; email: string } | null;
    milestones: Milestone[];
  }[];
  invoices: (Omit<Invoice, 'customer' | 'notes' | 'taxRate'> & { project: { id: string; name: string } | null })[];
  payments: { id: string; amount: number; date: string; method: string | null; reference: string | null; invoice: { number: string } | null; project: { name: string } | null }[];
  summary: { billed: number; paid: number; outstanding: number };
}

export function invoiceDisplayStatus(inv: { status: InvoiceStatus; dueDate: string | null }): string {
  if ((inv.status === 'SENT' || inv.status === 'PARTIAL') && inv.dueDate && new Date(inv.dueDate) < new Date(new Date().toDateString())) {
    return 'OVERDUE';
  }
  return inv.status;
}
