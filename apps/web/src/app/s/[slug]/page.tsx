'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BASE_URL } from '@/lib/api';
import { PublicSite } from '@/lib/types';
import { formatMoney } from '@/lib/sales';

export default function PublicSitePage() {
  const { slug } = useParams<{ slug: string }>();
  const [site, setSite] = useState<PublicSite | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'notfound'>('loading');

  useEffect(() => {
    fetch(`${BASE_URL}/public/site/${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((s: PublicSite) => {
        setSite(s);
        setState('ok');
      })
      .catch(() => setState('notfound'));
  }, [slug]);

  if (state === 'loading') {
    return <div className="flex h-screen items-center justify-center text-slate-400">Loading…</div>;
  }
  if (state === 'notfound' || !site) {
    return (
      <div className="flex h-screen flex-col items-center justify-center text-center">
        <h1 className="text-2xl font-bold text-slate-800">Site not found</h1>
        <p className="mt-2 text-slate-500">This site doesn’t exist or isn’t published yet.</p>
      </div>
    );
  }

  const color = site.primaryColor || '#4f46e5';

  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <header className="sticky top-0 z-10 border-b border-slate-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="text-lg font-bold" style={{ color }}>
            {site.business.name}
          </span>
          <nav className="flex flex-wrap gap-5 text-sm text-slate-600">
            <a href="#about" className="hover:text-slate-900">About</a>
            {site.pages.map((pg) => (
              <Link key={pg.id} href={`/s/${site.slug}/p/${pg.slug}`} className="hover:text-slate-900">
                {pg.name}
              </Link>
            ))}
            {site.products.length > 0 && <a href="#store" className="hover:text-slate-900">Store</a>}
            {site.posts.length > 0 && <a href="#blog" className="hover:text-slate-900">Blog</a>}
            <a href="#contact" className="hover:text-slate-900">Contact</a>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section
        className="px-6 py-24 text-center text-white"
        style={{ background: `linear-gradient(135deg, ${color}, #0f172a)` }}
      >
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-bold sm:text-5xl">{site.headline || site.business.name}</h1>
          {site.tagline && <p className="mt-4 text-lg text-white/85">{site.tagline}</p>}
          {site.shopifyDomain && (
            <a
              href={`https://${site.shopifyDomain}`}
              target="_blank"
              rel="noreferrer"
              className="mt-8 inline-block rounded-lg bg-white px-6 py-3 text-sm font-semibold text-slate-900 hover:bg-slate-100"
            >
              Shop now
            </a>
          )}
        </div>
      </section>

      {/* About */}
      {site.about && (
        <section id="about" className="mx-auto max-w-3xl px-6 py-16">
          <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color }}>About us</h2>
          <p className="mt-3 whitespace-pre-wrap text-lg leading-relaxed text-slate-700">{site.about}</p>
        </section>
      )}

      {/* Store */}
      {site.products.length > 0 && (
        <section id="store" className="border-t border-slate-100 bg-slate-50 px-6 py-16">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color }}>Store</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {site.products.map((p) => (
                <div key={p.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {p.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.imageUrl} alt={p.name} className="h-40 w-full object-cover" />
                  )}
                  <div className="p-4">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    {p.description && <p className="mt-1 text-sm text-slate-500">{p.description}</p>}
                    <div className="mt-3 flex items-center justify-between">
                      <span className="font-bold" style={{ color }}>{formatMoney(p.price)}</span>
                      <button className="rounded-lg px-3 py-1.5 text-sm font-medium text-white" style={{ backgroundColor: color }}>
                        Enquire
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Blog */}
      {site.posts.length > 0 && (
        <section id="blog" className="mx-auto max-w-5xl px-6 py-16">
          <h2 className="text-sm font-semibold uppercase tracking-wide" style={{ color }}>Blog</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {site.posts.map((post) => (
              <Link
                key={post.id}
                href={`/s/${site.slug}/blog/${post.slug}`}
                className="rounded-xl border border-slate-200 p-5 transition-shadow hover:shadow-md"
              >
                <div className="text-lg font-semibold text-slate-900">{post.title}</div>
                {post.excerpt && <p className="mt-1 text-sm text-slate-500">{post.excerpt}</p>}
                {post.publishedAt && (
                  <div className="mt-3 text-xs text-slate-400">
                    {new Date(post.publishedAt).toLocaleDateString()}
                  </div>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Contact / footer */}
      <footer id="contact" className="border-t border-slate-100 bg-slate-900 px-6 py-12 text-center text-slate-300">
        <div className="text-lg font-semibold text-white">{site.business.name}</div>
        <div className="mt-2 space-x-4 text-sm">
          {site.contactEmail && <a href={`mailto:${site.contactEmail}`} className="hover:text-white">{site.contactEmail}</a>}
          {site.contactPhone && <span>{site.contactPhone}</span>}
          {site.connectedDomain && (
            <a href={`https://${site.connectedDomain}`} target="_blank" rel="noreferrer" className="hover:text-white">
              {site.connectedDomain}
            </a>
          )}
        </div>
        <div className="mt-6 text-xs text-slate-500">Powered by Drawlead OS</div>
      </footer>
    </div>
  );
}
