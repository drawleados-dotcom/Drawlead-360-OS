import { Injectable, Logger } from '@nestjs/common';
import { EventWhatsappStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GraphError, OutgoingPayload, sendMessage } from '../retail/whatsapp/graph';
import { appBaseUrl, eventByKey, formatWhatsapp } from './event-config';

/** Automatic attempts for temporary WhatsApp errors; staff can always retry from Super Admin. */
const AUTO_ATTEMPTS = 3;
const RETRY_DELAY_MS = 30_000;
/** A send still "SENDING" after this long was interrupted (e.g. a restart) and may be claimed again. */
const STALE_SENDING_MS = 2 * 60_000;

/**
 * Sends a visitor their Business OS link on WhatsApp, through the same Meta
 * Cloud API client the Retail OS uses, from the platform's own number:
 *   EVENT_WHATSAPP_PHONE_NUMBER_ID, EVENT_WHATSAPP_TOKEN
 *   EVENT_WHATSAPP_TEMPLATE (+ EVENT_WHATSAPP_TEMPLATE_LANG, default "en"):
 *     an approved template whose body takes {{1}} name and {{2}} link. Without
 *     it a plain text is sent, which Meta only delivers inside a 24-hour chat.
 * Delivery status is kept apart from the queue: nothing here touches it.
 */
@Injectable()
export class EventWhatsappService {
  private readonly logger = new Logger(EventWhatsappService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** One delivery attempt. Returns the resulting status; never throws for a WhatsApp failure. */
  async deliver(registrationId: string): Promise<EventWhatsappStatus> {
    // Claim the send so two callers (auto retry + staff retry) never both send.
    const claimed = await this.prisma.eventRegistration.updateMany({
      where: {
        id: registrationId,
        waNumber: { not: null },
        OR: [
          { waStatus: { in: ['PENDING', 'FAILED', 'NOT_CONFIGURED'] } },
          { waStatus: 'SENDING', updatedAt: { lt: new Date(Date.now() - STALE_SENDING_MS) } },
        ],
      },
      data: { waStatus: 'SENDING', waAttempts: { increment: 1 } },
    });
    const reg = await this.prisma.eventRegistration.findUnique({ where: { id: registrationId } });
    if (!reg || !claimed.count || !reg.waNumber) return reg?.waStatus ?? 'NONE';
    const attempt = reg.waAttempts;

    const phoneNumberId = process.env.EVENT_WHATSAPP_PHONE_NUMBER_ID;
    const token = process.env.EVENT_WHATSAPP_TOKEN;
    if (!phoneNumberId || !token) {
      await this.finish(registrationId, 'NOT_CONFIGURED', 'WHATSAPP_NOT_CONFIGURED', { waLastError: 'WhatsApp sending is not configured' }, { attempt });
      return 'NOT_CONFIGURED';
    }

    const link = `${appBaseUrl()}${reg.previewPath}?k=${reg.accessKey}`;
    const template = process.env.EVENT_WHATSAPP_TEMPLATE;
    const payload: OutgoingPayload = template
      ? { type: 'template', name: template, language: process.env.EVENT_WHATSAPP_TEMPLATE_LANG || 'en', params: [reg.customerName, link] }
      : {
          type: 'text',
          text: `Hi ${reg.customerName}, your ${reg.industryLabel} Business OS overview from ${eventByKey(reg.eventKey).name} is ready: ${link}`,
        };

    await this.prisma.eventActivity.create({
      data: { registrationId, type: 'WHATSAPP_REQUESTED', data: { attempt, to: formatWhatsapp(reg.waNumber) } },
    });
    try {
      const messageId = await sendMessage(phoneNumberId, token, reg.waNumber, payload);
      await this.finish(registrationId, 'SENT', 'WHATSAPP_SENT', { waSentAt: new Date(), waMessageId: messageId, waLastError: null }, { attempt, messageId });
      return 'SENT';
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      const retriable = e instanceof GraphError ? e.retriable : true;
      const retryIn = retriable && attempt < AUTO_ATTEMPTS ? RETRY_DELAY_MS * attempt : null;
      await this.finish(registrationId, 'FAILED', 'WHATSAPP_FAILED', { waLastError: error.slice(0, 500) }, {
        attempt,
        error: error.slice(0, 500),
        retriable,
        nextRetrySeconds: retryIn && retryIn / 1000,
      });
      if (retryIn) {
        setTimeout(() => void this.deliver(registrationId).catch((err) => this.logger.error('WhatsApp retry', err)), retryIn).unref();
      }
      return 'FAILED';
    }
  }

  private async finish(
    registrationId: string,
    waStatus: EventWhatsappStatus,
    type: string,
    fields: Prisma.EventRegistrationUpdateInput,
    data: Prisma.InputJsonObject,
  ) {
    await this.prisma.$transaction([
      this.prisma.eventRegistration.update({ where: { id: registrationId }, data: { ...fields, waStatus } }),
      this.prisma.eventActivity.create({ data: { registrationId, type, data } }),
    ]);
  }
}
