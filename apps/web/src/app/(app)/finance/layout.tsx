'use client';

import { DeptShell } from '@/components/kit';

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeptShell
      title="Finance"
      subtitle="· Billing, collections, costs & budgets"
      tabs={[
        { href: '/finance', label: 'Overview', exact: true, permission: 'finance.dashboard.view' },
        { href: '/finance/invoices', label: 'Invoices', permission: 'finance.invoice.read' },
        { href: '/finance/payments', label: 'Payments', permission: 'finance.payment.read' },
        { href: '/finance/expenses', label: 'Expenses', permission: 'finance.expense.read' },
        { href: '/finance/budgets', label: 'Budgets', permission: 'finance.budget.read' },
      ]}
    >
      {children}
    </DeptShell>
  );
}
