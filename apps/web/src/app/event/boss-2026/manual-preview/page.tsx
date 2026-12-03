'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ApiError, apiGlobal, clearFramedSession } from '@/lib/api';
import { BOSS_EVENT, DisplayItem, EVENT_API, deviceId } from '@/lib/events';
import { PreviewFrame, StaffSignIn, isStaffAuthError } from '@/components/event-screen';
import { cn } from '@/lib/cn';

const SCREEN = '/event/boss-2026/manual-preview';

/**
 * Dedicated preview laptop: staff type a registration number and that
 * customer's Business OS opens here. Once it is on screen the API takes the
 * registration out of the automatic queue; the main display is never touched.
 */
export default function ManualPreviewPage() {
  const [device, setDevice] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [item, setItem] = useState<DisplayItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  useEffect(() => setDevice(deviceId('manual-preview')), []);

  async function view(e: React.FormEvent) {
    e.preventDefault();
    if (!device || !code.trim()) return;
    setError(null);
    setLoading(true);
    try {
      // The API ends this laptop's previous preview when it opens the new one.
      const next = await apiGlobal<DisplayItem>(`${EVENT_API}/manual-preview`, {
        method: 'POST',
        body: { code: code.trim(), deviceId: device },
      });
      clearFramedSession();
      setItem(next);
      setCode('');
    } catch (err) {
      if (isStaffAuthError(err)) setNeedsSignIn(true);
      else setError(err instanceof ApiError || err instanceof Error ? err.message : 'Could not find that registration');
    } finally {
      setLoading(false);
    }
  }

  const onReady = useCallback(() => {
    if (!item) return;
    void apiGlobal(`${EVENT_API}/previews/${item.preview.id}/started`, { method: 'POST' })
      .catch(() => undefined);
  }, [item]);

  const onFailed = useCallback(
    (reason: string) => {
      if (!item) return;
      void apiGlobal(`${EVENT_API}/previews/${item.preview.id}/failed`, { method: 'POST', body: { reason } }).catch(
        () => undefined,
      );
      setError(`${item.code}: ${reason}`);
      setItem(null);
    },
    [item],
  );

  if (needsSignIn) return <StaffSignIn screen="Manual Preview" next={SCREEN} />;

  const form = (
    <form onSubmit={view} className={cn('flex w-full gap-3', item ? 'max-w-md' : 'mt-8 max-w-xl flex-col sm:flex-row')}>
      <input
        autoFocus
        required
        aria-label="Registration ID"
        placeholder={`Registration ID (e.g. ${BOSS_EVENT.codePrefix}-0002)`}
        autoComplete="off"
        maxLength={20}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        className={cn(
          'w-full rounded-xl border border-slate-300 bg-white px-4 uppercase tracking-wide text-slate-900 placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-400 focus:border-drawlead focus:outline-none focus:ring-2 focus:ring-drawlead-mint',
          item ? 'h-10 text-sm' : 'h-14 text-xl',
        )}
      />
      <button
        type="submit"
        disabled={loading || !device}
        className={cn(
          'inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-drawlead px-6 font-semibold text-white hover:bg-drawlead-dark disabled:opacity-60',
          item ? 'h-10 text-sm' : 'h-14 text-lg',
        )}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        View Business OS
      </button>
    </form>
  );

  if (!item) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-slate-50 via-drawlead-mint/40 to-white px-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-drawlead">{BOSS_EVENT.name}</p>
        <h1 className="mt-4 text-4xl font-semibold text-drawlead-dark sm:text-5xl">Enter Registered Customer Number</h1>
        {form}
        {error && (
          <p role="alert" className="mt-6 w-full max-w-xl rounded-xl bg-red-50 px-4 py-3 text-base text-red-700">
            {error}
          </p>
        )}
      </main>
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-100">
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      <div className="min-h-0 flex-1">
        <PreviewFrame
          previewId={item.preview.id}
          link={item.previewLink}
          title={`${item.businessName} Business OS`}
          onReady={onReady}
          onFailed={onFailed}
        />
      </div>
      <footer className="shrink-0 bg-white px-4 py-2 text-center">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(new URL(item.previewLink, item.previewUrl).href)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="mx-auto flex h-[65px] w-full max-w-[1365px] items-center justify-center rounded-xl bg-green-700 px-6 text-lg font-semibold text-white transition-colors hover:bg-green-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-green-700"
        >
          Share to WhatsApp
        </a>
      </footer>
    </div>
  );
}
