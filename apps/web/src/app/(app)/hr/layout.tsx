'use client';

import { useSession } from '@/lib/session';
import { isConstruction } from '@/lib/products';
import { DeptShell } from '@/components/kit';
import { hrNav } from '@/lib/dept-nav';

export default function HrLayout({ children }: { children: React.ReactNode }) {
  const { activeBusiness } = useSession();
  const construction = isConstruction(activeBusiness?.industryKey);
  return (
    <DeptShell
      title="HR"
      subtitle={construction ? '· Site crew, attendance & wages' : '· People & attendance'}
      tabs={hrNav(activeBusiness?.industryKey)}
    >
      {children}
    </DeptShell>
  );
}
