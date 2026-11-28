'use client';

import { DeptShell } from '@/components/kit';
import { FINANCE_NAV } from '@/lib/dept-nav';

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeptShell
      title="Finance"
      subtitle="· Billing, collections, costs & budgets"
      tabs={FINANCE_NAV}
    >
      {children}
    </DeptShell>
  );
}
