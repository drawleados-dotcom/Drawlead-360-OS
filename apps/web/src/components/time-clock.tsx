'use client';

import { useCallback, useEffect, useState } from 'react';
import { Coffee, LogIn, LogOut, Play } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

interface TimeEntry {
  id: string;
  clockIn: string;
  clockOut: string | null;
  breakStart: string | null;
  breakSeconds: number;
}

type ClockAction = 'IN' | 'BREAK_START' | 'BREAK_END' | 'OUT';

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

function duration(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60));
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}

/** Worked time so far: shift length minus completed breaks and any running break. */
function workedSeconds(e: TimeEntry, now: number) {
  const end = e.clockOut ? new Date(e.clockOut).getTime() : now;
  const running = e.breakStart && !e.clockOut ? now - new Date(e.breakStart).getTime() : 0;
  return (end - new Date(e.clockIn).getTime() - running) / 1000 - e.breakSeconds;
}

const btn =
  'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:opacity-50';

/** Self-service clock in / break / clock out for the signed-in user (topbar). */
export function TimeClock() {
  const { activeBusinessId } = useSession();
  const [entry, setEntry] = useState<TimeEntry | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!activeBusinessId) return;
    let cancelled = false;
    setLoaded(false);
    api<{ entry: TimeEntry | null }>('/hr/clock/me')
      .then((r) => !cancelled && setEntry(r.entry))
      .catch(() => !cancelled && setEntry(null))
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [activeBusinessId]);

  useEffect(() => {
    if (!entry || entry.clockOut) return;
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [entry]);

  const act = useCallback(async (action: ClockAction) => {
    if (action === 'OUT' && !window.confirm('Clock out for today?')) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ entry: TimeEntry }>('/hr/clock', { method: 'POST', body: { action } });
      setEntry(r.entry);
      setNow(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }, []);

  if (!activeBusinessId || !loaded) return null;

  const onBreak = !!entry?.breakStart && !entry.clockOut;

  return (
    <div className="hidden items-center gap-2 lg:flex" title={error ?? undefined}>
      {!entry ? (
        <button
          onClick={() => void act('IN')}
          disabled={busy}
          className={cn(btn, 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700')}
        >
          <LogIn className="h-4 w-4" /> Clock In
        </button>
      ) : (
        <>
          <span
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium',
              entry.clockOut
                ? 'border-slate-200 bg-slate-50 text-slate-600'
                : onBreak
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700',
            )}
          >
            {onBreak ? <Coffee className="h-4 w-4" /> : <LogIn className="h-4 w-4" />}
            {entry.clockOut
              ? `${time(entry.clockIn)} – ${time(entry.clockOut)} · ${duration(workedSeconds(entry, now))}`
              : onBreak
                ? `On break since ${time(entry.breakStart!)}`
                : `In ${time(entry.clockIn)} · ${duration(workedSeconds(entry, now))}`}
          </span>
          {!entry.clockOut && (
            <>
              <button
                onClick={() => void act(onBreak ? 'BREAK_END' : 'BREAK_START')}
                disabled={busy}
                className={cn(
                  btn,
                  onBreak
                    ? 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600'
                    : 'border-amber-300 bg-white text-amber-700 hover:bg-amber-50',
                )}
              >
                {onBreak ? <Play className="h-4 w-4" /> : <Coffee className="h-4 w-4" />}
                {onBreak ? 'Break In' : 'Break Out'}
              </button>
              <button
                onClick={() => void act('OUT')}
                disabled={busy}
                className={cn(btn, 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')}
              >
                <LogOut className="h-4 w-4" /> Clock Out
              </button>
            </>
          )}
        </>
      )}
      {error && <span className="max-w-[10rem] truncate text-xs text-red-600">{error}</span>}
    </div>
  );
}
