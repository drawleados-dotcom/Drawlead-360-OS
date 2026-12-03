'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, Send, Wifi } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, LeadSyncConfig } from '@/lib/events';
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
  const [busy, setBusy] = useState<null | 'save' | 'test' | 'push' | 'clear'>(null);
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

  const push = () =>
    run(
      'push',
      () =>
        apiGlobal<{ sent: number; failed: number; error: string | null; config: LeadSyncConfig }>(`${EVENT_API}/lead-sync/push`, {
          method: 'POST',
        }),
      (r) => {
        apply(r.config);
        if (!r.sent && !r.failed) return { ok: true, text: 'Nothing to send: every registration is already in Drawlead OS.' };
        return r.failed
          ? { ok: false, text: `Sent ${r.sent}, failed ${r.failed}. ${r.error ?? ''}` }
          : { ok: true, text: `Sent ${r.sent} registration${r.sent === 1 ? '' : 's'} to Boss2026 leads.` };
      },
    );

  if (loadError) return <Card className="p-8 text-center text-sm text-red-600">{loadError}</Card>;
  if (!cfg) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;

  return (
    <div className="space-y-4">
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
          <Button type="button" disabled={!!busy || !cfg.keySet || cfg.counts.unsent === 0} onClick={() => void push()}>
            <Send className="mr-1.5 h-4 w-4" />
            {busy === 'push' ? 'Sending…' : `Send unsent registrations (${cfg.counts.unsent})`}
          </Button>
          <p className="mt-2 text-xs text-slate-500">
            New registrations are sent automatically. Use this for ones made before the key was saved, or after a failure.
            Drawlead OS matches leads by phone, so sending again never duplicates a lead.
          </p>
        </div>
      </Card>
    </div>
  );
}
