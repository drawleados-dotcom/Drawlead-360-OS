import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { DAY_MS, IST_MS, attendancePct, day, myStaffIds, outstandingOf, readSettings, startOfTodayIst } from './training-common';
import { ReportQuery } from './training.dto';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The last `n` calendar months (IST) as [start, end) instants with a label. */
function lastMonths(n: number) {
  const ist = new Date(Date.now() + IST_MS);
  const out: { key: string; label: string; start: Date; end: Date }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const y = ist.getUTCFullYear();
    const m = ist.getUTCMonth() - i;
    const start = new Date(Date.UTC(y, m, 1) - IST_MS);
    const end = new Date(Date.UTC(y, m + 1, 1) - IST_MS);
    const d = new Date(Date.UTC(y, m, 1));
    out.push({ key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, label: MONTHS[d.getUTCMonth()], start, end });
  }
  return out;
}
const monthOf = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 7);
const round1 = (n: number) => Math.round(n * 10) / 10;

@Injectable()
export class InsightsService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard(tenant: TenantContext, user: AuthUser) {
    const businessId = tenant.businessId;
    const staffIds = await myStaffIds(this.prisma, tenant, user);
    const canMoney = user.isSuperAdmin || tenant.permissions.has('training.billing.read');
    const now = new Date();
    const today = startOfTodayIst();
    const weekAhead = new Date(today.getTime() + 8 * DAY_MS);
    const months = lastMonths(6);
    const monthStart = months[months.length - 1].start;
    const sessionScope = staffIds ? { trainerId: { in: staffIds } } : {};

    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { settings: true, industryKey: true } });
    const settings = readSettings(biz.settings, biz.industryKey);

    const [learners, enquiries, enrollments, courses, trainers, upcoming, attendance, results, certificates, fees, payments, me] = await Promise.all([
      this.prisma.trainingLearner.groupBy({ by: ['status', 'type'], where: { businessId }, _count: true }),
      this.prisma.lead.findMany({ where: { businessId }, select: { stage: true, createdAt: true, convertedAt: true } }),
      this.prisma.trainingEnrollment.findMany({ where: { businessId }, select: { status: true, admissionDate: true, progressPct: true, courseId: true } }),
      this.prisma.trainingCourse.findMany({ where: { businessId }, select: { id: true, name: true, status: true } }),
      this.prisma.trainingStaff.count({ where: { businessId, kind: 'TRAINER', status: 'ACTIVE' } }),
      this.prisma.trainingSession.findMany({
        where: { businessId, ...sessionScope, startAt: { gte: now, lt: weekAhead }, status: { in: ['SCHEDULED', 'RESCHEDULED', 'IN_PROGRESS'] } },
        orderBy: { startAt: 'asc' },
        select: { id: true, title: true, kind: true, startAt: true, endAt: true, mode: true, room: true, meetingLink: true, status: true, batch: { select: { code: true } }, trainer: { select: { name: true } }, lead: { select: { name: true } }, learner: { select: { customer: { select: { name: true } } } } },
      }),
      this.prisma.trainingAttendance.findMany({ where: { businessId, ...(staffIds ? { session: sessionScope } : {}) }, select: { status: true, session: { select: { startAt: true } } } }),
      this.prisma.trainingResult.groupBy({ by: ['status'], where: { businessId, ...(staffIds ? { assessment: { batch: { trainerId: { in: staffIds } } } } : {}) }, _count: true }),
      this.prisma.trainingCertificate.count({ where: { businessId, status: 'ISSUED' } }),
      canMoney ? this.prisma.trainingFee.findMany({ where: { businessId }, select: { invoice: { select: { status: true, total: true, amountPaid: true, dueDate: true } } } }) : Promise.resolve([]),
      canMoney ? this.prisma.payment.findMany({ where: { businessId, invoice: { trainingFee: { isNot: null } } }, select: { amount: true, date: true } }) : Promise.resolve([]),
      this.prisma.user.findUnique({ where: { id: user.id }, select: { firstName: true } }),
    ]);

    const count = (pred: (g: (typeof learners)[number]) => boolean) => learners.filter(pred).reduce((n, g) => n + g._count, 0);
    const resultCount = (s: string[]) => results.filter((r) => s.includes(r.status)).reduce((n, r) => n + r._count, 0);
    const nonDiscontinued = enrollments.filter((e) => e.status !== 'DISCONTINUED');
    const completed = enrollments.filter((e) => e.status === 'COMPLETED').length;
    const running = enrollments.filter((e) => e.status === 'ACTIVE');
    const since30 = new Date(today.getTime() - 30 * DAY_MS);
    const stageCounts = Object.fromEntries(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST'].map((s) => [s, enquiries.filter((e) => e.stage === s).length]));
    const byCourse = new Map<string, number>();
    for (const e of enrollments) if (e.status === 'ACTIVE') byCourse.set(e.courseId, (byCourse.get(e.courseId) ?? 0) + 1);

    return {
      me: me ? { name: me.firstName } : null,
      trainerView: !!staffIds,
      canMoney,
      assessmentsEnabled: settings.assessmentsEnabled,
      certificatesEnabled: settings.certificatesEnabled,
      kpis: {
        learners: count(() => true),
        activeLearners: count((g) => g.status === 'ACTIVE'),
        corporateClients: count((g) => g.type === 'CORPORATE'),
        newEnquiries: stageCounts.NEW,
        enquiriesThisMonth: enquiries.filter((e) => e.createdAt >= monthStart).length,
        openEnquiries: enquiries.filter((e) => e.stage !== 'WON' && e.stage !== 'LOST').length,
        admissions: enrollments.length,
        admissionsThisMonth: enrollments.filter((e) => e.admissionDate >= day(monthOf(now) + '-01')).length,
        conversionPct: enquiries.length ? round1((stageCounts.WON / enquiries.length) * 100) : null,
        activeCourses: courses.filter((c) => c.status === 'ACTIVE').length,
        publishedCourses: courses.filter((c) => c.status === 'PUBLISHED').length,
        activeTrainers: trainers,
        upcomingSessions: upcoming.length,
        attendancePct: attendancePct(attendance),
        attendancePct30: attendancePct(attendance.filter((a) => a.session.startAt >= since30)),
        completionPct: nonDiscontinued.length ? round1((completed / nonDiscontinued.length) * 100) : null,
        completed,
        avgProgress: running.length ? Math.round(running.reduce((n, e) => n + e.progressPct, 0) / running.length) : null,
        pendingAssessments: resultCount(['PENDING', 'SUBMITTED', 'EVALUATED']),
        certificates,
        revenue: payments.reduce((n, p) => n + p.amount, 0),
        revenueThisMonth: payments.filter((p) => p.date >= monthStart).reduce((n, p) => n + p.amount, 0),
        outstanding: fees.reduce((n, f) => n + outstandingOf(f.invoice), 0),
        overdue: fees.filter((f) => f.invoice.dueDate && f.invoice.dueDate < today).reduce((n, f) => n + outstandingOf(f.invoice), 0),
      },
      monthly: months.map((m) => {
        const inMonth = <T extends { [k: string]: unknown }>(rows: T[], key: keyof T) => rows.filter((r) => (r[key] as Date) >= m.start && (r[key] as Date) < m.end);
        return {
          label: m.label,
          revenue: inMonth(payments, 'date').reduce((n, p) => n + p.amount, 0),
          enquiries: inMonth(enquiries, 'createdAt').length,
          admissions: enrollments.filter((e) => e.admissionDate.toISOString().slice(0, 7) === m.key).length,
          attendance: attendancePct(attendance.filter((a) => a.session.startAt >= m.start && a.session.startAt < m.end)) ?? 0,
        };
      }),
      funnel: stageCounts,
      upcoming: upcoming.slice(0, 8).map((s) => ({ ...s, who: s.batch?.code ?? s.learner?.customer.name ?? s.lead?.name ?? null })),
      followUps: staffIds
        ? []
        : await this.prisma.lead.findMany({
            where: { businessId, stage: { notIn: ['WON', 'LOST'] }, followUpAt: { lt: new Date(today.getTime() + DAY_MS) } },
            orderBy: { followUpAt: 'asc' },
            take: 6,
            select: { id: true, name: true, phone: true, stage: true, followUpAt: true },
          }),
      topCourses: [...byCourse.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ id, name: courses.find((c) => c.id === id)?.name ?? '—', learners: n })),
    };
  }

  /** Revenue, admissions, attendance, progress, trainer and course profitability reports for a period. */
  async reports(tenant: TenantContext, q: ReportQuery) {
    const businessId = tenant.businessId;
    const to = q.to ? new Date(day(q.to).getTime() + DAY_MS) : new Date(startOfTodayIst().getTime() + DAY_MS);
    const from = q.from ? day(q.from) : new Date(to.getTime() - 180 * DAY_MS);
    const range = { gte: from, lt: to };

    const [payments, enquiries, enrollments, attendance, sessions, staff, feedback, results, fees, expenses, sources] = await Promise.all([
      this.prisma.payment.findMany({ where: { businessId, date: range, invoice: { trainingFee: { isNot: null } } }, select: { amount: true, date: true, method: true, invoice: { select: { trainingFee: { select: { courseId: true, kind: true } } } } } }),
      this.prisma.lead.findMany({ where: { businessId, createdAt: range }, select: { stage: true, sourceId: true, createdAt: true } }),
      this.prisma.trainingEnrollment.findMany({ where: { businessId }, select: { id: true, status: true, admissionDate: true, progressPct: true, courseId: true, batchId: true, leadId: true, lead: { select: { sourceId: true } } } }),
      this.prisma.trainingAttendance.findMany({ where: { businessId, session: { startAt: range } }, select: { status: true, session: { select: { courseId: true, batchId: true, trainerId: true } } } }),
      this.prisma.trainingSession.findMany({ where: { businessId, startAt: range, status: { not: 'CANCELLED' } }, select: { trainerId: true, courseId: true, status: true, startAt: true, endAt: true, trainerAttendance: true } }),
      this.prisma.trainingStaff.findMany({ where: { businessId, kind: 'TRAINER' }, select: { id: true, name: true, employment: true, sessionRate: true } }),
      this.prisma.trainingFeedback.findMany({ where: { businessId }, select: { trainerId: true, courseId: true, rating: true } }),
      this.prisma.trainingResult.findMany({ where: { businessId, status: { in: ['PASSED', 'FAILED', 'CERTIFIED'] } }, select: { status: true, assessment: { select: { courseId: true, batch: { select: { trainerId: true } } } } } }),
      this.prisma.trainingFee.findMany({ where: { businessId }, select: { courseId: true, refundedAmount: true, invoice: { select: { status: true, total: true, amountPaid: true, issueDate: true } } } }),
      this.prisma.expense.findMany({ where: { businessId, date: range }, select: { category: true, amount: true, date: true } }),
      this.prisma.leadSource.findMany({ where: { businessId }, select: { id: true, name: true } }),
    ]);
    const [courses, batches] = await Promise.all([
      this.prisma.trainingCourse.findMany({ where: { businessId }, select: { id: true, code: true, name: true, status: true } }),
      this.prisma.trainingBatch.findMany({ where: { businessId }, select: { id: true, code: true, name: true, courseId: true } }),
    ]);

    // Month buckets inside the range.
    const monthKeys: string[] = [];
    for (let d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1)); d < to; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) monthKeys.push(d.toISOString().slice(0, 7));
    const label = (k: string) => `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(2, 4)}`;
    const admissionsInRange = enrollments.filter((e) => e.admissionDate >= from && e.admissionDate < to);
    const expenseTotal = expenses.reduce((n, e) => n + e.amount, 0);
    const revenueTotal = payments.reduce((n, p) => n + p.amount, 0);
    const hours = (s: { startAt: Date; endAt: Date }) => (s.endAt.getTime() - s.startAt.getTime()) / 3_600_000;
    const rate = new Map(staff.map((s) => [s.id, s]));
    const sourceName = new Map(sources.map((s) => [s.id, s.name]));

    return {
      period: { from: from.toISOString().slice(0, 10), to: new Date(to.getTime() - DAY_MS).toISOString().slice(0, 10) },
      revenue: {
        collected: revenueTotal,
        expenses: expenseTotal,
        net: revenueTotal - expenseTotal,
        outstanding: fees.reduce((n, f) => n + outstandingOf(f.invoice), 0),
        refunded: fees.reduce((n, f) => n + f.refundedAmount, 0),
        monthly: monthKeys.map((k) => ({
          label: label(k),
          revenue: payments.filter((p) => monthOf(p.date) === k).reduce((n, p) => n + p.amount, 0),
          expenses: expenses.filter((e) => monthOf(e.date) === k).reduce((n, e) => n + e.amount, 0),
        })),
        byMethod: [...new Set(payments.map((p) => p.method ?? 'Other'))].map((m) => ({ method: m, amount: payments.filter((p) => (p.method ?? 'Other') === m).reduce((n, p) => n + p.amount, 0) })),
        byKind: [...new Set(payments.map((p) => p.invoice?.trainingFee?.kind ?? 'OTHER'))].map((k) => ({ kind: k, amount: payments.filter((p) => (p.invoice?.trainingFee?.kind ?? 'OTHER') === k).reduce((n, p) => n + p.amount, 0) })),
        expensesByCategory: [...new Set(expenses.map((e) => e.category))].map((c) => ({ category: c, amount: expenses.filter((e) => e.category === c).reduce((n, e) => n + e.amount, 0) })),
      },
      admissions: {
        enquiries: enquiries.length,
        admissions: admissionsInRange.length,
        conversionPct: enquiries.length ? round1((enquiries.filter((e) => e.stage === 'WON').length / enquiries.length) * 100) : null,
        monthly: monthKeys.map((k) => ({ label: label(k), enquiries: enquiries.filter((e) => monthOf(e.createdAt) === k).length, admissions: admissionsInRange.filter((e) => e.admissionDate.toISOString().slice(0, 7) === k).length })),
        bySource: [...new Set(enquiries.map((e) => e.sourceId ?? ''))].map((s) => {
          const list = enquiries.filter((e) => (e.sourceId ?? '') === s);
          return { source: s ? (sourceName.get(s) ?? 'Unknown') : 'No source', enquiries: list.length, admissions: list.filter((e) => e.stage === 'WON').length };
        }).sort((a, b) => b.enquiries - a.enquiries),
        byCourse: courses.map((c) => ({ course: c.name, admissions: admissionsInRange.filter((e) => e.courseId === c.id).length })).filter((r) => r.admissions > 0),
      },
      attendance: {
        overall: attendancePct(attendance),
        byCourse: courses.map((c) => ({ course: c.name, records: attendance.filter((a) => a.session.courseId === c.id).length, pct: attendancePct(attendance.filter((a) => a.session.courseId === c.id)) })).filter((r) => r.records > 0),
        byBatch: batches.map((b) => ({ batch: `${b.code} · ${b.name}`, records: attendance.filter((a) => a.session.batchId === b.id).length, pct: attendancePct(attendance.filter((a) => a.session.batchId === b.id)) })).filter((r) => r.records > 0),
      },
      progress: {
        byStatus: ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'DISCONTINUED'].map((s) => ({ status: s, count: enrollments.filter((e) => e.status === s).length })),
        buckets: [
          { label: '0–25%', count: enrollments.filter((e) => e.status === 'ACTIVE' && e.progressPct < 25).length },
          { label: '25–50%', count: enrollments.filter((e) => e.status === 'ACTIVE' && e.progressPct >= 25 && e.progressPct < 50).length },
          { label: '50–75%', count: enrollments.filter((e) => e.status === 'ACTIVE' && e.progressPct >= 50 && e.progressPct < 75).length },
          { label: '75–100%', count: enrollments.filter((e) => e.status === 'ACTIVE' && e.progressPct >= 75).length },
        ],
        byCourse: courses
          .map((c) => {
            const list = enrollments.filter((e) => e.courseId === c.id && e.status !== 'DISCONTINUED');
            return { course: c.name, learners: list.length, avgProgress: list.length ? Math.round(list.reduce((n, e) => n + e.progressPct, 0) / list.length) : null, completed: list.filter((e) => e.status === 'COMPLETED').length };
          })
          .filter((r) => r.learners > 0),
      },
      trainers: staff.map((t) => {
        const own = sessions.filter((s) => s.trainerId === t.id);
        const done = own.filter((s) => s.status === 'COMPLETED');
        const fb = feedback.filter((f) => f.trainerId === t.id);
        const res = results.filter((r) => r.assessment.batch?.trainerId === t.id);
        return {
          id: t.id,
          name: t.name,
          employment: t.employment,
          sessions: done.length,
          hours: round1(done.reduce((n, s) => n + hours(s), 0)),
          trainerAttendancePct: attendancePct(own.filter((s) => s.trainerAttendance).map((s) => ({ status: s.trainerAttendance as string }))),
          learnerAttendancePct: attendancePct(attendance.filter((a) => a.session.trainerId === t.id)),
          rating: fb.length ? round1(fb.reduce((n, f) => n + f.rating, 0) / fb.length) : null,
          reviews: fb.length,
          passRate: res.length ? Math.round((res.filter((r) => r.status !== 'FAILED').length / res.length) * 100) : null,
          payout: done.length * t.sessionRate,
        };
      }),
      profitability: courses
        .map((c) => {
          const revenue = payments.filter((p) => p.invoice?.trainingFee?.courseId === c.id).reduce((n, p) => n + p.amount, 0);
          const delivered = sessions.filter((s) => s.courseId === c.id && s.status === 'COMPLETED');
          const trainerCost = delivered.reduce((n, s) => n + (s.trainerId ? (rate.get(s.trainerId)?.sessionRate ?? 0) : 0), 0);
          const billed = fees.filter((f) => f.courseId === c.id && f.invoice.status !== 'VOID' && f.invoice.issueDate >= from && f.invoice.issueDate < to).reduce((n, f) => n + f.invoice.total, 0);
          const rating = feedback.filter((f) => f.courseId === c.id);
          return {
            course: c.name,
            code: c.code,
            status: c.status,
            learners: enrollments.filter((e) => e.courseId === c.id).length,
            billed,
            revenue,
            sessions: delivered.length,
            hours: round1(delivered.reduce((n, s) => n + hours(s), 0)),
            trainerCost,
            profit: revenue - trainerCost,
            marginPct: revenue > 0 ? round1(((revenue - trainerCost) / revenue) * 100) : null,
            rating: rating.length ? round1(rating.reduce((n, f) => n + f.rating, 0) / rating.length) : null,
          };
        })
        .filter((r) => r.learners > 0 || r.revenue > 0),
    };
  }
}

