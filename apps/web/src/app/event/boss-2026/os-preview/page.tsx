'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { AdminPreview, WebsitePreview } from '@/app/(app)/admin/boss-events/admin-preview';

/**
 * Super Admin, opened from Demo User's: the Business OS one person created.
 * ?code= is a tablet registration, ?user= a website sign-up.
 */
export default function OsPreviewPage() {
  return (
    <Suspense>
      <OsPreview />
    </Suspense>
  );
}

function OsPreview() {
  const params = useSearchParams();
  const code = params.get('code');
  const user = params.get('user');
  if (code) return <AdminPreview code={code} />;
  if (user) return <WebsitePreview userId={user} />;
  return <p className="p-6 text-sm text-slate-600">This preview link is incomplete. Open it from Demo User&apos;s.</p>;
}
