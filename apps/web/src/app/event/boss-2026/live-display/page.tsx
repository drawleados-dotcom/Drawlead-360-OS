'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageCircle, X } from 'lucide-react';
import { apiGlobal, clearFramedSession } from '@/lib/api';
import { BOSS_EVENT, DisplaySync, EVENT_API, deviceId, validWhatsapp } from '@/lib/events';
import { PreviewFrame, StaffSignIn, isStaffAuthError } from '@/components/event-screen';

/** Poll for the next customer (or an admin release) this often. */
const SYNC_MS = 4000;
/** "Sent" thank-you before the next customer loads. */
const THANKS_MS = 3500;
/** A WhatsApp form left untouched this long closes (the visitor walked away). */
const IDLE_FORM_MS = 120_000;
const SCREEN = '/event/boss-2026/live-display';

/**
 * Main exhibition monitor. Shows one customer's Business OS at a time, chosen
 * by the API's queue; it stays until that visitor sends it to their WhatsApp,
 * then the API releases it and the next eligible registration loads.
 */
export default function LiveDisplayPage() {
  const [device, setDevice] = useState<string | null>(null);
  const [sync, setSync] = useState<DisplaySync | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [offline, setOffline] = useState(false);
  const [asking, setAsking] = useState(false);
  const [thanks, setThanks] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => setDevice(deviceId('live-display')), []);

  const doSync = useCallback(async () => {
    if (!device || busy.current) return;
    busy.current = true;
    try {
      const next = await apiGlobal<DisplaySync>(`${EVENT_API}/display/sync`, { method: 'POST', body: { deviceId: device } });
      setSync(next);
      setOffline(false);
    } catch (e) {
      if (isStaffAuthError(e)) setNeedsSignIn(true);
      else setOffline(true); // keep showing the current customer; retry on the next tick
    } finally {
      busy.current = false;
    }
  }, [device]);

  // While a visitor is sending, the display holds still.
  useEffect(() => {
    if (!device || asking || thanks) return;
    void doSync();
    const id = setInterval(() => void doSync(), SYNC_MS);
    return () => clearInterval(id);
  }, [device, asking, thanks, doSync]);

  const current = sync?.current ?? null;

  const onReady = useCallback(() => {
    if (current) void apiGlobal(`${EVENT_API}/previews/${current.preview.id}/started`, { method: 'POST' }).catch(() => undefined);
  }, [current]);

  const onFailed = useCallback(
    (reason: string) => {
      if (!current) return;
      // Recorded; the next sync opens a fresh preview for the same customer.
      void apiGlobal(`${EVENT_API}/previews/${current.preview.id}/failed`, { method: 'POST', body: { reason } })
        .catch(() => undefined)
        .finally(() => void doSync());
    },
    [current, doSync],
  );

  function openWhatsapp() {
    if (!current || !device) return;
    setAsking(true);
    void apiGlobal(`${EVENT_API}/display/whatsapp-click`, {
      method: 'POST',
      body: { registrationId: current.registrationId, deviceId: device },
    }).catch(() => undefined);
  }

  function onSent(name: string) {
    // Released by the API: close this customer's OS now, then the next one loads.
    setAsking(false);
    setThanks(name);
    setSync((s) => (s ? { ...s, current: null } : s));
    clearFramedSession();
    setTimeout(() => setThanks(null), THANKS_MS);
  }

  if (needsSignIn) return <StaffSignIn screen="Main Live Display" next={SCREEN} />;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-950">
      <div className="relative flex-1">
        {current ? (
          <PreviewFrame
            previewId={current.preview.id}
            link={current.previewLink}
            title={`${current.businessName} Business OS`}
            onReady={onReady}
            onFailed={onFailed}
          />
        ) : (
          <Idle loading={!sync} waiting={sync?.waitingCount ?? 0} />
        )}
        {thanks && <Thanks name={thanks} />}
      </div>

      <footer className="flex min-h-20 shrink-0 items-center gap-4 border-t border-white/10 bg-drawlead-dark px-4 py-3 text-white sm:px-8">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-drawlead-mint">{BOSS_EVENT.name}</p>
          {current ? (
            <p className="truncate text-lg font-semibold">
              {current.businessName} <span className="font-normal text-white/60">· {current.code}</span>
            </p>
          ) : (
            <p className="text-lg font-semibold">Drawlead Business OS</p>
          )}
        </div>
        {current && !thanks && (
          <button
            type="button"
            onClick={openWhatsapp}
            className="inline-flex h-14 shrink-0 items-center gap-3 rounded-xl bg-[#25D366] px-6 text-lg font-bold text-white shadow-lg shadow-black/20 transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <MessageCircle className="h-6 w-6" />
            Send to My WhatsApp
          </button>
        )}
        <div className="hidden shrink-0 text-right text-sm text-white/70 md:block">
          {offline ? (
            <span className="text-amber-300">Reconnecting…</span>
          ) : (
            <>
              <p>{sync?.waitingCount ?? 0} waiting</p>
              {sync?.upNext[0] && <p className="text-xs text-white/50">Next: {sync.upNext[0]}</p>}
            </>
          )}
        </div>
      </footer>

      {asking && current && device && (
        <WhatsappDialog
          registrationId={current.registrationId}
          customerName={current.customerName}
          deviceId={device}
          onCancel={() => setAsking(false)}
          onSent={() => onSent(current.customerName)}
          onGone={() => {
            setAsking(false);
            void doSync();
          }}
        />
      )}
    </div>
  );
}

function Idle({ loading, waiting }: { loading: boolean; waiting: number }) {
  return (
    <div className="flex h-full flex-col items-center justify-center bg-gradient-to-b from-drawlead-dark to-slate-950 px-6 text-center text-white">
      {loading ? (
        <Loader2 className="h-10 w-10 animate-spin text-drawlead-mint" />
      ) : (
        <>
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-drawlead-mint">{BOSS_EVENT.name}</p>
          <h1 className="mt-6 max-w-4xl text-balance text-5xl font-semibold leading-tight lg:text-7xl">
            Build Your Business OS in 30 Seconds
          </h1>
          <p className="mt-6 text-xl text-white/70 lg:text-2xl">
            {waiting > 0 ? 'Loading the next Business OS…' : 'Register on the tablet and see your Business OS here.'}
          </p>
        </>
      )}
    </div>
  );
}

function Thanks({ name }: { name: string }) {
  return (
    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-drawlead-dark/95 px-6 text-center text-white">
      <CheckCircle2 className="h-24 w-24 text-[#25D366] motion-safe:animate-float" />
      <h2 className="mt-8 text-4xl font-semibold lg:text-6xl">Thank you, {name}!</h2>
      <p className="mt-4 text-xl text-white/70 lg:text-2xl">Your Business OS link is on its way to your WhatsApp.</p>
    </div>
  );
}

/** Number + confirmation, big enough for a touch screen. */
function WhatsappDialog({
  registrationId,
  customerName,
  deviceId: device,
  onCancel,
  onSent,
  onGone,
}: {
  registrationId: string;
  customerName: string;
  deviceId: string;
  onCancel: () => void;
  onSent: () => void;
  onGone: () => void;
}) {
  const [number, setNumber] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const digits = (s: string) => s.replace(/\D/g, '');

  useEffect(() => {
    if (sending) return;
    const id = setTimeout(onCancel, IDLE_FORM_MS);
    return () => clearTimeout(id);
  }, [number, confirm, sending, onCancel]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!validWhatsapp(number)) return setError('Enter a valid WhatsApp number, e.g. 98765 43210 or +971 50 123 4567.');
    if (digits(number) !== digits(confirm)) return setError('The two numbers do not match.');
    setError(null);
    setSending(true);
    try {
      await apiGlobal(`${EVENT_API}/display/release`, {
        method: 'POST',
        body: { registrationId, whatsapp: number.trim(), deviceId: device },
      });
      onSent();
    } catch (err) {
      setSending(false);
      if (err instanceof Error && /no longer on the display/i.test(err.message)) onGone();
      else setError(err instanceof Error ? err.message : 'Could not send. Please try again.');
    }
  }

  const field =
    'h-16 w-full rounded-xl border border-slate-300 bg-white px-5 text-2xl tracking-wide text-slate-900 placeholder:text-slate-400 focus:border-drawlead focus:outline-none focus:ring-4 focus:ring-drawlead-mint';

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="wa-title" className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-4">
      <form onSubmit={submit} className="relative w-full max-w-xl rounded-3xl bg-white p-8 shadow-2xl sm:p-10">
        <button
          type="button"
          onClick={onCancel}
          disabled={sending}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-12 w-12 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
        >
          <X className="h-6 w-6" />
        </button>
        <h2 id="wa-title" className="pr-12 text-3xl font-bold text-drawlead-dark">
          Send to My WhatsApp
        </h2>
        <p className="mt-2 text-lg text-slate-500">{customerName}, where should we send your Business OS link?</p>
        <div className="mt-8 space-y-4">
          <input
            autoFocus
            required
            type="tel"
            inputMode="tel"
            autoComplete="off"
            aria-label="WhatsApp number"
            placeholder="WhatsApp number"
            maxLength={20}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            className={field}
          />
          <input
            required
            type="tel"
            inputMode="tel"
            autoComplete="off"
            aria-label="Confirm WhatsApp number"
            placeholder="Confirm WhatsApp number"
            maxLength={20}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onPaste={(e) => e.preventDefault()}
            className={field}
          />
        </div>
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-base text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={sending}
          className="mt-8 inline-flex h-16 w-full items-center justify-center gap-3 rounded-xl bg-[#25D366] text-xl font-bold text-white hover:brightness-95 disabled:opacity-60"
        >
          {sending ? <Loader2 className="h-6 w-6 animate-spin" /> : <MessageCircle className="h-6 w-6" />}
          {sending ? 'Sending…' : 'Send'}
        </button>
      </form>
    </div>
  );
}
