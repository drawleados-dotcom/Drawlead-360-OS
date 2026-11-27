// Build status for the per-industry blueprint shown in Super Admin → Industries.
// Every department is live for every industry; Construction OS layers its
// terminology, roles and client portal on top (see lib/products.ts).

export type DeptStatus = 'live' | 'planned';

export const DEPARTMENT_STATUS: Record<string, DeptStatus> = {
  sales: 'live',
  marketing: 'live',
  operations: 'live',
  finance: 'live',
  hr: 'live',
  management: 'live',
};

// Modules already shipped, by department key. Anything not listed renders as
// "Yet to build".
export const LIVE_MODULES: Record<string, string[]> = {
  sales: ['Sales Dashboard', 'Lead Management', 'Contact Management', 'Pipeline Management', 'Follow-ups'],
  marketing: ['Marketing Dashboard', 'Campaigns', 'Lead Source Tracking', 'Conversion Tracking'],
  operations: ['Operations Dashboard', 'Tasks', 'Projects', 'Inventory', 'Procurement'],
  finance: ['Finance Dashboard', 'Invoices', 'Payments', 'Expenses', 'Accounts Receivable', 'Profit & Loss'],
  hr: ['HR Dashboard', 'Employees', 'Attendance', 'Payroll'],
  management: ['Executive Dashboard', 'KPIs', 'Profitability'],
};

export function isModuleLive(deptKey: string, moduleName: string): boolean {
  return (LIVE_MODULES[deptKey] ?? []).includes(moduleName);
}
