'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/cn';

interface Note {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

/** In-app notifications (appointment reminders, lab results, stock alerts…). */
export function NotificationBell() {
  const { activeBusinessId } = useSession();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState<Note[]>([]);
  const ref = useRef<HTMLDivElement>(null);

  const poll = useCallback(async () => {
    if (!activeBusinessId) return;
    try {
      setUnread((await api<{ unread: number }>('/notifications/unread')).unread);
    } catch {
      /* ignore */
    }
  }, [activeBusinessId]);

  useEffect(() => {
    void poll();
    const t = setInterval(() => void poll(), 60_000);
    return () => clearInterval(t);
  }, [poll]);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      try {
        setItems(await api<Note[]>('/notifications'));
      } catch {
        setItems([]);
      }
    }
  }
  async function markAll() {
    await api('/notifications/read', { method: 'POST' }).catch(() => {});
    setUnread(0);
    setItems((xs) => xs.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
  }

  if (!activeBusinessId) return null;
  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className="relative flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Notifications">
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <span className="text-sm font-semibold text-slate-800">Notifications</span>
            {unread > 0 && <button onClick={markAll} className="text-xs font-medium text-brand-600">Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <p className="p-6 text-center text-sm text-slate-400">You’re all caught up.</p>}
            {items.map((n) => {
              const body = (
                <div className={cn('border-b border-slate-50 px-4 py-3 hover:bg-slate-50', !n.readAt && 'bg-brand-50/40')}>
                  <div className="text-sm font-medium text-slate-800">{n.title}</div>
                  {n.body && <div className="text-xs text-slate-500">{n.body}</div>}
                  <div className="mt-0.5 text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</div>
                </div>
              );
              return n.link ? <Link key={n.id} href={n.link} onClick={() => setOpen(false)}>{body}</Link> : <div key={n.id}>{body}</div>;
            })}
          </div>
        </div>
      )}
    </div>
  );
}
