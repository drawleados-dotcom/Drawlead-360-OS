// Construction operations teams: planning, procurement, labour, QC.

export type ScheduleHealth = 'ON_TRACK' | 'AT_RISK' | 'DELAYED' | 'NOT_STARTED';
export type PoStatus = 'REQUESTED' | 'APPROVED' | 'ORDERED' | 'RECEIVED' | 'CANCELLED';
export type QcStatus = 'SCHEDULED' | 'PASSED' | 'FAILED';

export interface PlanningProject {
  id: string;
  code: string;
  name: string;
  status: 'PLANNING' | 'ACTIVE' | 'ON_HOLD';
  location: string | null;
  startDate: string | null;
  endDate: string | null;
  progress: number;
  contractValue: number;
  expectedProgress: number | null;
  daysLeft: number | null;
  openTasks: number;
  overdueTasks: number;
  lateMilestones: number;
  health: ScheduleHealth;
  milestones: { id: string; name: string; dueDate: string | null; status: 'PENDING' | 'IN_PROGRESS' | 'DONE' }[];
}

export interface PurchaseOrder {
  id: string;
  number: string;
  vendor: string | null;
  status: PoStatus;
  neededBy: string | null;
  total: number;
  note: string | null;
  createdAt: string;
  approvedAt: string | null;
  orderedAt: string | null;
  receivedAt: string | null;
  project: { id: string; code: string; name: string } | null;
  lines: {
    id: string;
    quantity: number;
    unitCost: number;
    total: number;
    item: { id: string; name: string; unit: string; quantity: number };
  }[];
}

export interface ProcurementData {
  summary: {
    requested: { count: number; value: number };
    approved: { count: number; value: number };
    ordered: { count: number; value: number };
    receivedThisMonth: number;
  };
  orders: PurchaseOrder[];
}

export interface LabourSite {
  project?: { id: string; code: string; name: string; status: string; location: string | null };
  crew: { id: string; name: string; designation: string | null; today: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LEAVE' | null }[];
  present: number;
  absent: number;
  leave: number;
  unmarked: number;
  monthCost: number | null;
}

export interface LabourData {
  date: string;
  totals: { crew: number; present: number; absent: number; unmarked: number; monthCost: number | null };
  trend: { date: string; present: number; absent: number }[];
  sites: (LabourSite & { project: NonNullable<LabourSite['project']> })[];
  unassigned: LabourSite | null;
}

export interface QcInspection {
  id: string;
  title: string;
  area: string | null;
  status: QcStatus;
  scheduledFor: string | null;
  inspectedAt: string | null;
  remarks: string | null;
  project: { id: string; code: string; name: string };
  milestone: { id: string; name: string } | null;
  reworkTask: { id: string; title: string; status: 'TODO' | 'IN_PROGRESS' | 'DONE'; dueDate: string | null } | null;
}

export interface QcData {
  summary: { scheduled: number; passed: number; failed: number; openRework: number; passRate: number | null };
  inspections: QcInspection[];
}

export type Team = 'PLANNING' | 'PROCUREMENT' | 'MATERIALS' | 'LABOUR' | 'QC';

export interface TeamsSummary {
  planning: { projects: number; onTrack: number; atRisk: number; delayed: number; lateMilestones: number };
  procurement: { requested: number; approved: number; ordered: number; pendingValue: number };
  materials: { items: number; lowStock: number; stockValue: number; issuedThisWeek: number };
  labour: { crew: number; presentToday: number };
  qc: { scheduled: number; passed: number; failed: number; openRework: number; passRate: number | null };
  activity: { id: string; team: Team; at: string; text: string; meta: string | null; tone: 'good' | 'bad' | 'info'; amount: number | null }[];
}
