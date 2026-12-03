'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiGlobal, tokens } from '@/lib/api';
import { MeResponse } from '@/lib/types';

/** Sends an already signed-in Super Admin straight on (the dashboard by default). */
export function AlreadySignedIn({ redirectTo = '/admin' }: { redirectTo?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!tokens.access()) return;
    apiGlobal<MeResponse>('/me')
      .then((me) => {
        if (me.user.isSuperAdmin) router.replace(redirectTo);
      })
      .catch(() => undefined); // expired session: just show the sign-in form
  }, [router, redirectTo]);
  return null;
}
