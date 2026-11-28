'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Printer } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';
import { Receipt, ReceiptData } from '@/components/retail/receipt';

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, forbidden } = useApiData<ReceiptData>(`/retail/orders/${id}/invoice`);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Link href={`/retail/orders/${id}`} className="text-sm text-rose-700 hover:underline">← Back to order</Link>
        <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
      </div>
      <StateCard loading={loading} error={error} forbidden={forbidden}>
        {data && <Card className="p-6"><Receipt data={data} wide /></Card>}
      </StateCard>
    </div>
  );
}
