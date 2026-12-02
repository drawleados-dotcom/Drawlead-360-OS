'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Printer } from 'lucide-react';
import { useSession } from '@/lib/session';
import { fmtDateTime, kg, trackingUrl } from '@/lib/transport-types';
import { Button } from '@/components/ui';
import { StateCard, useApiData } from '@/components/kit';

interface L {
  number: string; trackingCode: string; type: string; service: string; packages: number; weightKg: number; chargeableKg: number; contents: string | null; declaredValue: number; codAmount: number;
  senderName: string; senderPhone: string | null; senderAddress: string; senderCity: string | null; receiverName: string; receiverPhone: string | null; receiverAddress: string; receiverCity: string | null;
  receiverPincode: string | null; instructions: string | null; createdAt: string; expectedDelivery: string | null; totalCharge: number; customer: { name: string } | null;
  trip: { number: string; vehicle: { registrationNo: string } | null } | null;
}

/** Printable lorry receipt / package label. */
export default function ShipmentLabelPage() {
  const { id } = useParams<{ id: string }>();
  const { activeBusiness } = useSession();
  const { data: s, loading, error, forbidden } = useApiData<L>(`/transport/shipments/${id}`);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href={`/transport/shipments/${id}`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700"><ArrowLeft className="h-4 w-4" /> Back</Link>
        <Button onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
      </div>
      <StateCard loading={loading && !s} error={error} forbidden={forbidden}>
        {s && (
          <div className="mx-auto max-w-2xl rounded-xl border-2 border-slate-900 bg-white p-4 text-slate-900 sm:p-6 print:border print:shadow-none">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-slate-900 pb-3">
              <div>
                <div className="text-lg font-bold">{activeBusiness?.name}</div>
                <div className="text-xs">Lorry receipt / consignment note</div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black tracking-wider">{s.number}</div>
                <div className="font-mono text-sm">Track: {s.trackingCode}</div>
                <div className="text-xs">{fmtDateTime(s.createdAt)}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 border-b border-slate-300 py-3 text-sm">
              <div>
                <div className="text-[10px] font-bold uppercase">From</div>
                <div className="font-semibold">{s.senderName}</div>
                <div>{s.senderAddress}</div>
                <div>{s.senderPhone}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase">To</div>
                <div className="text-base font-bold">{s.receiverName}</div>
                <div>{s.receiverAddress}</div>
                <div className="font-semibold">{s.receiverCity} {s.receiverPincode}</div>
                <div>{s.receiverPhone}</div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 border-b border-slate-300 py-3 text-sm sm:grid-cols-4">
              <div><div className="text-[10px] font-bold uppercase">Packages</div><div className="text-xl font-bold">{s.packages}</div></div>
              <div><div className="text-[10px] font-bold uppercase">Weight</div><div className="font-semibold">{kg(s.weightKg)}</div><div className="text-xs">charged {kg(s.chargeableKg)}</div></div>
              <div><div className="text-[10px] font-bold uppercase">Service</div><div className="font-semibold">{s.service}</div><div className="text-xs">{s.type}</div></div>
              <div><div className="text-[10px] font-bold uppercase">Deliver by</div><div className="font-semibold">{fmtDateTime(s.expectedDelivery)}</div></div>
            </div>
            <div className="space-y-1 py-3 text-sm">
              {s.contents && <div><b>Contents:</b> {s.contents} · declared value ₹{s.declaredValue.toLocaleString('en-IN')}</div>}
              {s.customer && <div><b>Billing:</b> {s.customer.name} (to pay ₹{s.totalCharge.toLocaleString('en-IN')} on account)</div>}
              {s.trip && <div><b>Trip:</b> {s.trip.number}{s.trip.vehicle ? ` · ${s.trip.vehicle.registrationNo}` : ''}</div>}
              {s.instructions && <div><b>Instructions:</b> {s.instructions}</div>}
              {s.codAmount > 0 && <div className="mt-2 rounded border-2 border-slate-900 p-2 text-center text-lg font-black">COLLECT CASH ₹{s.codAmount.toLocaleString('en-IN')}</div>}
            </div>
            <div className="mt-6 grid grid-cols-2 gap-6 text-xs">
              <div className="border-t border-slate-400 pt-1">Received in good condition: name, signature &amp; date</div>
              <div className="break-all border-t border-slate-400 pt-1 text-right">Track online: {trackingUrl(s.trackingCode)}</div>
            </div>
          </div>
        )}
      </StateCard>
    </div>
  );
}
