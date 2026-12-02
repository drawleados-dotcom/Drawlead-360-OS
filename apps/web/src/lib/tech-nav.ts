// Computer & Programming OS: the 15 shared modules, in the order the spec
// lists them. As in Retail OS, the sidebar shows the Dashboard under the
// product name and puts the other modules in the Operations dropdown. Items
// appear once their module is built (`ready`) and only for users holding the
// module's permission.

export interface TechNavItem {
  href: string;
  label: string;
  icon: string;
  permission: string;
  ready: boolean;
  /** Only in Creative Studio OS. */
  creative?: boolean;
}

const ALL: TechNavItem[] = [
  { href: '/tech', label: 'Dashboard', icon: 'LayoutDashboard', permission: 'tech.dashboard.view', ready: true },
  { href: '/tech/crm', label: 'CRM', icon: 'Contact', permission: 'tech.customer.read', ready: true },
  { href: '/tech/leads', label: 'Leads', icon: 'UserPlus', permission: 'tech.lead.read', ready: true },
  { href: '/tech/packages', label: 'Packages', icon: 'Tags', permission: 'tech.lead.read', ready: true, creative: true },
  { href: '/tech/quotes', label: 'Quotes', icon: 'FileText', permission: 'tech.lead.read', ready: true, creative: true },
  { href: '/tech/projects', label: 'Projects', icon: 'FolderKanban', permission: 'tech.project.read', ready: true },
  { href: '/tech/tasks', label: 'Tasks', icon: 'ListChecks', permission: 'tech.task.read', ready: true },
  { href: '/tech/employees', label: 'Employees', icon: 'IdCard', permission: 'tech.employee.read', ready: false },
  { href: '/tech/teams', label: 'Teams', icon: 'UsersRound', permission: 'tech.team.read', ready: false },
  { href: '/tech/attendance', label: 'Attendance', icon: 'Clock', permission: 'tech.attendance.self', ready: false },
  { href: '/tech/timesheets', label: 'Timesheets', icon: 'Timer', permission: 'tech.timesheet.submit', ready: false },
  { href: '/tech/billing', label: 'Billing', icon: 'Receipt', permission: 'tech.invoice.read', ready: false },
  { href: '/tech/expenses', label: 'Expenses', icon: 'Wallet', permission: 'tech.expense.submit', ready: false },
  { href: '/tech/subscriptions', label: 'Subscriptions', icon: 'Repeat', permission: 'tech.subscription.read', ready: false },
  { href: '/tech/reports', label: 'Reports', icon: 'BarChart3', permission: 'tech.report.read', ready: false },
  { href: '/tech/notifications', label: 'Notifications', icon: 'Bell', permission: 'tech.dashboard.view', ready: false },
  { href: '/tech/settings', label: 'Settings', icon: 'Settings2', permission: 'tech.settings.manage', ready: true },
];

export const TECH_NAV = ALL.filter((i) => i.ready);
export const TECH_NAV_ALL = ALL;
