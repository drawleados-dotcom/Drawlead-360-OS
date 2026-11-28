import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { RetailAudit, assertRefs, istRange, locationFilter, nextCode, num, r2, retailScope, retryOnCodeClash, userNames } from './retail-common';
import { LocationDto, RangeQuery, UpdateLocationDto } from './retail.dto';
import { REVENUE_STATUSES } from './sales-core';

/** Stores & warehouses, their managers, stock value and sales performance. */
@Injectable()
export class LocationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
  ) {}

  async list(tenant: TenantContext, user: AuthUser, q: RangeQuery = {}) {
    const scope = await retailScope(this.prisma, tenant, user);
    const range = istRange(q.from, q.to, 30);
    const rows = await this.prisma.retailLocation.findMany({
      where: { businessId: tenant.businessId, ...locationFilter(scope) },
      orderBy: [{ active: 'desc' }, { type: 'asc' }, { name: 'asc' }],
      include: { branch: { select: { id: true, name: true } } },
    });
    const ids = rows.map((r) => r.id);
    const [sales, stock, open] = await Promise.all([
      this.prisma.retailOrder.groupBy({ by: ['locationId'], where: { businessId: tenant.businessId, locationId: { in: ids }, status: { in: REVENUE_STATUSES }, createdAt: { gte: range.from, lt: range.to } }, _sum: { total: true, amountRefunded: true }, _count: true }),
      this.prisma.$queryRaw<{ locationId: string; cost: number | null; units: number | null; low: bigint }[]>`
        SELECT s."locationId", SUM(s."onHand" * v."purchasePrice")::float AS cost, SUM(s."onHand")::float AS units,
               COUNT(*) FILTER (WHERE s."onHand" - s."reserved" <= v."reorderLevel") AS low
        FROM "retail_stock" s JOIN "retail_variants" v ON v."id" = s."variantId"
        WHERE s."businessId" = ${tenant.businessId}::uuid GROUP BY s."locationId"`,
      this.prisma.retailOrder.groupBy({ by: ['locationId'], where: { businessId: tenant.businessId, locationId: { in: ids }, status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'] } }, _count: true }),
    ]);
    const names = await userNames(this.prisma, rows.map((r) => r.managerUserId));
    return rows.map((l) => {
      const s = sales.find((x) => x.locationId === l.id);
      const st = stock.find((x) => x.locationId === l.id);
      return {
        ...l,
        manager: l.managerUserId ? names.get(l.managerUserId) ?? null : null,
        sales: r2(num(s?._sum.total) - num(s?._sum.amountRefunded)),
        orders: s?._count ?? 0,
        avgOrder: s?._count ? r2((num(s._sum.total) - num(s._sum.amountRefunded)) / s._count) : 0,
        stockValue: r2(st?.cost ?? 0),
        units: st?.units ?? 0,
        lowStock: Number(st?.low ?? 0),
        openOrders: open.find((x) => x.locationId === l.id)?._count ?? 0,
      };
    });
  }

  async create(tenant: TenantContext, user: AuthUser, dto: LocationDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { branchId: dto.branchId, userIds: [dto.managerUserId] });
    const type = dto.type ?? 'STORE';
    const l = await retryOnCodeClash(async () => {
      const code = dto.code?.trim().toUpperCase() || (await nextCode(type === 'STORE' ? 'ST-' : 'WH-', 2, () => this.prisma.retailLocation.count({ where: { businessId: tenant.businessId, type } }), async (c) => !!(await this.prisma.retailLocation.findFirst({ where: { businessId: tenant.businessId, code: c }, select: { id: true } }))));
      if (dto.code && (await this.prisma.retailLocation.findFirst({ where: { businessId: tenant.businessId, code } }))) throw new ConflictException(`Code ${code} is already used`);
      const first = (await this.prisma.retailLocation.count({ where: { businessId: tenant.businessId } })) === 0;
      return this.prisma.$transaction(async (tx) => {
        if (dto.isDefault) await tx.retailLocation.updateMany({ where: { businessId: tenant.businessId }, data: { isDefault: false } });
        return tx.retailLocation.create({
          data: {
            businessId: tenant.businessId, code, name: dto.name.trim(), type, branchId: dto.branchId ?? null, address: dto.address ?? null, city: dto.city ?? null,
            state: dto.state ?? null, pincode: dto.pincode ?? null, phone: dto.phone ?? null, managerUserId: dto.managerUserId ?? null, isDefault: dto.isDefault ?? first, active: dto.active ?? true,
          },
        });
      });
    });
    await this.audit.log(tenant, user, 'RetailLocation', 'retail.location.created', l.id, meta, { name: l.name, type: l.type });
    return l;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateLocationDto, meta: RequestMeta) {
    const l = await this.prisma.retailLocation.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!l) throw new NotFoundException('Store / warehouse not found');
    await assertRefs(this.prisma, tenant, { branchId: dto.branchId, userIds: [dto.managerUserId] });
    if (dto.active === false) {
      const [stock, open] = await Promise.all([
        this.prisma.retailStock.count({ where: { locationId: id, onHand: { gt: 0 } } }),
        this.prisma.retailOrder.count({ where: { locationId: id, status: { in: ['PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'] } } }),
      ]);
      if (stock || open) throw new ConflictException(`Move its stock (${stock} item(s)) and finish ${open} open order(s) before closing this location`);
      if (l.isDefault) throw new BadRequestException('Make another store the default first');
    }
    if (dto.code && dto.code.toUpperCase() !== l.code && (await this.prisma.retailLocation.findFirst({ where: { businessId: tenant.businessId, code: dto.code.toUpperCase() } }))) throw new ConflictException('This code is already used');
    const row = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await tx.retailLocation.updateMany({ where: { businessId: tenant.businessId, id: { not: id } }, data: { isDefault: false } });
      return tx.retailLocation.update({
        where: { id },
        data: {
          ...(dto.code ? { code: dto.code.toUpperCase() } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.type ? { type: dto.type } : {}),
          ...(dto.branchId !== undefined ? { branchId: dto.branchId } : {}),
          ...(dto.address !== undefined ? { address: dto.address } : {}),
          ...(dto.city !== undefined ? { city: dto.city } : {}),
          ...(dto.state !== undefined ? { state: dto.state } : {}),
          ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
          ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
          ...(dto.managerUserId !== undefined ? { managerUserId: dto.managerUserId } : {}),
          ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
        },
      });
    });
    await this.audit.log(tenant, user, 'RetailLocation', 'retail.location.updated', id, meta);
    return row;
  }
}
