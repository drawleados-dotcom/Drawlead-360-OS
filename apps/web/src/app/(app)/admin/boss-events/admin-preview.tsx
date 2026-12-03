'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { apiGlobal, clearFramedSession, setFramedSession } from '@/lib/api';
import { DisplayItem, EVENT_API, WebsiteSignup, deviceId } from '@/lib/events';
import { SessionResponse } from '@/lib/types';
import { PreviewFrame } from '@/components/event-screen';
import { CopyUrl } from './copy-url';

/**
 * A customer's Business OS opened by a Super Admin, over the admin page or (with
 * no onClose) in its own tab. It is logged as an admin preview and never changes
 * the customer's queue status.
 */
export function AdminPreview({ code, onClose }: { code: string; onClose?: () => void }) {
  const [item, setItem] = useState<DisplayItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    apiGlobal<DisplayItem>(`${EVENT_API}/admin-preview`, {
      method: 'POST',
      body: { code, deviceId: deviceId('super-admin') },
    })
      .then(setItem)
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not open the preview'));
  }, [code]);

  function close() {
    if (item) void apiGlobal(`${EVENT_API}/previews/${item.preview.id}/ended`, { method: 'POST' }).catch(() => undefined);
    clearFramedSession();
    onClose?.();
  }

  const onReady = useCallback(() => {
    if (item) void apiGlobal(`${EVENT_API}/previews/${item.preview.id}/started`, { method: 'POST' }).catch(() => undefined);
  }, [item]);

  const onFailed = useCallback(
    (reason: string) => {
      if (item) void apiGlobal(`${EVENT_API}/previews/${item.preview.id}/failed`, { method: 'POST', body: { reason } }).catch(() => undefined);
      setError(reason);
    },
    [item],
  );

  return (
    <PreviewWindow
      title={code}
      about={item && [item.businessName, item.industry]}
      url={item?.previewUrl}
      error={error}
      onClose={onClose && close}
    >
      {item && (
        <PreviewFrame previewId={item.preview.id} link={item.previewLink} title={`${code} Business OS`} onReady={onReady} onFailed={onFailed} />
      )}
    </PreviewWindow>
  );
}

type WebsitePreviewSession = SessionResponse & Pick<WebsiteSignup, 'customerName' | 'businessName' | 'industryLabel'>;

/** The Business OS a website sign-up created, in its own tab. Only the iframe is signed in as them. */
export function WebsitePreview({ userId }: { userId: string }) {
  const [os, setOs] = useState<WebsitePreviewSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    apiGlobal<WebsitePreviewSession>(`${EVENT_API}/website-signups/${encodeURIComponent(userId)}/preview`, { method: 'POST' })
      .then((res) => {
        setFramedSession(res);
        setOs(res);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not open the preview'));
  }, [userId]);

  return (
    <PreviewWindow title={os?.customerName ?? 'Business OS'} about={os && [os.businessName, os.industryLabel]} error={error}>
      {os && <iframe src="/dashboard" title={`${os.businessName} Business OS`} className="h-full w-full border-0 bg-white" />}
    </PreviewWindow>
  );
}

/** The bar and frame around a previewed Business OS; a spinner until it has children. */
function PreviewWindow({
  title,
  about,
  url,
  error,
  onClose,
  children,
}: {
  title: string;
  about: string[] | null;
  url?: string;
  error: string | null;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div role="dialog" aria-modal="true" aria-label={`${title} preview`} className="fixed inset-0 z-[60] flex flex-col bg-slate-900/70 p-2 sm:p-4">
      <div className="flex flex-1 flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-900">
            {title}
            {about && <span className="font-normal text-slate-500"> · {about.join(' · ')}</span>}
          </p>
          {url && (
            <span className="hidden md:inline-flex">
              <CopyUrl url={url} />
            </span>
          )}
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close preview" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        <div className="relative flex-1">
          {error ? (
            <p className="m-6 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
          ) : (
            children || (
              <div className="flex h-full items-center justify-center text-slate-400">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
