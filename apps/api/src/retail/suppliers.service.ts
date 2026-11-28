import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DAY_MS, METHOD_LABEL, RetailAudit, TX, assertRefs, day, isoDay, loadSettings, nextCode, num, r2, r3, retailScope, retryOnCodeClash, todayUtc, userNames } from './retail-common';
import { add, putBatch, receiveSerials } from './stock';
import { GrnDto, ListPurchasesQuery, PoStatusDto, PurchaseOrderDto, SupplierDto, SupplierPaymentDto, UpdateSupplierDto } from './retail.dto';
import { FRACTIONAL_UNITS, assertLocation } from './sales-core';

type Tx = Prisma.TransactionClient;
const PURCHASE_ROLES = ['owner', 'admin', 'store-manager', 'purchase-manager'];

/**
 * Suppliers & purchasing: purchase orders, goods received (stock in, with
 * batches / expiry and serial numbers), the supplier's bill on the receipt,
 * supplier payments (mirrored to Finance expenses) and outstanding balances.
 */
@Injectable()
export class SuppliersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Suppliers ───────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, q?: string) {
    const rows = await this.prisma.retailSupplier.findMany({
      where: { businessId: tenant.businessId, ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { code: { contains: q, mode: 'insensitive' } }, { phone: { contains: q } }] } : {}) },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
      include: { _count: { select: { orders: true, receipts: true } } },
    });
    const bal = await this.balances(tenant.businessId, rows.map((r) => r.id));
    return rows.map((s) => ({ ...s, ...bal.get(s.id)! }));
  }

  /** Purchases, payments and what is still owed, per supplier. */
  async balances(businessId: string, ids: string[]) {
    const [bills, paid, overdue] = await Promise.all([
      this.prisma.retailGoodsReceipt.groupBy({ by: ['supplierId'], where: { businessId, supplierId: { in: ids } }, _sum: { total: true } }),
      this.prisma.retailSupplierPayment.groupBy({ by: ['supplierId'], where: { businessId, supplierId: { in: ids } }, _sum: { amount: true } }),
      this.prisma.retailGoodsReceipt.findMany({ where: { businessId, supplierId: { in: ids }, dueDate: { lt: todayUtc() } }, select: { supplierId: true, total: true, amountPaid: true } }),
    ]);
    const sup = await this.prisma.retailSupplier.findMany({ where: { id: { in: ids } }, select: { id: true, openingBalance: true } });
    const m = new Map<string, { purchased: number; paid: number; outstanding: number; overdue: number }>();
    for (const s of sup) {
      const purchased = num(bills.find((b) => b.supplierId === s.id)?._sum.total);
      const p = num(paid.find((b) => b.supplierId === s.id)?._sum.amount);
      const od = overdue.filter((o) => o.supplierId === s.id).reduce((a, o) => a + Math.max(0, num(o.total) - num(o.amountPaid)), 0);
      m.set(s.id, { purchased: r2(purchased), paid: r2(p), outstanding: r2(num(s.openingBalance) + purchased - p), overdue: r2(od) });
    }
    return m;
  }

  async get(tenant: TenantContext, id: string) {
    const s = await this.prisma.retailSupplier.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Supplier not found');
    const [orders, receipts, payments, bal, products] = await Promise.all([
      this.prisma.retailPurchaseOrder.findMany({ where: { supplierId: id }, orderBy: { createdAt: 'desc' }, take: 50, include: { _count: { select: { items: true } } } }),
      this.prisma.retailGoodsReceipt.findMany({ where: { supplierId: id }, orderBy: { receivedAt: 'desc' }, take: 50, include: { _count: { select: { items: true } } } }),
      this.prisma.retailSupplierPayment.findMany({ where: { supplierId: id }, orderBy: { date: 'desc' }, take: 100, include: { grn: { select: { number: true, supplierInvoiceNo: true } } } }),
      this.balances(tenant.businessId, [id]),
      this.prisma.retailGoodsReceiptItem.groupBy({ by: ['variantId', 'description'], where: { grn: { supplierId: id } }, _sum: { quantity: true, lineTotal: true }, _max: { unitCost: true }, orderBy: { _sum: { lineTotal: 'desc' } }, take: 15 }),
    ]);
    return { ...s, ...bal.get(id)!, orders, receipts, payments, products: products.map((p) => ({ variantId: p.variantId, product: p.description, quantity: num(p._sum.quantity), value: num(p._sum.lineTotal), lastCost: num(p._max.unitCost) })) };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: SupplierDto, meta: RequestMeta) {
    const s = await retryOnCodeClash(async () => {
      const code = await nextCode('SUP-', 3, () => this.prisma.retailSupplier.count({ where: { businessId: tenant.businessId } }), async (c) => !!(await this.prisma.retailSupplier.findFirst({ where: { businessId: tenant.businessId, code: c }, select: { id: true } })));
      return this.prisma.retailSupplier.create({ data: { businessId: tenant.businessId, code, ...this.data(dto), name: dto.name.trim() } });
    });
    await this.audit.log(tenant, user, 'RetailSupplier', 'retail.supplier.created', s.id, meta, { name: s.name });
    return s;
  }

  private data(dto: Partial<SupplierDto>) {
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.contactName !== undefined ? { contactName: dto.contactName } : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.email !== undefined ? { email: dto.email?.toLowerCase() ?? null } : {}),
      ...(dto.gstin !== undefined ? { gstin: dto.gstin?.toUpperCase() ?? null } : {}),
      ...(dto.address !== undefined ? { address: dto.address } : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.paymentTermsDays !== undefined ? { paymentTermsDays: dto.paymentTermsDays } : {}),
      ...(dto.openingBalance !== undefined ? { openingBalance: r2(dto.openingBalance) } : {}),
      ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      ...(dto.active !== undefined ? { active: dto.active } : {}),
    };
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateSupplierDto, meta: RequestMeta) {
    if (!(await this.prisma.retailSupplier.findFirst({ where: { id, businessId: tenant.businessId } }))) throw new NotFoundException('Supplier not found');
    const s = await this.prisma.retailSupplier.update({ where: { id }, data: this.data(dto) });
    await this.audit.log(tenant, user, 'RetailSupplier', 'retail.supplier.updated', id, meta);
    return s;
  }

  // ── Purchase orders ─────────────────────────────────────────────────────────
  async purchaseOrders(tenant: TenantContext, q: ListPurchasesQuery) {
    const rows = await this.prisma.retailPurchaseOrder.findMany({
      where: {
        businessId: tenant.businessId, ...(q.supplierId ? { supplierId: q.supplierId } : {}),
        ...(q.status === 'open' ? { status: { in: ['DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED'] } } : q.status ? { status: q.status as 'DRAFT' } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { supplier: { select: { id: true, name: true } }, items: true },
    });
    const locs = await this.prisma.retailLocation.findMany({ where: { businessId: tenant.businessId }, select: { id: true, name: true } });
    const lm = new Map(locs.map((l) => [l.id, l.name]));
    const today = todayUtc();
    return rows.map((p) => {
      const ordered = p.items.reduce((a, i) => a + num(i.quantity), 0);
      const received = p.items.reduce((a, i) => a + Math.min(num(i.quantity), num(i.receivedQty)), 0);
      return { ...p, items: undefined, itemCount: p.items.length, location: lm.get(p.locationId) ?? '—', receivedPct: ordered ? Math.round((received / ordered) * 100) : 0, late: !!p.expectedDate && p.expectedDate < today && ['ORDERED', 'PARTIALLY_RECEIVED'].includes(p.status) };
    });
  }

  async purchaseOrder(tenant: TenantContext, id: string) {
    const p = await this.prisma.retailPurchaseOrder.findFirst({ where: { id, businessId: tenant.businessId }, include: { supplier: true, items: true, receipts: { orderBy: { receivedAt: 'desc' } } } });
    if (!p) throw new NotFoundException('Purchase order not found');
    const variants = await this.prisma.retailVariant.findMany({ where: { id: { in: p.items.map((i) => i.variantId) } }, select: { id: true, sku: true, name: true, product: { select: { name: true, unit: true, trackBatches: true, trackSerials: true } } } });
    const vm = new Map(variants.map((v) => [v.id, v]));
    const loc = await this.prisma.retailLocation.findUnique({ where: { id: p.locationId }, select: { id: true, name: true, address: true, city: true, phone: true } });
    const names = await userNames(this.prisma, [p.createdByUserId]);
    return { ...p, location: loc, createdBy: p.createdByUserId ? names.get(p.createdByUserId) ?? null : null, items: p.items.map((i) => ({ ...i, sku: vm.get(i.variantId)?.sku, unit: vm.get(i.variantId)?.product.unit ?? 'pcs', trackBatches: vm.get(i.variantId)?.product.trackBatches ?? false, trackSerials: vm.get(i.variantId)?.product.trackSerials ?? false, pending: r3(Math.max(0, num(i.quantity) - num(i.receivedQty))) })) };
  }

  private async poLines(tx: Tx, businessId: string, items: { variantId: string; quantity: number; unitCost: number; taxRate?: number }[]) {
    const variants = await tx.retailVariant.findMany({ where: { businessId, id: { in: items.map((i) => i.variantId) } }, include: { product: true } });
    if (variants.length !== new Set(items.map((i) => i.variantId)).size) throw new BadRequestException('Product variant does not belong to this business');
    const vm = new Map(variants.map((v) => [v.id, v]));
    return items.map((i) => {
      const v = vm.get(i.variantId)!;
      if (!FRACTIONAL_UNITS.has(v.product.unit) && Math.round(i.quantity) !== i.quantity) throw new BadRequestException(`${v.product.name}: whole ${v.product.unit} only`);
      const taxRate = i.taxRate ?? num(v.product.taxRate);
      const base = r2(i.quantity * i.unitCost);
      return { v, row: { variantId: v.id, description: `${v.product.name}${v.name !== 'Default' ? ` (${v.name})` : ''}`, quantity: r3(i.quantity), unitCost: r2(i.unitCost), taxRate, lineTotal: r2(base + (base * taxRate) / 100) }, base, tax: r2((base * taxRate) / 100) };
    });
  }

  async createPo(tenant: TenantContext, user: AuthUser, dto: PurchaseOrderDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { supplierId: dto.supplierId });
    await assertLocation(this.prisma, tenant.businessId, dto.locationId, null);
    const po = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const lines = await this.poLines(tx, tenant.businessId, dto.items);
        const number = await nextCode('PO-', 4, () => tx.retailPurchaseOrder.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailPurchaseOrder.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        const subtotal = r2(lines.reduce((a, l) => a + l.base, 0));
        const taxAmount = r2(lines.reduce((a, l) => a + l.tax, 0));
        return tx.retailPurchaseOrder.create({
          data: {
            businessId: tenant.businessId, number, supplierId: dto.supplierId, locationId: dto.locationId, status: dto.status ?? 'DRAFT',
            orderDate: dto.orderDate ? day(dto.orderDate) : todayUtc(), expectedDate: dto.expectedDate ? day(dto.expectedDate) : null,
            subtotal, taxAmount, total: r2(subtotal + taxAmount), notes: dto.notes ?? null, createdByUserId: user.id,
            items: { create: lines.map((l) => ({ businessId: tenant.businessId, ...l.row })) },
          },
        });
      }, TX),
    );
    await this.audit.log(tenant, user, 'RetailPurchaseOrder', 'retail.po.created', po.id, meta, { number: po.number, total: num(po.total) });
    return this.purchaseOrder(tenant, po.id);
  }

  async updatePo(tenant: TenantContext, user: AuthUser, id: string, dto: PurchaseOrderDto, meta: RequestMeta) {
    const po = await this.prisma.retailPurchaseOrder.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!po) throw new NotFoundException('Purchase order not found');
    if (!['DRAFT', 'ORDERED'].includes(po.status)) throw new ConflictException('Only draft / ordered POs with nothing received can be edited');
    await assertRefs(this.prisma, tenant, { supplierId: dto.supplierId });
    await assertLocation(this.prisma, tenant.businessId, dto.locationId, null);
    await this.prisma.$transaction(async (tx) => {
      const lines = await this.poLines(tx, tenant.businessId, dto.items);
      const subtotal = r2(lines.reduce((a, l) => a + l.base, 0));
      const taxAmount = r2(lines.reduce((a, l) => a + l.tax, 0));
      await tx.retailPurchaseOrderItem.deleteMany({ where: { poId: id } });
      await tx.retailPurchaseOrder.update({
        where: { id },
        data: {
          supplierId: dto.supplierId, locationId: dto.locationId, ...(dto.status ? { status: dto.status } : {}), orderDate: dto.orderDate ? day(dto.orderDate) : po.orderDate,
          expectedDate: dto.expectedDate ? day(dto.expectedDate) : null, subtotal, taxAmount, total: r2(subtotal + taxAmount), notes: dto.notes ?? null,
          items: { create: lines.map((l) => ({ businessId: tenant.businessId, ...l.row })) },
        },
      });
    }, TX);
    await this.audit.log(tenant, user, 'RetailPurchaseOrder', 'retail.po.updated', id, meta);
    return this.purchaseOrder(tenant, id);
  }

  async poStatus(tenant: TenantContext, user: AuthUser, id: string, dto: PoStatusDto, meta: RequestMeta) {
    const po = await this.prisma.retailPurchaseOrder.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!po) throw new NotFoundException('Purchase order not found');
    const allowed: Record<string, string[]> = { DRAFT: ['ORDERED', 'CANCELLED'], ORDERED: ['CANCELLED'], PARTIALLY_RECEIVED: ['RECEIVED', 'CANCELLED'] };
    if (!allowed[po.status]?.includes(dto.status)) throw new ConflictException(`A ${po.status.toLowerCase().replace('_', ' ')} PO cannot become ${dto.status.toLowerCase()}`);
    const row = await this.prisma.retailPurchaseOrder.update({ where: { id }, data: { status: dto.status } });
    await this.audit.log(tenant, user, 'RetailPurchaseOrder', `retail.po.${dto.status.toLowerCase()}`, id, meta);
    return row;
  }

  // ── Goods received ──────────────────────────────────────────────────────────
  async receipts(tenant: TenantContext, q: ListPurchasesQuery) {
    const rows = await this.prisma.retailGoodsReceipt.findMany({
      where: { businessId: tenant.businessId, ...(q.supplierId ? { supplierId: q.supplierId } : {}) },
      orderBy: { receivedAt: 'desc' },
      take: 300,
      include: { supplier: { select: { id: true, name: true } }, po: { select: { number: true } }, _count: { select: { items: true } } },
    });
    const today = todayUtc();
    return rows.map((g) => ({ ...g, balance: r2(num(g.total) - num(g.amountPaid)), overdue: !!g.dueDate && g.dueDate < today && num(g.total) - num(g.amountPaid) > 0.005 }));
  }

  async receipt(tenant: TenantContext, id: string) {
    const g = await this.prisma.retailGoodsReceipt.findFirst({ where: { id, businessId: tenant.businessId }, include: { supplier: true, po: { select: { id: true, number: true } }, items: true, payments: { orderBy: { date: 'asc' } } } });
    if (!g) throw new NotFoundException('Goods receipt not found');
    const loc = await this.prisma.retailLocation.findUnique({ where: { id: g.locationId }, select: { name: true } });
    const names = await userNames(this.prisma, [g.receivedByUserId]);
    return { ...g, location: loc?.name ?? '—', receivedBy: g.receivedByUserId ? names.get(g.receivedByUserId) ?? null : null, balance: r2(num(g.total) - num(g.amountPaid)) };
  }

  /** Goods in: stock up, batches & serials recorded, PO progress, optional payment now. */
  async receive(tenant: TenantContext, user: AuthUser, dto: GrnDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { supplierId: dto.supplierId });
    const scope = await retailScope(this.prisma, tenant, user);
    await assertLocation(this.prisma, tenant.businessId, dto.locationId, scope.locationIds);
    const supplier = await this.prisma.retailSupplier.findUniqueOrThrow({ where: { id: dto.supplierId } });
    let po = null;
    if (dto.poId) {
      po = await this.prisma.retailPurchaseOrder.findFirst({ where: { id: dto.poId, businessId: tenant.businessId }, include: { items: true } });
      if (!po) throw new BadRequestException('Purchase order not found');
      if (po.supplierId !== dto.supplierId) throw new BadRequestException('This PO is for another supplier');
      if (!['ORDERED', 'PARTIALLY_RECEIVED', 'DRAFT'].includes(po.status)) throw new ConflictException('This PO is closed');
    }
    const grn = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const lines = await this.poLines(tx, tenant.businessId, dto.items);
        const number = await nextCode('GRN-', 4, () => tx.retailGoodsReceipt.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailGoodsReceipt.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        const subtotal = r2(lines.reduce((a, l) => a + l.base, 0));
        const taxAmount = r2(lines.reduce((a, l) => a + l.tax, 0));
        const total = r2(subtotal + taxAmount);
        const receivedAt = dto.receivedAt ? new Date(dto.receivedAt) : new Date();
        const g = await tx.retailGoodsReceipt.create({
          data: {
            businessId: tenant.businessId, number, poId: po?.id ?? null, supplierId: dto.supplierId, locationId: dto.locationId, receivedAt,
            supplierInvoiceNo: dto.supplierInvoiceNo ?? null, supplierInvoiceDate: dto.supplierInvoiceDate ? day(dto.supplierInvoiceDate) : null,
            dueDate: dto.dueDate ? day(dto.dueDate) : new Date(todayUtc().getTime() + supplier.paymentTermsDays * DAY_MS),
            subtotal, taxAmount, total, notes: dto.notes ?? null, receivedByUserId: user.id,
          },
        });
        for (const [i, it] of dto.items.entries()) {
          const { v, row } = lines[i];
          const k = { businessId: tenant.businessId, variantId: v.id, locationId: dto.locationId };
          const serials = (it.serials ?? []).map((x) => x.trim()).filter(Boolean);
          if (v.product.trackSerials) {
            if (serials.length !== it.quantity) throw new BadRequestException(`${row.description}: scan / enter ${it.quantity} serial number(s)`);
            await receiveSerials(tx, k, serials);
          }
          if (v.product.trackBatches && !it.batchNo?.trim()) throw new BadRequestException(`${row.description}: enter the batch number`);
          await tx.retailGoodsReceiptItem.create({
            data: { businessId: tenant.businessId, grnId: g.id, poItemId: it.poItemId ?? null, ...row, batchNo: it.batchNo?.trim() || null, expiryDate: it.expiryDate ? day(it.expiryDate) : null, serials },
          });
          await add(tx, k, row.quantity, { type: 'PURCHASE', refType: 'GRN', refId: g.id, refNumber: number, userId: user.id, unitCost: row.unitCost, batchNo: it.batchNo ?? null, note: supplier.name });
          if (v.product.trackBatches) await putBatch(tx, k, it.batchNo!.trim(), row.quantity, { expiryDate: it.expiryDate ? day(it.expiryDate) : null, mfgDate: it.mfgDate ? day(it.mfgDate) : null, costPrice: row.unitCost });
          if (it.updateCost !== false && row.unitCost > 0) await tx.retailVariant.update({ where: { id: v.id }, data: { purchasePrice: row.unitCost } });
          if (po) {
            const poItem = it.poItemId ? po.items.find((p) => p.id === it.poItemId) : po.items.find((p) => p.variantId === v.id && num(p.receivedQty) < num(p.quantity));
            if (poItem) await tx.retailPurchaseOrderItem.update({ where: { id: poItem.id }, data: { receivedQty: { increment: row.quantity } } });
          }
        }
        if (po) {
          const items = await tx.retailPurchaseOrderItem.findMany({ where: { poId: po.id } });
          const done = items.every((i) => num(i.receivedQty) >= num(i.quantity) - 0.0005);
          await tx.retailPurchaseOrder.update({ where: { id: po.id }, data: { status: done ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } });
        }
        if (dto.paidNow && dto.paidNow > 0) {
          await this.pay(tx, tenant, user, { supplierId: dto.supplierId, grnId: g.id, amount: Math.min(dto.paidNow, total), method: dto.paymentMethod ?? 'BANK_TRANSFER', date: isoDay(todayUtc()), reference: dto.supplierInvoiceNo ?? undefined }, supplier.name);
        }
        return g;
      }, TX),
    );
    await this.audit.log(tenant, user, 'RetailGoodsReceipt', 'retail.grn.received', grn.id, meta, { number: grn.number, total: num(grn.total), po: po?.number ?? null });
    const s = await loadSettings(this.prisma, tenant.businessId);
    if (s.notify.purchases) {
      const users = await this.notifications.usersWithRole(tenant.businessId, PURCHASE_ROLES);
      await this.notifications.notify({ businessId: tenant.businessId, userIds: users.filter((u) => u !== user.id), type: 'retail.purchase.received', title: `Goods received from ${supplier.name}: ${grn.number}`, body: po ? `Against ${po.number}` : undefined, link: `/retail/purchases?grn=${grn.id}` });
    }
    return this.receipt(tenant, grn.id);
  }

  // ── Supplier payments ───────────────────────────────────────────────────────
  private async pay(tx: Tx, tenant: TenantContext, user: AuthUser, dto: SupplierPaymentDto, supplierName: string) {
    const amount = r2(dto.amount);
    if (dto.grnId) {
      const g = await tx.retailGoodsReceipt.findFirst({ where: { id: dto.grnId, businessId: tenant.businessId, supplierId: dto.supplierId } });
      if (!g) throw new BadRequestException('Bill not found for this supplier');
      const due = r2(num(g.total) - num(g.amountPaid));
      if (amount > due + 0.005) throw new BadRequestException(`Only ${due} is due on ${g.number}`);
      await tx.retailGoodsReceipt.update({ where: { id: g.id }, data: { amountPaid: { increment: amount } } });
    }
    const date = dto.date ? day(dto.date) : todayUtc();
    const exp = await tx.expense.create({
      data: { businessId: tenant.businessId, category: 'Purchases (stock)', amount: Math.round(amount), date, vendor: supplierName, description: `Supplier payment${dto.reference ? ` · ${dto.reference}` : ''}`, paymentMethod: METHOD_LABEL[dto.method], createdByUserId: user.id },
    });
    return tx.retailSupplierPayment.create({
      data: { businessId: tenant.businessId, supplierId: dto.supplierId, grnId: dto.grnId ?? null, amount, date, method: dto.method, reference: dto.reference ?? null, note: dto.note ?? null, expenseId: exp.id, createdByUserId: user.id },
    });
  }

  async payment(tenant: TenantContext, user: AuthUser, dto: SupplierPaymentDto, meta: RequestMeta) {
    const s = await this.prisma.retailSupplier.findFirst({ where: { id: dto.supplierId, businessId: tenant.businessId } });
    if (!s) throw new NotFoundException('Supplier not found');
    // Without a bill, the payment is applied to the oldest unpaid bills first.
    const p = await this.prisma.$transaction(async (tx) => {
      if (dto.grnId) return this.pay(tx, tenant, user, dto, s.name);
      let left = r2(dto.amount);
      const bills = await tx.retailGoodsReceipt.findMany({ where: { supplierId: s.id }, orderBy: { receivedAt: 'asc' } });
      let first = null;
      for (const b of bills) {
        const due = r2(num(b.total) - num(b.amountPaid));
        if (due <= 0 || left <= 0) continue;
        const part = Math.min(due, left);
        const row = await this.pay(tx, tenant, user, { ...dto, grnId: b.id, amount: part }, s.name);
        first ??= row;
        left = r2(left - part);
      }
      if (left > 0) first = (await this.pay(tx, tenant, user, { ...dto, grnId: undefined, amount: left }, s.name)) ?? first;
      return first;
    }, TX);
    await this.audit.log(tenant, user, 'RetailSupplier', 'retail.supplier.paid', s.id, meta, { amount: dto.amount, method: dto.method });
    return p;
  }

  async payables(tenant: TenantContext) {
    const today = todayUtc();
    const bills = await this.prisma.retailGoodsReceipt.findMany({ where: { businessId: tenant.businessId }, orderBy: { dueDate: 'asc' }, include: { supplier: { select: { id: true, name: true } } } });
    const open = bills.filter((b) => num(b.total) - num(b.amountPaid) > 0.005).map((b) => ({ id: b.id, number: b.number, supplier: b.supplier, supplierInvoiceNo: b.supplierInvoiceNo, receivedAt: b.receivedAt, dueDate: b.dueDate, total: num(b.total), paid: num(b.amountPaid), balance: r2(num(b.total) - num(b.amountPaid)), overdue: !!b.dueDate && b.dueDate < today }));
    return { total: r2(open.reduce((a, b) => a + b.balance, 0)), overdue: r2(open.filter((b) => b.overdue).reduce((a, b) => a + b.balance, 0)), bills: open };
  }
}
