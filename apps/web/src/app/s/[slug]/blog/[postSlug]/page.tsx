'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { BASE_URL } from '@/lib/api';

interface PostResponse {
  site: { headline: string | null; primaryColor: string; business: { name: string } };
  post: { title: string; content: string | null; excerpt: string | null; publishedAt: string | null };
}

export default function PublicPostPage() {
  const { slug, postSlug } = useParams<{ slug: string; postSlug: string }>();
  const [data, setData] = useState<PostResponse | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'notfound'>('loading');

  useEffect(() => {
    fetch(`${BASE_URL}/public/site/${slug}/posts/${postSlug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: PostResponse) => {
        setData(d);
        setState('ok');
      })
      .catch(() => setState('notfound'));
  }, [slug, postSlug]);

  if (state === 'loading') {
    return <div className="flex h-screen items-center justify-center text-slate-400">Loading…</div>;
  }
  if (state === 'notfound' || !data) {
    return (
      <div className="flex h-screen flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-bold text-slate-800">Post not found</h1>
        <Link href={`/s/${slug}`} className="mt-3 text-sm text-brand-600 hover:underline">
          Back to site
        </Link>
      </div>
    );
  }

  const color = data.site.primaryColor || '#4f46e5';

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-100">
        <div className="mx-auto max-w-2xl px-6 py-4">
          <Link href={`/s/${slug}`} className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color }}>
            <ArrowLeft className="h-4 w-4" /> {data.site.business.name}
          </Link>
        </div>
      </header>
      <article className="mx-auto max-w-2xl px-6 py-14">
        <h1 className="text-3xl font-bold text-slate-900">{data.post.title}</h1>
        {data.post.publishedAt && (
          <div className="mt-2 text-sm text-slate-400">
            {new Date(data.post.publishedAt).toLocaleDateString()}
          </div>
        )}
        <div className="mt-8 whitespace-pre-wrap text-lg leading-relaxed text-slate-700">
          {data.post.content || data.post.excerpt}
        </div>
      </article>
    </div>
  );
}
