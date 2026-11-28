import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { RETAIL, productsForIndustry } from '../common/products';
import { DAY_MS, RetailSettings, isoDay, num, r2, readSettings, todayUtc } from './retail-common';
import { PromotionsService } from './promotions.service';

const STOCK_ROLES = ['owner', 'admin', 'store-manager', 'inventory-manager', 'branch-manager'];
const MONEY_ROLES = ['owner', 'admin', 'store-manager', 'accountant'];
const PURCHASE_ROLES = ['owner', 'admin', 'store-manager', 'purchase-manager'];

/**
 * Retail OS background sweep (every 15 minutes; scheduled campaigns every
 * minute). Dedupe keys make each alert idempotent across restarts / instances:
 *   - low stock and out of stock (per variant & location, once a day);
 *   - batches expiring within the alert window, and expired ones;
 *   - confirmed orders unpaid for 3+ days;
 *   - purchase orders past their expected date;
 *   - WhatsApp campaigns whose scheduled time has come.
 */
@Injectable()
export class RetailScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('RetailScheduler');
  private timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly promotions: PromotionsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true') return;
    this.timers.push(setInterval(() => void this.sweep(), 15 * 60_000), setInterval(() => void this.campaigns(), 60_000));
    this.timers.push(setTimeout(() => void this.sweep(), 37_000) as unknown as NodeJS.Timeout);
  }

  onModuleDestroy() {
    this.timers.forEach((t) => clearInterval(t));
  }

  private async retailBusinesses() {
    const rows = await this.prisma.business.findMany({ where: { status: 'ACTIVE', industryKey: { startsWith: 'retail.' } }, select: { id: true, industryKey: true, settings: true } });
    return rows.filter((b) => productsForIndustry(b.industryKey).includes(RETAIL));
  }

  async campaigns() {
    const due = await this.prisma.retailCampaign.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } }, select: { id: true, businessId: true } });
    for (const c of due) {
      try {
        await this.promotions.send(c.businessId, c.id, null);
      } catch (e) {
        this.logger.error(`Campaign ${c.id}: ${(e as Error).message}`);
        await this.prisma.retailCampaign.update({ where: { id: c.id }, data: { status: 'CANCELLED' } }).catch(() => undefined);
      }
    }
  }

  async sweep() {
    if (this.running) return;
    this.running = true;
    try {
      for (const b of await this.retailBusinesses()) {
        try {
          await this.forBusiness(b.id, readSettings(b.settings));
        } catch (e) {
          this.logger.error(`Retail sweep failed for ${b.id}: ${(e as Error).message}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  private async forBusiness(businessId: string, s: RetailSettings) {
    const today = todayUtc();
    const key = isoDay(today);
    const [stockTeam, money, purchase] = await Promise.all([
      this.notifications.usersWithRole(businessId, STOCK_ROLES),
      this.notifications.usersWithRole(businessId, MONEY_ROLES),
      this.notifications.usersWithRole(businessId, PURCHASE_ROLES),
    ]);

    if (s.notify.lowStock || s.notify.outOfStock) {
      const rows = await this.prisma.$queryRaw<{ variantId: string; locationId: string; product: string; variant: string; location: string; avail: number; reorder: number; managerUserId: string | null }[]>`
        SELECT v."id" AS "variantId", l."id" AS "locationId", p."name" AS product, v."name" AS variant, l."name" AS location, l."managerUserId",
               (COALESCE(st."onHand", 0) - COALESCE(st."reserved", 0))::float AS avail, v."reorderLevel"::float AS reorder
        FROM "retail_stock" st
        JOIN "retail_variants" v ON v."id" = st."variantId" AND v."active" = true
        JOIN "retail_products" p ON p."id" = v."productId" AND p."status" = 'ACTIVE'
        JOIN "retail_locations" l ON l."id" = st."locationId" AND l."active" = true
        WHERE st."businessId" = ${businessId}::uuid AND st."onHand" - st."reserved" <= v."reorderLevel"
        LIMIT 300`;
      for (const r of rows) {
        const out = r.avail <= 0;
        if (out ? !s.notify.outOfStock : !s.notify.lowStock) continue;
        const name = `${r.product}${r.variant !== 'Default' ? ` (${r.variant})` : ''}`;
        await this.notifications.notify({
          businessId,
          userIds: [...stockTeam, r.managerUserId],
          type: out ? 'retail.stock.out' : 'retail.stock.low',
          title: out ? `Out of stock: ${name}` : `Low stock: ${name}`,
          body: `${r.location}: ${r2(r.avail)} left (reorder at ${r2(r.reorder)})`,
          link: `/retail/inventory?view=${out ? 'out' : 'low'}`,
          dedupeKey: `retail:stock:${out ? 'out' : 'low'}:${r.variantId}:${r.locationId}:${key}`,
        });
      }
    }

    if (s.notify.expiry) {
      const soon = new Date(today.getTime() + s.stock.expiryAlertDays * DAY_MS);
      const batches = await this.prisma.retailBatch.findMany({
        where: { businessId, quantity: { gt: 0 }, expiryDate: { lte: soon } },
        take: 200,
        include: { variant: { select: { name: true, product: { select: { name: true } } } }, location: { select: { name: true } } },
      });
      for (const b of batches) {
        const expired = b.expiryDate! < today;
        await this.notifications.notify({
          businessId,
          userIds: stockTeam,
          type: 'retail.stock.expiring',
          title: `${expired ? 'Expired' : 'Expiring'}: ${b.variant.product.name} batch ${b.batchNo}`,
          body: `${b.location.name}: ${num(b.quantity)} units, expiry ${isoDay(b.expiryDate!)}`,
          link: '/retail/inventory?tab=batches',
          dedupeKey: `retail:batch:${b.id}:${expired ? 'expired' : 'soon'}`,
        });
      }
    }

    if (s.notify.pendingPayments) {
      const unpaid = await this.prisma.retailOrder.findMany({
        where: { businessId, status: { notIn: ['DRAFT', 'CANCELLED'] }, paymentStatus: { in: ['UNPAID', 'PARTIAL'] }, confirmedAt: { lt: new Date(Date.now() - 3 * DAY_MS) } },
        take: 100,
        select: { id: true, number: true, customerName: true, total: true, amountPaid: true },
      });
      for (const o of unpaid) {
        await this.notifications.notify({
          businessId,
          userIds: money,
          type: 'retail.payment.pending',
          title: `Payment pending: ${o.number}`,
          body: `${o.customerName ?? 'Customer'} owes ${r2(num(o.total) - num(o.amountPaid))}`,
          link: `/retail/orders/${o.id}`,
          dedupeKey: `retail:unpaid:${o.id}:${isoDay(new Date(Math.floor(Date.now() / (7 * DAY_MS)) * 7 * DAY_MS))}`,
        });
      }
    }

    if (s.notify.purchases) {
      const late = await this.prisma.retailPurchaseOrder.findMany({ where: { businessId, status: { in: ['ORDERED', 'PARTIALLY_RECEIVED'] }, expectedDate: { lt: today } }, take: 50, include: { supplier: { select: { name: true } } } });
      for (const p of late) {
        await this.notifications.notify({
          businessId,
          userIds: purchase,
          type: 'retail.purchase.late',
          title: `Purchase order ${p.number} is late`,
          body: `${p.supplier.name}, expected ${isoDay(p.expectedDate!)}`,
          link: `/retail/purchases?po=${p.id}`,
          dedupeKey: `retail:po-late:${p.id}:${key}`,
        });
      }
    }
  }
}
