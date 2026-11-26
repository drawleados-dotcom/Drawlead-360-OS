'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Site } from '@/lib/types';
import { Button, Card, CardBody, Input, Label, Textarea } from '@/components/ui';

export default function BuilderPage() {
  const { activeBusinessId, hasPermission } = useSession();
  const canManage = hasPermission('website.manage');
  const [form, setForm] = useState<Partial<Site>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<Site>('/website/site')
      .then(setForm)
      .catch(() => setForm({}))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  function set<K extends keyof Site>(key: K, value: Site[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const updated = await api<Site>('/website/site', {
        method: 'PATCH',
        body: {
          headline: form.headline ?? '',
          tagline: form.tagline ?? '',
          about: form.about ?? '',
          primaryColor: form.primaryColor,
          contactEmail: form.contactEmail || undefined,
          contactPhone: form.contactPhone || undefined,
        },
      });
      setForm(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Editor */}
      <Card>
        <CardBody className="space-y-4">
          <div>
            <Label htmlFor="headline">Headline</Label>
            <Input id="headline" value={form.headline ?? ''} disabled={!canManage} onChange={(e) => set('headline', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="tagline">Tagline</Label>
            <Input id="tagline" value={form.tagline ?? ''} disabled={!canManage} onChange={(e) => set('tagline', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="about">About</Label>
            <Textarea id="about" rows={5} value={form.about ?? ''} disabled={!canManage} onChange={(e) => set('about', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="color">Brand colour</Label>
              <input
                id="color"
                type="color"
                value={form.primaryColor ?? '#4f46e5'}
                disabled={!canManage}
                onChange={(e) => set('primaryColor', e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <Label htmlFor="email">Contact email</Label>
              <Input id="email" type="email" value={form.contactEmail ?? ''} disabled={!canManage} onChange={(e) => set('contactEmail', e.target.value)} />
            </div>
          </div>
          <div>
            <Label htmlFor="phone">Contact phone</Label>
            <Input id="phone" value={form.contactPhone ?? ''} disabled={!canManage} onChange={(e) => set('contactPhone', e.target.value)} />
          </div>
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {canManage && (
            <Button onClick={save} disabled={saving}>
              {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save changes'}
            </Button>
          )}
        </CardBody>
      </Card>

      {/* Live preview */}
      <Card className="overflow-hidden">
        <div className="p-8 text-center" style={{ background: `linear-gradient(135deg, ${form.primaryColor ?? '#4f46e5'}, #0f172a)` }}>
          <h2 className="text-2xl font-bold text-white">{form.headline || 'Your headline'}</h2>
          <p className="mt-2 text-sm text-white/80">{form.tagline || 'Your tagline goes here'}</p>
        </div>
        <CardBody>
          <p className="whitespace-pre-wrap text-sm text-slate-600">
            {form.about || 'Tell visitors about your business…'}
          </p>
          <div className="mt-4 flex gap-4 text-xs text-slate-400">
            {form.contactEmail && <span>{form.contactEmail}</span>}
            {form.contactPhone && <span>{form.contactPhone}</span>}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
