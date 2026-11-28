'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Truck } from 'lucide-react';

/** Enter a tracking code to open the public tracking page. */
export default function TrackLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form onSubmit={(e) => { e.preventDefault(); if (code.trim()) router.push(`/track/${encodeURIComponent(code.trim().toUpperCase())}`); }} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <Truck className="mx-auto h-10 w-10 text-blue-600" />
        <h1 className="mt-2 text-xl font-bold text-slate-900">Track a shipment</h1>
        <p className="mt-1 text-sm text-slate-500">Enter the tracking code from your receipt or SMS.</p>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. K7QM2X9PTA" className="h-11 w-full rounded-lg border border-slate-300 pl-9 pr-3 font-mono uppercase focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
        </div>
        <button type="submit" className="mt-3 h-11 w-full rounded-lg bg-blue-600 font-semibold text-white hover:bg-blue-700">Track</button>
      </form>
    </div>
  );
}
