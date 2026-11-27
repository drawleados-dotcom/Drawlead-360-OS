export interface DepartmentDef {
  key: string;
  label: string;
  /** lucide-react icon name */
  icon: string;
  blurb: string;
  /** Construction OS wording on the dashboard card. */
  constructionBlurb?: string;
  /** permission key that gates visibility in the sidebar */
  permission: string;
  modules: string[];
}

export const DEPARTMENTS: DepartmentDef[] = [
  {
    key: 'sales',
    label: 'Sales',
    icon: 'TrendingUp',
    blurb: 'Customer acquisition and revenue generation.',
    constructionBlurb: 'Leads → site visit → quotation → booked clients.',
    permission: 'sales.dashboard.view',
    modules: [
      'Sales Dashboard',
      'Lead Management',
      'Contact Management',
      'Pipeline Management',
      'Follow-ups',
      'Appointments',
      'Quotations',
      'Deals',
      'Sales Targets',
    ],
  },
  {
    key: 'marketing',
    label: 'Marketing',
    icon: 'Megaphone',
    blurb: 'Channels, campaigns and lead sources.',
    constructionBlurb: 'Campaigns and which channels bring booked projects.',
    permission: 'marketing.dashboard.view',
    modules: [
      'Marketing Dashboard',
      'Campaigns',
      'Meta Ads',
      'Google Ads',
      'Lead Source Tracking',
      'WhatsApp Marketing',
      'Conversion Tracking',
    ],
  },
  {
    key: 'operations',
    label: 'Operations',
    icon: 'Boxes',
    blurb: 'Execution and delivery of products and services.',
    constructionBlurb: 'Sites, milestones, tasks and materials.',
    permission: 'operations.dashboard.view',
    modules: [
      'Operations Dashboard',
      'Workflows',
      'Tasks',
      'Projects',
      'Scheduling',
      'Inventory',
      'Procurement',
      'Service Delivery',
    ],
  },
  {
    key: 'finance',
    label: 'Finance',
    icon: 'Wallet',
    blurb: 'Financial control and visibility.',
    constructionBlurb: 'Client billing, payments, site expenses and budgets.',
    permission: 'finance.dashboard.view',
    modules: [
      'Finance Dashboard',
      'Invoices',
      'Payments',
      'Expenses',
      'Accounts Receivable',
      'Accounts Payable',
      'Profit & Loss',
    ],
  },
  {
    key: 'hr',
    label: 'HR',
    icon: 'Users',
    blurb: 'Employees and workforce operations.',
    constructionBlurb: 'Site crew, daily attendance and wage sheets.',
    permission: 'hr.dashboard.view',
    modules: [
      'HR Dashboard',
      'Employees',
      'Attendance',
      'Leave Management',
      'Payroll',
      'Recruitment',
      'Performance',
    ],
  },
  {
    key: 'management',
    label: 'Management',
    icon: 'LayoutDashboard',
    blurb: 'Leadership visibility across the business.',
    constructionBlurb: 'Site profitability and monthly cash vs cost.',
    permission: 'management.dashboard.view',
    modules: [
      'Executive Dashboard',
      'Department Performance',
      'Branch Performance',
      'KPIs',
      'Approvals',
      'Profitability',
    ],
  },
];

export function getDepartment(key: string): DepartmentDef | undefined {
  return DEPARTMENTS.find((d) => d.key === key);
}
