import {
  Controller,
  Get,
  Global,
  Injectable,
  Logger,
  Module,
  OnModuleDestroy,
  OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { RbacModule } from '../rbac/rbac.module';
import { TenantGuard } from '../common/guards';
import { CurrentUser, Tenant } from '../common/decorators';
import { AuthUser, TenantContext } from '../common/types';
import { HEALTH } from '../common/products';
import { productsForIndustry } from '../common/products';

export interface NotifyInput {
  businessId: string;
  userIds: (string | null | undefined)[];
  type: string;
  title: string;
  body?: string;
  link?: string;
  /** Same key for the same user is only delivered once. */
  dedupeKey?: string;
}

/**
 * In-app notifications (bell icon). Channel-agnostic on purpose: SMS / WhatsApp
 * / email adapters can be added in deliver() once a provider is configured.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService) {}

  async notify(input: NotifyInput, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const userIds = [...new Set(input.userIds.filter((u): u is string => !!u))];
    if (userIds.length === 0) return 0;
    const res = await db.notification.createMany({
      data: userIds.map((userId) => ({
        businessId: input.businessId,
        userId,
        type: input.type,
        title: input.title,
        body: input.body ?? null,
        link: input.link ?? null,
        dedupeKey: input.dedupeKey ?? null,
      })),
      skipDuplicates: true,
    });
    return res.count;
  }

  /** Users holding a role (by slug) in a business — e.g. alert every pharmacist. */
  async usersWithRole(businessId: string, slugs: string[]): Promise<string[]> {
    const rows = await this.prisma.membership.findMany({
      where: { businessId, status: 'ACTIVE', role: { slug: { in: slugs } } },
      select: { userId: true },
    });
    return [...new Set(rows.map((r) => r.userId))];
  }

  list(tenant: TenantContext, user: AuthUser) {
    return this.prisma.notification.findMany({
      where: { businessId: tenant.businessId, userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async unreadCount(tenant: TenantContext, user: AuthUser) {
    return {
      unread: await this.prisma.notification.count({
        where: { businessId: tenant.businessId, userId: user.id, readAt: null },
      }),
    };
  }

  async markRead(tenant: TenantContext, user: AuthUser, id?: string) {
    await this.prisma.notification.updateMany({
      where: { businessId: tenant.businessId, userId: user.id, readAt: null, ...(id ? { id } : {}) },
      data: { readAt: new Date() },
    });
    return { ok: true };
  }
}

/**
 * Background sweep (every minute): appointment reminders and pharmacy alerts
 * for Health OS businesses. Dedupe keys make it idempotent, so restarts or
 * multiple API instances never double-notify.
 */
@Injectable()
export class ReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReminderScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => void this.sweep(), 60_000);
    setTimeout(() => void this.sweep(), 5_000);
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
        if (!productsForIndustry(b.industryKey).includes(HEALTH)) continue;
        await this.appointmentReminders(b.id, b.settings);
        await this.pharmacyAlerts(b.id);
      }
    } catch (err) {
      this.logger.error(`Reminder sweep failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async appointmentReminders(businessId: string, settings: Prisma.JsonValue) {
    const health = ((settings as Record<string, unknown> | null)?.health ?? {}) as { reminderHours?: number[] };
    const hours = health.reminderHours?.length ? health.reminderHours : [24, 2];
    const now = Date.now();
    for (const h of hours) {
      const upcoming = await this.prisma.appointment.findMany({
        where: {
          businessId,
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
          startAt: { gt: new Date(now), lte: new Date(now + h * 3_600_000) },
        },
        include: {
          patient: { select: { name: true, userId: true } },
          doctor: { select: { name: true, userId: true } },
        },
        take: 500,
      });
      for (const a of upcoming) {
        const when = a.startAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
        await this.notifications.notify({
          businessId,
          userIds: [a.patient.userId],
          type: 'appointment.reminder',
          title: `Reminder: appointment with ${a.doctor.name}`,
          body: `${when}${a.reason ? ` · ${a.reason}` : ''}`,
          link: '/portal',
          dedupeKey: `appt:${a.id}:${h}h`,
        });
        await this.notifications.notify({
          businessId,
          userIds: [a.doctor.userId],
          type: 'appointment.reminder',
          title: `Upcoming: ${a.patient.name}`,
          body: when,
          link: '/health/appointments',
          dedupeKey: `appt-doc:${a.id}:${h}h`,
        });
        if (!a.reminderSentAt) {
          await this.prisma.appointment.update({ where: { id: a.id }, data: { reminderSentAt: new Date() } });
        }
      }
    }
  }

  private async pharmacyAlerts(businessId: string) {
    const pharmacists = await this.notifications.usersWithRole(businessId, ['pharmacist', 'owner', 'admin']);
    if (pharmacists.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const in30 = new Date(Date.now() + 30 * 86_400_000);
    const [medicines, expiring] = await Promise.all([
      this.prisma.medicine.findMany({
        where: { businessId, isActive: true, reorderLevel: { gt: 0 } },
        select: { id: true, name: true, reorderLevel: true, batches: { where: { expiryDate: { gte: new Date() } }, select: { quantity: true } } },
      }),
      this.prisma.medicineBatch.findMany({
        where: { businessId, quantity: { gt: 0 }, expiryDate: { lte: in30 } },
        include: { medicine: { select: { name: true } } },
      }),
    ]);
    for (const m of medicines) {
      const stock = m.batches.reduce((s, b) => s + b.quantity, 0);
      if (stock <= m.reorderLevel) {
        await this.notifications.notify({
          businessId,
          userIds: pharmacists,
          type: 'stock.low',
          title: `Low stock: ${m.name}`,
          body: `${stock} left (reorder at ${m.reorderLevel})`,
          link: '/health/pharmacy',
          dedupeKey: `low:${m.id}:${today}`,
        });
      }
    }
    for (const b of expiring) {
      await this.notifications.notify({
        businessId,
        userIds: pharmacists,
        type: 'stock.expiring',
        title: `Expiring soon: ${b.medicine.name} (batch ${b.batchNo})`,
        body: `${b.quantity} units · expires ${b.expiryDate.toISOString().slice(0, 10)}`,
        link: '/health/pharmacy',
        dedupeKey: `exp:${b.id}`,
      });
    }
  }
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(TenantGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.notifications.list(tenant, user);
  }

  @Get('unread')
  unread(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.notifications.unreadCount(tenant, user);
  }

  @Post('read')
  readAll(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.notifications.markRead(tenant, user);
  }

  @Post(':id/read')
  readOne(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(tenant, user, id);
  }
}

@Global()
@Module({
  imports: [RbacModule],
  providers: [NotificationsService, ReminderScheduler],
  controllers: [NotificationsController],
  exports: [NotificationsService],
})
export class NotificationsModule {}
