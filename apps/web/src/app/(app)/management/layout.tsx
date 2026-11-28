'use client';

import { DeptShell } from '@/components/kit';
import { MANAGEMENT_NAV } from '@/lib/dept-nav';

export default function ManagementLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeptShell
      title="Management"
      subtitle="· 360° view & reports"
      tabs={MANAGEMENT_NAV}
    >
      {children}
    </DeptShell>
  );
}
