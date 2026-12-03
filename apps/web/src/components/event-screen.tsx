'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { PreviewMessage } from '@/lib/events';
import { cn } from '@/lib/cn';

/** How long a preview may take to sign in before the screen reports it as failed. */
const LOAD_TIMEOUT_MS = 45_000;

/**
 * A customer's Business OS inside an event screen. The preview page posts
 * "ready" (or an error) once its session is open; each preview id reports
 * once. If a visitor signs out or leaves the OS inside the frame, it reopens.
 */
export function PreviewFrame({
  previewId,
  link,
  title,
  onReady,
  onFailed,
  className,
}: {
  previewId: string;
  link: string;
  title: string;
  onReady: () => void;
  onFailed: (reason: string) => void;
  className?: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const reported = useRef<string | null>(null);
  const handlers = useRef({ onReady, onFailed });
  handlers.current = { onReady, onFailed };

  useEffect(() => {
    function report(m: PreviewMessage) {
      if (reported.current === previewId) return;
      reported.current = previewId;
      if (m.ok) handlers.current.onReady();
      else handlers.current.onFailed(m.error);
    }
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const m = e.data as PreviewMessage;
      if (m?.type === 'dl-event-preview') report(m);
    }
    window.addEventListener('message', onMessage);
    const timer = setTimeout(
      () => report({ type: 'dl-event-preview', ok: false, error: 'The Business OS did not load in time' }),
      LOAD_TIMEOUT_MS,
    );
    return () => {
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
    };
  }, [previewId]);

  function onLoad() {
    try {
      const path = frame.current?.contentWindow?.location.pathname ?? '';
      if (path === '/' || path.startsWith('/signin') || path.startsWith('/superadmin')) frame.current!.src = link;
    } catch {
      /* not readable: leave it */
    }
  }

  return (
    <iframe
      key={previewId}
      ref={frame}
      src={link}
      title={title}
      onLoad={onLoad}
      className={cn('h-full w-full border-0 bg-white', className)}
    />
  );
}

/** 401 / 403 from an event API: the screen needs a Super Admin sign-in. */
export function isStaffAuthError(e: unknown) {
  return e instanceof ApiError && (e.status === 401 || e.status === 403);
}

export function StaffSignIn({ screen, next }: { screen: string; next: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-950 p-6">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
        <ShieldAlert className="mx-auto h-10 w-10 text-slate-300" />
        <h1 className="mt-4 text-xl font-extrabold text-slate-900">{screen}</h1>
        <p className="mt-2 text-sm text-slate-500">
          This event screen runs signed in as a Drawlead Super Admin. Sign in on this device to start it.
        </p>
        <Link
          href={`/superadmin?next=${encodeURIComponent(next)}`}
          className="mt-6 inline-flex h-11 items-center justify-center rounded-lg bg-drawlead px-6 text-sm font-semibold text-white hover:bg-drawlead-dark"
        >
          Super Admin sign-in
        </Link>
      </div>
    </div>
  );
}
