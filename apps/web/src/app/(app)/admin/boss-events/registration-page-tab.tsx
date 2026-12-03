'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { EVENT_API, REGISTRATION_SLUG, RegistrationPage } from '@/lib/events';
import { Button, Card } from '@/components/ui';
import { CopyUrl } from './copy-url';

/** The tablet registration page's URL: view, copy, open and change it. */
export function RegistrationPageTab({ page, onSaved }: { page: RegistrationPage | null; onSaved: (p: RegistrationPage) => void }) {
  const [slug, setSlug] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => setSlug(page?.slug ?? ''), [page?.slug]);

  if (!page) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;

  const prefix = page.defaultUrl.slice(0, page.defaultUrl.length - page.defaultPath.length) + '/event/';
  const typed = slug.trim().toLowerCase();
  const unchanged = typed === (page.slug ?? '');

  async function save(next: string | null) {
    if (next && next !== page!.eventKey && !REGISTRATION_SLUG.test(next)) {
      setError('Use 3 to 60 lowercase letters, numbers and hyphens, starting and ending with a letter or number.');
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await apiGlobal<RegistrationPage>(`${EVENT_API}/registration-page`, {
        method: 'PUT',
        body: { slug: next },
      });
      onSaved(res);
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the URL');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="text-sm font-bold text-slate-900">Registration page URL</h3>
        <p className="mt-1 text-xs text-slate-500">Open this on the event tablet. Visitors register here and their Business OS goes to the big screen.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <CopyUrl url={page.url} />
          <a
            href={page.path}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
          >
            Open <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="text-sm font-bold text-slate-900">Edit URL</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(typed || null);
          }}
          className="mt-3 space-y-3"
        >
          <div className="flex max-w-2xl flex-wrap items-stretch gap-2">
            <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand-600 focus-within:ring-2 focus-within:ring-brand-100">
              <span className="shrink-0 border-r border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500">{prefix}</span>
              <input
                aria-label="Registration page URL ending"
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'));
                  setSaved(false);
                }}
                placeholder={page.eventKey}
                maxLength={60}
                className="min-w-0 flex-1 px-3 py-2 text-sm text-slate-900 outline-none"
              />
            </div>
            <Button type="submit" disabled={saving || unchanged}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            {page.slug && (
              <Button type="button" variant="secondary" disabled={saving} onClick={() => void save(null)}>
                Use default
              </Button>
            )}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {saved && !error && (
            <p className="inline-flex items-center gap-1.5 text-sm text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> Saved. The registration page is now at {page.url}
            </p>
          )}
          <p className="text-xs text-slate-500">
            Lowercase letters, numbers and hyphens (3 to 60). The default{' '}
            <span className="font-mono">{page.defaultUrl}</span> always keeps working, so a tablet already open on it is not
            affected.
          </p>
        </form>
      </Card>
    </div>
  );
}
