'use client';

import { useSession } from '@/lib/session';
import { getTerms } from '@/lib/industry-config';
import { isConstruction } from '@/lib/products';
import { DeptShell } from '@/components/kit';

export default function HrLayout({ children }: { children: React.ReactNode }) {
  const { activeBusiness } = useSession();
  const terms = getTerms(activeBusiness?.industryKey);
  const construction = isConstruction(activeBusiness?.industryKey);
  return (
    <DeptShell
      title="HR"
      subtitle={construction ? '· Site crew, attendance & wages' : '· People & attendance'}
      tabs={[
        { href: '/hr', label: 'Overview', exact: true, permission: 'hr.dashboard.view' },
        { href: '/hr/employees', label: terms.employees, permission: 'hr.employee.read' },
        { href: '/hr/attendance', label: 'Attendance', permission: 'hr.attendance.read' },
        { href: '/hr/payroll', label: construction ? 'Wage sheet' : 'Payroll', permission: 'hr.attendance.read' },
      ]}
    >
      {children}
    </DeptShell>
  );
}
