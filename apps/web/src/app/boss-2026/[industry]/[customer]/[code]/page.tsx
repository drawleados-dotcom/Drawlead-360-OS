'use client';

import { useParams } from 'next/navigation';
import { PreviewOpener } from '@/components/event/preview-opener';

/** Older preview links, already sent on WhatsApp: /boss-2026/{industry}/{customer}/{registration-id}?k=… */
export default function BossPreviewPage() {
  const { code } = useParams<{ industry: string; customer: string; code: string }>();
  return <PreviewOpener code={decodeURIComponent(code)} />;
}
