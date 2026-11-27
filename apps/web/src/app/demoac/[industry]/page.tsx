'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { industryByKey } from '@/lib/industries';
import { apiGlobal, activeBusiness, tokens } from '@/lib/api';
import { SessionResponse } from '@/lib/types';
import { Button } from '@/components/ui';

/** Signs into the shared demo workspace for one industry, then opens its dashboard. */
export default function DemoIndustryPage() {
  const router = useRouter();
  const { industry: rawKey } = useParams<{ industry: string }>();
  const key = decodeURIComponent(rawKey);
  const industry = industryByKey(key);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function open() {
    setError(null);
    try {
      const res = await apiGlobal<SessionResponse>('/auth/demo', {
        method: 'POST',
        body: { industryKey: key },
        auth: false,
      });
      tokens.set(res.accessToken, res.refreshToken);
      if (res.defaultBusinessId) activeBusiness.set(res.defaultBusinessId);
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open the demo');
    }
  }

  useEffect(() => {
    if (!industry || started.current) return;
    started.current = true;
    void open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [industry]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-lg font-bold text-white">
          D
        </div>
        {industry ? (
          <>
            <p className="mt-6 text-xs font-medium uppercase tracking-wide text-brand-600">
              {industry.category}
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{industry.subIndustry}</h1>
            {error ? (
              <>
                <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
                <Button className="mt-4 w-full" onClick={() => void open()}>
                  Try again
                </Button>
              </>
            ) : (
              <p className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Opening demo dashboard…
              </p>
            )}
          </>
        ) : (
          <p className="mt-6 text-sm text-slate-500">We couldn’t find that industry.</p>
        )}
        <Link
          href="/demoac"
          className="mt-6 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600"
        >
          <ArrowLeft className="h-4 w-4" /> All industries
        </Link>
      </div>
    </div>
  );
}
