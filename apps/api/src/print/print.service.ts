import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AutoAudit, startOfTodayIst } from '../automotive/auto-common';
import {
  ESTIMATE, OPEN_ORDER, PrintSettings, STAGES, TEMPLATES, asOptions, asSlabs, printGroupFor, printOrderScope, priceLine, readPrintSettings,
} from './print-common';
import { CreatePrintCustomerDto, CreatePrintProductDto, PageQuery, PrintCustomerDto, PrintItemDto, PrintProductDto, PrintSettingsDto } from './print.dto';

const DAY_MS = 86_400_000;
const trim = (v: string | null | undefined) => (v === undefined ? undefined : v?.trim() ? v.trim() : null);
const LABEL_KEYS = new Set(['DRAFT', 'QUOTED', 'DECLINED', 'CANCELLED', 'DELIVERED', ...STAGES]);

@Injectable()
export class PrintService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AutoAudit,
  ) {}

  private async business(tenant: TenantContext) {
    return this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { settings: true, industryKey: true } });
  }

  // ── Settings ────────────────────────────────────────────────────────────────
  async settings(tenant: TenantContext): Promise<PrintSettings & { group: string }> {
    const b = await this.business(tenant);
    return { ...readPrintSettings(b.settings, b.industryKey), group: printGroupFor(b.industryKey) };
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: PrintSettingsDto, meta: RequestMeta) {
    const b = await this.business(tenant);
    const current = readPrintSettings(b.settings, b.industryKey);
    const labels = { ...current.stageLabels };
    if (dto.stageLabels !== undefined) {
      if (!dto.stageLabels || typeof dto.stageLabels !== 'object' || Array.isArray(dto.stageLabels)) throw new BadRequestException('Stage names must be an object');
      for (const [k, v] of Object.entries(dto.stageLabels)) {
        if (!LABEL_KEYS.has(k)) throw new BadRequestException(`Unknown stage ${k}`);
        if (typeof v !== 'string' || !v.trim() || v.length > 40) throw new BadRequestException('Each stage name needs 1 to 40 characters');
        labels[k] = v.trim();
      }
    }
    const next: PrintSettings = {
      ...current,
      ...Object.fromEntries(Object.entries(dto).filter(([k, v]) => v !== undefined && k !== 'stageLabels')),
      machines: dto.machines ? [...new Set(dto.machines.map((m) => m.trim()).filter(Boolean))] : current.machines,
      stageLabels: labels,
    };
    const raw = (b.settings && typeof b.settings === 'object' && !Array.isArray(b.settings) ? b.settings : {}) as Record<string, unknown>;
    await this.prisma.business.update({ where: { id: tenant.businessId }, data: { settings: { ...raw, print: next } as unknown as Prisma.InputJsonValue } });
    await this.audit.log(tenant, user, 'Business', 'print.settings.updated', tenant.businessId, meta, { fields: Object.keys(dto) });
    return this.settings(tenant);
  }

  /** Active members, for designer / operator pickers. */
  async people(tenant: TenantContext) {
    const rows = await this.prisma.membership.findMany({
      where: { accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }] },
      select: { userId: true, role: { select: { name: true } }, user: { select: { firstName: true, lastName: true, email: true, status: true } } },
    });
    const m = new Map<string, { id: string; name: string; roles: string[] }>();
    for (const r of rows) {
      if (r.user.status !== 'ACTIVE') continue;
      const x = m.get(r.userId) ?? { id: r.userId, name: `${r.user.firstName} ${r.user.lastName}`.trim() || r.user.email, roles: [] };
      if (!x.roles.includes(r.role.name)) x.roles.push(r.role.name);
      m.set(r.userId, x);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  // ── Customers ───────────────────────────────────────────────────────────────
  async customers(tenant: TenantContext, q: PageQuery) {
    const s = q.q?.trim();
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 25;
    const where: Prisma.CustomerWhereInput = {
      businessId: tenant.businessId,
      ...(s ? { OR: [{ name: { contains: s, mode: 'insensitive' } }, { company: { contains: s, mode: 'insensitive' } }, { phone: { contains: s } }, { email: { contains: s, mode: 'insensitive' } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.customer.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: { id: true, name: true, company: true, phone: true, email: true, createdAt: true, _count: { select: { printOrders: true } } },
      }),
      this.prisma.customer.count({ where }),
    ]);
    const ids = rows.map((r) => r.id);
    const [open, inv, last] = await Promise.all([
      this.prisma.printOrder.groupBy({ by: ['customerId'], where: { businessId: tenant.businessId, customerId: { in: ids }, status: { in: OPEN_ORDER } }, _count: { _all: true } }),
      this.prisma.invoice.groupBy({ by: ['customerId'], where: { businessId: tenant.businessId, customerId: { in: ids }, status: { in: ['SENT', 'PARTIAL'] } }, _sum: { total: true, amountPaid: true } }),
      this.prisma.printOrder.groupBy({ by: ['customerId'], where: { businessId: tenant.businessId, customerId: { in: ids } }, _max: { createdAt: true } }),
    ]);
    const openBy = new Map(open.map((o) => [o.customerId, o._count._all]));
    const dueBy = new Map(inv.map((i) => [i.customerId, Math.max(0, (i._sum.total ?? 0) - (i._sum.amountPaid ?? 0))]));
    const lastBy = new Map(last.map((l) => [l.customerId, l._max.createdAt]));
    return {
      rows: rows.map(({ _count, ...r }) => ({ ...r, orders: _count.printOrders, openOrders: openBy.get(r.id) ?? 0, outstanding: dueBy.get(r.id) ?? 0, lastOrderAt: lastBy.get(r.id) ?? null })),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async customer(tenant: TenantContext, user: AuthUser, id: string) {
    const c = await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Customer not found');
    const canBill = user.isSuperAdmin || tenant.permissions.has('print.billing.read');
    const [orders, invoices] = await Promise.all([
      this.prisma.printOrder.findMany({
        where: { businessId: tenant.businessId, customerId: id, ...printOrderScope(tenant, user) },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { id: true, number: true, title: true, status: true, total: true, dueDate: true, rush: true, createdAt: true, deliveredAt: true },
      }),
      canBill
        ? this.prisma.invoice.findMany({ where: { businessId: tenant.businessId, customerId: id, status: { not: 'VOID' } }, orderBy: { issueDate: 'desc' }, take: 50, select: { id: true, number: true, issueDate: true, status: true, total: true, amountPaid: true } })
        : Promise.resolve(null),
    ]);
    return {
      ...c,
      orders,
      invoices,
      totals: {
        orders: orders.length,
        ordered: orders.filter((o) => !['DRAFT', 'QUOTED', 'DECLINED', 'CANCELLED'].includes(o.status)).reduce((n, o) => n + o.total, 0),
        outstanding: invoices ? invoices.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0) : null,
      },
    };
  }

  async createCustomer(tenant: TenantContext, user: AuthUser, dto: CreatePrintCustomerDto, meta: RequestMeta) {
    const c = await this.prisma.customer.create({
      data: { businessId: tenant.businessId, name: dto.name.trim(), company: trim(dto.company) ?? null, email: trim(dto.email)?.toLowerCase() ?? null, phone: trim(dto.phone) ?? null, address: trim(dto.address) ?? null, notes: trim(dto.notes) ?? null },
    });
    await this.audit.log(tenant, user, 'Customer', 'print.customer.created', c.id, meta);
    return c;
  }

  async updateCustomer(tenant: TenantContext, user: AuthUser, id: string, dto: PrintCustomerDto, meta: RequestMeta) {
    const c = await this.prisma.customer.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!c) throw new NotFoundException('Customer not found');
    const out = await this.prisma.customer.update({
      where: { id },
      data: { name: dto.name?.trim(), company: trim(dto.company), email: dto.email === undefined ? undefined : trim(dto.email)?.toLowerCase() ?? null, phone: trim(dto.phone), address: trim(dto.address), notes: trim(dto.notes) },
    });
    await this.audit.log(tenant, user, 'Customer', 'print.customer.updated', id, meta);
    return out;
  }

  // ── Price list ──────────────────────────────────────────────────────────────
  /** Products; a new workspace gets the starter price list for its business type. */
  async products(tenant: TenantContext, includeInactive = false) {
    await this.seedProducts(tenant);
    const rows = await this.prisma.printProduct.findMany({
      where: { businessId: tenant.businessId, ...(includeInactive ? {} : { isActive: true }) },
      orderBy: [{ isActive: 'desc' }, { category: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { items: true } } },
    });
    return rows.map(({ _count, ...r }) => ({ ...r, slabs: asSlabs(r.slabs), options: asOptions(r.options), used: _count.items }));
  }

  private async seedProducts(tenant: TenantContext) {
    if (await this.prisma.printProduct.count({ where: { businessId: tenant.businessId } })) return;
    const b = await this.business(tenant);
    const list = TEMPLATES[printGroupFor(b.industryKey)].products;
    await this.prisma.printProduct.createMany({
      data: list.map((t) => ({ businessId: tenant.businessId, ...t, slabs: t.slabs as unknown as Prisma.InputJsonValue, options: t.options as unknown as Prisma.InputJsonValue })),
      skipDuplicates: true,
    });
  }

  private productData(dto: PrintProductDto) {
    if (dto.slabs) {
      const qty = dto.slabs.map((s) => s.minQty);
      if (new Set(qty).size !== qty.length) throw new BadRequestException('Each quantity slab needs a different quantity');
    }
    if (dto.options) {
      const names = dto.options.map((o) => o.name.trim().toLowerCase());
      if (new Set(names).size !== names.length) throw new BadRequestException('Add-on names must be different');
    }
    return {
      name: dto.name?.trim(),
      category: trim(dto.category),
      pricing: dto.pricing,
      unitLabel: dto.unitLabel?.trim(),
      rate: dto.rate,
      slabs: dto.slabs ? ([...dto.slabs].sort((a, b) => a.minQty - b.minQty) as unknown as Prisma.InputJsonValue) : undefined,
      options: dto.options ? (dto.options.map((o) => ({ ...o, name: o.name.trim() })) as unknown as Prisma.InputJsonValue) : undefined,
      setupCharge: dto.setupCharge,
      minQty: dto.minQty,
      turnaroundDays: dto.turnaroundDays,
      description: trim(dto.description),
      isActive: dto.isActive,
    };
  }

  async createProduct(tenant: TenantContext, user: AuthUser, dto: CreatePrintProductDto, meta: RequestMeta) {
    await this.seedProducts(tenant);
    try {
      const p = await this.prisma.printProduct.create({ data: { businessId: tenant.businessId, ...this.productData(dto), name: dto.name.trim(), rate: dto.rate } });
      await this.audit.log(tenant, user, 'PrintProduct', 'print.product.created', p.id, meta);
      return p;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('A product with this name already exists');
      throw e;
    }
  }

  async updateProduct(tenant: TenantContext, user: AuthUser, id: string, dto: PrintProductDto, meta: RequestMeta) {
    const p = await this.prisma.printProduct.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!p) throw new NotFoundException('Product not found');
    try {
      const out = await this.prisma.printProduct.update({ where: { id }, data: this.productData(dto) });
      await this.audit.log(tenant, user, 'PrintProduct', 'print.product.updated', id, meta, { fields: Object.keys(dto) });
      return out;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('A product with this name already exists');
      throw e;
    }
  }

  /** Products used on orders are switched off (kept for history); unused ones are deleted. */
  async removeProduct(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.prisma.printProduct.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { items: true } } } });
    if (!p) throw new NotFoundException('Product not found');
    if (p._count.items) await this.prisma.printProduct.update({ where: { id }, data: { isActive: false } });
    else await this.prisma.printProduct.delete({ where: { id } });
    await this.audit.log(tenant, user, 'PrintProduct', p._count.items ? 'print.product.archived' : 'print.product.deleted', id, meta);
    return { ok: true, archived: p._count.items > 0 };
  }

  /** Price preview for the estimate form (same calculation the order uses). */
  async price(tenant: TenantContext, dto: PrintItemDto) {
    if (!dto.productId) {
      if (dto.rate === undefined) throw new BadRequestException('Give a rate for a custom line');
      return priceLine({ pricing: 'PIECE', rate: dto.rate, quantity: dto.quantity });
    }
    const p = await this.prisma.printProduct.findFirst({ where: { id: dto.productId, businessId: tenant.businessId } });
    if (!p) throw new BadRequestException('Product not found');
    return priceLine({
      pricing: p.pricing,
      rate: dto.rate ?? p.rate,
      slabs: dto.rate !== undefined ? [] : asSlabs(p.slabs),
      options: asOptions(p.options).filter((o) => dto.options?.includes(o.name)),
      setupCharge: p.setupCharge,
      quantity: dto.quantity,
      width: dto.width,
      height: dto.height,
      stitches: dto.stitches,
    });
  }

  // ── Dashboard ───────────────────────────────────────────────────────────────
  async dashboard(tenant: TenantContext, user: AuthUser) {
    const b = tenant.businessId;
    const scope = printOrderScope(tenant, user);
    const today = startOfTodayIst();
    const tomorrow = new Date(today.getTime() + DAY_MS);
    const monthStart = new Date(Date.UTC(new Date(today.getTime() + 330 * 60_000).getUTCFullYear(), new Date(today.getTime() + 330 * 60_000).getUTCMonth(), 1) - 330 * 60_000);
    const canBill = user.isSuperAdmin || tenant.permissions.has('print.billing.read');
    const base: Prisma.PrintOrderWhereInput = { businessId: b, ...scope };

    const [byStatus, late, dueToday, rush, proofsWaiting, approvedThisMonth, deliveredThisMonth, upcoming, recent] = await Promise.all([
      this.prisma.printOrder.groupBy({ by: ['status'], where: base, _count: { _all: true }, _sum: { total: true } }),
      this.prisma.printOrder.count({ where: { ...base, status: { in: OPEN_ORDER }, dueDate: { lt: today } } }),
      this.prisma.printOrder.count({ where: { ...base, status: { in: OPEN_ORDER }, dueDate: { gte: today, lt: tomorrow } } }),
      this.prisma.printOrder.count({ where: { ...base, status: { in: OPEN_ORDER }, rush: true } }),
      this.prisma.printProof.count({ where: { businessId: b, status: 'PENDING', order: scope } }),
      this.prisma.printOrder.aggregate({ where: { ...base, approvedAt: { gte: monthStart } }, _count: { _all: true }, _sum: { total: true } }),
      this.prisma.printOrder.count({ where: { ...base, status: 'DELIVERED', deliveredAt: { gte: monthStart } } }),
      this.prisma.printOrder.findMany({
        where: { ...base, status: { in: OPEN_ORDER } },
        orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
        take: 10,
        select: { id: true, number: true, title: true, status: true, dueDate: true, rush: true, customer: { select: { name: true } } },
      }),
      this.prisma.printOrder.findMany({
        where: { ...base, status: { in: ESTIMATE } },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: { id: true, number: true, title: true, status: true, total: true, validUntil: true, customer: { select: { name: true } } },
      }),
    ]);
    const count = (s: string) => byStatus.find((x) => x.status === s)?._count._all ?? 0;
    const value = (s: string) => byStatus.find((x) => x.status === s)?._sum.total ?? 0;

    let money: { revenueThisMonth: number; outstanding: number; overdueInvoices: number; chart: { month: string; label: string; revenue: number }[] } | null = null;
    if (canBill) {
      const from = new Date(monthStart.getTime());
      from.setUTCMonth(from.getUTCMonth() - 5);
      const [payments, open] = await Promise.all([
        this.prisma.payment.findMany({ where: { businessId: b, date: { gte: from }, invoice: { printOrder: { isNot: null } } }, select: { amount: true, date: true } }),
        this.prisma.invoice.findMany({ where: { businessId: b, status: { in: ['SENT', 'PARTIAL'] }, printOrder: { isNot: null } }, select: { total: true, amountPaid: true, dueDate: true } }),
      ]);
      const chart = Array.from({ length: 6 }, (_, i) => {
        const d = new Date(from.getTime() + 330 * 60_000);
        d.setUTCMonth(d.getUTCMonth() + i);
        return { month: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en', { month: 'short', timeZone: 'UTC' }), revenue: 0 };
      });
      for (const pmt of payments) {
        const m = chart.find((c) => c.month === new Date(pmt.date.getTime() + 330 * 60_000).toISOString().slice(0, 7));
        if (m) m.revenue += pmt.amount;
      }
      money = {
        revenueThisMonth: chart[5].revenue,
        outstanding: open.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
        overdueInvoices: open.filter((i) => i.dueDate && i.dueDate < today && i.total > i.amountPaid).length,
        chart,
      };
    }

    return {
      counts: {
        estimates: count('DRAFT') + count('QUOTED'),
        estimatesValue: value('DRAFT') + value('QUOTED'),
        sentEstimates: count('QUOTED'),
        inProduction: OPEN_ORDER.filter((s) => s !== 'READY').reduce((n, s) => n + count(s), 0),
        ready: count('READY'),
        late,
        dueToday,
        rush,
        proofsWaiting,
        deliveredThisMonth,
        ordersThisMonth: approvedThisMonth._count._all,
        orderValueThisMonth: approvedThisMonth._sum.total ?? 0,
      },
      board: STAGES.map((s) => ({ status: s, count: count(s), value: value(s) })),
      upcoming,
      estimates: recent,
      money,
    };
  }
}
