import { Controller, ForbiddenException, Get, Headers, HttpCode, Logger, Post, Query, Req, Res, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { Public } from '../../common/decorators';

type RawRequest = Request & { rawBody?: Buffer };

/**
 * Meta WhatsApp Cloud API webhook (one URL for the whole platform; the
 * phone_number_id in each event decides the business).
 *   GET  — subscription handshake with WHATSAPP_VERIFY_TOKEN.
 *   POST — events, signed with the Meta app secret (X-Hub-Signature-256).
 * Events are stored and acknowledged immediately; WhatsAppWorker processes
 * them in the background. The same delivery retried by Meta is stored once.
 */
@ApiExcludeController()
@Controller('retail/whatsapp/webhook')
@Public()
export class WhatsAppWebhookController {
  private readonly logger = new Logger('WhatsAppWebhook');

  constructor(private readonly prisma: PrismaService) {}

  @Get()
  verify(@Query('hub.mode') mode: string, @Query('hub.verify_token') token: string, @Query('hub.challenge') challenge: string, @Res() res: Response) {
    const expected = process.env.WHATSAPP_VERIFY_TOKEN;
    if (!expected) throw new ServiceUnavailableException('WHATSAPP_VERIFY_TOKEN is not configured');
    if (mode !== 'subscribe' || !token || !safeEqual(token, expected)) throw new ForbiddenException('Verification failed');
    res.status(200).type('text/plain').send(String(challenge ?? ''));
  }

  @Post()
  @HttpCode(200)
  async receive(@Req() req: RawRequest, @Headers('x-hub-signature-256') signature?: string) {
    const secret = process.env.WHATSAPP_APP_SECRET;
    if (!secret) throw new ServiceUnavailableException('WHATSAPP_APP_SECRET is not configured');
    const raw = req.rawBody;
    if (!raw?.length) throw new ForbiddenException('Empty body');
    const expected = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
    if (!signature || !safeEqual(signature, expected)) {
      this.logger.warn('Rejected a webhook with a bad signature');
      throw new ForbiddenException('Invalid signature');
    }
    let payload: Prisma.InputJsonValue;
    try {
      payload = JSON.parse(raw.toString('utf8')) as Prisma.InputJsonValue;
    } catch {
      return { ok: true };
    }
    const phoneNumberId = firstPhoneNumberId(payload);
    try {
      await this.prisma.retailWaWebhookEvent.create({
        data: { dedupeKey: createHash('sha256').update(raw).digest('hex'), phoneNumberId, payload },
      });
    } catch (e) {
      // Duplicate delivery: already stored.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
    }
    return { ok: true };
  }
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function firstPhoneNumberId(p: unknown): string | null {
  const entry = (p as { entry?: { changes?: { value?: { metadata?: { phone_number_id?: string } } }[] }[] })?.entry;
  return entry?.[0]?.changes?.[0]?.value?.metadata?.phone_number_id ?? null;
}
