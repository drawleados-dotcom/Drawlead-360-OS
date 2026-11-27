'use client';

import { DeptShell } from '@/components/kit';

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <DeptShell
      title="Marketing"
      subtitle="· Campaigns & lead-source performance"
      tabs={[
        { href: '/marketing', label: 'Overview', exact: true, permission: 'marketing.dashboard.view' },
        { href: '/marketing/campaigns', label: 'Campaigns', permission: 'marketing.campaign.read' },
      ]}
    >
      {children}
    </DeptShell>
  );
}
