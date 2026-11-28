import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, SocialPostStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { signedCreativePath } from '../real-estate/storage';
import { AgencyAccess, AgencyAudit, assertAgencyRefs, day, optDate } from './agency-common';
import { ListPostsQuery, PostActionDto, PostDto, PostMetricsDto, SocialAccountDto } from './agency.dto';

const POST_INCLUDE = {
  account: { select: { id: true, platform: true, handle: true, client: { select: { id: true, code: true, accountManagerId: true, customer: { select: { name: true, userId: true } } } } } },
  campaign: { select: { id: true, code: true, name: true } },
  owner: { select: { id: true, name: true, color: true, userId: true } },
  asset: { select: { id: true, code: true, title: true, kind: true, currentFileId: true } },
} satisfies Prisma.SocialPostInclude;

type PostRow = Prisma.SocialPostGetPayload<{ include: typeof POST_INCLUDE }>;

/** Engagement = likes + comments + shares + saves; rate is against reach. */
export function engagement(p: { likes: number; comments: number; shares: number; saves: number; reach: number }) {
  const total = p.likes + p.comments + p.shares + p.saves;
  return { total, rate: p.reach ? Math.round((total / p.reach) * 1000) / 10 : null };
}

const EDITABLE: SocialPostStatus[] = ['DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'SCHEDULED'];

@Injectable()
export class SocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
    private readonly notifications: NotificationsService,
  ) {}

  // ── Accounts ──────────────────────────────────────────────────────────────
  async accounts(tenant: TenantContext, user: AuthUser, clientId?: string) {
    const scope = await this.access.scope(tenant, user);
    const rows = await this.prisma.socialAccount.findMany({
      where: { businessId: tenant.businessId, client: this.access.clientWhere(scope), ...(clientId ? { clientId } : {}) },
      orderBy: [{ client: { customer: { name: 'asc' } } }, { platform: 'asc' }],
      include: { client: { select: { id: true, code: true, customer: { select: { name: true } } } } },
    });
    const since = new Date(Date.now() - 30 * 86_400_000);
    const stats = rows.length
      ? await this.prisma.socialPost.groupBy({
          by: ['accountId'],
          where: { businessId: tenant.businessId, accountId: { in: rows.map((r) => r.id) }, status: 'PUBLISHED', publishedAt: { gte: since } },
          _count: { _all: true },
          _sum: { reach: true, impressions: true, likes: true, comments: true, shares: true, saves: true, clicks: true },
        })
      : [];
    const scheduled = rows.length
      ? await this.prisma.socialPost.groupBy({
          by: ['accountId'],
          where: { businessId: tenant.businessId, accountId: { in: rows.map((r) => r.id) }, status: 'SCHEDULED' },
          _count: { _all: true },
        })
      : [];
    const byAcc = new Map(stats.map((s) => [s.accountId, s]));
    const sched = new Map(scheduled.map((s) => [s.accountId, s._count._all]));
    return rows.map(({ client, ...a }) => {
      const s = byAcc.get(a.id);
      const sum = {
        reach: s?._sum.reach ?? 0,
        impressions: s?._sum.impressions ?? 0,
        likes: s?._sum.likes ?? 0,
        comments: s?._sum.comments ?? 0,
        shares: s?._sum.shares ?? 0,
        saves: s?._sum.saves ?? 0,
        clicks: s?._sum.clicks ?? 0,
      };
      return {
        ...a,
        client: { id: client.id, code: client.code, name: client.customer.name },
        last30: { posts: s?._count._all ?? 0, ...sum, engagement: engagement(sum) },
        scheduled: sched.get(a.id) ?? 0,
      };
    });
  }

  async createAccount(tenant: TenantContext, user: AuthUser, dto: SocialAccountDto, meta: RequestMeta) {
    if (!dto.clientId || !dto.platform || !dto.handle?.trim()) throw new BadRequestException('clientId, platform and handle are required');
    await assertAgencyRefs(this.prisma, tenant, { clientId: dto.clientId });
    await this.assertClient(tenant, user, dto.clientId);
    try {
      const row = await this.prisma.socialAccount.create({
        data: {
          businessId: tenant.businessId,
          clientId: dto.clientId,
          platform: dto.platform,
          handle: dto.handle.trim(),
          profileUrl: dto.profileUrl ?? null,
          followers: dto.followers ?? 0,
          isActive: dto.isActive ?? true,
          notes: dto.notes || null,
        },
      });
      await this.audit.log(tenant, user, 'SocialAccount', 'agency.social_account_added', row.id, meta, { platform: row.platform, handle: row.handle });
      return row;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('This account is already connected');
      throw e;
    }
  }

  async updateAccount(tenant: TenantContext, user: AuthUser, id: string, dto: SocialAccountDto, meta: RequestMeta) {
    const a = await this.ensureAccount(tenant, user, id);
    if (dto.clientId && dto.clientId !== a.clientId) throw new BadRequestException('An account cannot move to another client');
    const row = await this.prisma.socialAccount.update({
      where: { id },
      data: {
        ...(dto.platform ? { platform: dto.platform } : {}),
        ...(dto.handle ? { handle: dto.handle.trim() } : {}),
        ...(dto.profileUrl !== undefined ? { profileUrl: dto.profileUrl } : {}),
        ...(dto.followers !== undefined ? { followers: dto.followers } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
      },
    });
    await this.audit.log(tenant, user, 'SocialAccount', 'agency.social_account_updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async removeAccount(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.ensureAccount(tenant, user, id);
    if (await this.prisma.socialPost.count({ where: { accountId: id, status: 'PUBLISHED' } })) {
      throw new ConflictException('This account has published posts. Deactivate it instead to keep the engagement history.');
    }
    await this.prisma.socialAccount.delete({ where: { id } });
    await this.audit.log(tenant, user, 'SocialAccount', 'agency.social_account_removed', id, meta, { platform: a.platform, handle: a.handle });
    return { ok: true };
  }

  // ── Posts / content calendar ──────────────────────────────────────────────
  async posts(tenant: TenantContext, user: AuthUser, q: ListPostsQuery) {
    const scope = await this.access.scope(tenant, user);
    const range =
      q.from || q.to
        ? {
            OR: [
              { scheduledAt: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + 86_400_000) } : {}) } },
              { scheduledAt: null, publishedAt: { ...(q.from ? { gte: day(q.from) } : {}), ...(q.to ? { lt: new Date(day(q.to).getTime() + 86_400_000) } : {}) } },
            ],
          }
        : {};
    const rows = await this.prisma.socialPost.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [this.access.postWhere(scope), q.unscheduled ? { scheduledAt: null, status: { notIn: ['PUBLISHED', 'CANCELLED'] } } : range],
        ...(q.status ? { status: q.status } : {}),
        ...(q.accountId ? { accountId: q.accountId } : {}),
        ...(q.campaignId ? { campaignId: q.campaignId } : {}),
        ...(q.clientId ? { account: { clientId: q.clientId } } : {}),
        ...(q.platform ? { account: { platform: q.platform, ...(q.clientId ? { clientId: q.clientId } : {}) } } : {}),
      },
      orderBy: [{ scheduledAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: 500,
      include: POST_INCLUDE,
    });
    return rows.map((p) => this.shape(p));
  }

  private shape(p: PostRow) {
    const { account, asset, ...rest } = p;
    return {
      ...rest,
      account: { id: account.id, platform: account.platform, handle: account.handle },
      client: { id: account.client.id, code: account.client.code, name: account.client.customer.name },
      asset: asset ? { id: asset.id, code: asset.code, title: asset.title, kind: asset.kind, thumbUrl: asset.currentFileId ? signedCreativePath(asset.currentFileId) : null } : null,
      engagement: engagement(p),
      awaitingClient: p.status === 'IN_REVIEW' && p.needsClientOk && !!p.approvedByUserId,
    };
  }

  async getPost(tenant: TenantContext, user: AuthUser, id: string) {
    const p = await this.ensurePost(tenant, user, id);
    const reviews = await this.prisma.creativeReview.findMany({ where: { postId: id }, orderBy: { createdAt: 'desc' } });
    return { ...this.shape(p), reviews };
  }

  async createPost(tenant: TenantContext, user: AuthUser, dto: PostDto, meta: RequestMeta) {
    if (!dto.accountId || !dto.caption?.trim()) throw new BadRequestException('accountId and caption are required');
    await assertAgencyRefs(this.prisma, tenant, { accountId: dto.accountId, campaignId: dto.campaignId, assetId: dto.assetId, memberId: dto.ownerId });
    await this.ensureAccount(tenant, user, dto.accountId);
    await this.assertSameClient(dto.accountId, dto.campaignId, dto.assetId);
    const mine = (await this.access.scope(tenant, user)).memberId;
    const row = await this.prisma.socialPost.create({
      data: {
        businessId: tenant.businessId,
        accountId: dto.accountId,
        campaignId: dto.campaignId ?? null,
        assetId: dto.assetId ?? null,
        ownerId: dto.ownerId !== undefined ? dto.ownerId : mine,
        postType: dto.postType ?? 'Post',
        title: dto.title || null,
        caption: dto.caption.trim(),
        hashtags: dto.hashtags || null,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        needsClientOk: dto.needsClientOk ?? false,
        createdByUserId: user.id,
      },
    });
    await this.audit.log(tenant, user, 'SocialPost', 'agency.post_created', row.id, meta, { accountId: row.accountId });
    return row;
  }

  async updatePost(tenant: TenantContext, user: AuthUser, id: string, dto: PostDto, meta: RequestMeta) {
    const p = await this.ensurePost(tenant, user, id);
    if (!EDITABLE.includes(p.status)) throw new ConflictException('Published or cancelled posts cannot be edited');
    if (dto.accountId && dto.accountId !== p.accountId) {
      await assertAgencyRefs(this.prisma, tenant, { accountId: dto.accountId });
      await this.ensureAccount(tenant, user, dto.accountId);
    }
    await assertAgencyRefs(this.prisma, tenant, { campaignId: dto.campaignId, assetId: dto.assetId, memberId: dto.ownerId });
    await this.assertSameClient(dto.accountId ?? p.accountId, dto.campaignId === undefined ? p.campaignId : dto.campaignId, dto.assetId === undefined ? p.assetId : dto.assetId);
    const settings = await this.access.settings(tenant);
    // Changing approved content sends it back for approval.
    const contentChanged =
      (dto.caption !== undefined && dto.caption.trim() !== p.caption) ||
      (dto.assetId !== undefined && dto.assetId !== p.assetId) ||
      (dto.hashtags !== undefined && (dto.hashtags || null) !== p.hashtags);
    const reset = settings.approvalRequired && contentChanged && ['IN_REVIEW', 'APPROVED', 'SCHEDULED'].includes(p.status);
    const row = await this.prisma.socialPost.update({
      where: { id },
      data: {
        ...(dto.accountId ? { accountId: dto.accountId } : {}),
        ...(dto.campaignId !== undefined ? { campaignId: dto.campaignId } : {}),
        ...(dto.assetId !== undefined ? { assetId: dto.assetId } : {}),
        ...(dto.ownerId !== undefined ? { ownerId: dto.ownerId } : {}),
        ...(dto.postType ? { postType: dto.postType } : {}),
        ...(dto.title !== undefined ? { title: dto.title || null } : {}),
        ...(dto.caption !== undefined ? { caption: dto.caption.trim() } : {}),
        ...(dto.hashtags !== undefined ? { hashtags: dto.hashtags || null } : {}),
        ...(dto.scheduledAt !== undefined ? { scheduledAt: optDate(dto.scheduledAt) } : {}),
        ...(dto.needsClientOk !== undefined ? { needsClientOk: dto.needsClientOk } : {}),
        ...(reset ? { status: 'DRAFT', approvedAt: null, approvedByUserId: null } : {}),
      },
    });
    await this.audit.log(tenant, user, 'SocialPost', 'agency.post_updated', id, meta, { fields: Object.keys(dto), backToDraft: reset });
    return { ...row, backToDraft: reset };
  }

  async removePost(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.ensurePost(tenant, user, id);
    if (p.status === 'PUBLISHED') throw new ConflictException('Published posts are kept for reporting');
    await this.prisma.socialPost.delete({ where: { id } });
    await this.audit.log(tenant, user, 'SocialPost', 'agency.post_deleted', id, meta);
    return { ok: true };
  }

  /** Workflow: submit → approve / request changes → schedule → publish. */
  async act(tenant: TenantContext, user: AuthUser, id: string, dto: PostActionDto, meta: RequestMeta) {
    const p = await this.ensurePost(tenant, user, id);
    const settings = await this.access.settings(tenant);
    const can = (perm: string) => user.isSuperAdmin || tenant.permissions.has(perm);
    const need = (perm: string) => {
      if (!can(perm)) throw new ForbiddenException('You do not have permission for this step');
    };
    const from = p.status;
    const expect = (...ok: SocialPostStatus[]) => {
      if (!ok.includes(from)) throw new ConflictException(`A ${from.toLowerCase().replace('_', ' ')} post cannot do that`);
    };
    let data: Prisma.SocialPostUpdateInput = {};
    let decision: 'SUBMITTED' | 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENT' | null = null;
    switch (dto.action) {
      case 'submit':
        need('agency.social.write');
        expect('DRAFT', 'CHANGES_REQUESTED');
        data = { status: 'IN_REVIEW', approvedAt: null, approvedByUserId: null };
        decision = 'SUBMITTED';
        break;
      case 'approve':
        need('agency.creative.approve');
        expect('IN_REVIEW');
        if (p.approvedByUserId && p.needsClientOk) throw new ConflictException('Already approved internally; waiting for the client');
        data = p.needsClientOk ? { approvedByUserId: user.id } : { status: 'APPROVED', approvedAt: new Date(), approvedByUserId: user.id };
        decision = 'APPROVED';
        break;
      case 'request_changes':
        need('agency.creative.approve');
        expect('IN_REVIEW', 'APPROVED', 'SCHEDULED');
        if (!dto.comment?.trim()) throw new BadRequestException('Say what needs to change');
        data = { status: 'CHANGES_REQUESTED', approvedAt: null, approvedByUserId: null };
        decision = 'CHANGES_REQUESTED';
        break;
      case 'schedule': {
        need('agency.social.manage');
        if (settings.approvalRequired) expect('APPROVED', 'SCHEDULED');
        else expect('DRAFT', 'APPROVED', 'SCHEDULED', 'CHANGES_REQUESTED');
        const when = dto.scheduledAt ? new Date(dto.scheduledAt) : p.scheduledAt;
        if (!when) throw new BadRequestException('Pick a date and time to publish');
        if (when.getTime() < Date.now() - 60_000) throw new BadRequestException('Schedule time is in the past');
        data = { status: 'SCHEDULED', scheduledAt: when };
        break;
      }
      case 'publish':
        need('agency.social.manage');
        if (settings.approvalRequired) expect('APPROVED', 'SCHEDULED');
        else expect('DRAFT', 'APPROVED', 'SCHEDULED');
        data = { status: 'PUBLISHED', publishedAt: new Date(), ...(dto.postUrl !== undefined ? { postUrl: dto.postUrl } : {}), ...(p.scheduledAt ? {} : { scheduledAt: new Date() }) };
        break;
      case 'cancel':
        need('agency.social.write');
        expect('DRAFT', 'IN_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'SCHEDULED');
        data = { status: 'CANCELLED' };
        break;
      case 'reopen':
        need('agency.social.write');
        expect('CANCELLED', 'SCHEDULED', 'APPROVED');
        data = { status: 'DRAFT', approvedAt: null, approvedByUserId: null };
        break;
    }
    const byName = await this.access.userName(user.id);
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.socialPost.update({ where: { id }, data });
      if (decision || dto.comment?.trim()) {
        await tx.creativeReview.create({
          data: {
            businessId: tenant.businessId,
            postId: id,
            decision: decision ?? 'COMMENT',
            comment: dto.comment?.trim() || null,
            byUserId: user.id,
            byName,
          },
        });
      }
      return row;
    });
    await this.audit.log(tenant, user, 'SocialPost', `agency.post_${dto.action}`, id, meta, { from, to: updated.status });
    await this.notifyStep(tenant, user, p, dto.action, dto.comment);
    return this.getPost(tenant, user, id);
  }

  private async notifyStep(tenant: TenantContext, user: AuthUser, p: PostRow, action: string, comment?: string) {
    const label = p.title || p.caption.slice(0, 60);
    const link = `/agency/social?post=${p.id}`;
    const amUser = p.account.client.accountManagerId
      ? (await this.prisma.agencyMember.findUnique({ where: { id: p.account.client.accountManagerId }, select: { userId: true } }))?.userId
      : null;
    const others = (ids: (string | null | undefined)[]) => ids.filter((u) => u && u !== user.id);
    if (action === 'submit') {
      const approvers = await this.notifications.usersWithRole(tenant.businessId, ['agency-manager', 'marketing-manager']);
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: others([...approvers, amUser]),
        type: 'approval.requested',
        title: `Post waiting for approval: ${p.account.client.customer.name}`,
        body: `${p.account.platform} · ${label}`,
        link,
        dedupeKey: `post-submit:${p.id}:${Date.now()}`,
      });
    } else if (action === 'approve' && p.needsClientOk) {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [p.account.client.customer.userId],
        type: 'approval.requested',
        title: 'A post is waiting for your approval',
        body: `${p.account.platform} · ${label}`,
        link: '/portal',
        dedupeKey: `post-client:${p.id}:${Date.now()}`,
      });
    } else if (action === 'approve' || action === 'request_changes') {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: others([p.owner?.userId, p.createdByUserId]),
        type: action === 'approve' ? 'approval.approved' : 'approval.changes',
        title: action === 'approve' ? `Post approved: ${label}` : `Changes requested: ${label}`,
        body: comment ?? undefined,
        link,
        dedupeKey: `post-${action}:${p.id}:${Date.now()}`,
      });
    }
  }

  async recordMetrics(tenant: TenantContext, user: AuthUser, id: string, dto: PostMetricsDto, meta: RequestMeta) {
    const p = await this.ensurePost(tenant, user, id);
    if (p.status !== 'PUBLISHED') throw new ConflictException('Engagement is recorded on published posts');
    const { followers, ...values } = dto;
    const row = await this.prisma.$transaction(async (tx) => {
      if (followers !== undefined) await tx.socialAccount.update({ where: { id: p.accountId }, data: { followers } });
      return tx.socialPost.update({ where: { id }, data: { ...values, metricsAt: new Date() } });
    });
    await this.audit.log(tenant, user, 'SocialPost', 'agency.post_metrics', id, meta);
    return row;
  }

  // ── Guards ────────────────────────────────────────────────────────────────
  private async assertClient(tenant: TenantContext, user: AuthUser, clientId: string) {
    const scope = await this.access.scope(tenant, user);
    if (scope.all) return;
    const ok = await this.prisma.agencyClient.findFirst({ where: { id: clientId, ...this.access.clientWhere(scope) }, select: { id: true } });
    if (!ok) throw new NotFoundException('Client not found');
  }

  /** Campaign and creative must belong to the same client as the account. */
  private async assertSameClient(accountId: string, campaignId?: string | null, assetId?: string | null) {
    const acc = await this.prisma.socialAccount.findUniqueOrThrow({ where: { id: accountId }, select: { clientId: true } });
    if (campaignId) {
      const c = await this.prisma.adCampaign.findUniqueOrThrow({ where: { id: campaignId }, select: { clientId: true } });
      if (c.clientId !== acc.clientId) throw new BadRequestException("The campaign belongs to another client than this account");
    }
    if (assetId) {
      const a = await this.prisma.creativeAsset.findUniqueOrThrow({ where: { id: assetId }, select: { clientId: true } });
      if (a.clientId && a.clientId !== acc.clientId) throw new BadRequestException("The creative belongs to another client than this account");
    }
  }

  private async ensureAccount(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const a = await this.prisma.socialAccount.findFirst({ where: { id, businessId: tenant.businessId, client: this.access.clientWhere(scope) } });
    if (!a) throw new NotFoundException('Social account not found');
    return a;
  }

  private async ensurePost(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const p = await this.prisma.socialPost.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.postWhere(scope) }, include: POST_INCLUDE });
    if (!p) throw new NotFoundException('Post not found');
    return p;
  }
}
