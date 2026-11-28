'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@/components/ui';
import { StateCard } from '@/components/kit';
import { PageTitle, useRetailOptions } from '@/components/retail/shared';
import { OrderBuilder } from '@/components/retail/order-builder';
import { Channel } from '@/lib/retail-types';

function NewOrderPageInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const opts = useRetailOptions();
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageTitle title="New order" sub="Phone, website, social, marketplace or wholesale orders. Use the POS for counter sales." />
      <StateCard loading={opts.loading} error={opts.error} forbidden={opts.forbidden}>
        {opts.data && (
          <Card className="p-5">
            <OrderBuilder options={opts.data} channel={(sp.get('channel') as Channel) || 'WHATSAPP'} onCreated={(o) => router.push(`/retail/orders/${o.id}`)} />
          </Card>
        )}
      </StateCard>
    </div>
  );
}

export default function NewOrderPage() {
  return (
    <Suspense>
      <NewOrderPageInner />
    </Suspense>
  );
}
