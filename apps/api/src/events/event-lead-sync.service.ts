import { BadRequestException, Injectable, InternalServerErrorException, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { EventRegistration } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RequestMeta } from '../common/types';
import { openSecret, sealSecret } from '../retail/whatsapp/secrets';
import { appBaseUrl, eventByKey, EVENT_KEYS } from './event-config';

/** Drawlead OS: BNI Outreach > Campaigns > Boss2026 > Boss2026 leads. */
export const DEFAULT_LEAD_SYNC_URL = 'https://os.drawlead.com/api/bni/campaigns/boss2026/ingest';
const TIMEOUT_MS = 10_000;
const RETRY_DELAY_MS = 30_000;
/** Drawlead OS accepts up to 1000 leads a request. */
const BATCH = 500;

type Target = { url: string; key: string };
type Outcome = { ok: true } | { ok: false; error: string; status?: number };

/**
 * Pushes every BOSS registration to Drawlead OS as a Boss2026 lead, through
 * its API-key protected ingest endpoint (header X-API-Key). Drawlead OS
 * matches leads by phone, so sending one twice updates it instead of
 * duplicating it: retries and "send unsent" are always safe.
 * Sync status lives on the registration; it never touches the queue.
 */
@Injectable()
export class EventLeadSyncService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private sweeping = false;

  onModuleInit() {
    this.timer = setInterval(() => void this.syncPending(), 60_000);
    this.timer.unref();
    void this.syncPending();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Recover unsent registrations after restarts, key setup and transient failures. */
  async syncPending() {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      for (const key of EVENT_KEYS) {
        try {
          if (await this.target(key)) await this.pushUnsent(key);
        } catch (error) {
          this.logger.error('Automatic lead sync failed', error as Error);
        }
      }
    } finally {
      this.sweeping = false;
    }
  }

  private readonly logger = new Logger(EventLeadSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Super Admin: Config tab ────────────────────────────────────────────────

  async config(eventKey: string) {
    const event = eventByKey(eventKey);
    const [state, sent, failed, total] = await Promise.all([
      this.prisma.eventState.findUnique({
        where: { eventKey: event.key },
        select: { leadSyncUrl: true, leadSyncKey: true, leadSyncKeyHint: true, leadSyncUpdatedAt: true },
      }),
      this.prisma.eventRegistration.count({ where: { eventKey: event.key, isDemo: false, leadSyncStatus: 'SENT' } }),
      this.prisma.eventRegistration.count({ where: { eventKey: event.key, isDemo: false, leadSyncStatus: 'FAILED' } }),
      this.prisma.eventRegistration.count({ where: { eventKey: event.key, isDemo: false } }),
    ]);
    const lastError = failed
      ? await this.prisma.eventRegistration.findFirst({
          where: { eventKey: event.key, isDemo: false, leadSyncStatus: 'FAILED' },
          orderBy: { updatedAt: 'desc' },
          select: { code: true, leadSyncError: true },
        })
      : null;
    return {
      url: state?.leadSyncUrl ?? DEFAULT_LEAD_SYNC_URL,
      defaultUrl: DEFAULT_LEAD_SYNC_URL,
      keySet: !!state?.leadSyncKey,
      keyHint: state?.leadSyncKeyHint ?? null,
      updatedAt: state?.leadSyncUpdatedAt ?? null,
      counts: { total, sent, failed, unsent: total - sent },
      lastError: lastError && { code: lastError.code, error: lastError.leadSyncError },
    };
  }

  /** Saves the endpoint and, when given, a new API key. An empty key keeps the saved one; clear=true removes it. */
  async setConfig(
    eventKey: string,
    input: { url?: string | null; apiKey?: string | null; clearKey?: boolean },
    adminId: string,
    meta: RequestMeta,
  ) {
    const event = eventByKey(eventKey);
    const url = input.url?.trim() || DEFAULT_LEAD_SYNC_URL;
    this.checkUrl(url);
    const apiKey = input.apiKey?.trim();
    let sealed: string | undefined;
    if (apiKey) {
      try {
        sealed = sealSecret(apiKey);
      } catch {
        throw new InternalServerErrorException('The server cannot store API keys: set INTEGRATION_SECRETS_KEY on the server');
      }
    }
    const keyFields = input.clearKey
      ? { leadSyncKey: null, leadSyncKeyHint: null }
      : sealed
        ? { leadSyncKey: sealed, leadSyncKeyHint: apiKey!.slice(-4) }
        : {};
    const data = { leadSyncUrl: url, leadSyncUpdatedAt: new Date(), ...keyFields };
    await this.prisma.eventState.upsert({
      where: { eventKey: event.key },
      create: { eventKey: event.key, ...data },
      update: data,
    });
    await this.audit.log({
      action: 'platform.event.lead_sync_changed',
      entityType: 'Event',
      actorUserId: adminId,
      metadata: { event: event.key, url, keyChanged: !!sealed, keyCleared: !!input.clearKey },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    void this.syncPending();
    return this.config(event.key);
  }

  /**
   * Checks the URL and key without adding a lead: Drawlead OS checks the key
   * first (401 when wrong), then rejects the empty list (400) — so a 400 means
   * the key was accepted.
   */
  async test(eventKey: string) {
    const target = await this.target(eventByKey(eventKey).key);
    if (!target) return { ok: false, message: 'Save the API key first' };
    const res = await this.post(target, { leads: [] });
    if (res.ok || res.status === 400) return { ok: true, message: 'Connected: Drawlead OS accepted the API key' };
    if (res.status === 401) return { ok: false, message: 'Drawlead OS rejected the API key. Copy it again from Boss2026 > Lead API.' };
    return { ok: false, message: res.error };
  }

  /** Sends every registration not yet sent (or that failed). */
  async pushUnsent(eventKey: string) {
    const event = eventByKey(eventKey);
    const target = await this.target(event.key);
    if (!target) throw new BadRequestException('Save the API key first');
    const regs = await this.prisma.eventRegistration.findMany({
      where: { eventKey: event.key, isDemo: false, OR: [{ leadSyncStatus: null }, { leadSyncStatus: { not: 'SENT' } }] },
      orderBy: { seq: 'asc' },
    });
    let sent = 0;
    let failed = 0;
    let error: string | null = null;
    for (let i = 0; i < regs.length; i += BATCH) {
      const batch = regs.slice(i, i + BATCH);
      const res = await this.post(target, { leads: batch.map((r) => this.lead(r)) });
      if (res.ok) {
        const rejected = new Map(res.rejected.map((r) => [r.index, r.reason]));
        const okIds = batch.filter((_, j) => !rejected.has(j)).map((r) => r.id);
        await this.prisma.eventRegistration.updateMany({
          where: { id: { in: okIds } },
          data: { leadSyncStatus: 'SENT', leadSyncedAt: new Date(), leadSyncError: null },
        });
        for (const [j, reason] of rejected) await this.mark(batch[j].id, { ok: false, error: `Rejected: ${reason}` });
        sent += okIds.length;
        failed += rejected.size;
        if (rejected.size) error ??= `Rejected: ${[...rejected.values()][0]}`;
      } else {
        await this.prisma.eventRegistration.updateMany({
          where: { id: { in: batch.map((r) => r.id) } },
          data: { leadSyncStatus: 'FAILED', leadSyncError: res.error.slice(0, 500) },
        });
        failed += batch.length;
        error ??= res.error;
      }
    }
    return { sent, failed, error, config: await this.config(event.key) };
  }

  // ── After a tablet registration ────────────────────────────────────────────

  /** Background push of one registration; one automatic retry. Never throws. */
  async pushOne(registrationId: string, attempt = 1): Promise<void> {
    try {
      const reg = await this.prisma.eventRegistration.findUnique({ where: { id: registrationId } });
      if (!reg || reg.isDemo || reg.leadSyncStatus === 'SENT') return; // test registrations are never leads
      const target = await this.target(reg.eventKey);
      if (!target) return; // not configured: stays unsent, the automatic sweep catches it up later
      const res = await this.post(target, this.lead(reg));
      const outcome: Outcome = res.ok
        ? res.rejected.length
          ? { ok: false, error: `Rejected: ${res.rejected[0].reason}` }
          : { ok: true }
        : res;
      await this.mark(reg.id, outcome);
      if (!outcome.ok) {
        this.logger.warn(`${reg.code}: lead sync to Drawlead OS failed (attempt ${attempt}): ${outcome.error}`);
        if (attempt < 2 && !(res.ok || res.status === 401)) {
          setTimeout(() => void this.pushOne(registrationId, attempt + 1), RETRY_DELAY_MS).unref();
        }
      }
    } catch (e) {
      this.logger.error('Lead sync', e as Error);
    }
  }

  // ── Internals ──────────────────────────────────────────────────────────────

  /** One Boss2026 lead, in the fields Drawlead OS's ingest reads. */
  private lead(r: EventRegistration) {
    return {
      name: r.customerName,
      phone: `+91${r.phone}`,
      industry_name: r.businessName,
      category: r.industryLabel,
      // The same link the WhatsApp message carries: it opens the visitor's OS.
      preview_link: `${appBaseUrl()}${r.previewPath}?k=${r.accessKey}`,
      // The host who registered the visitor ("Harish", host 5): Drawlead OS
      // filters Pre-sales by it. Registrations from before hosts have none.
      registered_host: r.hostNo ? r.source : '',
      host_no: r.hostNo ?? '',
    };
  }

  private async target(eventKey: string): Promise<Target | null> {
    const state = await this.prisma.eventState.findUnique({
      where: { eventKey },
      select: { leadSyncUrl: true, leadSyncKey: true },
    });
    if (!state?.leadSyncKey) return null;
    return { url: state.leadSyncUrl || DEFAULT_LEAD_SYNC_URL, key: openSecret(state.leadSyncKey) };
  }

  private async post(
    target: Target,
    body: unknown,
  ): Promise<{ ok: true; rejected: { index: number; reason: string }[] } | { ok: false; error: string; status?: number }> {
    try {
      const res = await fetch(target.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-API-Key': target.key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = await res.text();
      let json: { detail?: unknown; rejected?: { index: number; reason: string }[] } = {};
      try {
        json = JSON.parse(text);
      } catch {
        /* not JSON */
      }
      if (!res.ok) {
        const detail = typeof json.detail === 'string' ? json.detail : text.slice(0, 200) || res.statusText;
        return { ok: false, status: res.status, error: `Drawlead OS answered ${res.status}: ${detail}` };
      }
      return { ok: true, rejected: Array.isArray(json.rejected) ? json.rejected : [] };
    } catch (e) {
      const msg = e instanceof Error ? (e.name === 'TimeoutError' ? 'timed out after 10s' : e.message) : String(e);
      return { ok: false, error: `Could not reach Drawlead OS: ${msg}` };
    }
  }

  private mark(id: string, outcome: Outcome) {
    return this.prisma.eventRegistration.update({
      where: { id },
      data: outcome.ok
        ? { leadSyncStatus: 'SENT', leadSyncedAt: new Date(), leadSyncError: null }
        : { leadSyncStatus: 'FAILED', leadSyncError: outcome.error.slice(0, 500) },
    });
  }

  private checkUrl(url: string) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      throw new BadRequestException('Enter a complete URL, e.g. ' + DEFAULT_LEAD_SYNC_URL);
    }
    const local = ['localhost', '127.0.0.1'].includes(u.hostname);
    if (u.protocol !== 'https:' && !(local && process.env.NODE_ENV !== 'production')) {
      throw new BadRequestException('The endpoint must start with https://');
    }
  }
}
