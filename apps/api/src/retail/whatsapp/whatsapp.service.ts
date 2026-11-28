import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RetailWaConnection } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../../common/types';
import {
  CHANNEL_LABEL,
  DAY_MS,
  Db,
  METHOD_LABEL,
  RetailAudit,
  RetailSettings,
  STATUS_LABEL,
  assertRefs,
  conversationScope,
  displayPhone,
  loadSettings,
  money,
  num,
  readSettings,
  retailScope,
  userNames,
  waPhone,
} from '../retail-common';
import { ConnectWhatsAppDto, ConversationUpdateDto, ListConversationsQuery, SendTemplateDto, SendTextDto } from '../retail.dto';
import { GraphError, OutgoingPayload, bodyParamCount, downloadMedia, listTemplates, markRead, phoneInfo } from './graph';
import { openSecret, sealSecret } from './secrets';

/** Free-form replies are allowed for 24 hours after the customer's last message (Meta policy). */
export const WINDOW_MS = 24 * 60 * 60 * 1000;
export const SALES_ROLES = ['owner', 'admin', 'store-manager', 'branch-manager', 'sales-executive'];

export const windowOpen = (lastInboundAt: Date | null | undefined) => !!lastInboundAt && Date.now() - lastInboundAt.getTime() < WINDOW_MS;

export function webhookUrl(): string | null {
  const base = process.env.PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_URL;
  return base ? `${base.replace(/\/$/, '')}/retail/whatsapp/webhook` : null;
}

export type OrderNotice = 'confirmed' | 'status' | 'payment' | 'cancelled';

/**
 * WhatsApp Business (official Cloud API) for Retail OS: one connected number
 * per business, the shared inbox, outgoing messages (queued; the worker sends
 * them with retries), approved templates and automatic order updates.
 */
@Injectable()
export class WhatsAppService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
  ) {}

  // ── Connection ──────────────────────────────────────────────────────────────
  private publicConnection(c: RetailWaConnection | null) {
    return {
      connected: !!c && c.status !== 'DISCONNECTED',
      status: c?.status ?? 'DISCONNECTED',
      phoneNumberId: c?.phoneNumberId ?? null,
      wabaId: c?.wabaId ?? null,
      displayPhone: c?.displayPhone ?? null,
      verifiedName: c?.verifiedName ?? null,
      qualityRating: c?.qualityRating ?? null,
      tokenLast4: c?.tokenLast4 ?? null,
      lastError: c?.lastError ?? null,
      lastWebhookAt: c?.lastWebhookAt ?? null,
      connectedAt: c?.connectedAt ?? null,
      webhookUrl: webhookUrl(),
      platformReady: { appSecret: !!process.env.WHATSAPP_APP_SECRET, verifyToken: !!process.env.WHATSAPP_VERIFY_TOKEN, secretsKey: !!process.env.INTEGRATION_SECRETS_KEY || process.env.NODE_ENV !== 'production' },
    };
  }

  async connection(tenant: TenantContext) {
    const c = await this.prisma.retailWaConnection.findUnique({ where: { businessId: tenant.businessId } });
    const templates = await this.prisma.retailWaTemplate.findMany({ where: { businessId: tenant.businessId }, orderBy: [{ status: 'asc' }, { name: 'asc' }] });
    return { ...this.publicConnection(c), templates };
  }

  async connect(tenant: TenantContext, user: AuthUser, dto: ConnectWhatsAppDto, meta: RequestMeta) {
    const token = dto.accessToken.trim();
    let info;
    try {
      info = await phoneInfo(dto.phoneNumberId, token);
    } catch (e) {
      throw new BadRequestException(`WhatsApp rejected these details: ${(e as Error).message}`);
    }
    const taken = await this.prisma.retailWaConnection.findUnique({ where: { phoneNumberId: dto.phoneNumberId } });
    if (taken && taken.businessId !== tenant.businessId) throw new ConflictException('This WhatsApp number is already connected to another business');
    const data = {
      phoneNumberId: dto.phoneNumberId,
      wabaId: dto.wabaId,
      displayPhone: info.display_phone_number ?? null,
      verifiedName: info.verified_name ?? null,
      qualityRating: info.quality_rating ?? null,
      accessTokenEnc: sealSecret(token),
      tokenLast4: token.slice(-4),
      status: 'CONNECTED' as const,
      lastError: null,
      connectedByUserId: user.id,
      connectedAt: new Date(),
    };
    await this.prisma.retailWaConnection.upsert({ where: { businessId: tenant.businessId }, create: { businessId: tenant.businessId, ...data }, update: data });
    await this.audit.log(tenant, user, 'RetailWaConnection', 'retail.whatsapp.connected', tenant.businessId, meta, { phoneNumberId: dto.phoneNumberId, display: info.display_phone_number ?? null });
    let templateError: string | null = null;
    try {
      await this.syncTemplates(tenant);
    } catch (e) {
      templateError = (e as Error).message;
    }
    return { ...(await this.connection(tenant)), templateError };
  }

  async disconnect(tenant: TenantContext, user: AuthUser, meta: RequestMeta) {
    const c = await this.prisma.retailWaConnection.findUnique({ where: { businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('WhatsApp is not connected');
    // The token is wiped; the phone number id stays so history keeps its context until reconnected.
    await this.prisma.retailWaConnection.update({ where: { id: c.id }, data: { status: 'DISCONNECTED', accessTokenEnc: sealSecret('revoked'), tokenLast4: '----' } });
    await this.prisma.retailWaMessage.updateMany({ where: { businessId: tenant.businessId, status: 'QUEUED' }, data: { status: 'FAILED', error: 'WhatsApp was disconnected' } });
    await this.audit.log(tenant, user, 'RetailWaConnection', 'retail.whatsapp.disconnected', tenant.businessId, meta);
    return this.connection(tenant);
  }

  /** Active connection + decrypted token for server-side calls. */
  async credentials(db: Db, businessId: string): Promise<{ conn: RetailWaConnection; token: string } | null> {
    const conn = await db.retailWaConnection.findUnique({ where: { businessId } });
    if (!conn || conn.status === 'DISCONNECTED') return null;
    return { conn, token: openSecret(conn.accessTokenEnc) };
  }

  async syncTemplates(tenant: TenantContext) {
    const cred = await this.credentials(this.prisma, tenant.businessId);
    if (!cred) throw new BadRequestException('Connect WhatsApp first');
    let rows;
    try {
      rows = await listTemplates(cred.conn.wabaId, cred.token);
    } catch (e) {
      await this.prisma.retailWaConnection.update({ where: { id: cred.conn.id }, data: { status: 'ERROR', lastError: (e as Error).message } });
      throw new BadRequestException(`Could not load templates: ${(e as Error).message}`);
    }
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      for (const t of rows) {
        const { body, count } = bodyParamCount(t);
        const data = { category: t.category, status: t.status, bodyText: body, paramCount: count, components: (t.components ?? []) as unknown as Prisma.InputJsonValue, syncedAt: now };
        await tx.retailWaTemplate.upsert({
          where: { businessId_name_language: { businessId: tenant.businessId, name: t.name, language: t.language } },
          create: { businessId: tenant.businessId, name: t.name, language: t.language, ...data },
          update: data,
        });
      }
      await tx.retailWaTemplate.deleteMany({ where: { businessId: tenant.businessId, syncedAt: { lt: now } } });
      await tx.retailWaConnection.update({ where: { id: cred.conn.id }, data: { status: 'CONNECTED', lastError: null } });
    });
    return this.prisma.retailWaTemplate.findMany({ where: { businessId: tenant.businessId }, orderBy: [{ status: 'asc' }, { name: 'asc' }] });
  }

  // ── Inbox ───────────────────────────────────────────────────────────────────
  async conversations(tenant: TenantContext, user: AuthUser, q: ListConversationsQuery) {
    const scope = await retailScope(this.prisma, tenant, user);
    const where: Prisma.RetailWaConversationWhereInput = {
      businessId: tenant.businessId,
      ...conversationScope(scope),
      ...(q.view === 'mine' ? { assignedUserId: user.id } : q.view === 'unassigned' ? { assignedUserId: null, status: { not: 'CLOSED' } } : q.view === 'new' ? { status: 'NEW_ENQUIRY' } : q.view === 'closed' ? { status: 'CLOSED' } : { status: { not: 'CLOSED' } }),
      ...(q.q
        ? { OR: [{ profileName: { contains: q.q, mode: 'insensitive' } }, { waId: { contains: q.q.replace(/\D/g, '') || q.q } }, { customer: { name: { contains: q.q, mode: 'insensitive' } } }] }
        : {}),
    };
    const [rows, counts] = await Promise.all([
      this.prisma.retailWaConversation.findMany({
        where,
        orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }],
        take: 200,
        include: {
          customer: { select: { id: true, name: true, retailProfile: { select: { segment: true } } } },
          orders: { where: { status: { notIn: ['CANCELLED', 'COMPLETED', 'DELIVERED', 'RETURNED'] } }, select: { id: true, number: true, status: true }, take: 3 },
        },
      }),
      this.prisma.retailWaConversation.groupBy({ by: ['status'], where: { businessId: tenant.businessId, ...conversationScope(scope) }, _count: true }),
    ]);
    const names = await userNames(this.prisma, rows.map((r) => r.assignedUserId));
    const unread = await this.prisma.retailWaConversation.aggregate({ where: { businessId: tenant.businessId, ...conversationScope(scope), unreadCount: { gt: 0 } }, _count: true });
    const conn = await this.prisma.retailWaConnection.findUnique({ where: { businessId: tenant.businessId }, select: { status: true, displayPhone: true } });
    return {
      connection: { connected: !!conn && conn.status !== 'DISCONNECTED', status: conn?.status ?? 'DISCONNECTED', displayPhone: conn?.displayPhone ?? null },
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
      unreadChats: unread._count,
      conversations: rows.map((c) => ({
        ...c,
        phone: displayPhone(c.waId),
        windowOpen: windowOpen(c.lastInboundAt),
        assignedTo: c.assignedUserId ? names.get(c.assignedUserId) ?? null : null,
      })),
    };
  }

  private async ensureConversation(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await retailScope(this.prisma, tenant, user);
    const c = await this.prisma.retailWaConversation.findFirst({ where: { id, businessId: tenant.businessId, ...conversationScope(scope) } });
    if (!c) throw new NotFoundException('Conversation not found');
    return c;
  }

  async conversation(tenant: TenantContext, user: AuthUser, id: string) {
    const c = await this.ensureConversation(tenant, user, id);
    const [messages, customer, orders, templates, settings] = await Promise.all([
      this.prisma.retailWaMessage.findMany({ where: { conversationId: id }, orderBy: { createdAt: 'desc' }, take: 300 }),
      c.customerId
        ? this.prisma.customer.findUnique({
            where: { id: c.customerId },
            select: {
              id: true, name: true, phone: true, email: true, address: true,
              retailProfile: { select: { segment: true, loyaltyPoints: true, storeCredit: true, totalSpent: true, ordersCount: true, lastOrderAt: true, whatsappOptIn: true, discountPct: true } },
              retailAddresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
            },
          })
        : null,
      this.prisma.retailOrder.findMany({
        where: { businessId: tenant.businessId, OR: [{ conversationId: id }, ...(c.customerId ? [{ customerId: c.customerId }] : [])] },
        orderBy: { createdAt: 'desc' },
        take: 15,
        select: { id: true, number: true, status: true, channel: true, total: true, paymentStatus: true, createdAt: true },
      }),
      this.prisma.retailWaTemplate.findMany({ where: { businessId: tenant.businessId, status: 'APPROVED' }, orderBy: { name: 'asc' } }),
      loadSettings(this.prisma, tenant.businessId),
    ]);
    const names = await userNames(this.prisma, [c.assignedUserId, ...messages.map((m) => m.sentByUserId)]);
    if (c.unreadCount > 0) {
      await this.prisma.retailWaConversation.update({ where: { id }, data: { unreadCount: 0 } });
      const lastIn = messages.find((m) => m.direction === 'IN' && m.waMessageId);
      if (lastIn?.waMessageId) void this.sendReadReceipt(tenant.businessId, lastIn.waMessageId);
    }
    return {
      ...c,
      unreadCount: 0,
      phone: displayPhone(c.waId),
      windowOpen: windowOpen(c.lastInboundAt),
      windowClosesAt: c.lastInboundAt ? new Date(c.lastInboundAt.getTime() + WINDOW_MS) : null,
      assignedTo: c.assignedUserId ? names.get(c.assignedUserId) ?? null : null,
      messages: messages.reverse().map((m) => ({ ...m, sentBy: m.sentByUserId ? names.get(m.sentByUserId) ?? null : null })),
      customer,
      orders,
      templates,
      autoTemplates: settings.whatsapp.templates,
    };
  }

  private async sendReadReceipt(businessId: string, waMessageId: string) {
    try {
      const cred = await this.credentials(this.prisma, businessId);
      if (cred) await markRead(cred.conn.phoneNumberId, cred.token, waMessageId);
    } catch {
      /* best effort */
    }
  }

  async updateConversation(tenant: TenantContext, user: AuthUser, id: string, dto: ConversationUpdateDto, meta: RequestMeta) {
    const c = await this.ensureConversation(tenant, user, id);
    await assertRefs(this.prisma, tenant, { userIds: [dto.assignedUserId], customerId: dto.customerId });
    const data: Prisma.RetailWaConversationUncheckedUpdateInput = {};
    if (dto.assignedUserId !== undefined) data.assignedUserId = dto.assignedUserId;
    if (dto.status) data.status = dto.status;
    if (dto.customerId !== undefined) {
      data.customerId = dto.customerId;
      if (dto.customerId) await this.linkPhone(this.prisma, tenant.businessId, dto.customerId, c.waId);
    }
    const row = await this.prisma.retailWaConversation.update({ where: { id }, data });
    if (dto.assignedUserId && dto.assignedUserId !== c.assignedUserId && dto.assignedUserId !== user.id) {
      await this.prisma.notification.createMany({
        data: [{ businessId: tenant.businessId, userId: dto.assignedUserId, type: 'retail.whatsapp.assigned', title: `WhatsApp chat assigned to you: ${c.profileName ?? displayPhone(c.waId)}`, link: `/retail/whatsapp?c=${id}` }],
      });
    }
    await this.audit.log(tenant, user, 'RetailWaConversation', 'retail.whatsapp.conversation.updated', id, meta, dto as unknown as Prisma.InputJsonValue);
    return row;
  }

  /** Remembers the WhatsApp number on the customer's retail profile. */
  async linkPhone(db: Db, businessId: string, customerId: string, wa: string) {
    const other = await db.retailCustomer.findFirst({ where: { businessId, waPhone: wa, NOT: { customerId } } });
    if (other) await db.retailCustomer.update({ where: { id: other.id }, data: { waPhone: null } });
    await db.retailCustomer.upsert({ where: { customerId }, create: { businessId, customerId, waPhone: wa }, update: { waPhone: wa } });
  }

  /** Opens a chat with an existing customer (only templates can be sent until they reply). */
  async startConversation(tenant: TenantContext, user: AuthUser, customerId: string) {
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, businessId: tenant.businessId }, include: { retailProfile: true } });
    if (!customer) throw new NotFoundException('Customer not found');
    const wa = customer.retailProfile?.waPhone ?? waPhone(customer.phone);
    if (!wa) throw new BadRequestException('This customer has no valid mobile number');
    const conv = await this.prisma.retailWaConversation.upsert({
      where: { businessId_waId: { businessId: tenant.businessId, waId: wa } },
      create: { businessId: tenant.businessId, waId: wa, profileName: customer.name, customerId, status: 'OPEN', assignedUserId: user.id },
      update: { customerId },
    });
    await this.linkPhone(this.prisma, tenant.businessId, customerId, wa);
    return conv;
  }

  // ── Sending ─────────────────────────────────────────────────────────────────
  async sendText(tenant: TenantContext, user: AuthUser, id: string, dto: SendTextDto) {
    const c = await this.ensureConversation(tenant, user, id);
    await this.assertCanSend(tenant.businessId, c.optedOut);
    if (!windowOpen(c.lastInboundAt)) {
      throw new ConflictException('More than 24 hours since the customer last wrote: WhatsApp only allows an approved template now.');
    }
    return this.queue(this.prisma, { businessId: tenant.businessId, conversationId: id, userId: user.id, payload: { type: 'text', text: dto.text } });
  }

  async sendTemplate(tenant: TenantContext, user: AuthUser, id: string, dto: SendTemplateDto) {
    const c = await this.ensureConversation(tenant, user, id);
    await this.assertCanSend(tenant.businessId, c.optedOut);
    const t = await this.prisma.retailWaTemplate.findUnique({ where: { businessId_name_language: { businessId: tenant.businessId, name: dto.name, language: dto.language } } });
    if (!t || t.status !== 'APPROVED') throw new BadRequestException('Choose an approved template (sync templates if you just created one)');
    const params = (dto.params ?? []).slice(0, t.paramCount);
    if (params.length < t.paramCount) throw new BadRequestException(`This template needs ${t.paramCount} value(s)`);
    return this.queue(this.prisma, { businessId: tenant.businessId, conversationId: id, userId: user.id, payload: { type: 'template', name: t.name, language: t.language, params }, preview: fillTemplate(t.bodyText, params) });
  }

  private async assertCanSend(businessId: string, optedOut: boolean) {
    const conn = await this.prisma.retailWaConnection.findUnique({ where: { businessId }, select: { status: true } });
    if (!conn || conn.status === 'DISCONNECTED') throw new BadRequestException('Connect your WhatsApp Business number in Retail Settings → WhatsApp first');
    if (optedOut) throw new ConflictException('This customer has opted out of WhatsApp messages (they sent STOP)');
  }

  /** Stores an outgoing message as QUEUED; the background worker sends it. */
  async queue(
    db: Db,
    m: { businessId: string; conversationId: string; userId?: string | null; payload: OutgoingPayload; preview?: string; orderId?: string | null; campaignId?: string | null },
  ) {
    const body = m.payload.type === 'text' ? m.payload.text : m.preview ?? `[template: ${m.payload.name}]`;
    const msg = await db.retailWaMessage.create({
      data: {
        businessId: m.businessId,
        conversationId: m.conversationId,
        direction: 'OUT',
        type: m.payload.type,
        body,
        templateName: m.payload.type === 'template' ? m.payload.name : null,
        templateLang: m.payload.type === 'template' ? m.payload.language : null,
        templateParams: m.payload.type === 'template' ? m.payload.params : undefined,
        status: 'QUEUED',
        orderId: m.orderId ?? null,
        campaignId: m.campaignId ?? null,
        sentByUserId: m.userId ?? null,
      },
    });
    await db.retailWaConversation.update({
      where: { id: m.conversationId },
      data: { lastMessageAt: msg.createdAt, lastMessagePreview: body.slice(0, 160), ...(m.campaignId ? {} : { status: 'OPEN' }) },
    });
    return msg;
  }

  async media(tenant: TenantContext, user: AuthUser, messageId: string) {
    const m = await this.prisma.retailWaMessage.findFirst({ where: { id: messageId, businessId: tenant.businessId } });
    if (!m) throw new NotFoundException('Message not found');
    await this.ensureConversation(tenant, user, m.conversationId);
    const mediaId = (m.media as { id?: string } | null)?.id;
    if (!mediaId) throw new NotFoundException('This message has no attachment');
    const cred = await this.credentials(this.prisma, tenant.businessId);
    if (!cred) throw new BadRequestException('WhatsApp is not connected');
    try {
      return await downloadMedia(mediaId, cred.token);
    } catch (e) {
      throw new NotFoundException(e instanceof GraphError ? e.message : 'Attachment not available');
    }
  }

  // ── Automatic order updates ─────────────────────────────────────────────────
  /**
   * Queues a WhatsApp update for an order when the customer can be messaged:
   * within the 24-hour window as plain text, otherwise with the approved
   * template set in Retail Settings. Returns why nothing was sent, if so.
   */
  async notifyOrder(businessId: string, orderId: string, kind: OrderNotice, detail: { note?: string; amount?: number; method?: string } = {}, userId?: string | null): Promise<{ queued: boolean; reason?: string }> {
    const order = await this.prisma.retailOrder.findFirst({
      where: { id: orderId, businessId },
      include: {
        items: { select: { productName: true, variantName: true, quantity: true, unit: true } },
        location: { select: { name: true, address: true, city: true, phone: true } },
        customer: { select: { name: true, phone: true, retailProfile: { select: { waPhone: true, whatsappOptIn: true } } } },
        delivery: { select: { assignedUserId: true } },
        business: { select: { name: true, currency: true, settings: true } },
      },
    });
    if (!order) return { queued: false, reason: 'Order not found' };
    const conn = await this.prisma.retailWaConnection.findUnique({ where: { businessId }, select: { status: true } });
    if (!conn || conn.status === 'DISCONNECTED') return { queued: false, reason: 'WhatsApp is not connected' };
    const wa = order.customer?.retailProfile?.waPhone ?? waPhone(order.customerPhone ?? order.customer?.phone);
    if (!wa) return { queued: false, reason: 'No WhatsApp number for this customer' };

    let conv = order.conversationId ? await this.prisma.retailWaConversation.findUnique({ where: { id: order.conversationId } }) : null;
    conv ??= await this.prisma.retailWaConversation.findUnique({ where: { businessId_waId: { businessId, waId: wa } } });
    if (conv?.optedOut) return { queued: false, reason: 'Customer opted out of WhatsApp messages' };
    // Business-initiated messages need the customer's consent: they wrote to us before, or opted in.
    if (!conv && !order.customer?.retailProfile?.whatsappOptIn) return { queued: false, reason: 'Customer has not opted in to WhatsApp messages' };
    conv ??= await this.prisma.retailWaConversation.create({
      data: { businessId, waId: wa, profileName: order.customerName ?? order.customer?.name ?? null, customerId: order.customerId, status: 'OPEN' },
    });

    const settings = readSettings(order.business.settings);
    const cur = order.business.currency;
    const name = (order.customerName ?? order.customer?.name ?? 'there').split(' ')[0];
    const due = Math.max(0, num(order.total) - num(order.amountPaid));
    const text = orderMessage(kind, {
      name, number: order.number, business: order.business.name, status: order.status, total: money(num(order.total), cur), due: due > 0 ? money(due, cur) : null,
      items: order.items.map((i) => `• ${i.productName}${i.variantName && i.variantName !== 'Default' ? ` (${i.variantName})` : ''} × ${num(i.quantity)}${i.unit !== 'pcs' ? ` ${i.unit}` : ''}`),
      fulfilment: order.fulfilment, store: order.location, note: detail.note, amount: detail.amount != null ? money(detail.amount, cur) : undefined,
      method: detail.method ? METHOD_LABEL[detail.method] ?? detail.method : undefined, paymentInstructions: settings.paymentInstructions,
    });

    let payload: OutgoingPayload;
    let preview: string | undefined;
    if (windowOpen(conv.lastInboundAt)) {
      payload = { type: 'text', text };
    } else {
      const ref = templateFor(settings, kind);
      if (!ref) return { queued: false, reason: 'Outside the 24-hour window and no template is set for this update (Retail Settings → WhatsApp)' };
      const t = await this.prisma.retailWaTemplate.findUnique({ where: { businessId_name_language: { businessId, name: ref.name, language: ref.language } } });
      if (!t || t.status !== 'APPROVED') return { queued: false, reason: `Template ${ref.name} is not approved` };
      const third = kind === 'payment' ? `${detail.amount != null ? money(detail.amount, cur) : ''} received${due > 0 ? `, ${money(due, cur)} due` : ''}` : kind === 'cancelled' ? detail.note ?? 'Cancelled' : kind === 'confirmed' ? money(num(order.total), cur) : STATUS_LABEL[order.status] ?? order.status;
      const params = [name, order.number, third].slice(0, t.paramCount);
      payload = { type: 'template', name: t.name, language: t.language, params };
      preview = fillTemplate(t.bodyText, params);
    }
    await this.queue(this.prisma, { businessId, conversationId: conv.id, payload, preview, orderId, userId });
    if (!order.conversationId) await this.prisma.retailOrder.update({ where: { id: orderId }, data: { conversationId: conv.id } });
    return { queued: true };
  }
}

export function templateFor(s: RetailSettings, kind: OrderNotice) {
  return s.whatsapp.templates[kind] ?? null;
}

export function fillTemplate(body: string | null, params: string[]): string {
  if (!body) return params.join(' · ');
  return body.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => params[Number(n) - 1] ?? '');
}

function orderMessage(
  kind: OrderNotice,
  o: {
    name: string; number: string; business: string; status: string; total: string; due: string | null; items: string[];
    fulfilment: string; store: { name: string; address: string | null; city: string | null; phone: string | null };
    note?: string; amount?: string; method?: string; paymentInstructions: string;
  },
): string {
  const lines: string[] = [];
  if (kind === 'confirmed') {
    lines.push(`Hi ${o.name}, your order *${o.number}* is confirmed ✅`, '', ...o.items.slice(0, 15), '', `Total: *${o.total}*`);
    if (o.due) lines.push(`To pay: ${o.due}${o.paymentInstructions ? `\n${o.paymentInstructions}` : ''}`);
    lines.push(o.fulfilment === 'DELIVERY' ? 'We will message you when it is out for delivery.' : o.fulfilment === 'PICKUP' ? `We will tell you when it is ready for pickup at ${o.store.name}.` : '');
    lines.push(`Thank you for shopping with ${o.business}!`);
  } else if (kind === 'payment') {
    lines.push(`Hi ${o.name}, we received *${o.amount}*${o.method ? ` (${o.method})` : ''} for order ${o.number}. ${o.due ? `Balance due: ${o.due}.` : 'Paid in full. Thank you!'}`);
  } else if (kind === 'cancelled') {
    lines.push(`Hi ${o.name}, your order ${o.number} has been cancelled.${o.note ? ` Reason: ${o.note}.` : ''} Any amount you paid will be refunded. Sorry for the trouble.`);
  } else {
    const where = [o.store.name, o.store.address, o.store.city].filter(Boolean).join(', ');
    const text: Record<string, string> = {
      PROCESSING: `we are preparing your order ${o.number}.`,
      PACKED: `your order ${o.number} is packed.`,
      READY_FOR_PICKUP: `your order ${o.number} is ready for pickup at ${where}${o.store.phone ? ` (${o.store.phone})` : ''}.${o.due ? ` Amount due: ${o.due}.` : ''}`,
      OUT_FOR_DELIVERY: `your order ${o.number} is out for delivery and will reach you soon.${o.due ? ` Please keep ${o.due} ready.` : ''}`,
      DELIVERED: `your order ${o.number} has been delivered. Thank you for shopping with ${o.business}!`,
      COMPLETED: `your order ${o.number} is complete. Thank you for shopping with ${o.business}!`,
      CONFIRMED: `your order ${o.number} is confirmed.`,
    };
    lines.push(`Hi ${o.name}, ${text[o.status] ?? `order ${o.number}: ${STATUS_LABEL[o.status] ?? o.status}.`}`);
    if (o.note) lines.push(o.note);
  }
  return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim();
}

export const channelLabel = (c: string) => CHANNEL_LABEL[c] ?? c;
export const daysAgo = (n: number) => new Date(Date.now() - n * DAY_MS);
