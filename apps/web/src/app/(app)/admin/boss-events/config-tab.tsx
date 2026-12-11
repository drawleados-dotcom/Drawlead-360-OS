'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, MessageCircle, RotateCcw, Wifi } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, LOGIN_MESSAGE_FIELDS, LeadSyncConfig, LoginMessageConfig, fillLoginMessage } from '@/lib/events';
import { Button, Card } from '@/components/ui';

type Notice = { ok: boolean; text: string } | null;

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

/**
 * Config: send every registration to Drawlead OS as a Boss2026 lead
 * (BNI Outreach > Campaigns > Boss2026 > Boss2026 leads). The API key comes
 * from Drawlead OS's "Lead API" box; it is stored encrypted and never shown again.
 */
export function ConfigTab() {
  const [cfg, setCfg] = useState<LeadSyncConfig | null>(null);
  const [url, setUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState<null | 'save' | 'test' | 'clear'>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  function apply(c: LeadSyncConfig) {
    setCfg(c);
    setUrl(c.url);
  }

  useEffect(() => {
    apiGlobal<LeadSyncConfig>(`${EVENT_API}/lead-sync`)
      .then(apply)
      .catch((e) => setLoadError(e instanceof Error ? e.message : 'Could not load the config'));
    const timer = setInterval(() => {
      apiGlobal<LeadSyncConfig>(`${EVENT_API}/lead-sync`).then(setCfg).catch(() => {});
    }, 10_000);
    return () => clearInterval(timer);
  }, []);

  async function run<T>(kind: NonNullable<typeof busy>, fn: () => Promise<T>, done: (r: T) => Notice) {
    setBusy(kind);
    setNotice(null);
    try {
      setNotice(done(await fn()));
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Something went wrong' });
    } finally {
      setBusy(null);
    }
  }

  const save = (clearKey = false) =>
    run(
      clearKey ? 'clear' : 'save',
      () =>
        apiGlobal<LeadSyncConfig>(`${EVENT_API}/lead-sync`, {
          method: 'PUT',
          body: { url: url.trim() || null, apiKey: clearKey ? null : apiKey.trim() || null, clearKey },
        }),
      (c) => {
        apply(c);
        setApiKey('');
        return { ok: true, text: clearKey ? 'API key removed. New registrations are no longer sent.' : 'Saved.' };
      },
    );

  const test = () =>
    run(
      'test',
      () => apiGlobal<{ ok: boolean; message: string }>(`${EVENT_API}/lead-sync/test`, { method: 'POST' }),
      (r) => ({ ok: r.ok, text: r.message }),
    );

  if (loadError) return <Card className="p-8 text-center text-sm text-red-600">{loadError}</Card>;
  if (!cfg) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;

  return (
    <div className="space-y-4">
      <LoginMessageCard />
      <Card className="p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <KeyRound className="h-4 w-4" /> Drawlead OS lead sync
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Every registration is sent to Drawlead OS › BNI Outreach › Campaigns › Boss2026 › Boss2026 leads, with its name,
          phone, business, industry and preview link. Copy the API key from the <b>Lead API</b> box there.
        </p>

        <form
          className="mt-4 max-w-2xl space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div>
            <label htmlFor="lead-sync-url" className="mb-1 block text-xs font-semibold text-slate-700">
              Endpoint (POST)
            </label>
            <input
              id="lead-sync-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder={cfg.defaultUrl}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label htmlFor="lead-sync-key" className="mb-1 block text-xs font-semibold text-slate-700">
              API key (X-API-Key)
            </label>
            <input
              id="lead-sync-key"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={cfg.keySet ? `Saved: ••••${cfg.keyHint ?? ''}. Paste a new key to replace it` : 'boss_…'}
              className={`${inputClass} font-mono`}
            />
            <p className="mt-1 text-xs text-slate-500">
              {cfg.keySet
                ? `A key ending in ${cfg.keyHint} is saved${cfg.updatedAt ? ` (${new Date(cfg.updatedAt).toLocaleString()})` : ''}. It is stored encrypted and not shown again.`
                : 'No key saved yet: registrations are kept here and can be sent once a key is saved.'}
              {' '}If you create a new key in Drawlead OS, paste it here too.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={!!busy || (!apiKey.trim() && url.trim() === cfg.url)}>
              {busy === 'save' ? 'Saving…' : 'Save'}
            </Button>
            <Button type="button" variant="secondary" disabled={!!busy || !cfg.keySet} onClick={() => void test()}>
              <Wifi className="mr-1.5 h-4 w-4" />
              {busy === 'test' ? 'Testing…' : 'Test connection'}
            </Button>
            {cfg.keySet && (
              <Button
                type="button"
                variant="secondary"
                disabled={!!busy}
                onClick={() => {
                  if (confirm('Remove the API key? New registrations will stop going to Drawlead OS.')) void save(true);
                }}
              >
                {busy === 'clear' ? 'Removing…' : 'Remove key'}
              </Button>
            )}
          </div>
        </form>
        {notice && (
          <p className={`mt-3 inline-flex items-start gap-1.5 text-sm ${notice.ok ? 'text-emerald-700' : 'text-red-600'}`}>
            {notice.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
            {notice.text}
          </p>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="text-sm font-bold text-slate-900">Sync status</h3>
        <div className="mt-3 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Registrations', value: cfg.counts.total, tone: 'text-slate-900' },
            { label: 'In Drawlead OS', value: cfg.counts.sent, tone: 'text-emerald-700' },
            { label: 'Not sent yet', value: cfg.counts.unsent - cfg.counts.failed, tone: 'text-slate-700' },
            { label: 'Failed', value: cfg.counts.failed, tone: cfg.counts.failed ? 'text-red-600' : 'text-slate-700' },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-slate-200 p-3">
              <div className={`text-xl font-bold ${s.tone}`}>{s.value}</div>
              <div className="text-xs text-slate-500">{s.label}</div>
            </div>
          ))}
        </div>
        {cfg.lastError && (
          <p className="mt-3 text-xs text-red-600">
            Last failure ({cfg.lastError.code}): {cfg.lastError.error}
          </p>
        )}
        <div className="mt-4">
          <p className="mt-2 text-xs text-slate-500">
            Registrations are sent automatically. Pending and failed registrations are retried every minute once an API key is saved.
            Drawlead OS matches leads by phone, so sending again never duplicates a lead.
          </p>
        </div>
      </Card>
    </div>
  );
}

/** Sample values for the live preview of the login message. */
const SAMPLE = {
  name: 'Shivam',
  business: 'Shivam Info Solution',
  industry: 'Computer & Programming',
  link: 'https://app.drawlead.com/sign-in?id=boss2026-1492',
  userId: 'boss2026-1492',
  password: '9876543210',
};

/**
 * One global format for the login message every registration popup shows and
 * sends on WhatsApp. Placeholders are filled with each customer's details.
 */
function LoginMessageCard() {
  const [cfg, setCfg] = useState<LoginMessageConfig | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  function apply(c: LoginMessageConfig) {
    setCfg(c);
    setText(c.template);
  }

  useEffect(() => {
    apiGlobal<LoginMessageConfig>(`${EVENT_API}/login-message`)
      .then(apply)
      .catch((e) => setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not load the message' }));
  }, []);

  async function save(template: string | null) {
    setBusy(true);
    setNotice(null);
    try {
      const c = await apiGlobal<LoginMessageConfig>(`${EVENT_API}/login-message`, { method: 'PUT', body: { template } });
      apply(c);
      setNotice({ ok: true, text: template === null ? 'Back to the default message.' : 'Saved. Every registration now uses this message.' });
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Could not save' });
    } finally {
      setBusy(false);
    }
  }

  /** Puts a placeholder at the cursor. */
  function insert(token: string) {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(text.slice(0, start) + token + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  if (!cfg) {
    return <Card className="p-5 text-sm text-slate-400">{notice ? <span className="text-red-600">{notice.text}</span> : 'Loading…'}</Card>;
  }

  const dirty = text.trim() !== cfg.template.trim();
  const missingLink = !text.includes('{link}');

  return (
    <Card className="p-5">
      <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <MessageCircle className="h-4 w-4" /> Login message (WhatsApp)
      </h3>
      <p className="mt-1 text-xs text-slate-500">
        The message shown in each registration&apos;s Login tab and sent with its WhatsApp button. Placeholders are filled
        with that customer&apos;s details.
      </p>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <label htmlFor="login-message" className="mb-1 block text-xs font-semibold text-slate-700">
            Format
          </label>
          <textarea
            id="login-message"
            ref={area}
            rows={9}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={`${inputClass} resize-y leading-relaxed`}
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {LOGIN_MESSAGE_FIELDS.map(([token, label]) => (
              <button
                key={token}
                type="button"
                onClick={() => insert(token)}
                title={`Insert ${label}`}
                className="rounded-md border border-brand-100 bg-brand-50 px-2 py-0.5 font-mono text-xs text-brand-700 hover:bg-brand-100"
              >
                {token}
              </button>
            ))}
          </div>
          {missingLink && <p className="mt-2 text-xs text-amber-700">Keep {'{link}'} in the message so the customer can sign in.</p>}
        </div>

        <div>
          <span className="mb-1 block text-xs font-semibold text-slate-700">Preview</span>
          <div className="rounded-lg border border-emerald-100 bg-[#e7fbe9] p-3">
            <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-slate-800">
              {fillLoginMessage(text, SAMPLE)}
            </pre>
          </div>
          <p className="mt-1 text-xs text-slate-400">Sample customer details.</p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button type="button" disabled={busy || !dirty || missingLink || !text.trim()} onClick={() => void save(text)}>
          {busy ? 'Saving…' : 'Save'}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy || (cfg.isDefault && !dirty)}
          onClick={() => void save(null)}
        >
          <RotateCcw className="mr-1.5 h-4 w-4" /> Reset to default
        </Button>
        {dirty && (
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setText(cfg.template)}>
            Discard changes
          </Button>
        )}
        {notice && (
          <span className={`text-xs ${notice.ok ? 'text-emerald-700' : 'text-red-600'}`}>{notice.text}</span>
        )}
      </div>
    </Card>
  );
}
