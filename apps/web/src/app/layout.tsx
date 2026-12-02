import type { Metadata } from 'next';
import './globals.css';

// Render every page per request instead of prerendering it at build time.
// Prerendered HTML is sent with `s-maxage=31536000`, so browsers and proxies
// kept serving the previous release's HTML (and its old JS chunks) after a
// deploy. Dynamic pages are sent with `no-store`, so a deploy shows up on the
// next load. Hashed /_next/static assets are still cached long-term.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Drawlead OS',
  description: 'One OS. Every Business. The complete Business Operating System.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
