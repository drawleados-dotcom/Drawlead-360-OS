'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  Link2,
  Bold,
  Italic,
  Heading,
  ExternalLink,
  Code2,
  Eye,
  MousePointerClick,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Page, Site } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Button, Card, Input, Label, Textarea } from '@/components/ui';

type Mode = 'visual' | 'code' | 'preview';

export default function PageEditor() {
  const { id } = useParams<{ id: string }>();
  const { hasPermission } = useSession();
  const canManage = hasPermission('website.manage');

  const [page, setPage] = useState<Page | null>(null);
  const [site, setSite] = useState<Site | null>(null);
  const [html, setHtml] = useState('');
  const [mode, setMode] = useState<Mode>('visual');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api<Page>(`/website/pages/${id}`),
      api<Site>('/website/site').catch(() => null),
    ])
      .then(([p, s]) => {
        setPage(p);
        setHtml(p.html ?? '');
        setSite(s);
      })
      .catch(() => setPage(null))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => load(), [load]);

  // Load the HTML into the contentEditable surface when entering visual mode.
  useEffect(() => {
    if (mode === 'visual' && editorRef.current) {
      editorRef.current.innerHTML = html;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, loading]);

  function exec(command: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    if (editorRef.current) setHtml(editorRef.current.innerHTML);
  }

  function addLink() {
    const url = window.prompt('Link URL (https://…)');
    if (url) exec('createLink', url);
  }

  function set<K extends keyof Page>(key: K, value: Page[K]) {
    setPage((p) => (p ? { ...p, [key]: value } : p));
  }

  async function save() {
    if (!page) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api<Page>(`/website/pages/${id}`, {
        method: 'PATCH',
        body: {
          name: page.name,
          slug: page.slug,
          seoTitle: page.seoTitle || undefined,
          seoDescription: page.seoDescription || undefined,
          html,
          published: page.published,
        },
      });
      setPage(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Card className="p-8 text-center text-sm text-slate-400">Loading…</Card>;
  if (!page) return <Card className="p-8 text-center text-sm text-slate-500">Page not found.</Card>;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const liveUrl = site ? `${origin}/s/${site.slug}/p/${page.slug}` : '';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/website/pages" className="text-slate-400 hover:text-slate-700">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <Input
          value={page.name}
          disabled={!canManage}
          onChange={(e) => set('name', e.target.value)}
          className="h-9 w-56 font-semibold"
        />
        <div className="flex items-center gap-1 text-sm text-slate-500">
          <span>/{site?.slug}/p/</span>
          <Input
            value={page.slug}
            disabled={!canManage}
            onChange={(e) => set('slug', e.target.value.toLowerCase())}
            className="h-9 w-40"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={page.published}
            disabled={!canManage}
            onChange={(e) => set('published', e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Published
        </label>
        <div className="ml-auto flex items-center gap-2">
          {page.published && liveUrl && (
            <a href={liveUrl} target="_blank" rel="noreferrer">
              <Button variant="secondary">
                <ExternalLink className="h-4 w-4" /> View live
              </Button>
            </a>
          )}
          {canManage && (
            <Button onClick={save} disabled={saving}>
              {saving ? 'Saving…' : saved ? 'Saved ✓' : 'Save'}
            </Button>
          )}
        </div>
      </div>

      {/* Mode switch */}
      <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 text-sm w-fit">
        {([
          ['visual', 'Editor', MousePointerClick],
          ['code', 'HTML', Code2],
          ['preview', 'Preview', Eye],
        ] as const).map(([m, label, Icon]) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium',
              mode === m ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        {/* Visual editor */}
        {mode === 'visual' && (
          <>
            <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2">
              <ToolbarBtn onClick={() => exec('formatBlock', 'H2')} title="Heading"><Heading className="h-4 w-4" /></ToolbarBtn>
              <ToolbarBtn onClick={() => exec('bold')} title="Bold"><Bold className="h-4 w-4" /></ToolbarBtn>
              <ToolbarBtn onClick={() => exec('italic')} title="Italic"><Italic className="h-4 w-4" /></ToolbarBtn>
              <ToolbarBtn onClick={addLink} title="Insert link"><Link2 className="h-4 w-4" /></ToolbarBtn>
              <span className="ml-2 text-xs text-slate-400">
                Click text to edit · select text then use the toolbar to format or add a link
              </span>
            </div>
            <div
              ref={editorRef}
              contentEditable={canManage}
              suppressContentEditableWarning
              onInput={() => editorRef.current && setHtml(editorRef.current.innerHTML)}
              className="prose min-h-[400px] max-w-none p-6 focus:outline-none"
            />
          </>
        )}

        {/* Code editor */}
        {mode === 'code' && (
          <Textarea
            value={html}
            disabled={!canManage}
            onChange={(e) => setHtml(e.target.value)}
            className="min-h-[460px] rounded-none border-0 font-mono text-xs focus:ring-0"
            placeholder="<section>…your HTML…</section>"
          />
        )}

        {/* Preview */}
        {mode === 'preview' && (
          <iframe title="preview" srcDoc={html} className="min-h-[460px] w-full border-0" />
        )}
      </Card>

      {/* SEO */}
      <Card>
        <div className="border-b border-slate-100 px-5 py-3 text-sm font-semibold text-slate-700">
          SEO
        </div>
        <div className="space-y-3 p-5">
          <div>
            <Label htmlFor="seoTitle">SEO title</Label>
            <Input id="seoTitle" value={page.seoTitle ?? ''} disabled={!canManage} onChange={(e) => set('seoTitle', e.target.value)} />
          </div>
          <div>
            <Label htmlFor="seoDesc">SEO description</Label>
            <Textarea id="seoDesc" rows={2} value={page.seoDescription ?? ''} disabled={!canManage} onChange={(e) => set('seoDescription', e.target.value)} />
          </div>
        </div>
      </Card>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

function ToolbarBtn({
  onClick,
  title,
  children,
}: {
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
    >
      {children}
    </button>
  );
}
