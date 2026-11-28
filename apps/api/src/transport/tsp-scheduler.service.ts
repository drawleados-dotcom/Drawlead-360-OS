import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { TRANSPORT, productsForIndustry } from '../common/products';
import { vehiclePapers } from './fleet.service';
import { delayedWhere } from './shipments.service';
import { DISPATCH_ROLES } from './trips.service';
import { DAY_MS, TransportSettings, isoDay, readSettings, todayUtc } from './tsp-common';

const FLEET_ROLES = ['owner', 'admin', 'operations-manager', 'fleet-manager'];
const ACCOUNT_ROLES = ['owner', 'admin', 'accountant', 'operations-manager'];

/**
 * Transport & Shipping OS background sweep (every 30 minutes):
 *   - delayed shipments (past the promised date) → dispatch team;
 *   - today's planned pickups not yet assigned → dispatch team;
 *   - trips in progress whose phone stopped sending location → dispatch team;
 *   - service due (by date or odometer) → fleet team;
 *   - vehicle papers & driver licences expiring → fleet team and the driver;
 *   - freight invoices overdue → accounts;
 *   - GPS pings older than 60 days are pruned.
 * Dedupe keys make every alert idempotent across restarts and instances.
 */
@Injectable()
export class TransportScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TransportScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => void this.sweep(), 30 * 60_000);
    setTimeout(() => void this.sweep(), 29_000);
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
        select: { id: true, industryKey: true, settings: true },
      });
      for (const b of businesses) {
        if (!productsForIndustry(b.industryKey).includes(TRANSPORT)) continue;
        try {
          await this.forBusiness(b.id, readSettings(b.settings));
        } catch (err) {
          this.logger.error(`Transport sweep failed for ${b.id}: ${(err as Error).message}`);
        }
      }
      await this.prisma.vehicleLocation.deleteMany({ where: { at: { lt: new Date(Date.now() - 60 * DAY_MS) } } });
    } finally {
      this.running = false;
    }
  }

  private async forBusiness(businessId: string, s: TransportSettings) {
    const today = todayUtc();
    const key = isoDay(today);
    const [dispatch, fleet, accounts] = await Promise.all([
      this.notifications.usersWithRole(businessId, DISPATCH_ROLES),
      this.notifications.usersWithRole(businessId, FLEET_ROLES),
      this.notifications.usersWithRole(businessId, ACCOUNT_ROLES),
    ]);

    if (s.notify.delays) {
      const late = await this.prisma.shipment.findMany({
        where: { businessId, ...delayedWhere() },
        take: 200,
        select: { id: true, number: true, receiverName: true, receiverCity: true, expectedDelivery: true, createdByUserId: true },
      });
      for (const x of late) {
        await this.notifications.notify({
          businessId, userIds: [...dispatch, x.createdByUserId], type: 'transport.shipment.delayed',
          title: `Delayed: ${x.number} was due ${isoDay(x.expectedDelivery!)}`, body: `${x.receiverName}, ${x.receiverCity ?? ''}`.trim(),
          link: `/transport/shipments/${x.id}`, dedupeKey: `tsp-delay-${x.id}-${key}`,
        });
      }
      const stale = await this.prisma.trip.findMany({
        where: { businessId, status: 'IN_PROGRESS', OR: [{ lastPingAt: null }, { lastPingAt: { lt: new Date(Date.now() - 30 * 60_000) } }], startedAt: { lt: new Date(Date.now() - 30 * 60_000) } },
        select: { id: true, number: true, driver: { select: { name: true, phone: true } } },
      });
      for (const t of stale) {
        await this.notifications.notify({
          businessId, userIds: dispatch, type: 'transport.trip.no_signal',
          title: `No location from trip ${t.number} for 30+ minutes`, body: t.driver ? `Call ${t.driver.name} (${t.driver.phone})` : undefined,
          link: `/transport/trips/${t.id}`, dedupeKey: `tsp-nosignal-${t.id}-${new Date().toISOString().slice(0, 13)}`,
        });
      }
    }

    if (s.notify.deliveryReminders) {
      const tomorrow = new Date(today.getTime() + 2 * DAY_MS);
      const unassigned = await this.prisma.shipment.count({ where: { businessId, status: 'BOOKED', driverId: null, tripId: null, pickupDate: { lt: tomorrow } } });
      if (unassigned) {
        await this.notifications.notify({
          businessId, userIds: dispatch, type: 'transport.pickup.unassigned',
          title: `${unassigned} pickup(s) due by tomorrow have no driver`, link: '/transport/shipments?view=pending', dedupeKey: `tsp-unassigned-${key}`,
        });
      }
    }

    if (s.notify.maintenance) {
      const jobs = await this.prisma.vehicleMaintenance.findMany({
        where: { businessId, status: 'SCHEDULED' },
        select: { id: true, title: true, dueDate: true, dueOdometerKm: true, vehicle: { select: { registrationNo: true, odometerKm: true } } },
      });
      for (const j of jobs) {
        const byDate = j.dueDate && j.dueDate.getTime() <= today.getTime() + 3 * DAY_MS;
        const byKm = j.dueOdometerKm != null && j.vehicle.odometerKm >= j.dueOdometerKm - s.serviceReminderKm;
        if (!byDate && !byKm) continue;
        const overdue = (j.dueDate && j.dueDate < today) || (j.dueOdometerKm != null && j.vehicle.odometerKm >= j.dueOdometerKm);
        await this.notifications.notify({
          businessId, userIds: fleet, type: 'transport.maintenance.due',
          title: `${overdue ? 'Overdue' : 'Due soon'}: ${j.title} for ${j.vehicle.registrationNo}`,
          body: [j.dueDate ? `by ${isoDay(j.dueDate)}` : null, j.dueOdometerKm ? `at ${j.dueOdometerKm.toLocaleString('en-IN')} km (now ${j.vehicle.odometerKm.toLocaleString('en-IN')})` : null].filter(Boolean).join(' · '),
          link: '/transport/maintenance', dedupeKey: `tsp-maint-${j.id}-${overdue ? 'over' : 'soon'}`,
        });
      }
    }

    if (s.notify.documentExpiry) {
      const vehicles = await this.prisma.vehicle.findMany({ where: { businessId, status: { not: 'INACTIVE' } }, select: { id: true, registrationNo: true, registrationExpiry: true, insuranceExpiry: true, permitExpiry: true, fitnessExpiry: true, pollutionExpiry: true, drivers: { select: { userId: true } } } });
      for (const v of vehicles) {
        for (const p of vehiclePapers(v)) {
          if (p.daysLeft > s.expiryReminderDays) continue;
          const stage = p.daysLeft < 0 ? 'expired' : p.daysLeft <= 7 ? '7' : 'soon';
          await this.notifications.notify({
            businessId, userIds: [...fleet, ...v.drivers.map((d) => d.userId)], type: 'transport.document.expiry',
            title: p.daysLeft < 0 ? `${v.registrationNo}: ${p.label} expired on ${p.date}` : `${v.registrationNo}: ${p.label} expires in ${p.daysLeft} day(s)`,
            link: `/transport/fleet/${v.id}`, dedupeKey: `tsp-exp-${v.id}-${p.key}-${p.date}-${stage}`,
          });
        }
      }
      const horizon = new Date(today.getTime() + s.expiryReminderDays * DAY_MS);
      const drivers = await this.prisma.driver.findMany({ where: { businessId, status: { not: 'INACTIVE' }, licenceExpiry: { lte: horizon } }, select: { id: true, name: true, userId: true, licenceExpiry: true } });
      for (const d of drivers) {
        const left = Math.round((d.licenceExpiry!.getTime() - today.getTime()) / DAY_MS);
        const stage = left < 0 ? 'expired' : left <= 7 ? '7' : 'soon';
        await this.notifications.notify({
          businessId, userIds: [...fleet, d.userId], type: 'transport.licence.expiry',
          title: left < 0 ? `${d.name}'s driving licence expired on ${isoDay(d.licenceExpiry!)}` : `${d.name}'s driving licence expires in ${left} day(s)`,
          link: `/transport/drivers/${d.id}`, dedupeKey: `tsp-dl-${d.id}-${isoDay(d.licenceExpiry!)}-${stage}`,
        });
      }
    }

    if (s.notify.payments) {
      const overdue = await this.prisma.invoice.findMany({
        where: { businessId, category: 'FREIGHT', status: { in: ['SENT', 'PARTIAL'] }, dueDate: { lt: today } },
        take: 100,
        select: { id: true, number: true, total: true, amountPaid: true, dueDate: true, customer: { select: { name: true, userId: true } } },
      });
      for (const i of overdue) {
        const due = Math.max(0, i.total - i.amountPaid);
        const week = Math.floor((today.getTime() - i.dueDate!.getTime()) / (7 * DAY_MS));
        await this.notifications.notify({
          businessId, userIds: accounts, type: 'transport.payment.overdue',
          title: `Overdue: ${i.number} from ${i.customer?.name ?? 'customer'}, ₹${due.toLocaleString('en-IN')}`,
          link: '/transport/billing', dedupeKey: `tsp-pay-${i.id}-w${week}`,
        });
        if (i.customer?.userId) {
          await this.notifications.notify({
            businessId, userIds: [i.customer.userId], type: 'transport.payment.reminder',
            title: `Payment reminder: invoice ${i.number}, ₹${due.toLocaleString('en-IN')} was due ${isoDay(i.dueDate!)}`,
            link: '/portal', dedupeKey: `tsp-payc-${i.id}-w${week}`,
          });
        }
      }
    }
  }
}
