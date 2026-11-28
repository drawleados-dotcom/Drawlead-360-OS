'use client';

import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Button } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';
import { PageTitle, useRetailOptions } from '@/components/retail/shared';
import { ProductData, ProductForm } from '@/components/retail/product-form';

export default function ProductPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { hasPermission } = useSession();
  const opts = useRetailOptions();
  const p = useApiData<ProductData>(`/retail/catalog/products/${id}`);
  const remove = async () => {
    if (!confirm('Delete this product? Products with sales or stock history are archived instead.')) return;
    await api(`/retail/catalog/products/${id}`, { method: 'DELETE' });
    router.push('/retail/products');
  };
  return (
    <div className="space-y-4">
      <PageTitle title={p.data?.name ?? 'Product'} sub={p.data ? `${p.data.variants.filter((v) => v.active).length} variant(s)` : undefined}>
        {hasPermission('retail.product.manage') && <Button variant="ghost" className="text-red-600" onClick={remove}>Delete</Button>}
      </PageTitle>
      <StateCard loading={opts.loading || p.loading} error={opts.error ?? p.error} forbidden={opts.forbidden || p.forbidden}>
        {opts.data && p.data && <ProductForm key={p.data.id} options={opts.data} product={p.data} />}
      </StateCard>
    </div>
  );
}
