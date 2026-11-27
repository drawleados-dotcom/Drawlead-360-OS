import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, TenantContext } from '../common/types';
import { assertRefs, toDate } from '../common/refs';
import {
  CreateItemDto,
  CreateMovementDto,
  ListMovementsQuery,
  UpdateItemDto,
} from './operations.dto';

/** Round stock quantities to 3 decimals to avoid float drift (0.1 + 0.2). */
const q3 = (n: number) => Math.round(n * 1000) / 1000;

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  async listItems(tenant: TenantContext, q?: string) {
    const items = await this.prisma.inventoryItem.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { sku: { contains: q, mode: 'insensitive' } },
                { category: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    return items.map((i) => ({
      ...i,
      stockValue: Math.round(i.quantity * i.unitCost),
      lowStock: i.isActive && i.reorderLevel > 0 && i.quantity <= i.reorderLevel,
    }));
  }

  async createItem(tenant: TenantContext, user: AuthUser, dto: CreateItemDto) {
    if (dto.sku) await this.ensureSkuFree(tenant, dto.sku);
    return this.prisma.$transaction(async (tx) => {
      const opening = q3(dto.openingQuantity ?? 0);
      const item = await tx.inventoryItem.create({
        data: {
          businessId: tenant.businessId,
          name: dto.name,
          sku: dto.sku || null,
          category: dto.category ?? null,
          unit: dto.unit || 'unit',
          reorderLevel: dto.reorderLevel ?? 0,
          unitCost: dto.unitCost ?? 0,
          quantity: opening,
        },
      });
      if (opening > 0) {
        await tx.stockMovement.create({
          data: {
            businessId: tenant.businessId,
            itemId: item.id,
            type: 'ADJUST',
            quantity: opening,
            unitCost: item.unitCost,
            totalCost: Math.round(opening * item.unitCost),
            note: 'Opening stock',
            actorUserId: user.id,
          },
        });
      }
      return item;
    });
  }

  async updateItem(tenant: TenantContext, id: string, dto: UpdateItemDto) {
    await this.ensureItem(tenant, id);
    if (dto.sku) await this.ensureSkuFree(tenant, dto.sku, id);
    return this.prisma.inventoryItem.update({
      where: { id },
      data: {
        name: dto.name,
        sku: dto.sku === '' ? null : dto.sku,
        category: dto.category,
        unit: dto.unit,
        reorderLevel: dto.reorderLevel,
        unitCost: dto.unitCost,
        isActive: dto.isActive,
      },
    });
  }

  listMovements(tenant: TenantContext, query: ListMovementsQuery) {
    return this.prisma.stockMovement.findMany({
      where: {
        businessId: tenant.businessId,
        ...(query.itemId ? { itemId: query.itemId } : {}),
        ...(query.projectId ? { projectId: query.projectId } : {}),
        ...(query.type ? { type: query.type } : {}),
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: {
        item: { select: { id: true, name: true, unit: true } },
        project: { select: { id: true, name: true, code: true } },
      },
      take: 300,
    });
  }

  /**
   * Records a stock movement and updates on-hand quantity atomically.
   * IN also refreshes the item's unit cost; OUT is valued at current cost and
   * may not take stock below zero.
   */
  async createMovement(tenant: TenantContext, user: AuthUser, dto: CreateMovementDto) {
    await assertRefs(this.prisma, tenant, { itemId: dto.itemId, projectId: dto.projectId });
    if (dto.type !== 'ADJUST' && dto.quantity <= 0) {
      throw new BadRequestException('Quantity must be greater than zero');
    }
    if (dto.type === 'ADJUST' && dto.quantity === 0) {
      throw new BadRequestException('Adjustment quantity cannot be zero');
    }

    return this.prisma.$transaction(async (tx) => {
      const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: dto.itemId } });
      const delta = dto.type === 'OUT' ? -dto.quantity : dto.quantity;
      const next = q3(item.quantity + delta);
      if (next < 0) {
        throw new BadRequestException(
          `Not enough stock: ${item.quantity} ${item.unit} on hand`,
        );
      }
      const unitCost = dto.type === 'IN' ? dto.unitCost ?? item.unitCost : item.unitCost;

      // Conditional update guards against a concurrent movement racing us.
      const updated = await tx.inventoryItem.updateMany({
        where: { id: item.id, quantity: item.quantity },
        data: {
          quantity: next,
          ...(dto.type === 'IN' && dto.unitCost !== undefined ? { unitCost: dto.unitCost } : {}),
        },
      });
      if (updated.count === 0) {
        throw new ConflictException('Stock changed while saving — please retry');
      }

      return tx.stockMovement.create({
        data: {
          businessId: tenant.businessId,
          itemId: item.id,
          projectId: dto.projectId ?? null,
          type: dto.type,
          quantity: q3(dto.quantity),
          unitCost,
          totalCost: Math.round(Math.abs(dto.quantity) * unitCost),
          supplier: dto.supplier ?? null,
          note: dto.note ?? null,
          date: toDate(dto.date) ?? new Date(),
          actorUserId: user.id,
        },
        include: {
          item: { select: { id: true, name: true, unit: true, quantity: true } },
          project: { select: { id: true, name: true, code: true } },
        },
      });
    });
  }

  private async ensureItem(tenant: TenantContext, id: string) {
    const item = await this.prisma.inventoryItem.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!item) throw new NotFoundException('Item not found');
    return item;
  }

  private async ensureSkuFree(tenant: TenantContext, sku: string, exceptId?: string) {
    const clash = await this.prisma.inventoryItem.findFirst({
      where: { businessId: tenant.businessId, sku, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true },
    });
    if (clash) throw new ConflictException(`SKU "${sku}" is already used`);
  }
}
