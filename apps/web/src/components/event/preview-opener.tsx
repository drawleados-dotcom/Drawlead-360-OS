'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { apiGlobal, activeBusiness, tokens } from '@/lib/api';
import { SessionResponse } from '@/lib/types';
import { BOSS_EVENT, EVENT_API, PreviewMessage } from '@/lib/events';
import { entryUrl } from '@/lib/entry-url';

/**
 * A visitor's Business OS preview link: /event/{unique id}?k={link key}
 * (older links: /boss-2026/{industry}/{customer}/{registration-id}?k=…).
 * Opens a session for that customer's own workspace and shows its dashboard.
 * Inside an event screen's iframe the session stays in that tab only (see
 * lib/api store()) and the screen is told when the OS is ready.
 */
export function PreviewOpener({ code }: { code: string }) {
  return (
    <Suspense fallback={<Opening />}>
      <OpenPreview code={code} />
    </Suspense>
  );
}

function OpenPreview({ code }: { code: string }) {
  const router = useRouter();
  const key = useSearchParams().get('k');
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const framed = window.self !== window.top;
    const tell = (m: PreviewMessage) => framed && window.parent.postMessage(m, window.location.origin);

    // A refresh of the generated link this tab was opened from: still signed in, no key needed.
    if (!key && !framed && tokens.refresh() && entryUrl.remembered() === window.location.pathname) {
      entryUrl.start(window.location.pathname);
      router.replace('/dashboard');
      return;
    }
    if (!key) {
      const msg = 'This preview link is incomplete. Open the full link from your WhatsApp message.';
      setError(msg);
      tell({ type: 'dl-event-preview', ok: false, error: msg });
      return;
    }
    apiGlobal<SessionResponse & { previewPath?: string }>(`${EVENT_API}/preview-session`, {
      method: 'POST',
      body: { code, key, via: framed ? 'display' : 'link' },
      auth: false,
    })
      .then((res) => {
        tokens.set(res.accessToken, res.refreshToken);
        if (res.defaultBusinessId) activeBusiness.set(res.defaultBusinessId);
        tell({ type: 'dl-event-preview', ok: true });
        // The visitor's own tab keeps showing the generated link (event screens' iframes do not need it).
        if (!framed && res.previewPath) entryUrl.start(res.previewPath);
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
