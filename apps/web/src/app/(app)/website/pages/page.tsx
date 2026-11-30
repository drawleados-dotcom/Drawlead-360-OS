'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Trash2, Pencil, ExternalLink, Upload } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { PageListItem, Site } from '@/lib/types';
import { formatDate } from '@/lib/sales';
import { Button, Card, Input, Label, Modal, Textarea, Badge } from '@/components/ui';

export default function PagesPage() {
  const { activeBusinessId, hasPermission } = useSession();
  const canManage = hasPermission('website.manage');
  const [pages, setPages] = useState<PageListItem[]>([]);
  const [site, setSite] = useState<Site | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    Promise.all([
      api<PageListItem[]>('/website/pages').catch(() => []),
      api<Site>('/website/site').catch(() => null),
    ])
      .then(([p, s]) => {
        setPages(p);
        setSite(s);
      })
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  useEffect(() => load(), [load]);

  async function remove(id: string) {
    await api(`/website/pages/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {canManage && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" /> New page
          </Button>
        )}
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : pages.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">
            No pages yet. Create a page and upload an HTML file, or start from scratch.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Page</th>
                  <th className="px-5 py-3 font-medium">Link</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                  {canManage && <th className="px-5 py-3" />}
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">{p.name}</td>
                    <td className="px-5 py-3 text-slate-500">/{p.slug}</td>
                    <td className="px-5 py-3">
                      <Badge className={p.published ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}>
                        {p.published ? 'Published' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-400">{formatDate(p.updatedAt)}</td>
                    {canManage && (
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {p.published && site && (
                            <a
                              href={`${origin}/s/${site.slug}/p/${p.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-slate-400 hover:text-brand-600"
                              title="View live"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          <Link href={`/website/pages/${p.id}`} className="text-slate-400 hover:text-brand-600" title="Edit">
                            <Pencil className="h-4 w-4" />
                          </Link>
                          <button onClick={() => remove(p.id)} className="text-slate-400 hover:text-red-600" title="Delete">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && <CreatePageModal onClose={() => setCreating(false)} />}
    </div>
  );
}

function CreatePageModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ name: '', slug: '', seoTitle: '', seoDescription: '' });
  const [html, setHtml] = useState('');
  const [fileName, setFileName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setHtml(String(reader.result ?? ''));
    reader.readAsText(file);
  }

  async function create() {
    setSaving(true);
    setError(null);
    try {
      const page = await api<{ id: string }>('/website/pages', {
        method: 'POST',
        body: {
          name: form.name,
          slug: form.slug || undefined,
          seoTitle: form.seoTitle || undefined,
          seoDescription: form.seoDescription || undefined,
          html: html || undefined,
        },
      });
      router.push(`/website/pages/${page.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create page');
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="New page"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={create} disabled={saving || !form.name}>
            {saving ? 'Creating…' : 'Create & edit'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="name">Page name</Label>
          <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Services" />
        </div>
        <div>
          <Label htmlFor="slug">Link (optional)</Label>
          <Input id="slug" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })} placeholder="services" />
        </div>
        <div>
          <Label htmlFor="seoTitle">SEO title</Label>
          <Input id="seoTitle" value={form.seoTitle} onChange={(e) => setForm({ ...form, seoTitle: e.target.value })} placeholder="Our Services | Apex Builders" />
        </div>
        <div>
          <Label htmlFor="seoDesc">SEO description</Label>
          <Textarea id="seoDesc" rows={2} value={form.seoDescription} onChange={(e) => setForm({ ...form, seoDescription: e.target.value })} placeholder="A short description for search engines…" />
        </div>
        <div>
          <Label>HTML file (optional)</Label>
          <input ref={fileRef} type="file" accept=".html,.htm,text/html" onChange={onFile} className="hidden" />
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" /> Upload HTML
            </Button>
            <span className="text-sm text-slate-500">
              {fileName ? `${fileName} (${html.length} chars)` : 'or start blank and use the editor'}
            </span>
          </div>
        </div>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}
