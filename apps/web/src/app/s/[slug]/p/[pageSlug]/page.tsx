'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BASE_URL } from '@/lib/api';

interface PageResponse {
  site: { primaryColor: string; business: { name: string } };
  page: {
    name: string;
    html: string | null;
    seoTitle: string | null;
    seoDescription: string | null;
  };
}

export default function PublicCustomPage() {
  const { slug, pageSlug } = useParams<{ slug: string; pageSlug: string }>();
  const [data, setData] = useState<PageResponse | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'notfound'>('loading');

  useEffect(() => {
    fetch(`${BASE_URL}/public/site/${slug}/pages/${pageSlug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: PageResponse) => {
        setData(d);
        setState('ok');
        document.title = d.page.seoTitle || d.page.name;
        if (d.page.seoDescription) {
          let meta = document.querySelector('meta[name="description"]');
          if (!meta) {
            meta = document.createElement('meta');
            meta.setAttribute('name', 'description');
            document.head.appendChild(meta);
          }
          meta.setAttribute('content', d.page.seoDescription);
        }
      })
      .catch(() => setState('notfound'));
  }, [slug, pageSlug]);

  if (state === 'loading') {
    return <div className="flex h-screen items-center justify-center text-slate-400">Loading…</div>;
  }
  if (state === 'notfound' || !data) {
    return (
      <div className="flex h-screen flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-bold text-slate-800">Page not found</h1>
        <Link href={`/s/${slug}`} className="mt-3 text-sm text-brand-600 hover:underline">
          Back to site
        </Link>
      </div>
    );
  }

  // Render the business's HTML as a standalone, isolated front-end page.
  return (
    <iframe
      title={data.page.name}
      srcDoc={data.page.html ?? '<p style="font-family:sans-serif;padding:2rem">This page is empty.</p>'}
      className="h-screen w-screen border-0"
    />
  );
}
