import { QuoteStatus } from '@/lib/tech-types';

const TONE: Record<QuoteStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600',
  SENT: 'bg-sky-50 text-sky-700',
  ACCEPTED: 'bg-emerald-50 text-emerald-700',
  DECLINED: 'bg-red-50 text-red-600',
};

export function QuotePill({ status }: { status: QuoteStatus }) {
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE[status]}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}
