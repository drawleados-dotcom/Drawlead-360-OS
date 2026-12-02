'use client';

import { useEffect } from 'react';
import { apiGlobal } from '@/lib/api';

const VISITOR_KEY = 'drawlead.visitorId';
const SESSION_KEY = 'drawlead.visitCounted';

/**
 * Counts one landing-page visit per browser session for the Super Admin
 * dashboard. A random visitor id (no personal data) lets it count unique
 * visitors. Failures are ignored: tracking must never break the page.
 */
export function VisitTracker() {
  useEffect(() => {
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
      sessionStorage.setItem(SESSION_KEY, '1');
      let visitorId = localStorage.getItem(VISITOR_KEY);
      if (!visitorId) {
        visitorId =
          typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
        localStorage.setItem(VISITOR_KEY, visitorId);
      }
      apiGlobal<void>('/analytics/visits', {
        method: 'POST',
        auth: false,
        body: {
          visitorId,
          path: window.location.pathname.slice(0, 200),
          referrer: document.referrer ? document.referrer.slice(0, 500) : undefined,
        },
      }).catch(() => {});
    } catch {
      // Storage blocked (private mode etc.): skip tracking.
    }
  }, []);
  return null;
}
