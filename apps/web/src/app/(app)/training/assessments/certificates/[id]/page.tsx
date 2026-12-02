'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, Award, Printer } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { StateCard, fmtDate, useApiData } from '@/components/kit';
import { MODE_LABEL, Mode } from '@/lib/training-types';

interface Certificate {
  id: string; number: string; verifyCode: string; issuedAt: string; grade: string | null; scorePct: number | null; attendancePct: number | null; status: string; revokedAt: string | null; revokeReason: string | null;
  learner: { id: string; code: string; customer: { name: string } };
  course: { id: string; name: string; totalHours: number; durationWeeks: number; deliveryMode: Mode };
  enrollment: { number: string; admissionDate: string; completedAt: string | null; batch: { code: string; name: string; startDate: string; endDate: string | null; trainer: { name: string } | null } | null };
  business: { name: string; legalName: string | null };
}

/** Printable course completion certificate. */
export default function CertificatePage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, forbidden } = useApiData<Certificate>(`/training/certificates/${id}`);
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/training/assessments?tab=certificates" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Certificates</Link>
        <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>
      </div>
      <StateCard loading={loading && !data} error={error} forbidden={forbidden}>
        {data && (
          <Card className="relative mx-auto max-w-3xl overflow-hidden border-4 border-double border-violet-300 p-6 text-center sm:p-12">
            {data.status === 'REVOKED' && <div className="absolute inset-x-0 top-6 mx-auto w-fit rotate-[-6deg] rounded border-2 border-red-500 px-4 py-1 text-lg font-bold uppercase tracking-widest text-red-600">Revoked</div>}
            <Award className="mx-auto h-12 w-12 text-violet-600" />
            <p className="mt-3 text-xs font-semibold uppercase tracking-[0.3em] text-violet-600">{data.business.legalName ?? data.business.name}</p>
            <h1 className="mt-4 font-serif text-3xl font-bold text-slate-900">Certificate of Completion</h1>
            <p className="mt-6 text-sm text-slate-500">This is to certify that</p>
            <p className="mt-2 font-serif text-3xl text-slate-900">{data.learner.customer.name}</p>
            <p className="mt-4 text-sm text-slate-500">has successfully completed</p>
            <p className="mt-2 text-xl font-semibold text-slate-900">{data.course.name}</p>
            <p className="mt-2 text-sm text-slate-500">
              {data.course.totalHours} hours · {data.course.durationWeeks} weeks · {MODE_LABEL[data.course.deliveryMode]}
              {data.enrollment.batch ? ` · ${data.enrollment.batch.code} (${fmtDate(data.enrollment.batch.startDate)} – ${fmtDate(data.enrollment.batch.endDate)})` : ''}
            </p>
            {(data.grade || data.attendancePct != null) && (
              <p className="mt-3 text-sm text-slate-700">{data.grade ? `Grade ${data.grade}` : ''}{data.scorePct != null ? ` (${data.scorePct}%)` : ''}{data.attendancePct != null ? `${data.grade ? ' · ' : ''}Attendance ${data.attendancePct}%` : ''}</p>
            )}
            <div className="mt-10 grid gap-6 text-sm sm:grid-cols-3">
              <div><div className="border-t border-slate-300 pt-2 font-medium text-slate-800">{data.enrollment.batch?.trainer?.name ?? '—'}</div><div className="text-xs text-slate-500">Trainer</div></div>
              <div><div className="border-t border-slate-300 pt-2 font-medium text-slate-800">{fmtDate(data.issuedAt)}</div><div className="text-xs text-slate-500">Date of issue</div></div>
              <div><div className="border-t border-slate-300 pt-2 font-medium text-slate-800">{data.number}</div><div className="text-xs text-slate-500">Certificate no.</div></div>
            </div>
            <p className="mt-8 text-xs text-slate-400">Verification code <span className="font-mono font-semibold text-slate-600">{data.verifyCode}</span> · Learner {data.learner.code} · Admission {data.enrollment.number}</p>
            {data.status === 'REVOKED' && <p className="mt-2 text-xs text-red-600">Revoked on {fmtDate(data.revokedAt)}: {data.revokeReason}</p>}
          </Card>
        )}
      </StateCard>
    </div>
  );
}
