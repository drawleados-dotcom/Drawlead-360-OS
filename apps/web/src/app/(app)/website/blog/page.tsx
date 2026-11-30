'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { BlogPost } from '@/lib/types';
import { formatDate } from '@/lib/sales';
import { Button, Card, Input, Label, Modal, Textarea, Badge } from '@/components/ui';

export default function BlogPage() {
  const { activeBusinessId, hasPermission } = useSession();
  const canManage = hasPermission('website.manage');
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<BlogPost | 'new' | null>(null);

  const load = useCallback(() => {
    if (!activeBusinessId) return;
    setLoading(true);
    api<BlogPost[]>('/website/posts')
      .then(setPosts)
      .catch(() => setPosts([]))
      .finally(() => setLoading(false));
  }, [activeBusinessId]);

  useEffect(() => load(), [load]);

  async function remove(id: string) {
    await api(`/website/posts/${id}`, { method: 'DELETE' }).catch(() => {});
    load();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {canManage && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" /> New post
          </Button>
        )}
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-400">Loading…</div>
        ) : posts.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-400">No posts yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-5 py-3 font-medium">Title</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  {canManage && <th className="px-5 py-3" />}
                </tr>
              </thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id} className="border-b border-slate-50 last:border-0">
                    <td className="px-5 py-3 font-medium text-slate-800">{p.title}</td>
                    <td className="px-5 py-3">
                      <Badge className={p.published ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-500'}>
                        {p.published ? 'Published' : 'Draft'}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-400">{formatDate(p.createdAt)}</td>
                    {canManage && (
                      <td className="px-5 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button onClick={() => setEditing(p)} className="text-slate-400 hover:text-brand-600">
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button onClick={() => remove(p.id)} className="text-slate-400 hover:text-red-600">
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

      {editing && (
        <PostModal
          post={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function PostModal({
  post,
  onClose,
  onSaved,
}: {
  post: BlogPost | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    title: post?.title ?? '',
    excerpt: post?.excerpt ?? '',
    content: post?.content ?? '',
    published: post?.published ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      if (post) {
        await api(`/website/posts/${post.id}`, { method: 'PATCH', body: form });
      } else {
        await api('/website/posts', { method: 'POST', body: form });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={post ? 'Edit post' : 'New post'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving || !form.title}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="title">Title</Label>
          <Input id="title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="excerpt">Excerpt</Label>
          <Input id="excerpt" value={form.excerpt ?? ''} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="content">Content</Label>
          <Textarea id="content" rows={8} value={form.content ?? ''} onChange={(e) => setForm({ ...form, content: e.target.value })} />
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => setForm({ ...form, published: e.target.checked })}
            className="h-4 w-4 rounded border-slate-300"
          />
          Published (visible on your live site)
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  );
}
