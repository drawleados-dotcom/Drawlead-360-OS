'use client';

import { DeptShell } from '@/components/kit';

export default function ManagementLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeptShell
      title="Management"
      subtitle="· 360° view & reports"
      tabs={[
        { href: '/management', label: 'Executive overview', exact: true, permission: 'management.dashboard.view' },
        { href: '/management/projects', label: 'Project profitability', permission: 'management.report.read' },
        { href: '/management/monthly', label: 'Monthly cash & cost', permission: 'management.report.read' },
      ]}
    >
      {children}
    </DeptShell>
  );
}
