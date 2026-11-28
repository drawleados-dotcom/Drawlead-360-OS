import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { shipmentEvent } from './shipments.service';
import { CreateHubDto, CreateWarehouseItemDto, HubDto, HubScanDto, ListMovementsQuery, MovementDto, WarehouseItemDto } from './transport.dto';
import { DAY_MS, TransportAudit, assertRefs, createWithCode, day, round, userNames } from './tsp-common';

@Injectable()
export class WarehouseService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
  ) {}

  // ── Branches, warehouses, depots, hubs ─────────────────────────────────────
  async listHubs(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [hubs, items, inbound, atHub, vehicles] = await Promise.all([
      this.prisma.transportHub.findMany({ where: { businessId }, orderBy: [{ isActive: 'desc' }, { type: 'asc' }, { name: 'asc' }] }),
      this.prisma.warehouseItem.groupBy({ by: ['hubId'], where: { businessId }, _count: true, _sum: { quantity: true } }),
      this.prisma.shipment.groupBy({ by: ['destHubId'], where: { businessId, destHubId: { not: null }, status: { in: ['PICKED_UP', 'IN_TRANSIT'] } }, _count: true }),
      this.prisma.shipment.groupBy({ by: ['currentHubId'], where: { businessId, currentHubId: { not: null }, status: 'AT_HUB' }, _count: true }),
      this.prisma.vehicle.groupBy({ by: ['hubId'], where: { businessId, hubId: { not: null }, status: { not: 'INACTIVE' } }, _count: true }),
    ]);
    const m = <T extends { _count: number }>(rows: T[], key: keyof T) => new Map(rows.map((r) => [r[key] as unknown as string, r]));
    const itemsBy = m(items, 'hubId');
    const inBy = m(inbound, 'destHubId');
    const atBy = m(atHub, 'currentHubId');
    const vBy = m(vehicles, 'hubId');
    const managers = await userNames(this.prisma, hubs.map((h) => h.managerUserId));
    return hubs.map((h) => ({
      ...h,
      manager: h.managerUserId ? managers.get(h.managerUserId) ?? null : null,
      skus: itemsBy.get(h.id)?._count ?? 0,
      units: round(itemsBy.get(h.id)?._sum.quantity ?? 0, 2),
      incoming: inBy.get(h.id)?._count ?? 0,
      atHub: atBy.get(h.id)?._count ?? 0,
      vehicles: vBy.get(h.id)?._count ?? 0,
    }));
  }

  async getHub(tenant: TenantContext, id: string) {
    const businessId = tenant.businessId;
    const hub = await this.prisma.transportHub.findFirst({ where: { id, businessId } });
    if (!hub) throw new NotFoundException('Branch / warehouse not found');
    const since = new Date(Date.now() - 30 * DAY_MS);
    const ship = { id: true, number: true, status: true, senderName: true, senderCity: true, receiverName: true, receiverCity: true, packages: true, weightKg: true, expectedDelivery: true, updatedAt: true } as const;
    const [items, incoming, atHub, outgoing, movements] = await Promise.all([
      this.prisma.warehouseItem.findMany({ where: { businessId, hubId: id }, orderBy: [{ location: 'asc' }, { name: 'asc' }], include: { customer: { select: { id: true, name: true } } } }),
      this.prisma.shipment.findMany({ where: { businessId, destHubId: id, status: { in: ['PICKED_UP', 'IN_TRANSIT'] } }, orderBy: { expectedDelivery: 'asc' }, take: 200, select: ship }),
      this.prisma.shipment.findMany({ where: { businessId, currentHubId: id, status: 'AT_HUB' }, orderBy: { updatedAt: 'desc' }, take: 200, select: ship }),
      this.prisma.shipment.findMany({ where: { businessId, originHubId: id, status: { in: ['BOOKED', 'PICKUP_SCHEDULED', 'PICKED_UP'] } }, orderBy: { createdAt: 'asc' }, take: 200, select: ship }),
      this.prisma.warehouseMovement.findMany({
        where: { businessId, hubId: id, date: { gte: since } },
        orderBy: { date: 'desc' },
        take: 200,
        include: { item: { select: { id: true, sku: true, name: true, unit: true } }, shipment: { select: { id: true, number: true } } },
      }),
    ]);
    const names = await userNames(this.prisma, [hub.managerUserId, ...movements.map((x) => x.byUserId)]);
    return {
      ...hub,
      manager: hub.managerUserId ? names.get(hub.managerUserId) ?? null : null,
      items: items.map((i) => ({ ...i, low: i.reorderLevel > 0 && i.quantity <= i.reorderLevel })),
      incoming,
      atHub,
      outgoing,
      movements: movements.map((x) => ({ ...x, by: x.byUserId ? names.get(x.byUserId) ?? null : null })),
    };
  }

  async createHub(tenant: TenantContext, user: AuthUser, dto: CreateHubDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { userIds: [dto.managerUserId] });
    const businessId = tenant.businessId;
    const hub = await createWithCode(
      'HUB-', 3,
      () => this.prisma.transportHub.count({ where: { businessId } }),
      async (c) => !!(await this.prisma.transportHub.findFirst({ where: { businessId, code: c }, select: { id: true } })),
      (code) => this.prisma.transportHub.create({ data: { ...dto, businessId, code } }),
    );
    await this.audit.log(tenant, user, 'TransportHub', 'transport.hub.created', hub.id, meta, { name: hub.name, type: hub.type });
    return hub;
  }

  async updateHub(tenant: TenantContext, user: AuthUser, id: string, dto: HubDto, meta: RequestMeta) {
    await this.ensureHub(tenant, id);
    await assertRefs(this.prisma, tenant, { userIds: [dto.managerUserId] });
    const hub = await this.prisma.transportHub.update({ where: { id }, data: dto });
    await this.audit.log(tenant, user, 'TransportHub', 'transport.hub.updated', id, meta, { fields: Object.keys(dto) });
    return hub;
  }

  async removeHub(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    await this.ensureHub(tenant, id);
    const [items, shipments] = await Promise.all([
      this.prisma.warehouseItem.count({ where: { hubId: id, quantity: { gt: 0 } } }),
      this.prisma.shipment.count({ where: { OR: [{ originHubId: id }, { destHubId: id }, { currentHubId: id }] } }),
    ]);
    if (items || shipments) throw new ConflictException('This location has stock or shipments. Mark it inactive instead.');
    await this.prisma.transportHub.delete({ where: { id } });
    await this.audit.log(tenant, user, 'TransportHub', 'transport.hub.deleted', id, meta);
    return { ok: true };
  }

  private async ensureHub(tenant: TenantContext, id: string) {
    const h = await this.prisma.transportHub.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!h) throw new NotFoundException('Branch / warehouse not found');
    return h;
  }

  // ── Stock ───────────────────────────────────────────────────────────────────
  async listItems(tenant: TenantContext, hubId?: string, q?: string) {
    const s = q?.trim();
    const rows = await this.prisma.warehouseItem.findMany({
      where: {
        businessId: tenant.businessId,
        ...(hubId ? { hubId } : {}),
        ...(s ? { OR: [{ sku: { contains: s, mode: 'insensitive' } }, { name: { contains: s, mode: 'insensitive' } }, { location: { contains: s, mode: 'insensitive' } }] } : {}),
      },
      orderBy: [{ hub: { name: 'asc' } }, { location: 'asc' }, { name: 'asc' }],
      take: 1000,
      include: { hub: { select: { id: true, name: true } }, customer: { select: { id: true, name: true } } },
    });
    return rows.map((i) => ({ ...i, low: i.reorderLevel > 0 && i.quantity <= i.reorderLevel }));
  }

  async createItem(tenant: TenantContext, user: AuthUser, dto: CreateWarehouseItemDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { hubIds: [dto.hubId], customerId: dto.customerId });
    const { openingQty, ...rest } = dto;
    try {
      const item = await this.prisma.$transaction(async (tx) => {
        const i = await tx.warehouseItem.create({ data: { ...rest, sku: rest.sku.trim().toUpperCase(), businessId: tenant.businessId, quantity: openingQty ?? 0 } });
        if (openingQty) {
          await tx.warehouseMovement.create({ data: { businessId: tenant.businessId, hubId: i.hubId, itemId: i.id, type: 'IN', quantity: openingQty, toLocation: i.location, reference: 'Opening stock', byUserId: user.id } });
        }
        return i;
      });
      await this.audit.log(tenant, user, 'WarehouseItem', 'transport.stock.item_created', item.id, meta, { sku: item.sku });
      return item;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('That SKU already exists in this warehouse');
      throw e;
    }
  }

  async updateItem(tenant: TenantContext, user: AuthUser, id: string, dto: WarehouseItemDto, meta: RequestMeta) {
    const item = await this.prisma.warehouseItem.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!item) throw new NotFoundException('Item not found');
    if (dto.hubId && dto.hubId !== item.hubId) throw new BadRequestException('Move stock to another warehouse with a transfer');
    await assertRefs(this.prisma, tenant, { customerId: dto.customerId });
    const row = await this.prisma.warehouseItem.update({ where: { id }, data: { ...dto, ...(dto.sku ? { sku: dto.sku.trim().toUpperCase() } : {}) } });
    await this.audit.log(tenant, user, 'WarehouseItem', 'transport.stock.item_updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async removeItem(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const item = await this.prisma.warehouseItem.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!item) throw new NotFoundException('Item not found');
    if (item.quantity > 0) throw new ConflictException('Dispatch or adjust the stock to zero first');
    await this.prisma.warehouseItem.delete({ where: { id } });
    await this.audit.log(tenant, user, 'WarehouseItem', 'transport.stock.item_deleted', id, meta);
    return { ok: true };
  }

  /** Goods received / dispatched / moved to a bin / counted. */
  async move(tenant: TenantContext, user: AuthUser, dto: MovementDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { itemId: dto.itemId, shipmentIds: [dto.shipmentId] });
    const item = await this.prisma.warehouseItem.findUniqueOrThrow({ where: { id: dto.itemId } });
    if (dto.type !== 'ADJUST' && dto.quantity <= 0) throw new BadRequestException('Enter a quantity');
    const moved = await this.prisma.$transaction(async (tx) => {
      let quantity = dto.quantity;
      if (dto.type === 'IN') await tx.warehouseItem.update({ where: { id: item.id }, data: { quantity: { increment: dto.quantity } } });
      if (dto.type === 'OUT') {
        // Guarded decrement: stock never goes below zero, even with two dispatches at once.
        const n = await tx.warehouseItem.updateMany({ where: { id: item.id, quantity: { gte: dto.quantity } }, data: { quantity: { decrement: dto.quantity } } });
        if (!n.count) throw new ConflictException(`Only ${item.quantity} ${item.unit} of ${item.name} in stock`);
      }
      if (dto.type === 'TRANSFER') {
        if (!dto.toLocation) throw new BadRequestException('Enter the bin / rack to move to');
        await tx.warehouseItem.update({ where: { id: item.id }, data: { location: dto.toLocation } });
      }
      if (dto.type === 'ADJUST') {
        quantity = round(dto.quantity - item.quantity, 3);
        await tx.warehouseItem.update({ where: { id: item.id }, data: { quantity: dto.quantity } });
      }
      return tx.warehouseMovement.create({
        data: {
          businessId: tenant.businessId, hubId: item.hubId, itemId: item.id, shipmentId: dto.shipmentId ?? null, type: dto.type, quantity,
          fromLocation: item.location, toLocation: dto.type === 'TRANSFER' ? dto.toLocation ?? null : item.location,
          reference: dto.reference ?? null, note: dto.note ?? null, byUserId: user.id,
        },
      });
    });
    await this.audit.log(tenant, user, 'WarehouseMovement', `transport.stock.${dto.type.toLowerCase()}`, moved.id, meta, { sku: item.sku, quantity: moved.quantity });
    return moved;
  }

  async movements(tenant: TenantContext, q: ListMovementsQuery) {
    const rows = await this.prisma.warehouseMovement.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.hubId ? { hubId: q.hubId } : {}),
        ...(q.itemId ? { itemId: q.itemId } : {}),
        ...(q.type ? { type: q.type } : {}),
        ...(q.from || q.to ? { date: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + DAY_MS) } : {}) } } : {}),
      },
      orderBy: { date: 'desc' },
      take: 500,
      include: { hub: { select: { id: true, name: true } }, item: { select: { id: true, sku: true, name: true, unit: true } }, shipment: { select: { id: true, number: true } } },
    });
    const names = await userNames(this.prisma, rows.map((r) => r.byUserId));
    return rows.map((r) => ({ ...r, by: r.byUserId ? names.get(r.byUserId) ?? null : null }));
  }

  /** Inbound / outbound scan of a shipment at a hub (by number or tracking code). */
  async scan(tenant: TenantContext, user: AuthUser, dto: HubScanDto, meta: RequestMeta) {
    await assertRefs(this.prisma, tenant, { hubIds: [dto.hubId] });
    const code = dto.code.trim().toUpperCase();
    const s = await this.prisma.shipment.findFirst({ where: { businessId: tenant.businessId, OR: [{ number: code }, { trackingCode: code }] } });
    if (!s) throw new NotFoundException(`No shipment ${code}`);
    const hub = await this.prisma.transportHub.findUniqueOrThrow({ where: { id: dto.hubId }, select: { name: true, city: true } });
    if (['DELIVERED', 'CANCELLED', 'RETURNED'].includes(s.status)) throw new ConflictException(`${s.number} is ${s.status.toLowerCase()}`);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.action === 'RECEIVE') {
        const r = await tx.shipment.update({ where: { id: s.id }, data: { status: 'AT_HUB', currentHubId: dto.hubId, ...(s.pickedUpAt ? {} : { pickedUpAt: new Date() }) } });
        await shipmentEvent(tx, s, { status: 'AT_HUB', title: `Arrived at ${hub.name}`, location: hub.city, note: dto.note ?? null, byUserId: user.id });
        await tx.warehouseMovement.create({ data: { businessId: tenant.businessId, hubId: dto.hubId, shipmentId: s.id, type: 'IN', quantity: s.packages, reference: s.number, note: dto.note ?? 'Shipment received', byUserId: user.id } });
        return r;
      }
      if (s.currentHubId && s.currentHubId !== dto.hubId) throw new ConflictException(`${s.number} is not at ${hub.name}`);
      const r = await tx.shipment.update({ where: { id: s.id }, data: { status: s.destHubId === dto.hubId ? 'OUT_FOR_DELIVERY' : 'IN_TRANSIT', currentHubId: null } });
      await shipmentEvent(tx, s, { status: r.status, title: r.status === 'OUT_FOR_DELIVERY' ? 'Out for delivery' : `Departed ${hub.name}`, location: hub.city, note: dto.note ?? null, byUserId: user.id });
      await tx.warehouseMovement.create({ data: { businessId: tenant.businessId, hubId: dto.hubId, shipmentId: s.id, type: 'OUT', quantity: s.packages, reference: s.number, note: dto.note ?? 'Shipment dispatched', byUserId: user.id } });
      return r;
    });
    await this.audit.log(tenant, user, 'Shipment', `transport.hub.${dto.action.toLowerCase()}`, s.id, meta, { hubId: dto.hubId });
    return { id: updated.id, number: updated.number, status: updated.status, receiverName: s.receiverName, receiverCity: s.receiverCity, packages: s.packages };
  }
}
