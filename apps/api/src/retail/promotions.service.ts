import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { DAY_MS, NO_MATCH, RetailAudit, TX, assertRefs, loadSettings, num, r2, userNames } from './retail-common';
import { CampaignDto, PromotionDto, UpdatePromotionDto } from './retail.dto';
import { WhatsAppService, fillTemplate } from './whatsapp/whatsapp.service';

/**
 * Promotions: automatic discount campaigns, product / category offers,
 * segment offers and coupon codes; loyalty programme overview; WhatsApp
 * promotional campaigns (approved MARKETING templates, opted-in customers
 * only) with delivery / read stats and orders attributed within 7 days.
 */
@Injectable()
export class PromotionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
    private readonly wa: WhatsAppService,
  ) {}

  async list(tenant: TenantContext) {
    const rows = await this.prisma.retailPromotion.findMany({ where: { businessId: tenant.businessId }, orderBy: [{ active: 'desc' }, { createdAt: 'desc' }] });
    const stats = await this.prisma.retailOrder.groupBy({
      by: ['promotionId'],
      where: { businessId: tenant.businessId, promotionId: { in: rows.map((r) => r.id) }, status: { notIn: ['CANCELLED', 'DRAFT'] } },
      _count: true,
      _sum: { total: true, orderDiscount: true },
    });
    const now = new Date();
    return rows.map((p) => {
      const s = stats.find((x) => x.promotionId === p.id);
      const state = !p.active ? 'PAUSED' : p.endsAt && p.endsAt < now ? 'ENDED' : p.startsAt && p.startsAt > now ? 'SCHEDULED' : p.usageLimit && p.usedCount >= p.usageLimit ? 'USED_UP' : 'LIVE';
      return { ...p, state, orders: s?._count ?? 0, sales: num(s?._sum.total), discountGiven: num(s?._sum.orderDiscount) };
    });
  }

  private data(dto: Partial<PromotionDto>) {
    if (dto.type === 'PERCENT' && dto.value != null && dto.value > 100) throw new BadRequestException('A percentage discount cannot be over 100%');
    if (dto.startsAt && dto.endsAt && new Date(dto.endsAt) < new Date(dto.startsAt)) throw new BadRequestException('The end date is before the start date');
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.code !== undefined ? { code: dto.code ? dto.code.trim().toUpperCase() : null } : {}),
      ...(dto.type ? { type: dto.type } : {}),
      ...(dto.value !== undefined ? { value: r2(dto.value) } : {}),
      ...(dto.scope ? { scope: dto.scope } : {}),
      ...(dto.categoryIds ? { categoryIds: dto.categoryIds } : {}),
      ...(dto.productIds ? { productIds: dto.productIds } : {}),
      ...(dto.minOrderValue !== undefined ? { minOrderValue: r2(dto.minOrderValue) } : {}),
      ...(dto.maxDiscount !== undefined ? { maxDiscount: dto.maxDiscount == null ? null : r2(dto.maxDiscount) } : {}),
      ...(dto.segments ? { segments: dto.segments } : {}),
      ...(dto.channels ? { channels: dto.channels } : {}),
      ...(dto.usageLimit !== undefined ? { usageLimit: dto.usageLimit } : {}),
      ...(dto.perCustomerLimit !== undefined ? { perCustomerLimit: dto.perCustomerLimit } : {}),
      ...(dto.startsAt !== undefined ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null } : {}),
      ...(dto.endsAt !== undefined ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null } : {}),
      ...(dto.active !== undefined ? { active: dto.active } : {}),
    };
  }

  private async check(tenant: TenantContext, dto: Partial<PromotionDto>, id: string | null) {
    await assertRefs(this.prisma, tenant, { categoryIds: dto.categoryIds, productIds: dto.productIds });
    if (dto.scope === 'CATEGORY' && !dto.categoryIds?.length) throw new BadRequestException('Pick the categories this offer applies to');
    if (dto.scope === 'PRODUCT' && !dto.productIds?.length) throw new BadRequestException('Pick the products this offer applies to');
    if (dto.code) {
      const clash = await this.prisma.retailPromotion.findFirst({ where: { businessId: tenant.businessId, code: dto.code.trim().toUpperCase(), id: { not: id ?? NO_MATCH } } });
      if (clash) throw new ConflictException('This coupon code is already used');
    }
    if (dto.segments?.length) {
      const s = await loadSettings(this.prisma, tenant.businessId);
      const bad = dto.segments.filter((x) => !s.segments.includes(x));
      if (bad.length) throw new BadRequestException(`Unknown segment: ${bad.join(', ')}`);
    }
  }

  async create(tenant: TenantContext, user: AuthUser, dto: PromotionDto, meta: RequestMeta) {
    await this.check(tenant, dto, null);
    const p = await this.prisma.retailPromotion.create({ data: { businessId: tenant.businessId, ...this.data(dto), name: dto.name.trim(), type: dto.type, value: r2(dto.value), createdByUserId: user.id } });
    await this.audit.log(tenant, user, 'RetailPromotion', 'retail.promotion.created', p.id, meta, { name: p.name, code: p.code });
    return p;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdatePromotionDto, meta: RequestMeta) {
    if (!(await this.prisma.retailPromotion.findFirst({ where: { id, businessId: tenant.businessId } }))) throw new NotFoundException('Promotion not found');
    await this.check(tenant, dto, id);
    const p = await this.prisma.retailPromotion.update({ where: { id }, data: this.data(dto) });
    await this.audit.log(tenant, user, 'RetailPromotion', 'retail.promotion.updated', id, meta);
    return p;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.prisma.retailPromotion.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!p) throw new NotFoundException('Promotion not found');
    const used = await this.prisma.retailOrder.count({ where: { promotionId: id } });
    if (used) await this.prisma.retailPromotion.update({ where: { id }, data: { active: false } });
    else await this.prisma.retailPromotion.delete({ where: { id } });
    await this.audit.log(tenant, user, 'RetailPromotion', used ? 'retail.promotion.paused' : 'retail.promotion.deleted', id, meta);
    return { ok: true, paused: !!used };
  }

  async loyalty(tenant: TenantContext) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    const since = new Date(Date.now() - 30 * DAY_MS);
    const [members, outstanding, earned, redeemed, top] = await Promise.all([
      this.prisma.retailCustomer.count({ where: { businessId: tenant.businessId, loyaltyPoints: { gt: 0 } } }),
      this.prisma.retailCustomer.aggregate({ where: { businessId: tenant.businessId }, _sum: { loyaltyPoints: true, storeCredit: true } }),
      this.prisma.retailLoyaltyEntry.aggregate({ where: { businessId: tenant.businessId, reason: 'EARN', createdAt: { gte: since } }, _sum: { points: true } }),
      this.prisma.retailLoyaltyEntry.aggregate({ where: { businessId: tenant.businessId, reason: 'REDEEM', createdAt: { gte: since } }, _sum: { points: true } }),
      this.prisma.retailCustomer.findMany({ where: { businessId: tenant.businessId, loyaltyPoints: { gt: 0 } }, orderBy: { loyaltyPoints: 'desc' }, take: 10, include: { customer: { select: { id: true, name: true, phone: true } } } }),
    ]);
    const pts = outstanding._sum.loyaltyPoints ?? 0;
    return {
      settings: s.loyalty,
      members,
      pointsOutstanding: pts,
      liability: r2(pts * s.loyalty.pointValue),
      storeCredit: num(outstanding._sum.storeCredit),
      earned30: earned._sum.points ?? 0,
      redeemed30: -(redeemed._sum.points ?? 0),
      top: top.map((t) => ({ id: t.customer.id, name: t.customer.name, phone: t.customer.phone, points: t.loyaltyPoints, segment: t.segment })),
    };
  }

  // ── WhatsApp campaigns ──────────────────────────────────────────────────────
  private audienceWhere(tenant: TenantContext, a: { segments?: string[]; minSpent?: number; lastOrderWithinDays?: number }): Prisma.RetailCustomerWhereInput {
    return {
      businessId: tenant.businessId,
      whatsappOptIn: true,
      waPhone: { not: null },
      ...(a.segments?.length ? { segment: { in: a.segments } } : {}),
      ...(a.minSpent ? { totalSpent: { gte: a.minSpent } } : {}),
      ...(a.lastOrderWithinDays ? { lastOrderAt: { gte: new Date(Date.now() - a.lastOrderWithinDays * DAY_MS) } } : {}),
    };
  }

  /** How many opted-in customers a campaign would reach. */
  async audience(tenant: TenantContext, a: { segments?: string[]; minSpent?: number; lastOrderWithinDays?: number }) {
    const optedOut = await this.prisma.retailWaConversation.findMany({ where: { businessId: tenant.businessId, optedOut: true }, select: { waId: true } });
    const count = await this.prisma.retailCustomer.count({ where: { ...this.audienceWhere(tenant, a), ...(optedOut.length ? { waPhone: { notIn: optedOut.map((o) => o.waId) } } : {}) } });
    const total = await this.prisma.retailCustomer.count({ where: { businessId: tenant.businessId } });
    return { reach: count, customers: total };
  }

  async campaigns(tenant: TenantContext) {
    const rows = await this.prisma.retailCampaign.findMany({ where: { businessId: tenant.businessId }, orderBy: { createdAt: 'desc' }, take: 100 });
    const stats = await this.prisma.retailWaMessage.groupBy({ by: ['campaignId', 'status'], where: { campaignId: { in: rows.map((r) => r.id) } }, _count: true });
    const names = await userNames(this.prisma, rows.map((r) => r.createdByUserId));
    const out = [];
    for (const c of rows) {
      const st = Object.fromEntries(stats.filter((s) => s.campaignId === c.id).map((s) => [s.status, s._count]));
      const sent = (st.SENT ?? 0) + (st.DELIVERED ?? 0) + (st.READ ?? 0);
      out.push({
        ...c,
        createdBy: c.createdByUserId ? names.get(c.createdByUserId) ?? null : null,
        stats: { queued: st.QUEUED ?? 0, sent, delivered: (st.DELIVERED ?? 0) + (st.READ ?? 0), read: st.READ ?? 0, failed: st.FAILED ?? 0 },
        ...(await this.attribution(tenant.businessId, c.id, c.sentAt ?? c.createdAt)),
      });
    }
    return out;
  }

  /** Orders placed by recipients within 7 days of the campaign. */
  private async attribution(businessId: string, campaignId: string, at: Date) {
    const convs = await this.prisma.retailWaMessage.findMany({ where: { campaignId, status: { in: ['SENT', 'DELIVERED', 'READ'] } }, select: { conversation: { select: { customerId: true } } } });
    const ids = [...new Set(convs.map((c) => c.conversation.customerId).filter((x): x is string => !!x))];
    if (!ids.length) return { orders: 0, sales: 0 };
    const agg = await this.prisma.retailOrder.aggregate({ where: { businessId, customerId: { in: ids }, status: { notIn: ['CANCELLED', 'DRAFT'] }, createdAt: { gte: at, lt: new Date(at.getTime() + 7 * DAY_MS) } }, _count: true, _sum: { total: true } });
    return { orders: agg._count, sales: num(agg._sum.total) };
  }

  async createCampaign(tenant: TenantContext, user: AuthUser, dto: CampaignDto, meta: RequestMeta) {
    const t = await this.prisma.retailWaTemplate.findUnique({ where: { businessId_name_language: { businessId: tenant.businessId, name: dto.templateName, language: dto.templateLang } } });
    if (!t || t.status !== 'APPROVED') throw new BadRequestException('Choose an approved WhatsApp template (sync templates first)');
    if (t.category !== 'MARKETING') throw new BadRequestException('Promotional campaigns must use a MARKETING template (Meta policy)');
    if ((dto.params ?? []).length < t.paramCount) throw new BadRequestException(`This template needs ${t.paramCount} value(s); use {{name}} for the customer's first name`);
    if (dto.promotionId && !(await this.prisma.retailPromotion.findFirst({ where: { id: dto.promotionId, businessId: tenant.businessId } }))) throw new BadRequestException('Promotion not found');
    const c = await this.prisma.retailCampaign.create({
      data: {
        businessId: tenant.businessId, name: dto.name.trim(), templateName: t.name, templateLang: t.language, params: dto.params ?? [], audience: (dto.audience ?? {}) as Prisma.InputJsonValue,
        promotionId: dto.promotionId ?? null, status: dto.scheduledAt ? 'SCHEDULED' : 'DRAFT', scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null, createdByUserId: user.id,
      },
    });
    await this.audit.log(tenant, user, 'RetailCampaign', 'retail.campaign.created', c.id, meta, { name: c.name, template: t.name });
    return c;
  }

  async campaignAction(tenant: TenantContext, user: AuthUser, id: string, action: 'send' | 'cancel', meta: RequestMeta) {
    const c = await this.prisma.retailCampaign.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (action === 'cancel') {
      if (!['DRAFT', 'SCHEDULED', 'SENDING'].includes(c.status)) throw new ConflictException('This campaign is finished');
      await this.prisma.$transaction([
        this.prisma.retailWaMessage.updateMany({ where: { campaignId: id, status: 'QUEUED' }, data: { status: 'FAILED', error: 'Campaign cancelled' } }),
        this.prisma.retailCampaign.update({ where: { id }, data: { status: 'CANCELLED' } }),
      ]);
      await this.audit.log(tenant, user, 'RetailCampaign', 'retail.campaign.cancelled', id, meta);
      return { ok: true };
    }
    if (!['DRAFT', 'SCHEDULED'].includes(c.status)) throw new ConflictException('This campaign was already sent');
    const n = await this.send(tenant.businessId, id, user.id);
    await this.audit.log(tenant, user, 'RetailCampaign', 'retail.campaign.sent', id, meta, { recipients: n });
    return { recipients: n };
  }

  /** Queues one template message per opted-in recipient. Used by "send now" and the scheduler. */
  async send(businessId: string, campaignId: string, userId: string | null) {
    const c = await this.prisma.retailCampaign.findUniqueOrThrow({ where: { id: campaignId } });
    const conn = await this.prisma.retailWaConnection.findUnique({ where: { businessId } });
    if (!conn || conn.status === 'DISCONNECTED') throw new BadRequestException('Connect WhatsApp first');
    const t = await this.prisma.retailWaTemplate.findUnique({ where: { businessId_name_language: { businessId, name: c.templateName, language: c.templateLang } } });
    if (!t || t.status !== 'APPROVED') throw new BadRequestException(`Template ${c.templateName} is no longer approved`);
    const claimed = await this.prisma.retailCampaign.updateMany({ where: { id: campaignId, status: { in: ['DRAFT', 'SCHEDULED'] } }, data: { status: 'SENDING' } });
    if (!claimed.count) return 0;
    const tenant = { businessId } as TenantContext;
    const optedOut = new Set((await this.prisma.retailWaConversation.findMany({ where: { businessId, optedOut: true }, select: { waId: true } })).map((o) => o.waId));
    const recipients = (await this.prisma.retailCustomer.findMany({ where: this.audienceWhere(tenant, (c.audience as Record<string, never>) ?? {}), include: { customer: { select: { name: true } } }, take: 10_000 })).filter((r) => r.waPhone && !optedOut.has(r.waPhone));
    const params = (c.params as string[]) ?? [];
    let n = 0;
    for (const r of recipients) {
      const first = r.customer.name.split(' ')[0] || 'there';
      const filled = params.slice(0, t.paramCount).map((p) => p.replace(/\{\{\s*name\s*\}\}/gi, first));
      await this.prisma.$transaction(async (tx) => {
        const conv = await tx.retailWaConversation.upsert({
          where: { businessId_waId: { businessId, waId: r.waPhone! } },
          create: { businessId, waId: r.waPhone!, profileName: r.customer.name, customerId: r.customerId, status: 'OPEN' },
          update: {},
        });
        await this.wa.queue(tx, { businessId, conversationId: conv.id, userId, campaignId, payload: { type: 'template', name: t.name, language: t.language, params: filled }, preview: fillTemplate(t.bodyText, filled) });
      }, TX);
      n++;
    }
    await this.prisma.retailCampaign.update({ where: { id: campaignId }, data: { recipients: n, sentAt: new Date(), ...(n === 0 ? { status: 'SENT' } : {}) } });
    return n;
  }
}
