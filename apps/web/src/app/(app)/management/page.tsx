'use client';

import { useSession } from '@/lib/session';
import { isConstruction } from '@/lib/products';
import { ManagementOverview } from '@/lib/dept-types';
import { StateCard, useApiData } from '@/components/kit';
import { ExecutiveOverview } from '@/components/executive-overview';

export default function ManagementPage() {
  const { activeBusiness } = useSession();
  const { data, loading, error, forbidden } = useApiData<ManagementOverview>('/management/overview');
  return (
    <StateCard loading={loading} error={error} forbidden={forbidden}>
      {data && <ExecutiveOverview data={data} construction={isConstruction(activeBusiness?.industryKey)} />}
    </StateCard>
  );
}
