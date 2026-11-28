import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, RetailMsgStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../../notifications/notifications.module';
import { DAY_MS, displayPhone, loadSettings } from '../retail-common';
import { GraphError, OutgoingPayload, sendMessage } from './graph';
import { SALES_ROLES, WhatsAppService } from './whatsapp.service';

const TICK_MS = 3_000;
const MAX_EVENT_ATTEMPTS = 5;
const MAX_SEND_ATTEMPTS = 5;
/** Backoff before retry n (1-based). */
const BACKOFF_S = [15, 60, 300, 1800, 3600];
const STATUS_RANK: Record<RetailMsgStatus, number> = { QUEUED: 0, SENT: 1, DELIVERED: 2, READ: 3, FAILED: 4, RECEIVED: 0 };

interface WaMessage {
  id: string;
  from: string;
  timestamp?: string;
  type: string;
  text?: { body?: string };
  image?: { id: string; mime_type?: string; caption?: string };
  video?: { id: string; mime_type?: string; caption?: string };
  audio?: { id: string; mime_type?: string };
  sticker?: { id: string; mime_type?: string };
  document?: { id: string; mime_type?: string; caption?: string; filename?: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string; description?: string } };
  button?: { text?: string };
  reaction?: { emoji?: string };
  order?: { product_items?: { product_retailer_id?: string; quantity?: number; item_price?: number }[]; text?: string };
  contacts?: { name?: { formatted_name?: string }; phones?: { phone?: string }[] }[];
}
interface WaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp?: string;
  errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[];
}

const OPT_OUT = /^\s*(stop|unsubscribe|stop all)\s*$/i;
const OPT_IN = /^\s*(start|subscribe)\s*$/i;

/**
 * WhatsApp background jobs (every 3 s, safe with several API instances):
 *   - processes stored webhook events (new messages → conversations,
 *     customers and alerts; delivery / read receipts → message status);
 *   - sends queued outgoing messages with retry + backoff;
 *   - finishes campaigns whose messages have all been sent.
 */
@Injectable()
export class WhatsAppWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('WhatsAppWorker');
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly wa: WhatsAppService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit() {
    if (process.env.DISABLE_SCHEDULER === 'true' || process.env.DISABLE_WHATSAPP_WORKER === 'true') return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.processEvents();
      await this.sendQueued();
      await this.finishCampaigns();
    } catch (e) {
      this.logger.error(`WhatsApp worker: ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  // ── Incoming ────────────────────────────────────────────────────────────────
  private async processEvents() {
    for (let i = 0; i < 25; i++) {
      let claimedId: string | null = null;
      try {
        const done = await this.prisma.$transaction(
          async (tx) => {
            const rows = await tx.$queryRaw<{ id: string; payload: Prisma.JsonValue }[]>`
              SELECT "id", "payload" FROM "retail_wa_webhook_events"
              WHERE "processedAt" IS NULL AND "attempts" < ${MAX_EVENT_ATTEMPTS}
              ORDER BY "receivedAt" LIMIT 1 FOR UPDATE SKIP LOCKED`;
            if (!rows.length) return false;
            claimedId = rows[0].id;
            const businessId = await this.handlePayload(tx, rows[0].payload);
            await tx.retailWaWebhookEvent.update({ where: { id: rows[0].id }, data: { processedAt: new Date(), businessId, attempts: { increment: 1 }, error: null } });
            return true;
          },
          { timeout: 20_000 },
        );
        if (!done) return;
      } catch (e) {
        if (claimedId) {
          await this.prisma.retailWaWebhookEvent.update({ where: { id: claimedId }, data: { attempts: { increment: 1 }, error: (e as Error).message.slice(0, 500) } }).catch(() => undefined);
        }
        this.logger.error(`Webhook event failed: ${(e as Error).message}`);
        return;
      }
    }
  }

  private async handlePayload(tx: Prisma.TransactionClient, payload: Prisma.JsonValue): Promise<string | null> {
    const entries = ((payload as { entry?: unknown[] })?.entry ?? []) as { changes?: { field?: string; value?: Record<string, unknown> }[] }[];
    let businessId: string | null = null;
    for (const entry of entries) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages' || !change.value) continue;
        const value = change.value as { metadata?: { phone_number_id?: string }; contacts?: { wa_id?: string; profile?: { name?: string } }[]; messages?: WaMessage[]; statuses?: WaStatus[] };
        const pnid = value.metadata?.phone_number_id;
        if (!pnid) continue;
        const conn = await tx.retailWaConnection.findUnique({ where: { phoneNumberId: pnid } });
        if (!conn) continue;
        businessId = conn.businessId;
        await tx.retailWaConnection.update({ where: { id: conn.id }, data: { lastWebhookAt: new Date() } });
        const names = new Map((value.contacts ?? []).map((c) => [c.wa_id ?? '', c.profile?.name ?? null]));
        for (const m of value.messages ?? []) await this.inbound(tx, conn.businessId, m, names.get(m.from) ?? null);
        for (const s of value.statuses ?? []) await this.status(tx, conn.businessId, s);
      }
    }
    return businessId;
  }

  private async inbound(tx: Prisma.TransactionClient, businessId: string, m: WaMessage, profileName: string | null) {
    if (await tx.retailWaMessage.findUnique({ where: { waMessageId: m.id }, select: { id: true } })) return;
    const at = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date();
    const { body, media } = describe(m);
    let conv = await tx.retailWaConversation.findUnique({ where: { businessId_waId: { businessId, waId: m.from } } });
    const isNew = !conv;
    const customerId = conv?.customerId ?? (await this.matchOrCreateCustomer(tx, businessId, m.from, profileName));
    const optOut = m.type === 'text' && OPT_OUT.test(body ?? '');
    const optIn = m.type === 'text' && OPT_IN.test(body ?? '');
    conv = conv
      ? await tx.retailWaConversation.update({
          where: { id: conv.id },
          data: {
            profileName: profileName ?? conv.profileName,
            customerId,
            lastMessageAt: at,
            lastInboundAt: at,
            lastMessagePreview: (body ?? `[${m.type}]`).slice(0, 160),
            unreadCount: { increment: 1 },
            ...(conv.status === 'CLOSED' ? { status: 'OPEN' as const } : {}),
            ...(optOut ? { optedOut: true } : optIn ? { optedOut: false } : {}),
          },
        })
      : await tx.retailWaConversation.create({
          data: {
            businessId, waId: m.from, profileName, customerId, status: 'NEW_ENQUIRY', lastMessageAt: at, lastInboundAt: at,
            lastMessagePreview: (body ?? `[${m.type}]`).slice(0, 160), unreadCount: 1, optedOut: optOut,
          },
        });
    await tx.retailWaMessage.create({
      data: {
        businessId, conversationId: conv.id, direction: 'IN', waMessageId: m.id, type: m.type, body, media: media ?? undefined,
        status: 'RECEIVED', statusAt: at, createdAt: at,
      },
    });
    if ((optOut || optIn) && customerId) {
      await tx.retailCustomer.updateMany({ where: { customerId }, data: optOut ? { whatsappOptIn: false } : { whatsappOptIn: true, whatsappOptInAt: new Date() } });
    }
    const settings = await loadSettings(tx, businessId);
    if (!settings.notify.newMessage) return;
    // One alert per chat per 15 minutes, to the assignee or (unassigned) the sales team.
    const users = conv.assignedUserId ? [conv.assignedUserId] : await this.notifications.usersWithRole(businessId, SALES_ROLES);
    const bucket = Math.floor(Date.now() / (15 * 60_000));
    await this.notifications.notify(
      {
        businessId,
        userIds: users,
        type: 'retail.whatsapp.message',
        title: `${isNew ? 'New WhatsApp enquiry' : 'WhatsApp message'} from ${profileName ?? displayPhone(m.from)}`,
        body: (body ?? `[${m.type}]`).slice(0, 140),
        link: `/retail/whatsapp?c=${conv.id}`,
        dedupeKey: `wa:${conv.id}:${bucket}`,
      },
      tx,
    );
  }

  /** Finds the customer by WhatsApp number (or phone), or creates a profile for a new one. */
  private async matchOrCreateCustomer(tx: Prisma.TransactionClient, businessId: string, wa: string, name: string | null): Promise<string> {
    const profile = await tx.retailCustomer.findFirst({ where: { businessId, waPhone: wa }, select: { customerId: true } });
    if (profile) return profile.customerId;
    const last10 = wa.slice(-10);
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "customers" WHERE "businessId" = ${businessId}::uuid
        AND regexp_replace(coalesce("phone", ''), '\\D', '', 'g') LIKE ${`%${last10}`}
      ORDER BY "createdAt" LIMIT 1`;
    if (rows.length) {
      await this.wa.linkPhone(tx, businessId, rows[0].id, wa);
      return rows[0].id;
    }
    const customer = await tx.customer.create({ data: { businessId, name: name?.trim() || displayPhone(wa), phone: displayPhone(wa), notes: 'Created from a WhatsApp enquiry' } });
    await tx.retailCustomer.create({ data: { businessId, customerId: customer.id, waPhone: wa, segment: 'New', preferredChannel: 'WHATSAPP' } });
    return customer.id;
  }

  private async status(tx: Prisma.TransactionClient, businessId: string, s: WaStatus) {
    const msg = await tx.retailWaMessage.findUnique({ where: { waMessageId: s.id } });
    if (!msg || msg.businessId !== businessId) return;
    const next: RetailMsgStatus = s.status === 'sent' ? 'SENT' : s.status === 'delivered' ? 'DELIVERED' : s.status === 'read' ? 'READ' : 'FAILED';
    if (next !== 'FAILED' && STATUS_RANK[next] <= STATUS_RANK[msg.status]) return;
    const err = s.errors?.[0];
    await tx.retailWaMessage.update({
      where: { id: msg.id },
      data: {
        status: next,
        statusAt: s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date(),
        ...(next === 'FAILED' ? { error: (err?.error_data?.details || err?.message || err?.title || 'Delivery failed').slice(0, 500) } : {}),
      },
    });
  }

  // ── Outgoing ────────────────────────────────────────────────────────────────
  private async sendQueued() {
    // Lease: claimed rows are hidden from other instances for 2 minutes.
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE "retail_wa_messages" SET "nextAttemptAt" = now() + interval '2 minutes', "attempts" = "attempts" + 1
      WHERE "id" IN (
        SELECT "id" FROM "retail_wa_messages"
        WHERE "status" = 'QUEUED' AND "direction" = 'OUT' AND ("nextAttemptAt" IS NULL OR "nextAttemptAt" <= now())
        ORDER BY "createdAt" LIMIT 25 FOR UPDATE SKIP LOCKED)
      RETURNING "id"`;
    for (const { id } of claimed) await this.sendOne(id);
  }

  private async sendOne(id: string) {
    const msg = await this.prisma.retailWaMessage.findUnique({ where: { id }, include: { conversation: { select: { waId: true, optedOut: true } } } });
    if (!msg || msg.status !== 'QUEUED') return;
    const fail = (error: string) => this.prisma.retailWaMessage.update({ where: { id }, data: { status: 'FAILED', error: error.slice(0, 500), nextAttemptAt: null, statusAt: new Date() } });
    if (msg.conversation.optedOut && msg.campaignId) return fail('Customer opted out');
    let cred;
    try {
      cred = await this.wa.credentials(this.prisma, msg.businessId);
    } catch (e) {
      return fail((e as Error).message);
    }
    if (!cred) return fail('WhatsApp is not connected');
    const payload: OutgoingPayload =
      msg.type === 'template'
        ? { type: 'template', name: msg.templateName ?? '', language: msg.templateLang ?? 'en', params: (msg.templateParams as string[] | null) ?? [] }
        : { type: 'text', text: msg.body ?? '' };
    try {
      const wamid = await sendMessage(cred.conn.phoneNumberId, cred.token, msg.conversation.waId, payload);
      await this.prisma.retailWaMessage.update({ where: { id }, data: { status: 'SENT', waMessageId: wamid, error: null, nextAttemptAt: null, statusAt: new Date() } });
    } catch (e) {
      const err = e as GraphError;
      if (err.status === 401 || err.code === 190) {
        await this.prisma.retailWaConnection.update({ where: { id: cred.conn.id }, data: { status: 'ERROR', lastError: `Access token rejected: ${err.message}` } });
      }
      if (err instanceof GraphError && err.retriable && msg.attempts < MAX_SEND_ATTEMPTS) {
        const wait = BACKOFF_S[Math.min(msg.attempts, BACKOFF_S.length) - 1] ?? 3600;
        await this.prisma.retailWaMessage.update({ where: { id }, data: { error: err.message.slice(0, 500), nextAttemptAt: new Date(Date.now() + wait * 1000) } });
      } else {
        await fail(err.message ?? 'Send failed');
      }
    }
  }

  private async finishCampaigns() {
    const sending = await this.prisma.retailCampaign.findMany({ where: { status: 'SENDING' }, select: { id: true } });
    for (const c of sending) {
      const left = await this.prisma.retailWaMessage.count({ where: { campaignId: c.id, status: 'QUEUED' } });
      if (!left) await this.prisma.retailCampaign.update({ where: { id: c.id }, data: { status: 'SENT', sentAt: new Date() } });
    }
    // Housekeeping: processed webhook payloads are kept 30 days.
    if (Math.random() < 0.002) await this.prisma.retailWaWebhookEvent.deleteMany({ where: { processedAt: { lt: new Date(Date.now() - 30 * DAY_MS) } } });
  }
}

function describe(m: WaMessage): { body: string | null; media: Prisma.InputJsonValue | null } {
  switch (m.type) {
    case 'text':
      return { body: m.text?.body ?? '', media: null };
    case 'image':
    case 'video':
    case 'audio':
    case 'sticker':
    case 'document': {
      const x = m[m.type] as { id: string; mime_type?: string; caption?: string; filename?: string } | undefined;
      const label = { image: 'Photo', video: 'Video', audio: 'Voice message', sticker: 'Sticker', document: 'Document' }[m.type];
      return { body: x?.caption ?? (m.type === 'document' ? x?.filename ?? label : null) ?? `[${label}]`, media: x ? { id: x.id, mimeType: x.mime_type ?? null, caption: x.caption ?? null, filename: x.filename ?? null } : null };
    }
    case 'location':
      return {
        body: `📍 ${[m.location?.name, m.location?.address].filter(Boolean).join(', ') || 'Location shared'}`,
        media: m.location ? { latitude: m.location.latitude, longitude: m.location.longitude, name: m.location.name ?? null, address: m.location.address ?? null } : null,
      };
    case 'interactive':
      return { body: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '[Reply]', media: null };
    case 'button':
      return { body: m.button?.text ?? '[Button]', media: null };
    case 'reaction':
      return { body: `Reacted ${m.reaction?.emoji ?? ''}`.trim(), media: null };
    case 'order': {
      const items = m.order?.product_items ?? [];
      return { body: `🛒 Catalogue order: ${items.map((i) => `${i.product_retailer_id} × ${i.quantity}`).join(', ')}${m.order?.text ? `\n${m.order.text}` : ''}`, media: { items } as unknown as Prisma.InputJsonValue };
    }
    case 'contacts':
      return { body: `Contact: ${m.contacts?.map((c) => `${c.name?.formatted_name ?? ''} ${c.phones?.[0]?.phone ?? ''}`.trim()).join(', ')}`, media: null };
    default:
      return { body: `[${m.type} message]`, media: null };
  }
}
