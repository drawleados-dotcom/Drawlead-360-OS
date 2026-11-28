import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RetailMoveType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DAY_MS, NO_MATCH, RetailAudit, TX, day, istRange, loadSettings, locationFilter, nextCode, num, r2, r3, retailScope, retryOnCodeClash, todayUtc, userNames } from './retail-common';
import { add, deduct, drawBatches, putBatch, receiveSerials, returnSerials, setCounted } from './stock';
import { AdjustDto, BatchesQuery, MovementsQuery, SerialsQuery, StockQuery, TransferDto } from './retail.dto';
import { FRACTIONAL_UNITS, assertLocation } from './sales-core';

type Tx = Prisma.TransactionClient;

/**
 * Inventory: stock per variant per store / warehouse (on hand, held by
 * orders, available), adjustments & stock counts, transfers, batches with
 * expiry, serial numbers, movement history and valuation at cost.
 */
@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
  ) {}

  async stock(tenant: TenantContext, user: AuthUser, q: StockQuery) {
    const scope = await retailScope(this.prisma, tenant, user);
    const page = q.page ?? 1;
    const size = q.pageSize ?? 50;
    const locations = await this.prisma.retailLocation.findMany({ where: { businessId: tenant.businessId, active: true, ...locationFilter(scope) }, orderBy: [{ type: 'asc' }, { name: 'asc' }], select: { id: true, name: true, code: true, type: true } });
    const locIds = q.locationId ? [q.locationId] : locations.map((l) => l.id);
    const term = q.q?.trim();
    const where: Prisma.RetailVariantWhereInput = {
      businessId: tenant.businessId, active: true, product: { status: { not: 'ARCHIVED' }, ...(q.categoryId ? { OR: [{ categoryId: q.categoryId }, { category: { parentId: q.categoryId } }] } : {}) },
      ...(term ? { OR: [{ sku: { contains: term, mode: 'insensitive' } }, { barcode: term }, { name: { contains: term, mode: 'insensitive' } }, { product: { name: { contains: term, mode: 'insensitive' } } }] } : {}),
    };
    if (q.view && q.view !== 'all') {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT v."id" FROM "retail_variants" v
        LEFT JOIN (SELECT "variantId", SUM("onHand") AS oh, SUM("reserved") AS rs FROM "retail_stock" WHERE "locationId" = ANY(${locIds.length ? locIds : [NO_MATCH]}::uuid[]) GROUP BY "variantId") s ON s."variantId" = v."id"
        WHERE v."businessId" = ${tenant.businessId}::uuid AND v."active" = true AND ${
          q.view === 'out' ? Prisma.sql`COALESCE(s.oh, 0) - COALESCE(s.rs, 0) <= 0`
            : q.view === 'reserved' ? Prisma.sql`COALESCE(s.rs, 0) > 0`
              : Prisma.sql`COALESCE(s.oh, 0) - COALESCE(s.rs, 0) <= v."reorderLevel"`
        }`;
      where.id = { in: rows.length ? rows.map((r) => r.id) : [NO_MATCH] };
    }
    const [variants, total] = await Promise.all([
      this.prisma.retailVariant.findMany({
        where,
        orderBy: [{ product: { name: 'asc' } }, { sortOrder: 'asc' }],
        skip: (page - 1) * size,
        take: size,
        include: { product: { select: { id: true, name: true, unit: true, trackBatches: true, trackSerials: true, category: { select: { name: true } } } } },
      }),
      this.prisma.retailVariant.count({ where }),
    ]);
    const stock = await this.prisma.retailStock.findMany({ where: { variantId: { in: variants.map((v) => v.id) }, locationId: { in: locIds.length ? locIds : [NO_MATCH] } } });
    const rows = variants.map((v) => {
      const per = locIds.map((lid) => {
        const s = stock.find((x) => x.variantId === v.id && x.locationId === lid);
        return { locationId: lid, onHand: num(s?.onHand), reserved: num(s?.reserved), available: r3(num(s?.onHand) - num(s?.reserved)) };
      });
      const onHand = r3(per.reduce((a, p) => a + p.onHand, 0));
      const reserved = r3(per.reduce((a, p) => a + p.reserved, 0));
      const available = r3(onHand - reserved);
      return {
        variantId: v.id, productId: v.productId, product: v.product.name, variant: v.name, sku: v.sku, barcode: v.barcode, unit: v.product.unit, category: v.product.category?.name ?? null,
        trackBatches: v.product.trackBatches, trackSerials: v.product.trackSerials, reorderLevel: num(v.reorderLevel), cost: num(v.purchasePrice), price: num(v.sellingPrice),
        onHand, reserved, available, value: r2(onHand * num(v.purchasePrice)),
        state: available <= 0 ? 'OUT' : available <= num(v.reorderLevel) ? 'LOW' : 'OK',
        locations: per,
      };
    });
    return { page, pages: Math.max(1, Math.ceil(total / size)), total, locations, rows, summary: await this.summary(tenant.businessId, locIds) };
  }

  /** Valuation and alert counts across the given locations. */
  async summary(businessId: string, locIds: string[]) {
    const ids = locIds.length ? locIds : [NO_MATCH];
    const [val] = await this.prisma.$queryRaw<{ cost: Prisma.Decimal | null; retail: Prisma.Decimal | null; units: Prisma.Decimal | null; skus: bigint }[]>`
      SELECT SUM(s."onHand" * v."purchasePrice") AS cost, SUM(s."onHand" * v."sellingPrice") AS retail, SUM(s."onHand") AS units, COUNT(DISTINCT s."variantId") FILTER (WHERE s."onHand" > 0) AS skus
      FROM "retail_stock" s JOIN "retail_variants" v ON v."id" = s."variantId"
      WHERE s."businessId" = ${businessId}::uuid AND s."locationId" = ANY(${ids}::uuid[])`;
    const [alerts] = await this.prisma.$queryRaw<{ low: bigint; out: bigint }[]>`
      SELECT COUNT(*) FILTER (WHERE COALESCE(x.avail, 0) <= v."reorderLevel" AND COALESCE(x.avail, 0) > 0) AS low,
             COUNT(*) FILTER (WHERE COALESCE(x.avail, 0) <= 0) AS out
      FROM "retail_variants" v
      JOIN "retail_products" p ON p."id" = v."productId" AND p."status" = 'ACTIVE'
      LEFT JOIN (SELECT "variantId", SUM("onHand" - "reserved") AS avail FROM "retail_stock" WHERE "locationId" = ANY(${ids}::uuid[]) GROUP BY "variantId") x ON x."variantId" = v."id"
      WHERE v."businessId" = ${businessId}::uuid AND v."active" = true`;
    const soon = new Date(todayUtc().getTime() + (await loadSettings(this.prisma, businessId)).stock.expiryAlertDays * DAY_MS);
    const expiring = await this.prisma.retailBatch.count({ where: { businessId, locationId: { in: ids }, quantity: { gt: 0 }, expiryDate: { lte: soon } } });
    return {
      costValue: r2(num(val?.cost)), retailValue: r2(num(val?.retail)), units: r3(num(val?.units)), skusInStock: Number(val?.skus ?? 0),
      lowStock: Number(alerts?.low ?? 0), outOfStock: Number(alerts?.out ?? 0), expiringBatches: expiring,
    };
  }

  // ── Adjustments ─────────────────────────────────────────────────────────────
  async adjust(tenant: TenantContext, user: AuthUser, dto: AdjustDto, meta: RequestMeta) {
    const scope = await retailScope(this.prisma, tenant, user);
    await assertLocation(this.prisma, tenant.businessId, dto.locationId, scope.locationIds);
    const variants = await this.prisma.retailVariant.findMany({ where: { businessId: tenant.businessId, id: { in: dto.items.map((i) => i.variantId) } }, include: { product: true } });
    if (variants.length !== new Set(dto.items.map((i) => i.variantId)).size) throw new BadRequestException('Product variant does not belong to this business');
    const vm = new Map(variants.map((v) => [v.id, v]));
    const results = await this.prisma.$transaction(async (tx) => {
      const out = [];
      for (const it of dto.items) {
        const v = vm.get(it.variantId)!;
        if (!FRACTIONAL_UNITS.has(v.product.unit) && Math.round(it.quantity) !== it.quantity) throw new BadRequestException(`${v.product.name}: whole ${v.product.unit} only`);
        const k = { businessId: tenant.businessId, variantId: v.id, locationId: dto.locationId };
        const reason = it.reason ?? (it.mode === 'SET' ? 'COUNT' : 'OTHER');
        const type: RetailMoveType = reason === 'OPENING' ? 'OPENING' : reason === 'DAMAGE' || reason === 'EXPIRED' || reason === 'THEFT' ? 'DAMAGE' : 'ADJUSTMENT';
        const ref = { type, refType: 'ADJUSTMENT', note: [reasonLabel(reason), dto.note].filter(Boolean).join(' · '), userId: user.id, unitCost: num(v.purchasePrice), batchNo: it.batchNo ?? null };
        const serials = (it.serials ?? []).map((x) => x.trim()).filter(Boolean);
        let after: number;
        if (it.mode === 'ADD') {
          if (v.product.trackSerials) {
            if (serials.length !== it.quantity) throw new BadRequestException(`${v.product.name}: enter ${it.quantity} serial number(s)`);
            await receiveSerials(tx, k, serials);
          }
          after = await add(tx, k, it.quantity, ref);
          if (v.product.trackBatches) await putBatch(tx, k, it.batchNo?.trim() || 'ADJUSTED', it.quantity, { expiryDate: it.expiryDate ? day(it.expiryDate) : null, costPrice: num(v.purchasePrice) });
        } else if (it.mode === 'REMOVE') {
          if (v.product.trackSerials) {
            if (serials.length !== it.quantity) throw new BadRequestException(`${v.product.name}: enter the ${it.quantity} serial number(s) being removed`);
            await this.removeSerials(tx, tenant.businessId, v.id, dto.locationId, serials, reason);
          }
          after = await deduct(tx, k, it.quantity, false, ref);
          if (v.product.trackBatches) await drawBatches(tx, k, it.quantity, it.batchNo);
        } else {
          if (v.product.trackSerials) throw new BadRequestException(`${v.product.name} is serial-numbered: add or remove specific serial numbers instead of setting a count`);
          const cur = await tx.retailStock.findUnique({ where: { variantId_locationId: { variantId: v.id, locationId: dto.locationId } } });
          const before = num(cur?.onHand);
          after = await setCounted(tx, k, it.quantity, ref);
          if (v.product.trackBatches) {
            const diff = r3(it.quantity - before);
            if (diff > 0) await putBatch(tx, k, it.batchNo?.trim() || 'COUNT', diff, { expiryDate: it.expiryDate ? day(it.expiryDate) : null });
            else if (diff < 0) await drawBatches(tx, k, -diff, it.batchNo);
          }
        }
        out.push({ variantId: v.id, sku: v.sku, onHand: after });
      }
      return out;
    }, TX);
    await this.audit.log(tenant, user, 'RetailStock', 'retail.stock.adjusted', dto.locationId, meta, { items: dto.items.length, note: dto.note ?? null });
    return { results };
  }

  private async removeSerials(tx: Tx, businessId: string, variantId: string, locationId: string, serials: string[], reason: string) {
    const rows = await tx.retailSerial.findMany({ where: { businessId, variantId, serialNo: { in: serials } } });
    for (const s of serials) {
      const r = rows.find((x) => x.serialNo === s);
      if (!r || r.status !== 'IN_STOCK' || r.locationId !== locationId) throw new ConflictException(`Serial ${s} is not in stock here`);
    }
    await tx.retailSerial.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: 'DEFECTIVE', locationId: reason === 'THEFT' ? null : locationId } });
  }

  // ── Transfers ───────────────────────────────────────────────────────────────
  async transfers(tenant: TenantContext, status?: string) {
    const rows = await this.prisma.retailStockTransfer.findMany({
      where: { businessId: tenant.businessId, ...(status ? { status: status as 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED' } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { items: true },
    });
    const locs = await this.prisma.retailLocation.findMany({ where: { businessId: tenant.businessId }, select: { id: true, name: true } });
    const lm = new Map(locs.map((l) => [l.id, l.name]));
    const variants = await this.prisma.retailVariant.findMany({ where: { id: { in: rows.flatMap((r) => r.items.map((i) => i.variantId)) } }, select: { id: true, name: true, sku: true, product: { select: { name: true, unit: true } } } });
    const vm = new Map(variants.map((v) => [v.id, v]));
    const names = await userNames(this.prisma, rows.flatMap((r) => [r.createdByUserId, r.receivedByUserId]));
    return rows.map((r) => ({
      ...r,
      from: lm.get(r.fromLocationId) ?? '—',
      to: lm.get(r.toLocationId) ?? '—',
      createdBy: r.createdByUserId ? names.get(r.createdByUserId) ?? null : null,
      receivedBy: r.receivedByUserId ? names.get(r.receivedByUserId) ?? null : null,
      items: r.items.map((i) => ({ ...i, product: vm.get(i.variantId)?.product.name ?? '—', variant: vm.get(i.variantId)?.name ?? '', sku: vm.get(i.variantId)?.sku ?? '', unit: vm.get(i.variantId)?.product.unit ?? 'pcs' })),
    }));
  }

  /** Sends stock out of one location (in transit) and, optionally, receives it straight away. */
  async transfer(tenant: TenantContext, user: AuthUser, dto: TransferDto, meta: RequestMeta) {
    if (dto.fromLocationId === dto.toLocationId) throw new BadRequestException('Choose two different locations');
    const scope = await retailScope(this.prisma, tenant, user);
    await assertLocation(this.prisma, tenant.businessId, dto.fromLocationId, scope.locationIds);
    await assertLocation(this.prisma, tenant.businessId, dto.toLocationId, null);
    const variants = await this.prisma.retailVariant.findMany({ where: { businessId: tenant.businessId, id: { in: dto.items.map((i) => i.variantId) } }, include: { product: true } });
    if (variants.length !== new Set(dto.items.map((i) => i.variantId)).size) throw new BadRequestException('Product variant does not belong to this business');
    const vm = new Map(variants.map((v) => [v.id, v]));
    const t = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const number = await nextCode('TRF-', 4, () => tx.retailStockTransfer.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailStockTransfer.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        const tr = await tx.retailStockTransfer.create({ data: { businessId: tenant.businessId, number, fromLocationId: dto.fromLocationId, toLocationId: dto.toLocationId, note: dto.note ?? null, createdByUserId: user.id } });
        for (const it of dto.items) {
          const v = vm.get(it.variantId)!;
          if (!FRACTIONAL_UNITS.has(v.product.unit) && Math.round(it.quantity) !== it.quantity) throw new BadRequestException(`${v.product.name}: whole ${v.product.unit} only`);
          const k = { businessId: tenant.businessId, variantId: v.id, locationId: dto.fromLocationId };
          let serials: string[] = [];
          if (v.product.trackSerials) {
            serials = (it.serials ?? []).map((s) => s.trim()).filter(Boolean);
            if (serials.length !== it.quantity) throw new BadRequestException(`${v.product.name}: scan the ${it.quantity} serial number(s) being sent`);
            const rows = await tx.retailSerial.findMany({ where: { variantId: v.id, serialNo: { in: serials } } });
            if (rows.length !== serials.length || rows.some((r) => r.status !== 'IN_STOCK' || r.locationId !== dto.fromLocationId)) throw new ConflictException(`${v.product.name}: a serial number is not in stock at the sending location`);
            await tx.retailSerial.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: 'RESERVED', locationId: null } });
          }
          await deduct(tx, k, it.quantity, false, { type: 'TRANSFER_OUT', refType: 'TRANSFER', refId: tr.id, refNumber: number, userId: user.id, unitCost: num(v.purchasePrice), batchNo: it.batchNo ?? null });
          const picks = v.product.trackBatches ? await drawBatches(tx, k, it.quantity, it.batchNo) : [];
          await tx.retailStockTransferItem.create({ data: { businessId: tenant.businessId, transferId: tr.id, variantId: v.id, quantity: it.quantity, batchNo: picks.map((p) => `${p.batchNo}:${p.quantity}:${p.expiryDate ?? ''}`).join('|') || it.batchNo || null, serials } });
        }
        return tr;
      }, TX),
    );
    await this.audit.log(tenant, user, 'RetailStockTransfer', 'retail.transfer.sent', t.id, meta, { number: t.number, items: dto.items.length });
    if (dto.receiveNow) return this.receiveTransfer(tenant, user, t.id, meta);
    return t;
  }

  async receiveTransfer(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const t = await this.prisma.retailStockTransfer.findFirst({ where: { id, businessId: tenant.businessId }, include: { items: true } });
    if (!t) throw new NotFoundException('Transfer not found');
    if (t.status !== 'IN_TRANSIT') throw new ConflictException('This transfer is already closed');
    const scope = await retailScope(this.prisma, tenant, user);
    if (scope.locationIds && !scope.locationIds.includes(t.toLocationId)) throw new BadRequestException('Only the receiving branch can receive this transfer');
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.retailStockTransfer.updateMany({ where: { id, status: 'IN_TRANSIT' }, data: { status: 'RECEIVED', receivedAt: new Date(), receivedByUserId: user.id } });
      if (!claimed.count) throw new ConflictException('This transfer was just received by someone else');
      await this.landTransfer(tx, t, t.toLocationId, 'TRANSFER_IN', user.id);
    }, TX);
    await this.audit.log(tenant, user, 'RetailStockTransfer', 'retail.transfer.received', id, meta);
    return (await this.transfers(tenant)).find((x) => x.id === id);
  }

  async cancelTransfer(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const t = await this.prisma.retailStockTransfer.findFirst({ where: { id, businessId: tenant.businessId }, include: { items: true } });
    if (!t) throw new NotFoundException('Transfer not found');
    if (t.status !== 'IN_TRANSIT') throw new ConflictException('This transfer is already closed');
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.retailStockTransfer.updateMany({ where: { id, status: 'IN_TRANSIT' }, data: { status: 'CANCELLED' } });
      if (!claimed.count) throw new ConflictException('This transfer was just closed by someone else');
      // Stock goes back to where it came from.
      await this.landTransfer(tx, t, t.fromLocationId, 'TRANSFER_IN', user.id, 'Transfer cancelled');
    }, TX);
    await this.audit.log(tenant, user, 'RetailStockTransfer', 'retail.transfer.cancelled', id, meta);
    return { ok: true };
  }

  private async landTransfer(tx: Tx, t: { id: string; number: string; businessId: string; items: { variantId: string; quantity: Prisma.Decimal; batchNo: string | null; serials: Prisma.JsonValue }[] }, locationId: string, type: RetailMoveType, userId: string, note?: string) {
    for (const it of t.items) {
      const v = await tx.retailVariant.findUniqueOrThrow({ where: { id: it.variantId }, select: { purchasePrice: true, product: { select: { trackBatches: true } } } });
      const k = { businessId: t.businessId, variantId: it.variantId, locationId };
      await add(tx, k, num(it.quantity), { type, refType: 'TRANSFER', refId: t.id, refNumber: t.number, userId, unitCost: num(v.purchasePrice), note: note ?? null });
      const serials = (it.serials as string[]) ?? [];
      if (serials.length) await tx.retailSerial.updateMany({ where: { variantId: it.variantId, serialNo: { in: serials } }, data: { status: 'IN_STOCK', locationId } });
      if (v.product.trackBatches) {
        const parts = (it.batchNo ?? '').split('|').filter(Boolean).map((p) => p.split(':'));
        if (parts.length && parts[0].length === 3) {
          for (const [batchNo, qty, exp] of parts) await putBatch(tx, k, batchNo, Number(qty), { expiryDate: exp ? day(exp) : null });
        } else await putBatch(tx, k, it.batchNo || 'TRANSFER', num(it.quantity));
      }
    }
  }

  // ── History, batches, serials ───────────────────────────────────────────────
  async movements(tenant: TenantContext, q: MovementsQuery) {
    const page = q.page ?? 1;
    const size = q.pageSize ?? 50;
    const range = q.from || q.to ? istRange(q.from, q.to) : null;
    const where: Prisma.RetailStockMovementWhereInput = {
      businessId: tenant.businessId,
      ...(q.variantId ? { variantId: q.variantId } : {}),
      ...(q.locationId ? { locationId: q.locationId } : {}),
      ...(q.type ? { type: q.type as RetailMoveType } : {}),
      ...(range ? { createdAt: { gte: range.from, lt: range.to } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.retailStockMovement.findMany({
        where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * size, take: size,
        include: { variant: { select: { name: true, sku: true, product: { select: { name: true, unit: true } } } }, location: { select: { name: true } } },
      }),
      this.prisma.retailStockMovement.count({ where }),
    ]);
    const names = await userNames(this.prisma, rows.map((r) => r.userId));
    return { page, pages: Math.max(1, Math.ceil(total / size)), total, rows: rows.map((r) => ({ ...r, by: r.userId ? names.get(r.userId) ?? null : null })) };
  }

  async batches(tenant: TenantContext, q: BatchesQuery) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    const today = todayUtc();
    const soon = new Date(today.getTime() + s.stock.expiryAlertDays * DAY_MS);
    const rows = await this.prisma.retailBatch.findMany({
      where: {
        businessId: tenant.businessId, quantity: { gt: 0 }, ...(q.locationId ? { locationId: q.locationId } : {}),
        ...(q.view === 'expired' ? { expiryDate: { lt: today } } : q.view === 'expiring' ? { expiryDate: { gte: today, lte: soon } } : {}),
      },
      orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }],
      take: 500,
      include: { variant: { select: { name: true, sku: true, product: { select: { name: true, unit: true } } } }, location: { select: { name: true } } },
    });
    return rows.map((b) => ({ ...b, daysLeft: b.expiryDate ? Math.round((b.expiryDate.getTime() - today.getTime()) / DAY_MS) : null, value: r2(num(b.quantity) * num(b.costPrice)) }));
  }

  async serials(tenant: TenantContext, q: SerialsQuery) {
    const rows = await this.prisma.retailSerial.findMany({
      where: { businessId: tenant.businessId, ...(q.status ? { status: q.status as 'IN_STOCK' } : {}), ...(q.variantId ? { variantId: q.variantId } : {}), ...(q.q ? { serialNo: { contains: q.q.trim(), mode: 'insensitive' } } : {}) },
      orderBy: { updatedAt: 'desc' },
      take: 300,
      include: { variant: { select: { name: true, sku: true, product: { select: { name: true } } } }, location: { select: { name: true } } },
    });
    const items = await this.prisma.retailOrderItem.findMany({ where: { id: { in: rows.map((r) => r.orderItemId).filter((x): x is string => !!x) } }, select: { id: true, order: { select: { id: true, number: true, customerName: true, completedAt: true } } } });
    const im = new Map(items.map((i) => [i.id, i.order]));
    return rows.map((r) => ({ ...r, order: r.orderItemId ? im.get(r.orderItemId) ?? null : null }));
  }

  /** Marks a defective serial resaleable again (after repair) or back in stock. */
  async restoreSerial(tenant: TenantContext, user: AuthUser, id: string, locationId: string, meta: RequestMeta) {
    const s = await this.prisma.retailSerial.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Serial not found');
    if (s.status !== 'DEFECTIVE' && s.status !== 'RETURNED') throw new ConflictException('Only defective / returned units can be put back');
    await this.prisma.$transaction(async (tx) => {
      await returnSerials(tx, tenant.businessId, s.variantId, locationId, [s.serialNo], true);
      const v = await tx.retailVariant.findUniqueOrThrow({ where: { id: s.variantId }, select: { purchasePrice: true } });
      await add(tx, { businessId: tenant.businessId, variantId: s.variantId, locationId }, 1, { type: 'ADJUSTMENT', refType: 'ADJUSTMENT', note: `Serial ${s.serialNo} back in stock`, userId: user.id, unitCost: num(v.purchasePrice) });
    }, TX);
    await this.audit.log(tenant, user, 'RetailSerial', 'retail.serial.restored', id, meta);
    return { ok: true };
  }
}

function reasonLabel(r: string) {
  return ({ COUNT: 'Stock count', DAMAGE: 'Damaged', EXPIRED: 'Expired', THEFT: 'Theft / loss', FOUND: 'Found', OPENING: 'Opening stock', OTHER: 'Adjustment' } as Record<string, string>)[r] ?? r;
}
