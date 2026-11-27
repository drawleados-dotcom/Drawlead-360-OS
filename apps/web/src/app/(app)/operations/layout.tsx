'use client';

import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { industryByKey } from '@/lib/industries';
import { DeptShell } from '@/components/kit';

export default function OperationsLayout({ children }: { children: React.ReactNode }) {
  const { activeBusiness } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const industry = industryByKey(activeBusiness?.industryKey);
  return (
    <DeptShell
      title="Operations"
      subtitle={industry ? `· ${industry.label}` : undefined}
      tabs={[
        { href: '/operations', label: 'Overview', exact: true, permission: 'operations.dashboard.view' },
        { href: '/operations/projects', label: terms.projects, permission: 'operations.project.read' },
        { href: '/operations/tasks', label: 'Tasks', permission: 'operations.task.read' },
        { href: '/operations/inventory', label: terms.inventory, permission: 'operations.inventory.read' },
      ]}
    >
      {children}
    </DeptShell>
  );
}
