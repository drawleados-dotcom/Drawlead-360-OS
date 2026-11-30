'use client';

import { useEffect, useState } from 'react';
import { Globe, ExternalLink, Copy, Check, ShoppingBag } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Site } from '@/lib/types';
import { Button, Card, CardBody, CardHeader, Input, Label } from '@/components/ui';

export default function WebsiteOverviewPage() {
  const { activeBusinessId, hasPermission } = useSession();
  const canManage = hasPermission('website.manage');
  const [site, setSite] = useState<Site | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [domain, setDomain] = useState('');
  const [shopify, setShopify] = useState('');
  const [slug, setSlug] = useState('');

  useEffect(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<Site>('/website/site')
      .then((s) => {
        setSite(s);
        setDomain(s.connectedDomain ?? '');
        setShopify(s.shopifyDomain ?? '');
        setSlug(s.slug);
      })
      .catch(() => setSite(null))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  async function save(patch: Partial<Site>) {
    setSaving(true);
    setError(null);
    try {
      const updated = await api<Site>('/website/site', { method: 'PATCH', body: patch });
      setSite(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  if (!site) return <Card className="p-8 text-center text-sm text-slate-500">Couldn’t load your site.</Card>;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const liveUrl = `${origin}/s/${site.slug}`;

  return (
    <div className="space-y-6">
      {/* Live link + publish */}
      <Card>
        <CardHeader className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5 text-brand-600" />
            <span className="font-semibold text-slate-900">Your live site</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                site.published ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {site.published ? 'Published' : 'Draft'}
            </span>
          </div>
          {canManage && (
            <Button
              variant={site.published ? 'secondary' : 'primary'}
              onClick={() => save({ published: !site.published })}
              disabled={saving}
            >
              {site.published ? 'Unpublish' : 'Publish'}
            </Button>
          )}
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center gap-2">
            <code className="flex-1 truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {liveUrl}
            </code>
            <Button
              variant="secondary"
              onClick={() => {
                navigator.clipboard?.writeText(liveUrl);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied' : 'Copy'}
            </Button>
            <a href={liveUrl} target="_blank" rel="noreferrer">
              <Button>
                <ExternalLink className="h-4 w-4" /> Open
              </Button>
            </a>
          </div>
          {!site.published && (
            <p className="text-xs text-amber-600">
              Your site is a draft — publish it to make the live link work for visitors.
            </p>
          )}

          {canManage && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-64">
                <Label htmlFor="slug">Public link name</Label>
                <div className="flex min-w-0 items-center gap-1 text-sm text-slate-500">
                  <span className="min-w-0 truncate">{origin}/s/</span>
                  <Input
                    id="slug"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    className="h-9 min-w-[7rem] flex-1"
                  />
                </div>
              </div>
              <Button variant="secondary" disabled={saving || slug === site.slug} onClick={() => save({ slug })}>
                Update link
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Connect existing domain */}
      <Card>
        <CardHeader>
          <span className="font-semibold text-slate-900">Connect your domain</span>
        </CardHeader>
        <CardBody className="flex items-end gap-2">
          <div className="flex-1">
            <Label htmlFor="domain">Your website / domain</Label>
            <Input
              id="domain"
              placeholder="www.yourbusiness.com"
              value={domain}
              disabled={!canManage}
              onChange={(e) => setDomain(e.target.value)}
            />
          </div>
          {canManage && (
            <Button variant="secondary" disabled={saving} onClick={() => save({ connectedDomain: domain || null })}>
              Save
            </Button>
          )}
        </CardBody>
      </Card>

      {/* Shopify */}
      <Card>
        <CardHeader className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-brand-600" />
          <span className="font-semibold text-slate-900">Shopify store</span>
        </CardHeader>
        <CardBody className="space-y-2">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label htmlFor="shopify">Shopify store URL</Label>
              <Input
                id="shopify"
                placeholder="your-store.myshopify.com"
                value={shopify}
                disabled={!canManage}
                onChange={(e) => setShopify(e.target.value)}
              />
            </div>
            {canManage && (
              <Button variant="secondary" disabled={saving} onClick={() => save({ shopifyDomain: shopify || null })}>
                Connect
              </Button>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Link your Shopify store to show a “Shop now” button on your live site.
          </p>
        </CardBody>
      </Card>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
