'use client';

import { useEffect, useState } from 'react';
import { Check, Copy, MessageCircle } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, EventRegistration, LoginMessageConfig, fillLoginMessage, whatsappDigits } from '@/lib/events';
import { cn } from '@/lib/cn';

/** The event's login message template; re-read when the tab regains focus (it is edited in Config). */
export function useLoginTemplate() {
  const [template, setTemplate] = useState<string | null>(null);
  useEffect(() => {
    const load = () =>
      apiGlobal<LoginMessageConfig>(`${EVENT_API}/login-message`)
        .then((c) => setTemplate(c.template))
        .catch(() => undefined);
    void load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, []);
  return template;
}

/** The filled-in message: User ID = Unique ID, password = registered phone. */
export function loginMessageFor(r: EventRegistration, template: string) {
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  return fillLoginMessage(template, {
    name: r.customerName,
    business: r.businessName,
    industry: r.industryLabel,
    link: `${origin}/sign-in?id=${encodeURIComponent(r.uniqueId)}`,
    userId: r.uniqueId,
    password: r.phone,
  });
}

/** wa.me link with the message, to the confirmed WhatsApp number or else the registered phone. */
function whatsappHref(r: EventRegistration, message: string) {
  const to = whatsappDigits(r.waNumber) ?? whatsappDigits(r.phone);
  return { href: `https://wa.me/${to ?? ''}?text=${encodeURIComponent(message)}`, to };
}

/**
 * WhatsApp, Copy message and a "Sent" tick for one registration.
 * `compact` is the icon-only version for table rows; otherwise full buttons (popup footer).
 */
export function LoginMessageActions({
  reg,
  template,
  compact = false,
  onSentChange,
}: {
  reg: EventRegistration;
  template: string | null;
  compact?: boolean;
  onSentChange?: (sentAt: string | null) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [sentAt, setSentAt] = useState<string | null>(reg.loginMessageSentAt);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => setSentAt(reg.loginMessageSentAt), [reg.loginMessageSentAt]);

  if (!reg.userId || !template) {
    return compact ? <span className="text-slate-300">—</span> : null;
  }
  const message = loginMessageFor(reg, template);
  const wa = whatsappHref(reg, message);

  async function toggleSent(sent: boolean) {
    const before = sentAt;
    setSentAt(sent ? new Date().toISOString() : null);
    setSaving(true);
    setFailed(false);
    try {
      const res = await apiGlobal<{ loginMessageSentAt: string | null }>(
        `${EVENT_API}/registrations/${encodeURIComponent(reg.code)}/login-message-sent`,
        { method: 'PUT', body: { sent } },
      );
      setSentAt(res.loginMessageSentAt);
      onSentChange?.(res.loginMessageSentAt);
    } catch {
      setSentAt(before);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  function copy() {
    void navigator.clipboard?.writeText(message).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  const sentTitle = sentAt
    ? `Marked sent ${new Date(sentAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
    : 'Tick once the login message is sent';
  const waTitle = wa.to ? `Send the login message to +${wa.to} on WhatsApp` : 'Number not recognised: pick the chat in WhatsApp';

  if (compact) {
    return (
      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
        <a
          href={wa.href}
          target="_blank"
          rel="noopener noreferrer"
          title={waTitle}
          aria-label={`WhatsApp ${reg.customerName}`}
          className="rounded-md p-1.5 text-[#1ebe5a] hover:bg-emerald-50"
        >
          <MessageCircle className="h-4 w-4" />
        </a>
        <button
          type="button"
          onClick={copy}
          title={copied ? 'Copied' : 'Copy login message'}
          aria-label={`Copy login message for ${reg.customerName}`}
          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
        </button>
        <label title={failed ? 'Could not save, try again' : sentTitle} className="flex cursor-pointer items-center p-1.5">
          <input
            type="checkbox"
            checked={!!sentAt}
            disabled={saving}
            onChange={(e) => void toggleSent(e.target.checked)}
            aria-label={`Login message sent to ${reg.customerName}`}
            className={cn('h-4 w-4 cursor-pointer accent-emerald-600', failed && 'outline outline-2 outline-red-400')}
          />
        </label>
      </div>
    );
  }

  return (
    <>
      <a
        href={wa.href}
        target="_blank"
        rel="noopener noreferrer"
        title={waTitle}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#25D366] px-4 text-sm font-medium text-white hover:bg-[#1ebe5a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366]"
      >
        <MessageCircle className="h-4 w-4" /> WhatsApp
      </a>
      <button
        type="button"
        onClick={copy}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
        {copied ? 'Copied' : 'Copy message'}
      </button>
      <label
        title={sentTitle}
        className={cn(
          'inline-flex h-10 cursor-pointer select-none items-center gap-2 rounded-lg border px-3 text-sm font-medium',
          sentAt ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-white text-slate-600',
          failed && 'border-red-300',
        )}
      >
        <input
          type="checkbox"
          checked={!!sentAt}
          disabled={saving}
          onChange={(e) => void toggleSent(e.target.checked)}
          className="h-4 w-4 cursor-pointer accent-emerald-600"
        />
        {failed ? 'Retry' : 'Sent'}
      </label>
    </>
  );
}
