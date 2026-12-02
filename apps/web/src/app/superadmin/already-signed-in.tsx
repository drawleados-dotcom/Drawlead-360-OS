'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiGlobal, tokens } from '@/lib/api';
import { MeResponse } from '@/lib/types';

/** Sends an already signed-in Super Admin straight to the dashboard. */
export function AlreadySignedIn() {
  const router = useRouter();
  useEffect(() => {
    if (!tokens.access()) return;
    apiGlobal<MeResponse>('/me')
      .then((me) => {
        if (me.user.isSuperAdmin) router.replace('/admin');
      })
      .catch(() => undefined); // expired session: just show the sign-in form
  }, [router]);
  return null;
}
