'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { apiGlobal, activeBusiness, tokens } from '@/lib/api';
import { SessionResponse } from '@/lib/types';
import { BOSS_EVENT, EVENT_API, PreviewMessage } from '@/lib/events';

/**
 * A visitor's Business OS preview link:
 *   /boss-2026/{industry}/{customer}/{registration-id}?k={link key}
 * Opens a session for that customer's own workspace and shows its dashboard.
 * Inside an event screen's iframe the session stays in that tab only (see
 * lib/api store()) and the screen is told when the OS is ready.
 */
export default function BossPreviewPage() {
  return (
    <Suspense fallback={<Opening />}>
      <OpenPreview />
    </Suspense>
  );
}

function OpenPreview() {
  const router = useRouter();
  const { code } = useParams<{ industry: string; customer: string; code: string }>();
  const key = useSearchParams().get('k');
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const framed = window.self !== window.top;
    const tell = (m: PreviewMessage) => framed && window.parent.postMessage(m, window.location.origin);

    if (!key) {
      const msg = 'This preview link is incomplete. Open the full link from your WhatsApp message.';
      setError(msg);
      tell({ type: 'dl-event-preview', ok: false, error: msg });
      return;
    }
    apiGlobal<SessionResponse>(`${EVENT_API}/preview-session`, {
      method: 'POST',
      body: { code: decodeURIComponent(code), key, via: framed ? 'display' : 'link' },
      auth: false,
    })
      .then((res) => {
        tokens.set(res.accessToken, res.refreshToken);
        if (res.defaultBusinessId) activeBusiness.set(res.defaultBusinessId);
        tell({ type: 'dl-event-preview', ok: true });
        router.replace('/dashboard');
      })
      .catch((e) => {
        const msg = e instanceof Error ? e.message : 'Could not open this Business OS';
        setError(msg);
        tell({ type: 'dl-event-preview', ok: false, error: msg });
      });
  }, [code, key, router]);

  return error ? (
    <Shell>
      <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
    </Shell>
  ) : (
    <Opening />
  );
}

function Opening() {
  return (
    <Shell>
      <p className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Opening your Business OS…
      </p>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-wide text-drawlead">{BOSS_EVENT.name}</p>
        <h1 className="mt-1 text-xl font-bold text-slate-900">Your Business OS</h1>
        {children}
      </div>
    </div>
  );
}
