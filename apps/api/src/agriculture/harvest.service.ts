import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextInvoiceNumber } from '../health-os/health-billing';
import { AgriAudit, assertAgriRefs, createWithCode, day, readSettings, round, userNames } from './agri-common';
import { CreateHarvestDto, CreateSaleDto, HarvestDto, ListHarvestQuery, SaleDto } from './agriculture.dto';

const DAY_MS = 86_400_000;

@Injectable()
export class HarvestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AgriAudit,
  ) {}

  // ── Harvests ────────────────────────────────────────────────────────────────
  async listHarvests(tenant: TenantContext, q: ListHarvestQuery) {
    const rows = await this.prisma.harvest.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.seasonId ? { seasonId: q.seasonId } : {}),
        ...(q.farmId ? { field: { farmId: q.farmId } } : {}),
        ...(q.crop ? { season: { crop: q.crop } } : {}),
        ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 300,
      include: {
        season: { select: { id: true, code: true, crop: true, variety: true } },
        field: { select: { id: true, name: true, farm: { select: { name: true } } } },
      },
    });
    const names = await userNames(this.prisma, rows.map((r) => r.recordedByUserId));
    return rows.map((r) => ({ ...r, recordedBy: r.recordedByUserId ? names.get(r.recordedByUserId) ?? null : null }));
  }

  /** Produce on hand per crop & unit: harvested minus sold. */
  async produceStock(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [harvested, sold] = await Promise.all([
      this.prisma.harvest.findMany({ where: { businessId }, select: { quantity: true, unit: true, season: { select: { crop: true } } } }),
      this.prisma.produceSale.findMany({ where: { businessId }, select: { crop: true, quantity: true, unit: true, amount: true } }),
    ]);
    const key = (crop: string, unit: string) => `${crop}\u0000${unit}`;
    const map = new Map<string, { crop: string; unit: string; harvested: number; sold: number; revenue: number }>();
    for (const h of harvested) {
      const k = key(h.season.crop, h.unit);
      const e = map.get(k) ?? { crop: h.season.crop, unit: h.unit, harvested: 0, sold: 0, revenue: 0 };
      e.harvested += h.quantity;
      map.set(k, e);
    }
    for (const s of sold) {
      const k = key(s.crop, s.unit);
      const e = map.get(k) ?? { crop: s.crop, unit: s.unit, harvested: 0, sold: 0, revenue: 0 };
      e.sold += s.quantity;
      e.revenue += s.amount;
      map.set(k, e);
    }
    return [...map.values()]
      .map((e) => ({ ...e, harvested: round(e.harvested), sold: round(e.sold), onHand: round(Math.max(0, e.harvested - e.sold)), avgRate: e.sold > 0 ? Math.round(e.revenue / e.sold) : null }))
      .sort((a, b) => a.crop.localeCompare(b.crop));
  }

  async createHarvest(tenant: TenantContext, user: AuthUser, dto: CreateHarvestDto, meta: RequestMeta) {
    await assertAgriRefs(this.prisma, tenant, { seasonId: dto.seasonId });
    const season = await this.prisma.cropSeason.findUniqueOrThrow({ where: { id: dto.seasonId }, select: { fieldId: true, yieldUnit: true, status: true } });
    const harvest = await this.prisma.$transaction(async (tx) => {
      const h = await tx.harvest.create({
        data: {
          businessId: tenant.businessId,
          seasonId: dto.seasonId,
          fieldId: season.fieldId,
          date: day(dto.date),
          quantity: dto.quantity,
          unit: dto.unit ?? season.yieldUnit,
          grade: dto.grade ?? null,
          storage: dto.storage ?? null,
          notes: dto.notes ?? null,
          recordedByUserId: user.id,
        },
      });
      // Picking has started: a growing crop is now being harvested.
      if (season.status === 'GROWING') {
        await tx.cropSeason.update({ where: { id: dto.seasonId }, data: { status: 'HARVESTING' } });
        await tx.farmField.update({ where: { id: season.fieldId }, data: { status: 'HARVESTING' } });
      }
      return h;
    });
    await this.audit.log(tenant, user, 'Harvest', 'agri.harvest.recorded', harvest.id, meta, { quantity: harvest.quantity, unit: harvest.unit });
    return harvest;
  }

  async updateHarvest(tenant: TenantContext, user: AuthUser, id: string, dto: HarvestDto, meta: RequestMeta) {
    const existing = await this.prisma.harvest.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!existing) throw new NotFoundException('Harvest not found');
    let fieldId: string | undefined;
    if (dto.seasonId && dto.seasonId !== existing.seasonId) {
      await assertAgriRefs(this.prisma, tenant, { seasonId: dto.seasonId });
      fieldId = (await this.prisma.cropSeason.findUniqueOrThrow({ where: { id: dto.seasonId }, select: { fieldId: true } })).fieldId;
    }
    const { date, ...rest } = dto;
    const harvest = await this.prisma.harvest.update({ where: { id }, data: { ...rest, ...(date ? { date: day(date) } : {}), ...(fieldId ? { fieldId } : {}) } });
    await this.audit.log(tenant, user, 'Harvest', 'agri.harvest.updated', id, meta);
    return harvest;
  }

  async removeHarvest(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const existing = await this.prisma.harvest.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } });
    if (!existing) throw new NotFoundException('Harvest not found');
    await this.prisma.harvest.delete({ where: { id } });
    await this.audit.log(tenant, user, 'Harvest', 'agri.harvest.deleted', id, meta);
    return { ok: true };
  }

  // ── Produce sales ───────────────────────────────────────────────────────────
  async listSales(tenant: TenantContext, q: ListHarvestQuery) {
    const rows = await this.prisma.produceSale.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.seasonId ? { seasonId: q.seasonId } : {}),
        ...(q.crop ? { crop: q.crop } : {}),
        ...(q.farmId ? { season: { field: { farmId: q.farmId } } } : {}),
        ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lte: day(q.to) } : {}) } } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: 300,
      include: {
        customer: { select: { id: true, name: true, phone: true } },
        season: { select: { id: true, code: true, crop: true, field: { select: { name: true } } } },
        invoice: { select: { id: true, number: true, status: true, total: true, amountPaid: true, dueDate: true } },
      },
    });
    return rows.map((r) => ({ ...r, outstanding: r.invoice && r.invoice.status !== 'VOID' ? Math.max(0, r.invoice.total - r.invoice.amountPaid) : 0 }));
  }

  /** Buyers to pick from: customers who bought before first, then the rest. */
  async buyers(tenant: TenantContext) {
    const [customers, bought] = await Promise.all([
      this.prisma.customer.findMany({ where: { businessId: tenant.businessId }, orderBy: { name: 'asc' }, select: { id: true, name: true, phone: true, company: true } }),
      this.prisma.produceSale.groupBy({ by: ['customerId'], where: { businessId: tenant.businessId }, _sum: { amount: true }, _count: true }),
    ]);
    const stats = new Map(bought.map((b) => [b.customerId, { total: b._sum.amount ?? 0, sales: b._count }]));
    return customers
      .map((c) => ({ ...c, bought: stats.get(c.id) ?? null }))
      .sort((a, b) => (b.bought?.total ?? -1) - (a.bought?.total ?? -1) || a.name.localeCompare(b.name));
  }

  async createSale(tenant: TenantContext, user: AuthUser, dto: CreateSaleDto, meta: RequestMeta) {
    if (!dto.customerId && !dto.buyerName?.trim()) throw new BadRequestException('Choose a buyer or enter a new buyer name');
    await assertAgriRefs(this.prisma, tenant, { customerId: dto.customerId, seasonId: dto.seasonId });
    const businessId = tenant.businessId;
    const amount = Math.round(dto.quantity * dto.rate);
    if ((dto.paidNow ?? 0) > 0 && !dto.invoice) throw new BadRequestException('Raise an invoice to record a payment with the sale');
    const biz = await this.prisma.business.findUniqueOrThrow({ where: { id: businessId }, select: { settings: true } });
    const settings = readSettings(biz.settings);

    const sale = await this.prisma.$transaction(async (tx) => {
      const customerId =
        dto.customerId ??
        (await tx.customer.create({ data: { businessId, name: dto.buyerName!.trim(), phone: dto.buyerPhone?.trim() || null } })).id;
      let invoiceId: string | null = null;
      if (dto.invoice) {
        const taxRate = settings.produceTaxRate;
        const taxAmount = Math.round((amount * taxRate) / 100);
        const total = amount + taxAmount;
        const paid = Math.min(dto.paidNow ?? 0, total);
        const issue = day(dto.date);
        const inv = await tx.invoice.create({
          data: {
            businessId,
            number: await nextInvoiceNumber(tx, businessId),
            customerId,
            issueDate: issue,
            dueDate: new Date(issue.getTime() + 15 * DAY_MS),
            status: paid >= total ? 'PAID' : paid > 0 ? 'PARTIAL' : 'SENT',
            category: 'PRODUCE',
            items: [{ description: `${dto.crop}: ${round(dto.quantity, 3)} ${dto.unit} @ ${dto.rate}/${dto.unit}`, quantity: round(dto.quantity, 3), rate: dto.rate }] as unknown as Prisma.InputJsonValue,
            subtotal: amount,
            taxRate,
            taxAmount,
            total,
            amountPaid: paid,
            notes: [dto.notes, settings.paymentInstructions].filter(Boolean).join('\n') || null,
          },
        });
        if (paid > 0) {
          await tx.payment.create({
            data: { businessId, invoiceId: inv.id, customerId, amount: paid, date: issue, method: dto.paymentMethod || 'Cash', createdByUserId: user.id },
          });
        }
        invoiceId = inv.id;
      }
      return createWithCode(
        'PS-',
        () => tx.produceSale.count({ where: { businessId } }),
        async (code) => !!(await tx.produceSale.findFirst({ where: { businessId, number: code }, select: { id: true } })),
        (number) =>
          tx.produceSale.create({
            data: {
              businessId, number, seasonId: dto.seasonId ?? null, customerId, crop: dto.crop, date: day(dto.date),
              quantity: dto.quantity, unit: dto.unit, rate: dto.rate, amount, invoiceId, notes: dto.notes ?? null, createdByUserId: user.id,
            },
          }),
      );
    });
    await this.audit.log(tenant, user, 'ProduceSale', 'agri.sale.created', sale.id, meta, { number: sale.number, amount });
    return sale;
  }

  async updateSale(tenant: TenantContext, user: AuthUser, id: string, dto: SaleDto, meta: RequestMeta) {
    const existing = await this.prisma.produceSale.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!existing) throw new NotFoundException('Sale not found');
    const money = dto.quantity !== undefined || dto.rate !== undefined || dto.customerId !== undefined;
    if (existing.invoiceId && money) throw new ConflictException('This sale is invoiced. Change the quantity, rate or buyer on the invoice in Finance.');
    await assertAgriRefs(this.prisma, tenant, { customerId: dto.customerId, seasonId: dto.seasonId });
    const quantity = dto.quantity ?? existing.quantity;
    const rate = dto.rate ?? existing.rate;
    const { date, ...rest } = dto;
    const sale = await this.prisma.produceSale.update({
      where: { id },
      data: { ...rest, ...(date ? { date: day(date) } : {}), amount: Math.round(quantity * rate) },
    });
    await this.audit.log(tenant, user, 'ProduceSale', 'agri.sale.updated', id, meta);
    return sale;
  }

  async removeSale(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const existing = await this.prisma.produceSale.findFirst({ where: { id, businessId: tenant.businessId }, include: { invoice: { select: { id: true, amountPaid: true } } } });
    if (!existing) throw new NotFoundException('Sale not found');
    if (existing.invoice && existing.invoice.amountPaid > 0) throw new ConflictException('This sale has payments against its invoice. Void the invoice in Finance first.');
    await this.prisma.$transaction(async (tx) => {
      await tx.produceSale.delete({ where: { id } });
      if (existing.invoice) await tx.invoice.delete({ where: { id: existing.invoice.id } });
    });
    await this.audit.log(tenant, user, 'ProduceSale', 'agri.sale.deleted', id, meta);
    return { ok: true };
  }
}
