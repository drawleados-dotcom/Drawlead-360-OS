import { Body, ConflictException, Controller, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestMeta, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { ADVERTISING } from '../common/products';
import { signedCreativePath } from '../real-estate/storage';
import { AgencyAudit, readSettings } from './agency-common';
import { CampaignsService, MetricTotals, kpis } from './campaigns.service';
import { engagement } from './social.service';
import { PortalDecisionDto } from './agency.dto';

const ZERO: MetricTotals = { impressions: 0, reach: 0, clicks: 0, leads: 0, conversions: 0, revenue: 0 };

/**
 * Advertising & Marketing OS client portal. A client login sees ONLY the
 * agency clients linked to it (Customer.userId): their campaigns and results,
 * items waiting for their approval, the posting calendar, brand files,
 * invoices and payments. Internal notes, team costs and other clients never
 * leave this service.
 */
@Injectable()
export class AgencyPortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly campaigns: CampaignsService,
    private readonly audit: AgencyAudit,
    private readonly notifications: NotificationsService,
  ) {}

  private async myClients(tenant: TenantContext, user: AuthUser) {
    return this.prisma.agencyClient.findMany({
      where: { businessId: tenant.businessId, customer: { userId: user.id } },
      select: {
        id: true, code: true, customerId: true, status: true,
        customer: { select: { name: true } },
        accountManager: { select: { name: true, email: true, phone: true } },
      },
    });
  }

  async view(tenant: TenantContext, user: AuthUser) {
    const clients = await this.myClients(tenant, user);
    const clientIds = clients.map((c) => c.id);
    const customerIds = clients.map((c) => c.customerId);
    const businessId = tenant.businessId;
    const now = new Date();
    const [business, campaigns, assets, posts, upcoming, published, brand, invoices, payments] = await Promise.all([
      this.prisma.business.findUnique({ where: { id: businessId }, select: { name: true, currency: true, settings: true } }),
      this.prisma.adCampaign.findMany({
        where: { businessId, clientId: { in: clientIds }, status: { not: 'CANCELLED' } },
        orderBy: [{ status: 'asc' }, { startDate: 'desc' }],
        select: { id: true, code: true, name: true, status: true, objective: true, channels: true, startDate: true, endDate: true, budget: true, progress: true, targets: true, manager: { select: { name: true } } },
      }),
      this.prisma.creativeAsset.findMany({
        where: { businessId, clientId: { in: clientIds }, status: 'IN_REVIEW', needsClientOk: true, approvedAt: { not: null } },
        orderBy: { updatedAt: 'asc' },
        select: { id: true, code: true, title: true, kind: true, category: true, version: true, description: true, dueDate: true, currentFileId: true, campaign: { select: { name: true } }, files: { orderBy: { version: 'desc' }, take: 1, select: { id: true, name: true, mimeType: true } } },
      }),
      this.prisma.socialPost.findMany({
        where: { businessId, account: { clientId: { in: clientIds } }, status: 'IN_REVIEW', needsClientOk: true, approvedByUserId: { not: null } },
        orderBy: { scheduledAt: { sort: 'asc', nulls: 'last' } },
        select: { id: true, title: true, caption: true, hashtags: true, postType: true, scheduledAt: true, account: { select: { platform: true, handle: true } }, asset: { select: { currentFileId: true, kind: true } } },
      }),
      this.prisma.socialPost.findMany({
        where: { businessId, account: { clientId: { in: clientIds } }, status: { in: ['SCHEDULED', 'APPROVED'] }, scheduledAt: { gte: now } },
        orderBy: { scheduledAt: 'asc' },
        take: 30,
        select: { id: true, title: true, caption: true, postType: true, scheduledAt: true, status: true, account: { select: { platform: true, handle: true } } },
      }),
      this.prisma.socialPost.findMany({
        where: { businessId, account: { clientId: { in: clientIds } }, status: 'PUBLISHED' },
        orderBy: { publishedAt: 'desc' },
        take: 12,
        select: { id: true, title: true, caption: true, postType: true, publishedAt: true, postUrl: true, reach: true, likes: true, comments: true, shares: true, saves: true, account: { select: { platform: true, handle: true } } },
      }),
      this.prisma.creativeAsset.findMany({
        where: { businessId, clientId: { in: clientIds }, isBrandAsset: true, currentFileId: { not: null } },
        orderBy: { title: 'asc' },
        select: { id: true, title: true, category: true, currentFileId: true, files: { orderBy: { version: 'desc' }, take: 1, select: { id: true, name: true, mimeType: true, size: true } } },
      }),
      this.prisma.invoice.findMany({
        where: { businessId, customerId: { in: customerIds }, status: { in: ['SENT', 'PARTIAL', 'PAID'] } },
        orderBy: { issueDate: 'desc' },
        take: 24,
        select: { id: true, number: true, issueDate: true, dueDate: true, status: true, total: true, amountPaid: true, notes: true },
      }),
      this.prisma.payment.findMany({
        where: { businessId, customerId: { in: customerIds } },
        orderBy: { date: 'desc' },
        take: 24,
        select: { id: true, amount: true, date: true, method: true, reference: true, invoice: { select: { number: true } } },
      }),
    ]);
    const { metrics, spent } = await this.campaigns.totals(businessId, campaigns.map((c) => c.id));
    const preview = (fileId: string | null | undefined) => (fileId ? signedCreativePath(fileId) : null);
    const settings = readSettings(business?.settings);
    return {
      business: { name: business?.name, currency: business?.currency, paymentInstructions: settings.paymentInstructions },
      clients: clients.map((c) => ({ id: c.id, code: c.code, name: c.customer.name, accountManager: c.accountManager })),
      campaigns: campaigns.map((c) => {
        const t = metrics.get(c.id) ?? ZERO;
        const s = spent.get(c.id) ?? 0;
        return { ...c, channels: (c.channels as string[] | null) ?? [], targets: (c.targets as Partial<MetricTotals> | null) ?? {}, spent: s, totals: t, kpis: kpis(t, s) };
      }),
      approvals: {
        creatives: assets.map(({ files, currentFileId, ...a }) => ({
          ...a,
          previewUrl: preview(currentFileId),
          file: files[0] ? { ...files[0], downloadUrl: signedCreativePath(files[0].id, true) } : null,
        })),
        posts: posts.map(({ asset, ...p }) => ({ ...p, media: asset ? { kind: asset.kind, url: preview(asset.currentFileId) } : null })),
      },
      upcoming,
      published: published.map((p) => ({ ...p, engagement: engagement(p) })),
      brand: brand.map(({ files, currentFileId: _c, ...b }) => ({ ...b, file: files[0] ? { ...files[0], url: signedCreativePath(files[0].id), downloadUrl: signedCreativePath(files[0].id, true) } : null })),
      invoices,
      payments,
      summary: {
        billed: invoices.reduce((n, i) => n + i.total, 0),
        paid: invoices.reduce((n, i) => n + i.amountPaid, 0),
        outstanding: invoices.reduce((n, i) => n + Math.max(0, i.total - i.amountPaid), 0),
      },
    };
  }

  async decideCreative(tenant: TenantContext, user: AuthUser, id: string, dto: PortalDecisionDto, meta: RequestMeta) {
    const clients = await this.myClients(tenant, user);
    const a = await this.prisma.creativeAsset.findFirst({
      where: { id, businessId: tenant.businessId, clientId: { in: clients.map((c) => c.id) } },
      select: { id: true, title: true, status: true, needsClientOk: true, approvedAt: true, version: true, ownerId: true, owner: { select: { userId: true } }, client: { select: { accountManager: { select: { userId: true } }, customer: { select: { name: true } } } } },
    });
    if (!a) throw new NotFoundException('Not found');
    if (a.status !== 'IN_REVIEW' || !a.needsClientOk || !a.approvedAt) throw new ConflictException('This item is not waiting for your approval');
    if (dto.decision === 'CHANGES_REQUESTED' && !dto.comment?.trim()) throw new ConflictException('Tell the team what to change');
    const name = await this.name(user);
    await this.prisma.$transaction([
      this.prisma.creativeAsset.update({
        where: { id },
        data: dto.decision === 'APPROVED' ? { status: 'APPROVED', approvedAt: new Date() } : { status: 'CHANGES_REQUESTED', approvedAt: null },
      }),
      this.prisma.creativeReview.create({
        data: { businessId: tenant.businessId, assetId: id, decision: dto.decision, comment: dto.comment?.trim() || null, version: a.version, byUserId: user.id, byName: name, byClient: true },
      }),
    ]);
    await this.audit.log(tenant, user, 'CreativeAsset', `agency.client_${dto.decision.toLowerCase()}`, id, meta);
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [a.owner?.userId, a.client?.accountManager?.userId],
      type: dto.decision === 'APPROVED' ? 'approval.approved' : 'approval.changes',
      title: `${a.client?.customer.name ?? 'Client'} ${dto.decision === 'APPROVED' ? 'approved' : 'asked for changes on'}: ${a.title}`,
      body: dto.comment ?? undefined,
      link: `/agency/creative?asset=${a.id}`,
      dedupeKey: `client-asset:${a.id}:${Date.now()}`,
    });
    return { ok: true };
  }

  async decidePost(tenant: TenantContext, user: AuthUser, id: string, dto: PortalDecisionDto, meta: RequestMeta) {
    const clients = await this.myClients(tenant, user);
    const p = await this.prisma.socialPost.findFirst({
      where: { id, businessId: tenant.businessId, account: { clientId: { in: clients.map((c) => c.id) } } },
      select: {
        id: true, title: true, caption: true, status: true, needsClientOk: true, approvedByUserId: true, createdByUserId: true,
        owner: { select: { userId: true } },
        account: { select: { platform: true, client: { select: { accountManager: { select: { userId: true } }, customer: { select: { name: true } } } } } },
      },
    });
    if (!p) throw new NotFoundException('Not found');
    if (p.status !== 'IN_REVIEW' || !p.needsClientOk || !p.approvedByUserId) throw new ConflictException('This post is not waiting for your approval');
    if (dto.decision === 'CHANGES_REQUESTED' && !dto.comment?.trim()) throw new ConflictException('Tell the team what to change');
    const name = await this.name(user);
    await this.prisma.$transaction([
      this.prisma.socialPost.update({
        where: { id },
        data: dto.decision === 'APPROVED' ? { status: 'APPROVED', approvedAt: new Date() } : { status: 'CHANGES_REQUESTED', approvedAt: null, approvedByUserId: null },
      }),
      this.prisma.creativeReview.create({
        data: { businessId: tenant.businessId, postId: id, decision: dto.decision, comment: dto.comment?.trim() || null, byUserId: user.id, byName: name, byClient: true },
      }),
    ]);
    await this.audit.log(tenant, user, 'SocialPost', `agency.client_${dto.decision.toLowerCase()}`, id, meta);
    await this.notifications.notify({
      businessId: tenant.businessId,
      userIds: [p.owner?.userId, p.createdByUserId, p.account.client.accountManager?.userId],
      type: dto.decision === 'APPROVED' ? 'approval.approved' : 'approval.changes',
      title: `${p.account.client.customer.name} ${dto.decision === 'APPROVED' ? 'approved' : 'asked for changes on'} a ${p.account.platform} post`,
      body: dto.comment ?? (p.title || p.caption).slice(0, 100),
      link: `/agency/social?post=${p.id}`,
      dedupeKey: `client-post:${p.id}:${Date.now()}`,
    });
    return { ok: true };
  }

  private async name(user: AuthUser) {
    const u = await this.prisma.user.findUnique({ where: { id: user.id }, select: { firstName: true, lastName: true } });
    return u ? `${u.firstName} ${u.lastName}`.trim() : user.email;
  }
}

@ApiTags('portal')
@ApiBearerAuth()
@Controller('portal/agency')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyPortalController {
  constructor(private readonly portal: AgencyPortalService) {}

  @Get()
  @RequirePermissions('portal.view')
  view(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.portal.view(t, u);
  }

  @Post('creatives/:id/decision')
  @RequirePermissions('portal.view')
  creative(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalDecisionDto, @Req() req: RequestWithUser) {
    return this.portal.decideCreative(t, u, id, dto, requestMeta(req));
  }

  @Post('posts/:id/decision')
  @RequirePermissions('portal.view')
  post(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PortalDecisionDto, @Req() req: RequestWithUser) {
    return this.portal.decidePost(t, u, id, dto, requestMeta(req));
  }
}
