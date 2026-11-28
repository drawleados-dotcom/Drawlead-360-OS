'use client';

import { StateCard } from '@/components/kit';
import { PageTitle, useRetailOptions } from '@/components/retail/shared';
import { ProductForm } from '@/components/retail/product-form';

export default function NewProductPage() {
  const opts = useRetailOptions();
  return (
    <div className="space-y-4">
      <PageTitle title="Add product" sub="Simple product, or build variants from options like size and colour." />
      <StateCard loading={opts.loading} error={opts.error} forbidden={opts.forbidden}>{opts.data && <ProductForm options={opts.data} />}</StateCard>
    </div>
  );
}
