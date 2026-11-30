'use client';

// Building blocks shared by the Computer & Programming OS pages.

import { useSession } from '@/lib/session';
import { techProductFor, type TechProduct } from '@/lib/tech-products';
import { iconFor } from '@/components/icons';
import { cn } from '@/lib/cn';

/** The product this business runs (App Developer OS, Cloud Services OS…). */
export function useTechProduct(): TechProduct {
  const { activeBusiness } = useSession();
  return techProductFor(activeBusiness?.industryKey);
}

/** Product logo: the product icon on its brand colour, or the organisation's uploaded logo. */
export function ProductMark({ product, logoUrl, size = 'md' }: { product: TechProduct; logoUrl?: string | null; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = iconFor(product.icon);
  const box = size === 'lg' ? 'h-14 w-14 rounded-xl' : size === 'sm' ? 'h-8 w-8 rounded-lg' : 'h-10 w-10 rounded-lg';
  const icon = size === 'lg' ? 'h-7 w-7' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  if (logoUrl)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logoUrl} alt="" className={cn(box, 'shrink-0 border border-slate-200 bg-white object-contain p-1')} />;
  return (
    <div className={cn(box, 'flex shrink-0 items-center justify-center text-white')} style={{ backgroundColor: product.color }}>
      <Icon className={icon} />
    </div>
  );
}

export function PageTitle({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold text-slate-900">{title}</h1>
        {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
