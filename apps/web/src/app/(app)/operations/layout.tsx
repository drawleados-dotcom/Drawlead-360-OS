'use client';

import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { industryByKey } from '@/lib/industries';
import { DeptShell } from '@/components/kit';
import { isConstruction } from '@/lib/products';
import { CONSTRUCTION_OPS_NAV } from '@/lib/ops-teams-nav';

export default function OperationsLayout({ children }: { children: React.ReactNode }) {
  const { activeBusiness } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const industry = industryByKey(activeBusiness?.industryKey);
  return (
    <DeptShell
      title="Operations"
      subtitle={industry ? `· ${industry.label}` : undefined}
      tabs={
        isConstruction(activeBusiness?.industryKey)
          ? CONSTRUCTION_OPS_NAV
          : [
              { href: '/operations', label: 'Overview', exact: true, permission: 'operations.dashboard.view' },
              { href: '/operations/projects', label: terms.projects, permission: 'operations.project.read' },
              { href: '/operations/tasks', label: 'Tasks', permission: 'operations.task.read' },
              { href: '/operations/inventory', label: terms.inventory, permission: 'operations.inventory.read' },
            ]
      }
    >
      {children}
    </DeptShell>
  );
}
