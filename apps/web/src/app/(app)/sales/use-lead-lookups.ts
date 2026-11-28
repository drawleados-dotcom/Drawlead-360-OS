'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { LeadSource, Membership } from '@/lib/types';

export interface Member {
  userId: string;
  name: string;
}

/** Lead sources + assignable members for the lead create / detail modals. */
export function useLeadLookups() {
  const { activeBusinessId } = useSession();
  const [sources, setSources] = useState<LeadSource[]>([]);
  const [members, setMembers] = useState<Member[]>([]);

  useEffect(() => {
    if (!activeBusinessId) return;
    api<LeadSource[]>('/sales/sources').then(setSources).catch(() => setSources([]));
    // Members are best-effort (needs member.manage); owner assignment hides if empty.
    api<Membership[]>('/memberships')
      .then((ms) => {
        const uniq = new Map<string, Member>();
        for (const m of ms) {
          if (m.user)
            uniq.set(m.user.id, { userId: m.user.id, name: `${m.user.firstName} ${m.user.lastName}` });
        }
        setMembers([...uniq.values()]);
      })
      .catch(() => setMembers([]));
  }, [activeBusinessId]);

  return { sources, members };
}
