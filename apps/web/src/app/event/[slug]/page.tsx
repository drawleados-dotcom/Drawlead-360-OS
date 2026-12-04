'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { apiGlobal } from '@/lib/api';
import { UNIQUE_ID, type BOSS_EVENT } from '@/lib/events';
import { PreviewOpener } from '@/components/event/preview-opener';
import { MainPage } from '../../main-page';

/**
 * /event/{x} is either a customer's preview link (/event/boss2026-4821?k=…) or a
 * custom registration page URL set in Super Admin → BOSS Events → Registration
 * Page: the same tablet screen as the event's default /event/{key}.
 */
export default function EventSlugPage() {
  const { slug } = useParams<{ slug: string }>();
  const ref = decodeURIComponent(slug).trim().toLowerCase();
  return UNIQUE_ID.test(ref) ? <PreviewOpener code={ref} /> : <CustomRegistrationPage slug={slug} />;
}

function CustomRegistrationPage({ slug }: { slug: string }) {
  const [eventKey, setEventKey] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    apiGlobal<{ eventKey: string }>(`/event-pages/${encodeURIComponent(slug)}`, { auth: false })
      .then((r) => setEventKey(r.eventKey))
      .catch(() => setMissing(true));
  }, [slug]);

  if (eventKey) return <MainPage event={eventKey as typeof BOSS_EVENT.key} />;
  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-6 text-center">
      {missing ? (
        <div>
          <h1 className="text-xl font-semibold text-slate-900">This registration page does not exist</h1>
          <p className="mt-2 text-sm text-slate-500">Check the address, or ask the Drawlead team for the current link.</p>
        </div>
      ) : (
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      )}
    </main>
  );
}
