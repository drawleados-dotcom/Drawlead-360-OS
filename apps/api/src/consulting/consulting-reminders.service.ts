import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { CONFIGURABLE_PRODUCTS, productsForIndustry } from '../common/products';
import type { RecordSchema } from './os-schema';
import { closedKeys, recordRef } from './consulting-records.service';

const DAY_MS = 86_400_000;
const todayUtc = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** "Remind the owner" choices (a record field with key `reminder`) → days before the date. */
const LEAD_DAYS: Record<string, number> = {
  'On the day': 0, '1 day before': 1, '3 days before': 3, '1 week before': 7, '2 weeks before': 14, '1 month before': 30,
};

/**
 * Configurable-OS background sweep (every 30 minutes):
 *  - a record whose `reminder` field is set notifies its owner that many days
 *    before its date (tasks, hearings, filing and tax deadlines…);
 *  - a document with an expiry date notifies whoever uploaded it 30 days
 *    before and on the day it expires.
 * Records without a `reminder` value are left alone, so operations that have
 * no such field behave as before. Dedupe keys make every reminder idempotent
 * across restarts and API instances; a changed date gets a fresh reminder.
 */
@Injectable()
export class ConsultingReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ConsultingReminderScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timer = setInterval(() => void this.sweep(), 30 * 60_000);
    setTimeout(() => void this.sweep(), 37_000);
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
        select: { id: true, industryKey: true },
      });
      const schemas = new Map<string, RecordSchema>();
      for (const m of await this.prisma.osOperationModule.findMany({ where: { kind: 'RECORDS' }, select: { key: true, schema: true } })) {
        if (m.schema) schemas.set(m.key, m.schema as unknown as RecordSchema);
      }
      for (const b of businesses) {
        if (!productsForIndustry(b.industryKey).some((p) => CONFIGURABLE_PRODUCTS.includes(p))) continue;
        try {
          await this.recordReminders(b.id, schemas);
          await this.documentExpiry(b.id);
        } catch (err) {
          this.logger.error(`Reminder sweep failed for ${b.id}: ${(err as Error).message}`);
        }
      }
    } catch (err) {
      this.logger.error(`Reminder sweep failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async recordReminders(businessId: string, schemas: Map<string, RecordSchema>) {
    const today = todayUtc();
    const rows = await this.prisma.csRecord.findMany({
      where: { businessId, ownerUserId: { not: null }, dueDate: { gte: today, lte: new Date(today.getTime() + 31 * DAY_MS) } },
      select: { id: true, moduleKey: true, number: true, title: true, status: true, dueDate: true, ownerUserId: true, data: true },
      take: 5000,
    });
    for (const r of rows) {
      const data = r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : {};
      const lead = typeof data.reminder === 'string' ? LEAD_DAYS[data.reminder] : undefined;
      const schema = schemas.get(r.moduleKey);
      if (lead === undefined || !schema || closedKeys(schema).includes(r.status)) continue;
      const due = r.dueDate!;
      if (today.getTime() < due.getTime() - lead * DAY_MS) continue;
      const days = Math.round((due.getTime() - today.getTime()) / DAY_MS);
      await this.notifications.notify({
        businessId,
        userIds: [r.ownerUserId],
        type: 'consulting.record.reminder',
        title: `${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}: ${r.title}`,
        body: `${recordRef(schema, r.number)} · ${schema.dueLabel ?? 'Due'} ${isoDay(due)}`,
        link: `/consulting/m/${r.moduleKey}?open=${r.id}`,
        dedupeKey: `cs-due:${r.id}:${isoDay(due)}:${lead}`,
      });
    }
  }

  private async documentExpiry(businessId: string) {
    const today = todayUtc();
    const docs = await this.prisma.csDocument.findMany({
      where: { businessId, uploadedById: { not: null }, expiresOn: { gte: today, lte: new Date(today.getTime() + 30 * DAY_MS) } },
      select: { id: true, title: true, expiresOn: true, uploadedById: true },
      take: 2000,
    });
    for (const d of docs) {
      const day = d.expiresOn!.getTime() === today.getTime();
      await this.notifications.notify({
        businessId,
        userIds: [d.uploadedById],
        type: 'consulting.document.expiry',
        title: day ? `Expires today: ${d.title}` : `Expires on ${isoDay(d.expiresOn!)}: ${d.title}`,
        body: 'Renew or replace the document before it lapses.',
        link: `/consulting/documents?open=${d.id}`,
        dedupeKey: `cs-doc-exp:${d.id}:${isoDay(d.expiresOn!)}:${day ? 0 : 30}`,
      });
    }
  }
}
