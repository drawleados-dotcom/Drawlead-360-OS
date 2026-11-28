/**
 * Retail OS stock engine. Every change to on-hand / reserved quantity is one
 * conditional SQL UPDATE, so two tills selling the last unit at the same time
 * cannot both succeed (the second update matches no row and is refused). The
 * CHECK constraint on retail_stock (onHand >= 0, 0 <= reserved <= onHand) is the
 * last line of defence. Must be called inside a transaction (Prisma tx client).
 */
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma, RetailMoveType } from '@prisma/client';
import { num, r3 } from './retail-common';

type Tx = Prisma.TransactionClient;

export interface StockKey {
  businessId: string;
  variantId: string;
  locationId: string;
}

export interface MoveRef {
  type: RetailMoveType;
  refType?: string;
  refId?: string | null;
  refNumber?: string | null;
  note?: string | null;
  userId?: string | null;
  unitCost?: number;
  batchNo?: string | null;
}

const q = (n: number) => r3(n).toFixed(3);

async function ensureRow(tx: Tx, k: StockKey) {
  await tx.$executeRaw`
    INSERT INTO "retail_stock" ("id", "businessId", "variantId", "locationId", "onHand", "reserved", "updatedAt")
    VALUES (gen_random_uuid(), ${k.businessId}::uuid, ${k.variantId}::uuid, ${k.locationId}::uuid, 0, 0, now())
    ON CONFLICT ("variantId", "locationId") DO NOTHING`;
}

async function available(tx: Tx, k: StockKey): Promise<number> {
  const row = await tx.retailStock.findUnique({ where: { variantId_locationId: { variantId: k.variantId, locationId: k.locationId } }, select: { onHand: true, reserved: true } });
  return row ? r3(num(row.onHand) - num(row.reserved)) : 0;
}

async function label(tx: Tx, variantId: string) {
  const v = await tx.retailVariant.findUnique({ where: { id: variantId }, select: { name: true, sku: true, product: { select: { name: true } } } });
  return v ? `${v.product.name}${v.name !== 'Default' ? ` (${v.name})` : ''}` : 'This item';
}

async function shortage(tx: Tx, k: StockKey, wanted: number): Promise<never> {
  const have = await available(tx, k);
  throw new ConflictException(`${await label(tx, k.variantId)}: only ${have} available, ${r3(wanted)} needed`);
}

async function move(tx: Tx, k: StockKey, quantity: number, balanceAfter: number, ref: MoveRef) {
  await tx.retailStockMovement.create({
    data: {
      businessId: k.businessId,
      variantId: k.variantId,
      locationId: k.locationId,
      type: ref.type,
      quantity: q(quantity),
      balanceAfter: q(balanceAfter),
      unitCost: (ref.unitCost ?? 0).toFixed(2),
      batchNo: ref.batchNo ?? null,
      refType: ref.refType ?? null,
      refId: ref.refId ?? null,
      refNumber: ref.refNumber ?? null,
      note: ref.note ?? null,
      userId: ref.userId ?? null,
    },
  });
}

/** Holds stock for an order. Refused when not enough is available. */
export async function reserve(tx: Tx, k: StockKey, qty: number) {
  if (qty <= 0) return;
  await ensureRow(tx, k);
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "retail_stock" SET "reserved" = "reserved" + ${q(qty)}::numeric, "updatedAt" = now()
    WHERE "variantId" = ${k.variantId}::uuid AND "locationId" = ${k.locationId}::uuid
      AND "onHand" - "reserved" >= ${q(qty)}::numeric
    RETURNING "id"`;
  if (!rows.length) await shortage(tx, k, qty);
}

/** Gives held stock back (order cancelled or edited). */
export async function release(tx: Tx, k: StockKey, qty: number) {
  if (qty <= 0) return;
  await tx.$executeRaw`
    UPDATE "retail_stock" SET "reserved" = GREATEST("reserved" - ${q(qty)}::numeric, 0), "updatedAt" = now()
    WHERE "variantId" = ${k.variantId}::uuid AND "locationId" = ${k.locationId}::uuid`;
}

/**
 * Takes stock off the shelf. `fromReserved`: the order already holds it (the
 * hold is converted); otherwise free stock must be available (POS sale).
 */
export async function deduct(tx: Tx, k: StockKey, qty: number, fromReserved: boolean, ref: MoveRef): Promise<number> {
  if (qty <= 0) return 0;
  await ensureRow(tx, k);
  const rows = fromReserved
    ? await tx.$queryRaw<{ onHand: Prisma.Decimal }[]>`
        UPDATE "retail_stock" SET "onHand" = "onHand" - ${q(qty)}::numeric, "reserved" = "reserved" - ${q(qty)}::numeric, "updatedAt" = now()
        WHERE "variantId" = ${k.variantId}::uuid AND "locationId" = ${k.locationId}::uuid
          AND "reserved" >= ${q(qty)}::numeric AND "onHand" >= ${q(qty)}::numeric
        RETURNING "onHand"`
    : await tx.$queryRaw<{ onHand: Prisma.Decimal }[]>`
        UPDATE "retail_stock" SET "onHand" = "onHand" - ${q(qty)}::numeric, "updatedAt" = now()
        WHERE "variantId" = ${k.variantId}::uuid AND "locationId" = ${k.locationId}::uuid
          AND "onHand" - "reserved" >= ${q(qty)}::numeric
        RETURNING "onHand"`;
  if (!rows.length) await shortage(tx, k, qty);
  const after = num(rows[0].onHand);
  await move(tx, k, -qty, after, ref);
  return after;
}

/** Puts stock on the shelf (purchase, return, transfer in, opening stock, positive adjustment). */
export async function add(tx: Tx, k: StockKey, qty: number, ref: MoveRef): Promise<number> {
  if (qty <= 0) return 0;
  const rows = await tx.$queryRaw<{ onHand: Prisma.Decimal }[]>`
    INSERT INTO "retail_stock" ("id", "businessId", "variantId", "locationId", "onHand", "reserved", "updatedAt")
    VALUES (gen_random_uuid(), ${k.businessId}::uuid, ${k.variantId}::uuid, ${k.locationId}::uuid, ${q(qty)}::numeric, 0, now())
    ON CONFLICT ("variantId", "locationId") DO UPDATE SET "onHand" = "retail_stock"."onHand" + EXCLUDED."onHand", "updatedAt" = now()
    RETURNING "onHand"`;
  const after = num(rows[0].onHand);
  await move(tx, k, qty, after, ref);
  return after;
}

/** Sets on-hand to a counted quantity (stock take). Cannot go below what orders hold. */
export async function setCounted(tx: Tx, k: StockKey, counted: number, ref: MoveRef): Promise<number> {
  if (counted < 0) throw new BadRequestException('Counted quantity cannot be negative');
  await ensureRow(tx, k);
  const cur = await tx.retailStock.findUniqueOrThrow({ where: { variantId_locationId: { variantId: k.variantId, locationId: k.locationId } } });
  const delta = r3(counted - num(cur.onHand));
  if (delta === 0) return counted;
  if (delta > 0) return add(tx, k, delta, ref);
  const rows = await tx.$queryRaw<{ onHand: Prisma.Decimal }[]>`
    UPDATE "retail_stock" SET "onHand" = "onHand" + ${q(delta)}::numeric, "updatedAt" = now()
    WHERE "variantId" = ${k.variantId}::uuid AND "locationId" = ${k.locationId}::uuid
      AND "onHand" + ${q(delta)}::numeric >= "reserved"
    RETURNING "onHand"`;
  if (!rows.length) throw new ConflictException(`${await label(tx, k.variantId)}: ${num(cur.reserved)} are held for open orders; count cannot go below that`);
  const after = num(rows[0].onHand);
  await move(tx, k, delta, after, ref);
  return after;
}

// ── Batches (first-expiry-first-out) ─────────────────────────────────────────
export interface BatchPick {
  batchNo: string;
  quantity: number;
  expiryDate: string | null;
}

/** Draws `qty` from batches at a location, earliest expiry first. Returns what was taken. */
export async function drawBatches(tx: Tx, k: StockKey, qty: number, preferred?: string | null): Promise<BatchPick[]> {
  const batches = await tx.retailBatch.findMany({
    where: { variantId: k.variantId, locationId: k.locationId, quantity: { gt: 0 } },
    orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
  });
  if (preferred) batches.sort((a, b) => (a.batchNo === preferred ? -1 : b.batchNo === preferred ? 1 : 0));
  const picks: BatchPick[] = [];
  let left = r3(qty);
  for (const b of batches) {
    if (left <= 0) break;
    const take = r3(Math.min(left, num(b.quantity)));
    const done = await tx.$executeRaw`UPDATE "retail_batches" SET "quantity" = "quantity" - ${q(take)}::numeric WHERE "id" = ${b.id}::uuid AND "quantity" >= ${q(take)}::numeric`;
    if (!done) continue;
    picks.push({ batchNo: b.batchNo, quantity: take, expiryDate: b.expiryDate ? b.expiryDate.toISOString().slice(0, 10) : null });
    left = r3(left - take);
  }
  return picks;
}

/** Adds quantity to a batch (created if new). */
export async function putBatch(tx: Tx, k: StockKey, batchNo: string, qty: number, extra: { expiryDate?: Date | null; mfgDate?: Date | null; costPrice?: number } = {}) {
  if (qty <= 0 || !batchNo) return;
  await tx.retailBatch.upsert({
    where: { variantId_locationId_batchNo: { variantId: k.variantId, locationId: k.locationId, batchNo } },
    create: {
      businessId: k.businessId, variantId: k.variantId, locationId: k.locationId, batchNo, quantity: q(qty),
      expiryDate: extra.expiryDate ?? null, mfgDate: extra.mfgDate ?? null, costPrice: (extra.costPrice ?? 0).toFixed(2),
    },
    update: { quantity: { increment: q(qty) }, ...(extra.expiryDate ? { expiryDate: extra.expiryDate } : {}) },
  });
}

// ── Serial numbers ────────────────────────────────────────────────────────────
/**
 * Marks serials sold for an order line. Given serials must be in stock at the
 * location; missing ones are picked oldest-first.
 */
export async function sellSerials(tx: Tx, k: StockKey, qty: number, orderItemId: string, given: string[] = []): Promise<string[]> {
  const count = Math.round(qty);
  if (count !== qty) throw new BadRequestException('Serial-numbered items are sold in whole units');
  const wanted = [...new Set(given.map((s) => s.trim()).filter(Boolean))];
  if (wanted.length > count) throw new BadRequestException(`${wanted.length} serial numbers given for ${count} unit(s)`);
  const chosen = wanted.length
    ? await tx.retailSerial.findMany({ where: { variantId: k.variantId, serialNo: { in: wanted } } })
    : [];
  for (const s of wanted) {
    const row = chosen.find((c) => c.serialNo === s);
    if (!row) throw new BadRequestException(`Serial ${s} is not recorded for ${await label(tx, k.variantId)}`);
    if (row.status !== 'IN_STOCK' || row.locationId !== k.locationId) throw new ConflictException(`Serial ${s} is not in stock at this location`);
  }
  let picked = chosen;
  if (picked.length < count) {
    const more = await tx.retailSerial.findMany({
      where: { variantId: k.variantId, locationId: k.locationId, status: 'IN_STOCK', serialNo: { notIn: wanted } },
      orderBy: { createdAt: 'asc' },
      take: count - picked.length,
    });
    picked = [...picked, ...more];
  }
  if (!picked.length) return [];
  const res = await tx.retailSerial.updateMany({
    where: { id: { in: picked.map((p) => p.id) }, status: 'IN_STOCK' },
    data: { status: 'SOLD', orderItemId },
  });
  if (res.count !== picked.length) throw new ConflictException('A serial number was sold by someone else just now. Try again.');
  return picked.map((p) => p.serialNo);
}

/** Serials back from a customer: in stock again (resaleable) or set aside as defective. */
export async function returnSerials(tx: Tx, businessId: string, variantId: string, locationId: string, serials: string[], resaleable: boolean) {
  if (!serials.length) return;
  await tx.retailSerial.updateMany({
    where: { businessId, variantId, serialNo: { in: serials } },
    data: { status: resaleable ? 'IN_STOCK' : 'DEFECTIVE', locationId, orderItemId: null },
  });
}

/** Registers new serial numbers in stock at a location (goods received / opening stock). */
export async function receiveSerials(tx: Tx, k: StockKey, serials: string[]) {
  const list = [...new Set(serials.map((s) => s.trim()).filter(Boolean))];
  if (!list.length) return;
  const existing = await tx.retailSerial.findMany({ where: { variantId: k.variantId, serialNo: { in: list } }, select: { serialNo: true, status: true } });
  const clash = existing.filter((e) => e.status === 'IN_STOCK' || e.status === 'RESERVED');
  if (clash.length) throw new ConflictException(`Serial number(s) already in stock: ${clash.map((c) => c.serialNo).join(', ')}`);
  const fresh = list.filter((s) => !existing.some((e) => e.serialNo === s));
  if (fresh.length) await tx.retailSerial.createMany({ data: fresh.map((serialNo) => ({ businessId: k.businessId, variantId: k.variantId, locationId: k.locationId, serialNo })) });
  const back = existing.map((e) => e.serialNo);
  if (back.length) await tx.retailSerial.updateMany({ where: { variantId: k.variantId, serialNo: { in: back } }, data: { status: 'IN_STOCK', locationId: k.locationId, orderItemId: null } });
}
