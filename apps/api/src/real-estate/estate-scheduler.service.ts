import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { REAL_ESTATE, productsForIndustry } from '../common/products';
import { TenantContext } from '../common/types';
import { DealsService } from './deals.service';
import { RealEstateSettings, day, isoDay, readSettings } from './re-common';

const fmt = (d: Date) => d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
// "Rs" not "₹": stored text must survive non-UTF-8 databases too.
const inr = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;

/**
 * Real Estate OS background sweep (every 5 minutes): site-visit reminders,
 * auto-invoicing of instalments as they fall due, payment reminders, overdue
 * alerts and lease / document expiry warnings. Dedupe keys make every alert
 * idempotent across restarts and multiple API instances.
 */
@Injectable()
export class EstateScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EstateScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly deals: DealsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => void this.sweep(), 5 * 60_000);
    setTimeout(() => void this.sweep(), 8_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      const businesses = await this.prisma.business.findMany({
        where: { status: 'ACTIVE', industryKey: { not: null } },
        select: { id: true, accountId: true, industryKey: true, settings: true },
      });
      for (const b of businesses) {
        if (!productsForIndustry(b.industryKey).includes(REAL_ESTATE)) continue;
        const s = readSettings(b.settings);
        try {
          const staff = await this.notifications.usersWithRole(b.id, ['owner', 'admin', 'real-estate-manager', 'accountant']);
          await this.visitReminders(b.id, s);
          await this.invoiceDue(b.id, b.accountId, s);
          await this.paymentReminders(b.id, s, staff);
          await this.expiries(b.id, s, staff);
        } catch (err) {
          this.logger.error(`Real Estate sweep failed for ${b.id}: ${(err as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async visitReminders(businessId: string, s: RealEstateSettings) {
    const now = Date.now();
    for (const h of s.visitReminderHours) {
      const visits = await this.prisma.siteVisit.findMany({
        where: { businessId, status: { in: ['SCHEDULED', 'CONFIRMED'] }, scheduledAt: { gt: new Date(now), lte: new Date(now + h * 3_600_000) } },
        include: {
          property: { select: { title: true, locality: true } },
          agent: { select: { userId: true } },
          customer: { select: { userId: true } },
        },
        take: 500,
      });
      for (const v of visits) {
        const body = `${v.property.title}${v.property.locality ? `, ${v.property.locality}` : ''} · ${fmt(v.scheduledAt)}`;
        await this.notifications.notify({
          businessId,
          userIds: [v.agent?.userId],
          type: 'visit.reminder',
          title: `Site visit with ${v.visitorName} in ${h < 24 ? `${h}h` : `${Math.round(h / 24)}d`}`,
          body,
          link: '/real-estate/visits',
          dedupeKey: `re-visit:${v.id}:${h}h:${v.scheduledAt.getTime()}`,
        });
        await this.notifications.notify({
          businessId,
          userIds: [v.customer?.userId],
          type: 'visit.reminder',
          title: 'Upcoming site visit',
          body,
          link: '/portal',
          dedupeKey: `re-visit-client:${v.id}:${h}h:${v.scheduledAt.getTime()}`,
        });
        if (!v.reminderSentAt) await this.prisma.siteVisit.update({ where: { id: v.id }, data: { reminderSentAt: new Date() } });
      }
    }
  }

  /** Instalments falling due within the reminder window get their invoice raised automatically. */
  private async invoiceDue(businessId: string, accountId: string, s: RealEstateSettings) {
    const horizon = new Date(day(new Date().toISOString()).getTime() + s.paymentReminderDays * 86_400_000);
    const lines = await this.prisma.dealInstallment.findMany({
      where: { businessId, invoiceId: null, dueDate: { lte: horizon }, deal: { status: { in: ['BOOKED', 'AGREEMENT', 'ACTIVE'] } } },
      select: { id: true, dealId: true },
      take: 200,
    });
    const tenant: TenantContext = { accountId, businessId, branchId: null, permissions: new Set(), allowedBranchIds: null, products: [REAL_ESTATE] };
    for (const l of lines) {
      try {
        await this.prisma.$transaction((tx) => this.deals.raise(tx, tenant, l.dealId, l.id, s.rentTaxRate));
      } catch (err) {
        this.logger.warn(`Auto-invoice skipped for ${l.id}: ${(err as Error).message}`);
      }
    }
  }

  private async paymentReminders(businessId: string, s: RealEstateSettings, staff: string[]) {
    const today = day(new Date().toISOString());
    const horizon = new Date(today.getTime() + s.paymentReminderDays * 86_400_000);
    const lines = await this.prisma.dealInstallment.findMany({
      where: {
        businessId,
        dueDate: { lte: horizon },
        invoice: { status: { in: ['SENT', 'PARTIAL'] } },
        deal: { status: { in: ['BOOKED', 'AGREEMENT', 'ACTIVE'] } },
      },
      include: {
        invoice: { select: { number: true, total: true, amountPaid: true } },
        deal: { select: { id: true, number: true, agent: { select: { userId: true } }, customer: { select: { name: true, userId: true } }, property: { select: { title: true } } } },
      },
      take: 500,
    });
    for (const l of lines) {
      const balance = (l.invoice?.total ?? 0) - (l.invoice?.amountPaid ?? 0);
      if (balance <= 0) continue;
      const overdue = l.dueDate < today;
      const when = isoDay(l.dueDate);
      await this.notifications.notify({
        businessId,
        userIds: [...staff, l.deal.agent?.userId],
        type: overdue ? 'payment.overdue' : 'payment.due',
        title: `${overdue ? 'Overdue' : 'Payment due'}: ${l.deal.customer.name} · ${inr(balance)}`,
        body: `${l.label} (${l.invoice?.number}) · ${l.deal.number} · due ${when}`,
        link: `/real-estate/deals/${l.deal.id}`,
        dedupeKey: `re-pay:${l.id}:${overdue ? 'overdue' : 'due'}`,
      });
      await this.notifications.notify({
        businessId,
        userIds: [l.deal.customer.userId],
        type: overdue ? 'payment.overdue' : 'payment.due',
        title: overdue ? `Payment overdue: ${inr(balance)}` : `Payment reminder: ${inr(balance)} due ${when}`,
        body: `${l.label} · ${l.deal.property.title}`,
        link: '/portal',
        dedupeKey: `re-pay-client:${l.id}:${overdue ? 'overdue' : 'due'}`,
      });
    }
  }

  private async expiries(businessId: string, s: RealEstateSettings, staff: string[]) {
    const today = day(new Date().toISOString());
    const horizon = new Date(today.getTime() + s.agreementExpiryDays * 86_400_000);
    const leases = await this.prisma.deal.findMany({
      where: { businessId, type: 'RENTAL', status: 'ACTIVE', leaseEnd: { gte: today, lte: horizon } },
      include: { property: { select: { code: true, title: true } }, customer: { select: { name: true, userId: true } }, agent: { select: { userId: true } } },
    });
    for (const d of leases) {
      const end = isoDay(d.leaseEnd!);
      await this.notifications.notify({
        businessId,
        userIds: [...staff, d.agent?.userId],
        type: 'agreement.expiring',
        title: `Lease ending ${end}: ${d.property.code} ${d.property.title}`,
        body: `${d.customer.name} · ${d.number} — renew or plan the move-out`,
        link: `/real-estate/deals/${d.id}`,
        dedupeKey: `re-lease:${d.id}:${end}`,
      });
      await this.notifications.notify({
        businessId,
        userIds: [d.customer.userId],
        type: 'agreement.expiring',
        title: `Your rental agreement ends on ${end}`,
        body: `${d.property.title} — contact us to renew`,
        link: '/portal',
        dedupeKey: `re-lease-client:${d.id}:${end}`,
      });
    }
    const docs = await this.prisma.estateFile.findMany({
      where: { businessId, expiresOn: { gte: today, lte: horizon } },
      select: { id: true, name: true, category: true, expiresOn: true, propertyId: true, dealId: true },
    });
    for (const f of docs) {
      await this.notifications.notify({
        businessId,
        userIds: staff,
        type: 'document.expiring',
        title: `${f.category} expires ${isoDay(f.expiresOn!)}`,
        body: f.name,
        link: f.dealId ? `/real-estate/deals/${f.dealId}` : f.propertyId ? `/real-estate/properties/${f.propertyId}` : '/real-estate/documents',
        dedupeKey: `re-doc:${f.id}:${isoDay(f.expiresOn!)}`,
      });
    }
  }
}
