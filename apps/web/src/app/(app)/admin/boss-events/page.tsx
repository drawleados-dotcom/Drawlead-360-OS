'use client';

import Link from 'next/link';
import { CalendarDays } from 'lucide-react';
import { Card } from '@/components/ui';

/** BOSS Events (platform Super Admin). Placeholder until the feature is specified. */
export default function BossEventPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-extrabold">
        <Link href="/admin/boss-events" className="text-blue-600 underline underline-offset-4 hover:text-blue-700">BOSS Events</Link>
      </h1>
      <Card className="p-10 text-center">
        <CalendarDays className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-4 text-base font-semibold text-slate-900">No BOSS events yet</h2>
        <p className="mt-1 text-sm text-slate-500">BOSS events will be managed here.</p>
      </Card>
    </div>
  );
}
