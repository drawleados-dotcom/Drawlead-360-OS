// Sub-pages of the Finance, HR and Management departments. Shared by each
// department's tab bar and its sidebar dropdown so both list the same pages.

import { getTerms } from './industry-config';
import { isConstruction } from './products';

export interface DeptNavItem {
  href: string;
  label: string;
  icon: string;
  permission: string;
  exact?: boolean;
}

export const FINANCE_NAV: DeptNavItem[] = [
  { href: '/finance', label: 'Overview', icon: 'LayoutDashboard', permission: 'finance.dashboard.view', exact: true },
  { href: '/finance/invoices', label: 'Invoices', icon: 'FileText', permission: 'finance.invoice.read' },
  { href: '/finance/payments', label: 'Payments', icon: 'BadgeIndianRupee', permission: 'finance.payment.read' },
  { href: '/finance/expenses', label: 'Expenses', icon: 'Wallet', permission: 'finance.expense.read' },
  { href: '/finance/budgets', label: 'Budgets', icon: 'BarChart3', permission: 'finance.budget.read' },
];

export function hrNav(industryKey?: string | null): DeptNavItem[] {
  const terms = getTerms(industryKey);
  const construction = isConstruction(industryKey);
  return [
    { href: '/hr', label: 'Overview', icon: 'LayoutDashboard', permission: 'hr.dashboard.view', exact: true },
    { href: '/hr/employees', label: terms.employees, icon: 'UsersRound', permission: 'hr.employee.read' },
    { href: '/hr/attendance', label: 'Attendance', icon: 'CalendarDays', permission: 'hr.attendance.read' },
    { href: '/hr/payroll', label: construction ? 'Wage sheet' : 'Payroll', icon: 'BadgeIndianRupee', permission: 'hr.attendance.read' },
  ];
}

export const MANAGEMENT_NAV: DeptNavItem[] = [
  { href: '/management', label: 'Executive overview', icon: 'LayoutDashboard', permission: 'management.dashboard.view', exact: true },
  { href: '/management/projects', label: 'Project profitability', icon: 'BarChart3', permission: 'management.report.read' },
  { href: '/management/monthly', label: 'Monthly cash & cost', icon: 'TrendingUp', permission: 'management.report.read' },
];
