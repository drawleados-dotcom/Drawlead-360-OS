import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  EventPreview,
  EventPreviewMode,
  EventQueueStatus,
  EventRegistration,
  Prisma,
} from '@prisma/client';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService, NO_LOGIN_DOMAIN } from '../auth/auth.service';
import { AdminService } from '../admin/admin.service';
import { industryLabels } from '../admin/admin.helpers';
import { RequestMeta } from '../common/types';
import { slugify } from '../common/slug';
import { namesOwnIndustry } from '../common/products';
import {
  EVENT_KEYS,
  EventConfig,
  REGISTRATION_SLUG,
  UNIQUE_ID,
  currentUniqueId,
  appBaseUrl,
  eventByKey,
  eventCode,
  eventHosts,
  formatCode,
  formatWhatsapp,
  industrySlug,
  isDemoMode,
  normalizeCode,
  normalizeWhatsapp,
  previewPath,
  randomUniqueId,
  registrationPath,
} from './event-config';
import { EventWhatsappService } from './event-whatsapp.service';
import { EventLeadSyncService } from './event-lead-sync.service';
import { EventListQuery, EventRegistrationDto, HostsDto, OpenPreviewDto, PreviewSessionDto, ReleaseDto } from './events.dto';

type Db = Prisma.TransactionClient | PrismaService;

const QUEUE_STATUSES: EventQueueStatus[] = ['WAITING', 'ACTIVE', 'COMPLETED', 'MANUALLY_SERVED', 'SKIPPED'];
const OPEN = { in: ['LOADING', 'ACTIVE'] as ('LOADING' | 'ACTIVE')[] };

/**
 * Exhibition registrations and the main-display queue. Queue state lives only
 * here (never in a browser): every change runs in a transaction that first
 * locks the event's event_states row, so registration numbers stay gap-free,
 * one registration at most is ACTIVE, and a manual preview, a release and a
 * claim can never interleave. Every transition is written to event_activities.
 */
/** Built-in login message; placeholders are filled per registration in the Super Admin popup. */
export const DEFAULT_LOGIN_MESSAGE = [
  'Hi {name},',
  '',
  'We are Drawlead. We met at the BOSS event. Try and explore your {industry} Business OS now:',
  '',
  'Sign-in link: {link}',
  'User ID: {userId}',
  'Password: {password}',
  '',
  'Book a Consultant: https://drawlead.com/strategy-call',
].join('\n');

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly whatsapp: EventWhatsappService,
    private readonly audit: AuditService,
    private readonly leadSync: EventLeadSyncService,
    private readonly admin: AdminService,
  ) {}

  // ── Tablet registration ────────────────────────────────────────────────────

  async register(eventKey: string, dto: EventRegistrationDto, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    // The popup shows only the host's number; a number without a name is not in use.
    const host = (await this.hosts(event.key)).hosts.find((h) => h.no === Number(dto.source));
    if (!host?.name) throw new BadRequestException('Choose a host');
    const submittedAt = new Date();
    const startedAt = dto.buildSeconds != null ? new Date(submittedAt.getTime() - dto.buildSeconds * 1000) : null;
    const industry = dto.industryKey
      ? await this.prisma.industry.findUnique({ where: { key: dto.industryKey }, select: { label: true } })
      : null;

    // "Other" shows the name the visitor typed.
    const ownIndustry = namesOwnIndustry(dto.industryKey) ? dto.customIndustry?.trim() : null;

    // The customer's industry OS: the same workspace the main page creates.
    const osStartedAt = new Date();
    const { user, account, business } = await this.auth.provisionQuickWorkspace(dto, meta, {
      source: event.key,
    });
    const osCompletedAt = new Date();

    let created: {
      id: string;
      code: string;
      uniqueId: string;
      customerName: string;
      businessName: string;
      industry: string;
      previewLink?: string;
    };
    try {
      created = await this.prisma.$transaction(async (tx) => {
        // Before the scheduled go-live a registration is a demo, numbered on its own.
        // Atomic next number; the row lock is held until commit, so concurrent
        // registrations are numbered one after another with no gaps.
        const { goLiveAt } = await this.lock(tx, event.key);
        const isDemo = isDemoMode(goLiveAt, submittedAt);
        const [{ seq }] = isDemo
          ? await tx.$queryRaw<{ seq: number }[]>`
              UPDATE "event_states" SET "lastDemoSeq" = "lastDemoSeq" + 1, "updatedAt" = NOW()
              WHERE "eventKey" = ${event.key} RETURNING "lastDemoSeq" AS "seq"`
          : await tx.$queryRaw<{ seq: number }[]>`
              UPDATE "event_states" SET "lastSeq" = "lastSeq" + 1, "updatedAt" = NOW()
              WHERE "eventKey" = ${event.key} RETURNING "lastSeq" AS "seq"`;
        const code = formatCode(isDemo ? event.demoCodePrefix : event.codePrefix, seq);
        const uniqueId = await this.newUniqueId(tx, event);
        const path = previewPath(uniqueId);
        const urlGeneratedAt = new Date();
        const waitingAhead = await tx.eventRegistration.count({ where: { eventKey: event.key, isDemo, queueStatus: 'WAITING' } });
        const queuedAt = new Date();

        const reg = await tx.eventRegistration.create({
          data: {
            eventKey: event.key,
            seq,
            isDemo,
            code,
            uniqueId,
            userId: user.id,
            accountId: account.id,
            businessId: business.id,
            customerName: dto.name.trim(),
            phone: dto.phone,
            email: null, // the tablet form asks no email; the workspace has a placeholder
            businessName: dto.businessName.trim(),
            industryKey: dto.industryKey ?? null,
            industryLabel: ownIndustry || industry?.label || 'Business',
            industrySlug: industrySlug(dto.industryKey, dto.customIndustry),
            customerSlug: slugify(dto.businessName),
            source: host.name,
            hostNo: host.no,
            previewPath: path,
            accessKey: randomBytes(24).toString('base64url'),
            startedAt,
            submittedAt,
            formSeconds: dto.buildSeconds ?? null,
            osStartedAt,
            osCompletedAt,
            urlGeneratedAt,
            // Opened on the visitor's own screen: kept off the main display (Super Admin can still queue it).
            ...(dto.openHere ? { queueStatus: 'SKIPPED' as const, skippedAt: queuedAt } : { queuedAt }),
          },
        });

        const acts: Prisma.EventActivityCreateManyInput[] = [
          ...(startedAt ? [{ registrationId: reg.id, type: 'REGISTRATION_STARTED', at: startedAt }] : []),
          { registrationId: reg.id, type: 'REGISTRATION_SUBMITTED', at: submittedAt, data: { formSeconds: dto.buildSeconds ?? null } },
          { registrationId: reg.id, type: 'OS_GENERATION_STARTED', at: osStartedAt },
          {
            registrationId: reg.id,
            type: 'OS_GENERATED',
            at: osCompletedAt,
            data: { durationMs: osCompletedAt.getTime() - osStartedAt.getTime(), industry: reg.industryLabel },
          },
          { registrationId: reg.id, type: 'URL_GENERATED', at: urlGeneratedAt, data: { url: appBaseUrl() + path } },
          dto.openHere
            ? { registrationId: reg.id, type: 'SKIPPED_BY_AUTO_QUEUE', at: queuedAt, data: { reason: 'Registered on the main page' } }
            : { registrationId: reg.id, type: 'QUEUED', at: queuedAt, data: { position: waitingAhead + 1 } },
        ];
        await tx.eventActivity.createMany({ data: acts });

        return {
          id: reg.id,
          code,
          uniqueId,
          customerName: reg.customerName,
          businessName: reg.businessName,
          industry: reg.industryLabel,
          // Never to the tablet, which must not be able to open a visitor's workspace.
          ...(dto.openHere && { previewLink: `${path}?k=${reg.accessKey}` }),
        };
      });
    } catch (e) {
      this.logger.error(`${event.key}: workspace ${business.id} was created but its registration was not saved`, e as Error);
      throw e;
    }
    // The lead goes to Drawlead OS (Boss2026 leads) in the background; the tablet never waits for it.
    void this.leadSync.pushOne(created.id);
    const { id: _id, ...result } = created;
    return result;
  }

  // ── Preview link (public, needs the link's secret key) ─────────────────────

  async previewSession(eventKey: string, dto: PreviewSessionDto, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    // The link carries the unique id (/event/boss2026-4821; "boss26-…" on older links); the oldest carry the registration number.
    const ref = dto.code.trim().toLowerCase();
    const code = UNIQUE_ID.test(ref) ? null : eventCode(event, dto.code);
    const reg = UNIQUE_ID.test(ref)
      ? await this.prisma.eventRegistration.findFirst({ where: { eventKey: event.key, uniqueId: currentUniqueId(event, ref) } })
      : code
        ? await this.prisma.eventRegistration.findUnique({ where: { eventKey_code: { eventKey: event.key, code } } })
        : null;
    if (!reg || !sameSecret(reg.accessKey, dto.key)) throw new NotFoundException('This preview link is not valid');
    if (!reg.userId || !reg.businessId) throw new NotFoundException('This Business OS is no longer available');
    const session = await this.auth.sessionForUser(reg.userId, meta);
    if (dto.via === 'link') {
      await this.log(this.prisma, reg.id, 'LINK_OPENED');
      await this.auth.recordLogin(reg.userId, 'PREVIEW_LINK', meta);
    }
    return { ...session, defaultBusinessId: reg.businessId, previewPath: reg.previewPath };
  }

  // ── Main display (automatic queue) ────────────────────────────────────────

  /**
   * What the main display should show. Keeps the active registration on screen
   * (a reload or reconnect gets the same one and the same preview record);
   * when nothing is active, claims the next WAITING registration in order.
   */
  async sync(eventKey: string, deviceId: string) {
    const event = eventByKey(eventKey);
    let isDemo = false;
    const current = await this.prisma.$transaction(async (tx) => {
      const state = await this.lock(tx, event.key);
      isDemo = isDemoMode(state.goLiveAt);
      let reg = state.activeRegistrationId
        ? await tx.eventRegistration.findUnique({ where: { id: state.activeRegistrationId } })
        : null;
      if (reg?.queueStatus !== 'ACTIVE') reg = null;

      // Go-live came (or was rescheduled) while the other kind was on screen: it goes back to waiting.
      if (reg && reg.isDemo !== isDemo) {
        const now = new Date();
        await this.endPreviews(tx, { registrationId: reg.id, mode: 'AUTO' }, now);
        await tx.eventRegistration.update({ where: { id: reg.id }, data: { queueStatus: 'WAITING', activeAt: null, activeDeviceId: null } });
        await this.log(tx, reg.id, 'RETURNED_TO_QUEUE', { at: now, data: { reason: isDemo ? 'Demo mode started' : 'Went live' } });
        reg = null;
      }

      if (!reg) {
        reg = await this.claimNext(tx, event, deviceId, isDemo);
        if (!reg) {
          if (state.activeRegistrationId) await this.setActive(tx, event.key, null);
          return null;
        }
      }
      // A failed load leaves no open preview: start a fresh one (a retry, not a duplicate).
      const preview =
        (await tx.eventPreview.findFirst({
          where: { registrationId: reg.id, mode: 'AUTO', status: OPEN },
          orderBy: { requestedAt: 'desc' },
        })) ?? (await tx.eventPreview.create({ data: { registrationId: reg.id, mode: 'AUTO', deviceId } }));
      return { reg, preview };
    });

    const [waitingCount, upNext] = await Promise.all([
      this.prisma.eventRegistration.count({ where: { eventKey: event.key, isDemo, queueStatus: 'WAITING' } }),
      this.prisma.eventRegistration.findMany({
        where: { eventKey: event.key, isDemo, queueStatus: 'WAITING' },
        orderBy: { seq: 'asc' },
        take: 5,
        select: { code: true },
      }),
    ]);
    return {
      event: { key: event.key, name: event.name },
      current: current && this.displayView(current.reg, current.preview),
      waitingCount,
      upNext: upNext.map((r) => r.code),
    };
  }

  async whatsappClicked(eventKey: string, registrationId: string, deviceId: string) {
    const reg = await this.findById(eventKey, registrationId);
    const now = new Date();
    if (!reg.waClickedAt) {
      await this.prisma.eventRegistration.update({ where: { id: reg.id }, data: { waClickedAt: now } });
    }
    await this.log(this.prisma, reg.id, 'WHATSAPP_CLICKED', { at: now, deviceId });
    return { ok: true };
  }

  /**
   * "Send to My WhatsApp": records the number, releases the main display and
   * queues the message. Safe to repeat: a second submit for an already released
   * registration changes nothing and sends nothing.
   */
  async release(eventKey: string, dto: ReleaseDto) {
    const number = normalizeWhatsapp(dto.whatsapp);
    if (!number) throw new BadRequestException('Enter a valid WhatsApp number');
    const event = eventByKey(eventKey);

    const result = await this.prisma.$transaction(async (tx) => {
      const state = await this.lock(tx, event.key);
      const reg = await tx.eventRegistration.findFirst({ where: { id: dto.registrationId, eventKey: event.key } });
      if (!reg) throw new NotFoundException('Registration not found');
      if (reg.queueStatus === 'COMPLETED' && reg.waNumber) return { reg, repeated: true };
      if (reg.queueStatus !== 'ACTIVE') throw new ConflictException('This preview is no longer on the display');

      const now = new Date();
      await tx.eventActivity.createMany({
        data: [
          { registrationId: reg.id, type: 'WHATSAPP_NUMBER_CONFIRMED', at: now, deviceId: dto.deviceId, data: { number: formatWhatsapp(number) } },
          { registrationId: reg.id, type: 'QUEUE_RELEASED', at: now, deviceId: dto.deviceId, data: { via: 'whatsapp' } },
        ],
      });
      await this.endPreviews(tx, { registrationId: reg.id, mode: 'AUTO' }, now);
      const updated = await tx.eventRegistration.update({
        where: { id: reg.id },
        data: {
          queueStatus: 'COMPLETED',
          completedAt: now,
          waNumber: number,
          waStatus: 'PENDING',
          waRequestedAt: now,
          waClickedAt: reg.waClickedAt ?? now,
        },
      });
      if (state.activeRegistrationId === reg.id) await this.setActive(tx, event.key, null);
      return { reg: updated, repeated: false };
    });

    // Delivery runs after the release is committed: a WhatsApp failure can never
    // hold or corrupt the queue; it is recorded and can be retried.
    if (!result.repeated) void this.whatsapp.deliver(result.reg.id).catch((e) => this.logger.error('WhatsApp delivery', e));
    return { released: true, whatsappStatus: result.repeated ? result.reg.waStatus : 'PENDING' };
  }

  // ── Previews (manual laptop, admin, and the main display's load events) ───

  /** Manual-preview laptop (MANUAL) or Super Admin (ADMIN): finds a registration by number and opens a preview record. */
  async openPreview(eventKey: string, dto: OpenPreviewDto, mode: Exclude<EventPreviewMode, 'AUTO'>, adminId?: string) {
    const event = eventByKey(eventKey);
    const code = eventCode(event, dto.code);
    if (!code) throw new BadRequestException(`Enter a registration number like ${formatCode(event.codePrefix, 2)}`);
    const reg = await this.prisma.eventRegistration.findUnique({ where: { eventKey_code: { eventKey: event.key, code } } });
    if (!reg) throw new NotFoundException(`No registration found for ${code}`);
    if (!reg.userId || !reg.businessId) throw new ConflictException(`${code}'s Business OS is no longer available`);

    const preview = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // This device moves on from whatever it was showing.
      await this.endPreviews(tx, { deviceId: dto.deviceId, mode }, now);
      const p = await tx.eventPreview.create({ data: { registrationId: reg.id, mode, deviceId: dto.deviceId } });
      await this.log(tx, reg.id, mode === 'MANUAL' ? 'MANUALLY_SELECTED' : 'ADMIN_PREVIEW_OPENED', {
        at: now,
        deviceId: dto.deviceId,
        data: { queueStatus: reg.queueStatus, ...(adminId && { adminId }) },
      });
      return p;
    });
    return this.displayView(reg, preview);
  }

  /**
   * The preview really is on screen. Idempotent: a reload or reconnect of an
   * already started preview records nothing new. A MANUAL preview takes a
   * still-waiting (or skipped) registration out of the automatic queue.
   */
  async previewStarted(eventKey: string, previewId: string) {
    const event = eventByKey(eventKey);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, event.key);
      const preview = await this.findPreview(tx, event.key, previewId);
      const reg = preview.registration;
      if (preview.status !== 'LOADING') return { status: preview.status, queueStatus: reg.queueStatus };

      const now = new Date();
      await tx.eventPreview.update({ where: { id: preview.id }, data: { status: 'ACTIVE', startedAt: now } });
      await this.log(tx, reg.id, `${preview.mode}_PREVIEW_STARTED`, { at: now, deviceId: preview.deviceId });

      let queueStatus = reg.queueStatus;
      if (preview.mode === 'MANUAL' && (reg.queueStatus === 'WAITING' || reg.queueStatus === 'SKIPPED')) {
        queueStatus = 'MANUALLY_SERVED';
        await tx.eventRegistration.update({ where: { id: reg.id }, data: { queueStatus, manuallyServedAt: now } });
        await this.log(tx, reg.id, 'MARKED_MANUALLY_SERVED', {
          at: now,
          deviceId: preview.deviceId,
          data: { previousStatus: reg.queueStatus },
        });
      }
      return { status: 'ACTIVE' as const, queueStatus };
    });
  }

  async previewEnded(eventKey: string, previewId: string) {
    const event = eventByKey(eventKey);
    await this.prisma.$transaction(async (tx) => {
      await this.findPreview(tx, event.key, previewId);
      await this.endPreviews(tx, { id: previewId }, new Date());
    });
    return { ok: true };
  }

  async previewFailed(eventKey: string, previewId: string, reason: string) {
    const event = eventByKey(eventKey);
    await this.prisma.$transaction(async (tx) => {
      const preview = await this.findPreview(tx, event.key, previewId);
      if (preview.status !== 'LOADING' && preview.status !== 'ACTIVE') return;
      const now = new Date();
      await tx.eventPreview.update({ where: { id: preview.id }, data: { status: 'FAILED', endedAt: now, failureReason: reason } });
      await this.log(tx, preview.registrationId, 'PREVIEW_FAILED', {
        at: now,
        deviceId: preview.deviceId,
        data: { mode: preview.mode, reason },
      });
    });
    return { ok: true };
  }

  // ── Super Admin ────────────────────────────────────────────────────────────

  /**
   * Registrations from go-live on, or with `demo: 'true'` all those made before
   * it (Demo User's), including people who used Start to Build on the website.
   * Also the count per host.
   */
  async list(eventKey: string, q: EventListQuery) {
    const event = eventByKey(eventKey);
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const term = q.q?.trim();
    // A bare number ("2") finds both BOSS-0002 and DEMO-0002.
    const codes = term ? [eventCode(event, term), normalizeCode(event.demoCodePrefix, term)].filter((c) => c !== null) : [];
    const state = await this.prisma.eventState.findUnique({ where: { eventKey: event.key }, select: { goLiveAt: true, hostNames: true } });
    const goLiveAt = state?.goLiveAt ?? null;
    const beforeGoLive = this.beforeGoLive(goLiveAt);
    const status = QUEUE_STATUSES.find((s) => s === q.status);
    const base: Prisma.EventRegistrationWhereInput = {
      eventKey: event.key,
      ...(q.demo === 'true' ? { AND: beforeGoLive } : { NOT: beforeGoLive }),
      ...(status && { queueStatus: status }),
      ...(term && {
        OR: [
          ...(codes.length ? [{ code: { in: codes } }] : [{ code: { contains: term, mode: 'insensitive' as const } }]),
          { uniqueId: { contains: term, mode: 'insensitive' } },
          { customerName: { contains: term, mode: 'insensitive' } },
          { source: { contains: term, mode: 'insensitive' } },
          { businessName: { contains: term, mode: 'insensitive' } },
          { phone: { contains: term.replace(/\D/g, '') || term } },
        ],
      }),
    };
    const where = q.host ? { ...base, hostNo: Number(q.host) || null } : base;
    const skip = (page - 1) * pageSize;
    // Website sign-ups are never queued, so a queue status leaves them out.
    const withWebsite = q.demo === 'true' && goLiveAt && !status;
    const [perHost, total, rows, website] = await Promise.all([
      // Every host's count, whichever host is selected.
      this.prisma.eventRegistration.groupBy({ by: ['hostNo'], where: base, _count: { _all: true } }),
      this.prisma.eventRegistration.count({ where }),
      this.prisma.eventRegistration.findMany({
        where,
        // Demo and real numbers overlap, so newest first goes by time.
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        // Merged with the website sign-ups below, so the page is cut after that.
        ...(withWebsite ? { take: skip + pageSize } : { skip, take: pageSize }),
      }),
      withWebsite ? this.websiteSignups(event.key, goLiveAt, term, skip + pageSize) : null,
    ]);
    const count = (no: number | null) => perHost.find((g) => g.hostNo === no)?._count._all ?? 0;
    const hosts = {
      hosts: eventHosts(state?.hostNames).map((h) => ({ ...h, count: count(h.no) })),
      noHostCount: count(null) + (website?.total ?? 0),
    };
    const regs = rows.map((r) => this.adminView(r));
    // Website sign-ups have no host, so a host's own list leaves them out.
    if (!website || Number(q.host)) return { total, page, pageSize, rows: regs.slice(withWebsite ? skip : 0), ...hosts };
    const merged = [...regs, ...website.rows].sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
    return { total: total + website.total, page, pageSize, rows: merged.slice(skip, skip + pageSize), ...hosts };
  }

  /** The newest people who created a workspace with Start to Build on the website before go-live. */
  private async websiteSignups(eventKey: string, before: Date, term: string | undefined, take: number, id?: string) {
    const contains = (text: string) => ({ contains: text, mode: 'insensitive' as const });
    const where: Prisma.UserWhereInput = {
      ...(id && { id }),
      isSuperAdmin: false,
      email: { endsWith: NO_LOGIN_DOMAIN },
      createdAt: { lt: before },
      eventRegistrations: { none: {} },
      // The workspace of a deleted tablet registration is kept, but it is not a website sign-up.
      auditLogs: { none: { action: 'account.registered', metadata: { path: ['source'], equals: eventKey } } },
      // Every word, so "first last" finds a full name.
      ...(term && {
        AND: term.split(/\s+/).map((word) => ({
          OR: [
            { firstName: contains(word) },
            { lastName: contains(word) },
            { phone: { contains: word } },
            { ownedAccounts: { some: { name: contains(word) } } },
          ],
        })),
      }),
    };
    const [total, users, label] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          firstName: true,
          lastName: true,
          phone: true,
          createdAt: true,
          ownedAccounts: {
            orderBy: { createdAt: 'asc' },
            take: 1,
            select: {
              name: true,
              businesses: { orderBy: { createdAt: 'asc' }, take: 1, select: { id: true, industryKey: true, settings: true } },
            },
          },
        },
      }),
      industryLabels(this.prisma),
    ]);
    const rows = users.map((u) => {
      const account = u.ownedAccounts[0];
      const business = account?.businesses[0];
      const ownIndustry = (business?.settings as { customIndustry?: string } | null | undefined)?.customIndustry;
      return {
        id: u.id,
        website: true as const,
        customerName: `${u.firstName} ${u.lastName}`.trim(),
        phone: u.phone,
        businessId: business?.id ?? null,
        businessName: account?.name ?? '',
        industryLabel: ownIndustry ?? label(business?.industryKey) ?? 'Business',
        submittedAt: u.createdAt,
      };
    });
    return { total, rows };
  }

  /** Super Admin opens the workspace of a website sign-up listed in Demo User's; nobody else's. */
  async websitePreview(eventKey: string, userId: string, adminId: string, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    const state = await this.prisma.eventState.findUnique({ where: { eventKey: event.key }, select: { goLiveAt: true } });
    const signup = state?.goLiveAt
      ? (await this.websiteSignups(event.key, state.goLiveAt, undefined, 1, userId)).rows[0]
      : undefined;
    if (!signup?.businessId) throw new NotFoundException('This Business OS is no longer available');
    const session = await this.auth.sessionForUser(signup.id, meta);
    await this.audit.log({
      action: 'platform.event.website_preview_opened',
      entityType: 'User',
      entityId: signup.id,
      actorUserId: adminId,
      metadata: { event: event.key, businessId: signup.businessId },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return {
      ...session,
      defaultBusinessId: signup.businessId,
      customerName: signup.customerName,
      businessName: signup.businessName,
      industryLabel: signup.industryLabel,
    };
  }

  /** Demo registrations, plus any made before go-live while no schedule was set yet (numbered BOSS-…). */
  private beforeGoLive(goLiveAt: Date | null): Prisma.EventRegistrationWhereInput {
    return { OR: [{ isDemo: true }, ...(goLiveAt ? [{ submittedAt: { lt: goLiveAt } }] : [])] };
  }

  async detail(eventKey: string, rawCode: string) {
    const reg = await this.findByCode(eventKey, rawCode, {
      previews: { orderBy: { requestedAt: 'asc' } },
      activities: { orderBy: [{ at: 'asc' }, { seq: 'asc' }] },
    });
    const position =
      reg.queueStatus === 'WAITING'
        ? (await this.prisma.eventRegistration.count({
            where: { eventKey: reg.eventKey, isDemo: reg.isDemo, queueStatus: 'WAITING', seq: { lt: reg.seq } },
          })) + 1
        : null;
    const [user, logins] = reg.userId
      ? await Promise.all([
          this.prisma.user.findUnique({ where: { id: reg.userId }, select: { lastLoginAt: true } }),
          this.prisma.loginLog.findMany({ where: { userId: reg.userId }, orderBy: { at: 'desc' }, take: 30 }),
        ])
      : [null, []];
    return {
      ...this.adminView(reg),
      queuePosition: position,
      previews: reg.previews,
      activities: reg.activities,
      // Sign in at /login with the Unique ID as user ID and the registered phone number as password.
      login: reg.userId
        ? {
            userId: reg.uniqueId,
            password: reg.phone,
            lastLoginAt: logins[0]?.at ?? user?.lastLoginAt ?? null,
            logs: logins.map((l) => ({ id: l.id, at: l.at, method: l.method, ip: l.ip, userAgent: l.userAgent })),
          }
        : null,
    };
  }

  /** The queue the main display is working through: the demo one until go-live, then the real one. */
  async queue(eventKey: string) {
    const event = eventByKey(eventKey);
    const state = await this.prisma.eventState.findUnique({ where: { eventKey: event.key }, select: { goLiveAt: true } });
    const demoMode = isDemoMode(state?.goLiveAt);
    const base = { eventKey: event.key, isDemo: demoMode };
    const [active, waiting, completed, manual, skipped, grouped] = await Promise.all([
      this.prisma.eventRegistration.findFirst({
        where: { ...base, queueStatus: 'ACTIVE' },
        include: { previews: { where: { mode: 'AUTO' }, orderBy: { requestedAt: 'desc' }, take: 1 } },
      }),
      this.prisma.eventRegistration.findMany({ where: { ...base, queueStatus: 'WAITING' }, orderBy: { seq: 'asc' }, take: 200 }),
      this.prisma.eventRegistration.findMany({ where: { ...base, queueStatus: 'COMPLETED' }, orderBy: { completedAt: 'desc' }, take: 100 }),
      this.prisma.eventRegistration.findMany({ where: { ...base, queueStatus: 'MANUALLY_SERVED' }, orderBy: { manuallyServedAt: 'desc' }, take: 100 }),
      this.prisma.eventRegistration.findMany({
        where: { ...base, OR: [{ queueStatus: 'SKIPPED' }, { autoSkippedAt: { not: null } }] },
        orderBy: { seq: 'desc' },
        take: 100,
      }),
      this.prisma.eventRegistration.groupBy({ by: ['queueStatus'], where: base, _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(QUEUE_STATUSES.map((s) => [s, 0])) as Record<EventQueueStatus, number>;
    for (const g of grouped) counts[g.queueStatus] = g._count._all;
    return {
      event: { key: event.key, name: event.name },
      demoMode,
      counts,
      active: active && { ...this.adminView(active), preview: active.previews[0] ?? null },
      next: waiting[0] ? this.adminView(waiting[0]) : null,
      waiting: waiting.map((r, i) => ({ ...this.adminView(r), queuePosition: i + 1 })),
      completed: completed.map((r) => this.adminView(r)),
      manuallyServed: manual.map((r) => this.adminView(r)),
      skipped: skipped.map((r) => this.adminView(r)),
    };
  }

  /** Takes the current registration off the main display (e.g. the visitor walked away). */
  async adminRelease(eventKey: string, rawCode: string, adminId: string) {
    const event = eventByKey(eventKey);
    return this.prisma.$transaction(async (tx) => {
      const state = await this.lock(tx, event.key);
      const reg = await this.findByCode(eventKey, rawCode, undefined, tx);
      if (reg.queueStatus !== 'ACTIVE') throw new ConflictException(`${reg.code} is not on the main display`);
      const now = new Date();
      await this.log(tx, reg.id, 'RELEASED_BY_ADMIN', { at: now, data: { adminId } });
      await this.endPreviews(tx, { registrationId: reg.id, mode: 'AUTO' }, now);
      await tx.eventRegistration.update({ where: { id: reg.id }, data: { queueStatus: 'COMPLETED', completedAt: now } });
      if (state.activeRegistrationId === reg.id) await this.setActive(tx, event.key, null);
      return { ok: true };
    });
  }

  async adminSkip(eventKey: string, rawCode: string, adminId: string) {
    return this.adminMove(eventKey, rawCode, 'WAITING', 'SKIPPED', 'SKIPPED_BY_ADMIN', adminId);
  }

  async adminRequeue(eventKey: string, rawCode: string, adminId: string) {
    return this.adminMove(eventKey, rawCode, 'SKIPPED', 'WAITING', 'REQUEUED_BY_ADMIN', adminId);
  }

  async retryWhatsapp(eventKey: string, rawCode: string, adminId: string) {
    const reg = await this.findByCode(eventKey, rawCode);
    if (!reg.waNumber) throw new ConflictException(`${reg.code} has no confirmed WhatsApp number`);
    if (reg.waStatus === 'SENT') throw new ConflictException(`${reg.code}'s WhatsApp message was already delivered`);
    await this.log(this.prisma, reg.id, 'WHATSAPP_RETRY_REQUESTED', { data: { adminId } });
    const waStatus = await this.whatsapp.deliver(reg.id);
    return { waStatus };
  }

  /** Ticks (or unticks) "login message sent" for a registration; logged on its timeline. */
  async setLoginMessageSent(eventKey: string, rawCode: string, sent: boolean, adminId: string) {
    const reg = await this.findByCode(eventKey, rawCode);
    const loginMessageSentAt = sent ? reg.loginMessageSentAt ?? new Date() : null;
    await this.prisma.eventRegistration.update({ where: { id: reg.id }, data: { loginMessageSentAt } });
    await this.log(this.prisma, reg.id, sent ? 'LOGIN_MESSAGE_MARKED_SENT' : 'LOGIN_MESSAGE_UNMARKED', { data: { adminId } });
    return { loginMessageSentAt };
  }

  // ── Go-live schedule and demo registrations ──────────────────────────────────

  async schedule(eventKey: string) {
    const event = eventByKey(eventKey);
    const state = await this.prisma.eventState.findUnique({ where: { eventKey: event.key }, select: { goLiveAt: true } });
    return this.scheduleView(state?.goLiveAt ?? null);
  }

  /** Sets (or with null clears) the go-live time; registrations before it are demo. */
  async setSchedule(eventKey: string, raw: string | null | undefined, adminId: string, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    const goLiveAt = raw ? new Date(raw) : null;
    if (goLiveAt && Number.isNaN(goLiveAt.getTime())) throw new BadRequestException('Choose a valid date and time');
    if (goLiveAt && goLiveAt.getTime() <= Date.now()) throw new BadRequestException('Choose a time in the future');

    const before = await this.prisma.$transaction(async (tx) => {
      const state = await this.lock(tx, event.key);
      await tx.eventState.update({ where: { eventKey: event.key }, data: { goLiveAt } });
      return state.goLiveAt;
    });
    await this.audit.log({
      action: 'platform.event.go_live_scheduled',
      entityType: 'Event',
      actorUserId: adminId,
      metadata: { event: event.key, from: before?.toISOString() ?? null, to: goLiveAt?.toISOString() ?? null },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return this.scheduleView(goLiveAt);
  }

  /** Permanently deletes a registration; only demo registrations also remove their test workspace. */
  async deleteRegistration(eventKey: string, rawCode: string, adminId: string) {
    const event = eventByKey(eventKey);
    const reg = await this.findByCode(eventKey, rawCode, { user: { select: { email: true } } });
    // Workspace first, so a failure leaves the demo listed and the delete can be repeated.
    // Only the throwaway login the tablet made (placeholder email), never a real person's.
    if (reg.isDemo && reg.userId && reg.user?.email.endsWith(NO_LOGIN_DOMAIN)) {
      await this.admin.deleteUser(adminId, reg.userId);
    }
    await this.prisma.$transaction(async (tx) => {
      const state = await this.lock(tx, event.key);
      if (state.activeRegistrationId === reg.id) await this.setActive(tx, event.key, null);
      await tx.eventRegistration.delete({ where: { id: reg.id } });
    });
    return { ok: true };
  }

  private scheduleView(goLiveAt: Date | null) {
    const now = new Date();
    return { goLiveAt, demoMode: isDemoMode(goLiveAt, now), now };
  }

  // ── Hosts ────────────────────────────────────────────────────────────────────

  async hosts(eventKey: string) {
    const event = eventByKey(eventKey);
    const state = await this.prisma.eventState.findUnique({
      where: { eventKey: event.key },
      select: { hostNames: true, hostsLocked: true },
    });
    return { hosts: eventHosts(state?.hostNames), locked: state?.hostsLocked ?? false };
  }

  async hostNumbers(eventKey: string) {
    return (await this.hosts(eventKey)).hosts.filter((h) => h.name).map((h) => h.no);
  }

  /** Locking saves the names, also on the registrations each host already has; unlocking changes no name. */
  async setHosts(eventKey: string, dto: HostsDto, adminId: string, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    const names = dto.names?.map((n) => n.trim()) ?? [];
    if (dto.locked && !names.some(Boolean)) throw new BadRequestException('Enter at least one host name');

    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, event.key);
      const state = await tx.eventState.findUniqueOrThrow({ where: { eventKey: event.key } });
      if (!dto.locked) {
        await tx.eventState.update({ where: { eventKey: event.key }, data: { hostsLocked: false } });
        return;
      }
      if (state.hostsLocked) throw new ConflictException('Hosts are locked. Unlock them to make changes.');
      await tx.eventState.update({ where: { eventKey: event.key }, data: { hostNames: names, hostsLocked: true } });
      for (const before of eventHosts(state.hostNames)) {
        const name = names[before.no - 1];
        if (!name || name === before.name) continue;
        await tx.eventRegistration.updateMany({ where: { eventKey: event.key, hostNo: before.no }, data: { source: name } });
      }
    });
    await this.audit.log({
      action: 'platform.event.hosts_changed',
      entityType: 'Event',
      actorUserId: adminId,
      metadata: { event: event.key, locked: dto.locked, ...(dto.locked && { names }) },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return this.hosts(event.key);
  }

  // ── Login message (sent on WhatsApp from the registration popup) ────────────

  /** The saved template, or the built-in default when none is saved. */
  async loginMessage(eventKey: string) {
    const event = eventByKey(eventKey);
    const state = await this.prisma.eventState.findUnique({
      where: { eventKey: event.key },
      select: { loginMessage: true, updatedAt: true },
    });
    return this.loginMessageView(state?.loginMessage ?? null);
  }

  /** Saves the template; null, blank or the default text goes back to the default. */
  async setLoginMessage(eventKey: string, raw: string | null | undefined, adminId: string, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    const text = raw?.replace(/\r\n/g, '\n').trim() || null;
    const template = text === DEFAULT_LOGIN_MESSAGE ? null : text;
    if (template && !template.includes('{link}')) {
      throw new BadRequestException('Keep the {link} placeholder so the customer can sign in');
    }
    await this.prisma.eventState.upsert({
      where: { eventKey: event.key },
      create: { eventKey: event.key, loginMessage: template },
      update: { loginMessage: template },
    });
    await this.audit.log({
      action: 'platform.event.login_message_changed',
      entityType: 'Event',
      actorUserId: adminId,
      metadata: { event: event.key, isDefault: template === null },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return this.loginMessageView(template);
  }

  private loginMessageView(saved: string | null) {
    return { template: saved ?? DEFAULT_LOGIN_MESSAGE, defaultTemplate: DEFAULT_LOGIN_MESSAGE, isDefault: saved === null };
  }

  // ── Registration page URL ───────────────────────────────────────────────────

  async registrationPage(eventKey: string) {
    const event = eventByKey(eventKey);
    const state = await this.prisma.eventState.findUnique({
      where: { eventKey: event.key },
      select: { registrationSlug: true },
    });
    return this.pageView(event, state?.registrationSlug ?? null);
  }

  /**
   * Sets the tablet's custom URL (/event/{slug}); null or the event key goes
   * back to the default only. The default /event/{key} always keeps working.
   */
  async setRegistrationSlug(eventKey: string, raw: string | null | undefined, adminId: string, meta: RequestMeta) {
    const event = eventByKey(eventKey);
    const text = raw?.trim().toLowerCase() || null;
    const slug = text === event.key ? null : text;
    if (slug && !REGISTRATION_SLUG.test(slug)) {
      throw new BadRequestException(
        'Use 3 to 60 lowercase letters, numbers and hyphens, starting and ending with a letter or number',
      );
    }
    if (slug && EVENT_KEYS.includes(slug)) throw new ConflictException('That URL belongs to another event');
    if (slug && UNIQUE_ID.test(slug)) throw new ConflictException('That URL looks like a preview link; choose another');

    const before = await this.prisma.eventState.findUnique({
      where: { eventKey: event.key },
      select: { registrationSlug: true },
    });
    try {
      await this.prisma.eventState.upsert({
        where: { eventKey: event.key },
        create: { eventKey: event.key, registrationSlug: slug },
        update: { registrationSlug: slug },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('That URL is already in use');
      }
      throw e;
    }
    await this.audit.log({
      action: 'platform.event.registration_url_changed',
      entityType: 'Event',
      actorUserId: adminId,
      metadata: {
        event: event.key,
        from: registrationPath(event.key, before?.registrationSlug ?? null),
        to: registrationPath(event.key, slug),
      },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return this.pageView(event, slug);
  }

  /** Public: which event a /event/{slug} registration page belongs to. */
  async resolveRegistrationPage(rawSlug: string) {
    const slug = rawSlug.trim().toLowerCase();
    const state = REGISTRATION_SLUG.test(slug)
      ? await this.prisma.eventState.findUnique({ where: { registrationSlug: slug }, select: { eventKey: true } })
      : null;
    const key = state?.eventKey ?? (EVENT_KEYS.includes(slug) ? slug : null);
    if (!key) throw new NotFoundException('This registration page does not exist');
    const event = eventByKey(key);
    return { eventKey: event.key, name: event.name };
  }

  private pageView(event: EventConfig, slug: string | null) {
    const path = registrationPath(event.key, slug);
    const defaultPath = registrationPath(event.key, null);
    return {
      eventKey: event.key,
      name: event.name,
      slug,
      path,
      url: appBaseUrl() + path,
      defaultPath,
      defaultUrl: appBaseUrl() + defaultPath,
    };
  }

  // ── Internals ──────────────────────────────────────────────────────────────

  /** A random "boss2026-4821" not yet taken. Caller holds the event lock, so two registrations never draw the same one. */
  private async newUniqueId(tx: Prisma.TransactionClient, event: EventConfig) {
    for (let i = 0; i < 50; i++) {
      const id = randomUniqueId(event.uniquePrefix);
      if (!(await tx.eventRegistration.findUnique({ where: { uniqueId: id }, select: { id: true } }))) return id;
    }
    throw new ConflictException('Could not assign a unique id; try again');
  }

  /** Locks the event's state row for the rest of the transaction (creating it on first use). */
  private async lock(tx: Prisma.TransactionClient, eventKey: string) {
    await tx.$executeRaw`
      INSERT INTO "event_states" ("eventKey", "lastSeq", "updatedAt") VALUES (${eventKey}, 0, NOW())
      ON CONFLICT ("eventKey") DO NOTHING`;
    const [state] = await tx.$queryRaw<{ activeRegistrationId: string | null; goLiveAt: Date | null }[]>`
      SELECT "activeRegistrationId"::text AS "activeRegistrationId", "goLiveAt"
      FROM "event_states" WHERE "eventKey" = ${eventKey} FOR UPDATE`;
    return state;
  }

  private setActive(tx: Prisma.TransactionClient, eventKey: string, registrationId: string | null) {
    return tx.eventState.update({ where: { eventKey }, data: { activeRegistrationId: registrationId } });
  }

  /** Next WAITING registration by number becomes ACTIVE. Caller holds the lock. */
  private async claimNext(tx: Prisma.TransactionClient, event: EventConfig, deviceId: string, isDemo: boolean) {
    const now = new Date();
    let next: EventRegistration | null;
    // A registration whose workspace was deleted can never be shown: skip it rather than stall the display.
    for (;;) {
      next = await tx.eventRegistration.findFirst({
        where: { eventKey: event.key, isDemo, queueStatus: 'WAITING' },
        orderBy: { seq: 'asc' },
      });
      if (!next || (next.userId && next.businessId)) break;
      await tx.eventRegistration.update({ where: { id: next.id }, data: { queueStatus: 'SKIPPED', skippedAt: now } });
      await this.log(tx, next.id, 'SKIPPED_BY_AUTO_QUEUE', { at: now, data: { reason: 'Workspace no longer exists' } });
    }
    if (!next) return null;

    // Earlier registrations already served on the manual laptop are passed over: note it once on their timeline.
    const passed = await tx.eventRegistration.findMany({
      where: { eventKey: event.key, isDemo, queueStatus: 'MANUALLY_SERVED', autoSkippedAt: null, seq: { lt: next.seq } },
      select: { id: true },
    });
    if (passed.length) {
      await tx.eventRegistration.updateMany({ where: { id: { in: passed.map((p) => p.id) } }, data: { autoSkippedAt: now } });
      await tx.eventActivity.createMany({
        data: passed.map((p) => ({
          registrationId: p.id,
          type: 'SKIPPED_BY_AUTO_QUEUE',
          at: now,
          data: { reason: 'Already manually served', nextCode: next.code },
        })),
      });
    }

    const reg = await tx.eventRegistration.update({
      where: { id: next.id },
      data: { queueStatus: 'ACTIVE', activeAt: now, activeDeviceId: deviceId },
    });
    await this.setActive(tx, event.key, reg.id);
    await this.log(tx, reg.id, 'AUTO_SELECTED', {
      at: now,
      deviceId,
      data: { waitedSeconds: reg.queuedAt ? Math.round((now.getTime() - reg.queuedAt.getTime()) / 1000) : null },
    });
    return reg;
  }

  /** Ends every open preview matching `where`, with its viewing duration. */
  private async endPreviews(tx: Prisma.TransactionClient, where: Prisma.EventPreviewWhereInput, now: Date) {
    const open = await tx.eventPreview.findMany({ where: { ...where, status: OPEN } });
    for (const p of open) {
      const durationSeconds = p.startedAt ? Math.max(0, Math.round((now.getTime() - p.startedAt.getTime()) / 1000)) : null;
      await tx.eventPreview.update({ where: { id: p.id }, data: { status: 'ENDED', endedAt: now, durationSeconds } });
      await this.log(tx, p.registrationId, p.startedAt ? `${p.mode}_PREVIEW_ENDED` : 'PREVIEW_CANCELLED', {
        at: now,
        deviceId: p.deviceId,
        data: { mode: p.mode, durationSeconds },
      });
    }
  }

  private async adminMove(
    eventKey: string,
    rawCode: string,
    from: EventQueueStatus,
    to: EventQueueStatus,
    type: string,
    adminId: string,
  ) {
    const event = eventByKey(eventKey);
    return this.prisma.$transaction(async (tx) => {
      await this.lock(tx, event.key);
      const reg = await this.findByCode(eventKey, rawCode, undefined, tx);
      if (reg.queueStatus !== from) {
        throw new ConflictException(`${reg.code} is ${reg.queueStatus.toLowerCase().replace('_', ' ')}, not ${from.toLowerCase()}`);
      }
      const now = new Date();
      await tx.eventRegistration.update({
        where: { id: reg.id },
        data: { queueStatus: to, ...(to === 'SKIPPED' ? { skippedAt: now } : { skippedAt: null }) },
      });
      await this.log(tx, reg.id, type, { at: now, data: { adminId } });
      return { ok: true };
    });
  }

  private async findPreview(tx: Prisma.TransactionClient, eventKey: string, previewId: string) {
    const preview = await tx.eventPreview.findFirst({
      where: { id: previewId, registration: { eventKey } },
      include: { registration: true },
    });
    if (!preview) throw new NotFoundException('Preview not found');
    return preview;
  }

  private async findById(eventKey: string, id: string) {
    const event = eventByKey(eventKey);
    const reg = await this.prisma.eventRegistration.findFirst({ where: { id, eventKey: event.key } });
    if (!reg) throw new NotFoundException('Registration not found');
    return reg;
  }

  private async findByCode<I extends Prisma.EventRegistrationInclude | undefined>(
    eventKey: string,
    rawCode: string,
    include?: I,
    db: Db = this.prisma,
  ) {
    const event = eventByKey(eventKey);
    const code = eventCode(event, rawCode);
    const reg = code
      ? await db.eventRegistration.findUnique({ where: { eventKey_code: { eventKey: event.key, code } }, include })
      : null;
    if (!reg) throw new NotFoundException(`No registration found for ${code ?? rawCode}`);
    return reg as Prisma.EventRegistrationGetPayload<{ include: I }>;
  }

  private log(
    db: Db,
    registrationId: string,
    type: string,
    opts: { at?: Date; deviceId?: string | null; data?: Prisma.InputJsonObject } = {},
  ) {
    return db.eventActivity.create({
      data: { registrationId, type, at: opts.at ?? new Date(), deviceId: opts.deviceId ?? null, data: opts.data },
    });
  }

  /** What an event screen needs: no phone number or other contact details. */
  private displayView(reg: EventRegistration, preview: EventPreview) {
    return {
      registrationId: reg.id,
      code: reg.code,
      customerName: reg.customerName,
      businessName: reg.businessName,
      industry: reg.industryLabel,
      queueStatus: reg.queueStatus,
      previewUrl: appBaseUrl() + reg.previewPath,
      previewLink: `${reg.previewPath}?k=${reg.accessKey}`,
      preview: { id: preview.id, mode: preview.mode, status: preview.status, startedAt: preview.startedAt },
    };
  }

  private adminView(reg: EventRegistration) {
    const { accessKey, waNumber, ...rest } = reg;
    return {
      ...rest,
      waNumber: formatWhatsapp(waNumber),
      previewUrl: appBaseUrl() + reg.previewPath,
      previewLink: `${reg.previewPath}?k=${accessKey}`,
      // The full link the customer gets on WhatsApp (opens their workspace).
      shareUrl: `${appBaseUrl()}${reg.previewPath}?k=${accessKey}`,
      osGenerationMs:
        reg.osStartedAt && reg.osCompletedAt ? reg.osCompletedAt.getTime() - reg.osStartedAt.getTime() : null,
    };
  }
}

function sameSecret(stored: string, given: string) {
  const a = Buffer.from(stored);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}
