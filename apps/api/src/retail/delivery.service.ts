import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RetailDeliveryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, signedRetailPodPath, validateUpload } from '../real-estate/storage';
import { RetailAudit, TX, assertRefs, can, istDayStart, loadSettings, nextCode, num, r2, retailScope, retryOnCodeClash, userNames } from './retail-common';
import { CreateDeliveryDto, DeliveryAssignDto, DeliveryStatusDto, ListDeliveriesQuery } from './retail.dto';
import { RANK, recordPayment } from './sales-core';
import { OrdersService } from './orders.service';

const NEXT: Record<RetailDeliveryStatus, RetailDeliveryStatus[]> = {
  PENDING: ['PICKED_UP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  ASSIGNED: ['PICKED_UP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  PICKED_UP: ['OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  FAILED: ['OUT_FOR_DELIVERY', 'RETURNED', 'CANCELLED'],
  DELIVERED: [],
  RETURNED: [],
  CANCELLED: [],
};
const DISPATCH_ROLES = ['owner', 'admin', 'store-manager', 'branch-manager'];

/**
 * Home deliveries: one per order, assigned to delivery staff, with status,
 * cash on delivery, failed attempts and proof of delivery (name, note,
 * photo, location). Delivery staff only ever see their own deliveries.
 */
@Injectable()
export class DeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly orders: OrdersService,
    private readonly notifications: NotificationsService,
  ) {}

  private canManage = (t: TenantContext, u: AuthUser) => can(t, u, 'retail.delivery.manage') || can(t, u, 'retail.delivery.read');

  private present<T extends { podPhotoKey: string | null; id: string }>(d: T) {
    const { podPhotoKey, ...rest } = d;
    return { ...rest, podPhotoUrl: podPhotoKey ? signedRetailPodPath(d.id) : null };
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListDeliveriesQuery) {
    const scope = await retailScope(this.prisma, tenant, user);
    const mineOnly = !this.canManage(tenant, user);
    const where: Prisma.RetailDeliveryWhereInput = {
      businessId: tenant.businessId,
      ...(mineOnly ? { assignedUserId: user.id } : q.assignedUserId ? { assignedUserId: q.assignedUserId } : {}),
      ...(scope.locationIds ? { order: { locationId: { in: scope.locationIds } } } : {}),
      ...(q.view === 'open' || !q.view ? { status: { in: ['PENDING', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'FAILED'] } }
        : q.view === 'today' ? { OR: [{ scheduledFor: { gte: istDayStart(), lt: new Date(istDayStart().getTime() + 86_400_000) } }, { deliveredAt: { gte: istDayStart() } }] }
          : q.view === 'failed' ? { status: { in: ['FAILED', 'RETURNED'] } }
            : q.view === 'done' ? { status: 'DELIVERED' } : {}),
    };
    const rows = await this.prisma.retailDelivery.findMany({
      where,
      orderBy: [{ scheduledFor: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      take: 300,
      include: { order: { select: { id: true, number: true, channel: true, status: true, total: true, amountPaid: true, customerName: true, customerPhone: true, location: { select: { name: true } }, _count: { select: { items: true } } } } },
    });
    const names = await userNames(this.prisma, rows.map((r) => r.assignedUserId));
    const counts = await this.prisma.retailDelivery.groupBy({ by: ['status'], where: { businessId: tenant.businessId, ...(mineOnly ? { assignedUserId: user.id } : {}) }, _count: true });
    return {
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
      rows: rows.map((d) => ({ ...this.present(d), assignedTo: d.assignedUserId ? names.get(d.assignedUserId) ?? null : null, due: r2(Math.max(0, num(d.order.total) - num(d.order.amountPaid))) })),
    };
  }

  /** People who can be given deliveries (delivery staff + managers). */
  async staff(tenant: TenantContext) {
    const rows = await this.prisma.membership.findMany({
      where: { businessId: tenant.businessId, status: 'ACTIVE', role: { slug: { in: ['delivery-person', 'branch-manager', 'store-manager', 'sales-executive'] } } },
      select: { userId: true, role: { select: { name: true, slug: true } }, user: { select: { firstName: true, lastName: true } } },
    });
    const busy = await this.prisma.retailDelivery.groupBy({ by: ['assignedUserId'], where: { businessId: tenant.businessId, status: { in: ['ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY'] } }, _count: true });
    return rows
      .map((r) => ({ id: r.userId, name: `${r.user.firstName} ${r.user.lastName === '-' ? '' : r.user.lastName}`.trim(), role: r.role.name, delivery: r.role.slug === 'delivery-person', open: busy.find((b) => b.assignedUserId === r.userId)?._count ?? 0 }))
      .sort((a, b) => Number(b.delivery) - Number(a.delivery) || a.name.localeCompare(b.name));
  }

  private async ensure(tenant: TenantContext, user: AuthUser, id: string) {
    const d = await this.prisma.retailDelivery.findFirst({ where: { id, businessId: tenant.businessId }, include: { order: true } });
    if (!d) throw new NotFoundException('Delivery not found');
    if (!this.canManage(tenant, user) && d.assignedUserId !== user.id) throw new NotFoundException('Delivery not found');
    const scope = await retailScope(this.prisma, tenant, user);
    if (scope.locationIds && !scope.locationIds.includes(d.order.locationId) && d.assignedUserId !== user.id) throw new NotFoundException('Delivery not found');
    return d;
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    const d = await this.ensure(tenant, user, id);
    const order = await this.prisma.retailOrder.findUniqueOrThrow({
      where: { id: d.orderId },
      select: { id: true, number: true, status: true, total: true, amountPaid: true, customerName: true, customerPhone: true, notes: true, items: { select: { productName: true, variantName: true, quantity: true, unit: true } }, location: { select: { name: true, address: true, phone: true } } },
    });
    const names = await userNames(this.prisma, [d.assignedUserId]);
    return { ...this.present(d), order, assignedTo: d.assignedUserId ? names.get(d.assignedUserId) ?? null : null, due: r2(Math.max(0, num(order.total) - num(order.amountPaid))) };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreateDeliveryDto, meta: RequestMeta) {
    const o = await this.orders.ensure(tenant, user, dto.orderId);
    if (['CANCELLED', 'RETURNED', 'DRAFT', 'PENDING_CONFIRMATION'].includes(o.status)) throw new ConflictException('Confirm the order before arranging delivery');
    if (await this.prisma.retailDelivery.findUnique({ where: { orderId: o.id } })) throw new ConflictException('This order already has a delivery');
    await assertRefs(this.prisma, tenant, { userIds: [dto.assignedUserId] });
    const address = dto.address ?? (o.shippingAddress as Record<string, unknown> | null);
    if (!address) throw new BadRequestException('Enter the delivery address');
    const d = await retryOnCodeClash(() =>
      this.prisma.$transaction(async (tx) => {
        const number = await nextCode('DLV-', 4, () => tx.retailDelivery.count({ where: { businessId: tenant.businessId } }), async (n) => !!(await tx.retailDelivery.findFirst({ where: { businessId: tenant.businessId, number: n }, select: { id: true } })));
        if (o.fulfilment !== 'DELIVERY') await tx.retailOrder.update({ where: { id: o.id }, data: { fulfilment: 'DELIVERY', shippingAddress: address as Prisma.InputJsonValue } });
        return tx.retailDelivery.create({
          data: {
            businessId: tenant.businessId, number, orderId: o.id, status: dto.assignedUserId ? 'ASSIGNED' : 'PENDING', assignedUserId: dto.assignedUserId ?? null,
            scheduledFor: dto.scheduledFor ? new Date(dto.scheduledFor) : null, address: { name: o.customerName, phone: o.customerPhone, ...address } as Prisma.InputJsonValue,
            charge: num(o.deliveryCharge), codAmount: dto.codAmount ?? r2(Math.max(0, num(o.total) - num(o.amountPaid))), notes: dto.notes ?? null,
          },
        });
      }, TX),
    );
    if (dto.assignedUserId) await this.tellAssignee(tenant, d.assignedUserId!, d.number, o.number, d.id, user.id);
    await this.audit.log(tenant, user, 'RetailDelivery', 'retail.delivery.created', d.id, meta, { number: d.number, order: o.number });
    return this.get(tenant, user, d.id);
  }

  private async tellAssignee(tenant: TenantContext, userId: string, number: string, orderNo: string, id: string, actor: string) {
    if (userId === actor) return;
    await this.notifications.notify({ businessId: tenant.businessId, userIds: [userId], type: 'retail.delivery.assigned', title: `Delivery ${number} assigned to you`, body: `Order ${orderNo}`, link: `/retail/my-deliveries?d=${id}` });
  }

  async assign(tenant: TenantContext, user: AuthUser, id: string, dto: DeliveryAssignDto, meta: RequestMeta) {
    const d = await this.ensure(tenant, user, id);
    if (['DELIVERED', 'RETURNED', 'CANCELLED'].includes(d.status)) throw new ConflictException('This delivery is closed');
    await assertRefs(this.prisma, tenant, { userIds: [dto.assignedUserId] });
    await this.prisma.retailDelivery.update({
      where: { id },
      data: {
        assignedUserId: dto.assignedUserId,
        ...(dto.scheduledFor !== undefined ? { scheduledFor: dto.scheduledFor ? new Date(dto.scheduledFor) : null } : {}),
        ...(d.status === 'PENDING' && dto.assignedUserId ? { status: 'ASSIGNED' } : {}),
      },
    });
    if (dto.assignedUserId) await this.tellAssignee(tenant, dto.assignedUserId, d.number, d.order.number, id, user.id);
    await this.audit.log(tenant, user, 'RetailDelivery', 'retail.delivery.assigned', id, meta, { userId: dto.assignedUserId });
    return this.get(tenant, user, id);
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, dto: DeliveryStatusDto, meta: RequestMeta) {
    const d = await this.ensure(tenant, user, id);
    if (!NEXT[d.status].includes(dto.status)) throw new ConflictException(`A ${d.status.toLowerCase().replace(/_/g, ' ')} delivery cannot be marked ${dto.status.toLowerCase().replace(/_/g, ' ')}`);
    if (!this.canManage(tenant, user) && ['RETURNED', 'CANCELLED'].includes(dto.status)) throw new ForbiddenException('Ask the store to close this delivery');
    if (dto.status === 'FAILED' && !dto.failReason) throw new BadRequestException('Say why the delivery failed');
    const s = await loadSettings(this.prisma, tenant.businessId);
    const now = new Date();
    const cod = r2(dto.codCollected ?? 0);
    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.RetailDeliveryUpdateInput = { status: dto.status };
      if (dto.status === 'PICKED_UP' || (dto.status === 'OUT_FOR_DELIVERY' && !d.pickedUpAt)) data.pickedUpAt = now;
      if (dto.status === 'FAILED') {
        data.attempts = { increment: 1 };
        data.failReason = dto.failReason;
      }
      if (dto.status === 'DELIVERED') {
        data.deliveredAt = now;
        data.podName = dto.podName ?? null;
        data.podNote = dto.podNote ?? null;
        data.podLat = dto.lat ?? null;
        data.podLng = dto.lng ?? null;
        if (cod > 0) data.codCollected = { increment: cod };
      }
      await tx.retailDelivery.update({ where: { id }, data });
      const o = await tx.retailOrder.findUniqueOrThrow({ where: { id: d.orderId } });
      const go = async (target: 'PACKED' | 'OUT_FOR_DELIVERY' | 'DELIVERED') => {
        // Walk the order forward through the allowed steps.
        const path: ('PACKED' | 'OUT_FOR_DELIVERY' | 'DELIVERED')[] = target === 'DELIVERED' ? ['OUT_FOR_DELIVERY', 'DELIVERED'] : [target];
        for (const step of path) {
          const cur = await tx.retailOrder.findUniqueOrThrow({ where: { id: o.id }, select: { status: true } });
          if (cur.status === step || RANK[cur.status] > RANK[step]) continue;
          if (step === 'OUT_FOR_DELIVERY' && !['CONFIRMED', 'PROCESSING', 'PACKED'].includes(cur.status)) continue;
          await this.orders.transition(tx, tenant, user, o.id, step, s, `Delivery ${d.number}${dto.failReason ? `: ${dto.failReason}` : ''}`);
        }
      };
      if (dto.status === 'PICKED_UP' || dto.status === 'OUT_FOR_DELIVERY') await go('OUT_FOR_DELIVERY');
      if (dto.status === 'DELIVERED') {
        if (cod > 0) await recordPayment(tx, o.id, { method: dto.codMethod ?? 'COD', amount: cod, reference: `Delivery ${d.number}` }, user.id, null);
        await go('DELIVERED');
      }
      if (dto.status === 'FAILED' && o.status === 'OUT_FOR_DELIVERY') await this.orders.transition(tx, tenant, user, o.id, 'PACKED', s, `Delivery attempt failed: ${dto.failReason}`);
    }, TX);
    if (dto.status === 'RETURNED') await this.orders.cancel(tenant, user, d.orderId, { reason: `Not delivered (${d.failReason ?? 'returned to store'})`, notify: false }, meta);
    if (dto.status === 'OUT_FOR_DELIVERY' || dto.status === 'DELIVERED') await this.orders.autoNotify(tenant, user, d.orderId, 'status', s.whatsapp.autoStatus);
    if (dto.status === 'FAILED' && s.notify.deliveries) {
      const users = await this.notifications.usersWithRole(tenant.businessId, DISPATCH_ROLES);
      await this.notifications.notify({ businessId: tenant.businessId, userIds: users.filter((u) => u !== user.id), type: 'retail.delivery.failed', title: `Delivery ${d.number} failed`, body: dto.failReason, link: `/retail/deliveries?d=${id}` });
    }
    await this.audit.log(tenant, user, 'RetailDelivery', `retail.delivery.${dto.status.toLowerCase()}`, id, meta, { cod: cod || null, reason: dto.failReason ?? null });
    return this.get(tenant, user, id);
  }

  async uploadPod(tenant: TenantContext, user: AuthUser, id: string, file: UploadedFile | undefined, meta: RequestMeta) {
    const d = await this.ensure(tenant, user, id);
    const rule = validateUpload(file, true);
    const key = newStorageKey(tenant.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    await this.prisma.retailDelivery.update({ where: { id }, data: { podPhotoKey: key, podPhotoMime: file!.mimetype } });
    if (d.podPhotoKey) await fileStorage().remove(d.podPhotoKey).catch(() => undefined);
    await this.audit.log(tenant, user, 'RetailDelivery', 'retail.delivery.pod_photo', id, meta);
    return { url: signedRetailPodPath(id) };
  }

  async podFile(id: string) {
    const d = await this.prisma.retailDelivery.findUnique({ where: { id }, select: { podPhotoKey: true, podPhotoMime: true, number: true } });
    if (!d?.podPhotoKey) throw new NotFoundException('No photo');
    return { name: `${d.number}.jpg`, mimeType: d.podPhotoMime ?? 'image/jpeg', data: await fileStorage().get(d.podPhotoKey) };
  }
}
