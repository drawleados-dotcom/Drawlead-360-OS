import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AGRICULTURE, productsForIndustry } from '../common/products';
import { AgriSettings, isoDay, readSettings, todayUtc } from './agri-common';
import { WeatherService } from './weather.service';

const DAY_MS = 86_400_000;

/**
 * Agriculture OS background sweep (every 30 minutes): reminders for field
 * jobs coming up or overdue, harvests due within a week, and heavy-rain / heat
 * alerts for tomorrow to each farm's manager. Dedupe keys make every alert
 * idempotent across restarts and instances.
 */
@Injectable()
export class AgriScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgriScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly weather: WeatherService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => void this.sweep(), 30 * 60_000);
    setTimeout(() => void this.sweep(), 23_000);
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
        if (!productsForIndustry(b.industryKey).includes(AGRICULTURE)) continue;
        try {
          await this.forBusiness(b.id, readSettings(b.settings));
        } catch (err) {
          this.logger.error(`Agriculture sweep failed for ${b.id}: ${(err as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async forBusiness(businessId: string, s: AgriSettings) {
    const today = todayUtc();
    const horizon = new Date(today.getTime() + s.activityReminderDays * DAY_MS);

    const due = await this.prisma.farmActivity.findMany({
      where: { businessId, status: 'PLANNED', assigneeUserId: { not: null }, scheduledDate: { lte: horizon } },
      take: 500,
      select: { id: true, title: true, scheduledDate: true, assigneeUserId: true, field: { select: { name: true } } },
    });
    for (const a of due) {
      const overdue = a.scheduledDate < today;
      await this.notifications.notify({
        businessId,
        userIds: [a.assigneeUserId],
        type: overdue ? 'agri.activity.overdue' : 'agri.activity.due',
        title: overdue ? `Overdue field job: ${a.title}` : `Field job ${a.scheduledDate.getTime() === today.getTime() ? 'today' : 'coming up'}: ${a.title}`,
        body: `${a.field.name} · ${isoDay(a.scheduledDate)}`,
        link: '/farm/activities',
        dedupeKey: overdue ? `agri-overdue-${a.id}` : `agri-due-${a.id}`,
      });
    }

    const farms = await this.prisma.farm.findMany({
      where: { businessId, isActive: true, managerUserId: { not: null } },
      select: { id: true, name: true, latitude: true, longitude: true, managerUserId: true },
    });
    if (!farms.length) return;

    const harvests = await this.prisma.cropSeason.findMany({
      where: { businessId, status: { in: ['GROWING', 'HARVESTING'] }, expectedHarvestDate: { gte: today, lte: new Date(today.getTime() + 7 * DAY_MS) }, field: { farmId: { in: farms.map((f) => f.id) } } },
      select: { id: true, crop: true, expectedHarvestDate: true, field: { select: { name: true, farmId: true } } },
    });
    for (const h of harvests) {
      const farm = farms.find((f) => f.id === h.field.farmId);
      await this.notifications.notify({
        businessId,
        userIds: [farm?.managerUserId],
        type: 'agri.harvest.due',
        title: `${h.crop} harvest due ${isoDay(h.expectedHarvestDate!)}`,
        body: `${h.field.name}: arrange labour, transport and buyers`,
        link: `/farm/crops/${h.id}`,
        dedupeKey: `agri-harvest-due-${h.id}`,
      });
    }

    const tomorrow = isoDay(new Date(today.getTime() + DAY_MS));
    for (const f of farms.filter((x) => x.latitude != null && x.longitude != null)) {
      const daily = await this.weather.daily(f.latitude!, f.longitude!);
      const d = daily?.find((x) => x.date === tomorrow);
      if (!d) continue;
      if (d.rain >= s.heavyRainMm) {
        await this.notifications.notify({
          businessId,
          userIds: [f.managerUserId],
          type: 'agri.weather.rain',
          title: `Heavy rain tomorrow at ${f.name}: ${d.rain} mm`,
          body: 'Postpone spraying and fertiliser, clear drainage, cover harvested produce.',
          link: '/farm/weather',
          dedupeKey: `agri-rain-${f.id}-${tomorrow}`,
        });
      }
      if (d.tMax >= s.heatAlertC) {
        await this.notifications.notify({
          businessId,
          userIds: [f.managerUserId],
          type: 'agri.weather.heat',
          title: `Heat tomorrow at ${f.name}: ${d.tMax}°C`,
          body: 'Irrigate early, keep crews out of the afternoon sun.',
          link: '/farm/weather',
          dedupeKey: `agri-heat-${f.id}-${tomorrow}`,
        });
      }
    }
  }
}
