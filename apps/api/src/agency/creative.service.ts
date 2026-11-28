import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.module';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import {
  UploadedFile,
  fileStorage,
  newStorageKey,
  safeName,
  signedCreativePath,
  validateCreative,
  verifySignature,
} from '../real-estate/storage';
import { AgencyAccess, AgencyAudit, assertAgencyRefs, createWithCode, optDay, uniq } from './agency-common';
import { AssetDto, ListAssetsQuery, ReviewDto } from './agency.dto';

const CARD_INCLUDE = {
  client: { select: { id: true, code: true, customer: { select: { name: true } } } },
  campaign: { select: { id: true, code: true, name: true } },
  owner: { select: { id: true, name: true, color: true } },
  files: { orderBy: { version: 'desc' }, take: 1, select: { id: true, name: true, mimeType: true, size: true, version: true, createdAt: true } },
  _count: { select: { reviews: true, posts: true, files: true } },
} satisfies Prisma.CreativeAssetInclude;

type Card = Prisma.CreativeAssetGetPayload<{ include: typeof CARD_INCLUDE }>;

const withUrls = <T extends { id: string }>(f: T) => ({ ...f, url: signedCreativePath(f.id), downloadUrl: signedCreativePath(f.id, true) });

@Injectable()
export class CreativeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AgencyAccess,
    private readonly audit: AgencyAudit,
    private readonly notifications: NotificationsService,
  ) {}

  private card(a: Card) {
    const { client, files, ...rest } = a;
    return {
      ...rest,
      tags: (a.tags as string[] | null) ?? [],
      client: client ? { id: client.id, code: client.code, name: client.customer.name } : null,
      file: files[0] ? withUrls(files[0]) : null,
      awaitingClient: a.status === 'IN_REVIEW' && a.needsClientOk && !!a.approvedAt,
    };
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListAssetsQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.creativeAsset.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          this.access.assetWhere(scope),
          s ? { OR: [{ title: { contains: s, mode: 'insensitive' } }, { code: { contains: s, mode: 'insensitive' } }, { description: { contains: s, mode: 'insensitive' } }] } : {},
        ],
        ...(q.clientId ? { clientId: q.clientId } : {}),
        ...(q.campaignId ? { campaignId: q.campaignId } : {}),
        ...(q.kind ? { kind: q.kind } : {}),
        ...(q.status ? { status: q.status } : {}),
        ...(q.category ? { category: q.category } : {}),
        ...(q.brand !== undefined ? { isBrandAsset: q.brand } : {}),
      },
      orderBy: { updatedAt: 'desc' },
      take: 300,
      include: CARD_INCLUDE,
    });
    return rows.map((r) => this.card(r));
  }

  async get(tenant: TenantContext, user: AuthUser, id: string) {
    await this.ensure(tenant, user, id);
    const a = await this.prisma.creativeAsset.findUniqueOrThrow({
      where: { id },
      include: {
        ...CARD_INCLUDE,
        files: { orderBy: { version: 'desc' } },
        reviews: { orderBy: { createdAt: 'desc' } },
        posts: { select: { id: true, title: true, caption: true, status: true, scheduledAt: true, account: { select: { platform: true, handle: true } } } },
      },
    });
    const uploaders = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(a.files.map((f) => f.uploadedByUserId).filter((x): x is string => !!x))] } },
      select: { id: true, firstName: true, lastName: true },
    });
    const who = new Map(uploaders.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));
    const { files, reviews, posts } = a;
    return {
      ...this.card({ ...a, files: files.slice(0, 1) }),
      versions: files.map(({ storageKey: _k, ...f }) => ({ ...withUrls(f), uploadedBy: f.uploadedByUserId ? (who.get(f.uploadedByUserId) ?? null) : null })),
      reviews,
      posts,
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: AssetDto, meta: RequestMeta) {
    if (!dto.title?.trim() || !dto.category) throw new BadRequestException('title and category are required');
    await this.checkRefs(tenant, user, dto);
    const businessId = tenant.businessId;
    const mine = (await this.access.scope(tenant, user)).memberId;
    const created = await createWithCode(
      'AST-',
      () => this.prisma.creativeAsset.count({ where: { businessId } }),
      async (code) => !!(await this.prisma.creativeAsset.findFirst({ where: { businessId, code }, select: { id: true } })),
      (code) =>
        this.prisma.creativeAsset.create({
          data: { ...this.data(dto), title: dto.title!.trim(), category: dto.category!, ownerId: dto.ownerId !== undefined ? dto.ownerId : mine, businessId, code },
        }),
    );
    await this.audit.log(tenant, user, 'CreativeAsset', 'agency.creative_created', created.id, meta, { code: created.code, title: created.title });
    return created;
  }

  private data(dto: AssetDto) {
    return {
      ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
      ...(dto.kind !== undefined ? { kind: dto.kind } : {}),
      ...(dto.category !== undefined ? { category: dto.category } : {}),
      ...(dto.clientId !== undefined ? { clientId: dto.clientId } : {}),
      ...(dto.campaignId !== undefined ? { campaignId: dto.campaignId } : {}),
      ...(dto.ownerId !== undefined ? { ownerId: dto.ownerId } : {}),
      ...(dto.needsClientOk !== undefined ? { needsClientOk: dto.needsClientOk } : {}),
      ...(dto.isBrandAsset !== undefined ? { isBrandAsset: dto.isBrandAsset } : {}),
      ...(dto.dueDate !== undefined ? { dueDate: optDay(dto.dueDate) } : {}),
      ...(dto.description !== undefined ? { description: dto.description || null } : {}),
      ...(dto.tags !== undefined ? { tags: uniq(dto.tags) } : {}),
    };
  }

  /** Refs must be in this business, visible to the caller, and consistent (campaign belongs to client). */
  private async checkRefs(tenant: TenantContext, user: AuthUser, dto: AssetDto, current?: { clientId: string | null; campaignId: string | null }) {
    await assertAgencyRefs(this.prisma, tenant, { clientId: dto.clientId, campaignId: dto.campaignId, memberId: dto.ownerId });
    const clientId = dto.clientId !== undefined ? dto.clientId : (current?.clientId ?? null);
    const campaignId = dto.campaignId !== undefined ? dto.campaignId : (current?.campaignId ?? null);
    const scope = await this.access.scope(tenant, user);
    if (campaignId) {
      const c = await this.prisma.adCampaign.findFirst({ where: { id: campaignId, ...this.access.campaignWhere(scope) }, select: { clientId: true } });
      if (!c) throw new NotFoundException('Campaign not found');
      if (clientId && c.clientId !== clientId) throw new BadRequestException('The campaign belongs to another client');
      if (!clientId) dto.clientId = c.clientId;
    } else if (clientId && !scope.all) {
      const ok = await this.prisma.agencyClient.findFirst({ where: { id: clientId, ...this.access.clientWhere(scope) }, select: { id: true } });
      if (!ok) throw new NotFoundException('Client not found');
    }
    if ((dto.isBrandAsset ?? false) && !clientId && !dto.clientId) throw new BadRequestException('Brand assets belong to a client');
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: AssetDto, meta: RequestMeta) {
    const a = await this.ensure(tenant, user, id);
    await this.checkRefs(tenant, user, dto, a);
    const row = await this.prisma.creativeAsset.update({ where: { id }, data: this.data(dto) });
    await this.audit.log(tenant, user, 'CreativeAsset', 'agency.creative_updated', id, meta, { fields: Object.keys(dto) });
    return row;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const a = await this.ensure(tenant, user, id);
    if (await this.prisma.socialPost.count({ where: { assetId: id, status: 'PUBLISHED' } })) {
      throw new ConflictException('This creative was used in published posts and is kept for the record');
    }
    const files = await this.prisma.creativeFile.findMany({ where: { assetId: id }, select: { storageKey: true } });
    await this.prisma.creativeAsset.delete({ where: { id } });
    await Promise.all(files.map((f) => fileStorage().remove(f.storageKey).catch(() => undefined)));
    await this.audit.log(tenant, user, 'CreativeAsset', 'agency.creative_deleted', id, meta, { code: a.code, title: a.title });
    return { ok: true };
  }

  /** New version upload. An approved creative goes back to draft: the new file needs approval. */
  async uploadVersion(tenant: TenantContext, user: AuthUser, id: string, file: UploadedFile | undefined, note: string | undefined, meta: RequestMeta) {
    const a = await this.ensure(tenant, user, id);
    const rule = validateCreative(file);
    const key = newStorageKey(tenant.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    try {
      const version = a.version + 1;
      const row = await this.prisma.$transaction(async (tx) => {
        const f = await tx.creativeFile.create({
          data: {
            businessId: tenant.businessId,
            assetId: id,
            version,
            name: safeName(file!.originalname),
            mimeType: file!.mimetype,
            size: file!.size,
            storageKey: key,
            note: note?.trim() || null,
            uploadedByUserId: user.id,
          },
        });
        await tx.creativeAsset.update({
          where: { id },
          data: {
            version,
            currentFileId: f.id,
            ...(a.version === 0 ? { kind: rule.kind } : {}),
            ...(a.status === 'APPROVED' || a.status === 'IN_REVIEW' ? { status: 'DRAFT', approvedAt: null } : {}),
          },
        });
        return f;
      });
      await this.audit.log(tenant, user, 'CreativeAsset', 'agency.creative_version_uploaded', id, meta, { version, name: row.name });
      const { storageKey: _k, ...out } = row;
      return withUrls(out);
    } catch (e) {
      await fileStorage().remove(key).catch(() => undefined);
      throw e;
    }
  }

  /** submit (SUBMITTED) → APPROVED / CHANGES_REQUESTED; COMMENT anytime. */
  async review(tenant: TenantContext, user: AuthUser, id: string, dto: ReviewDto, meta: RequestMeta) {
    const a = await this.ensure(tenant, user, id);
    const can = (perm: string) => user.isSuperAdmin || tenant.permissions.has(perm);
    let data: Prisma.CreativeAssetUpdateInput = {};
    if (dto.decision === 'SUBMITTED') {
      if (!can('agency.creative.manage')) throw new ForbiddenException('You do not have permission for this step');
      if (!a.currentFileId) throw new BadRequestException('Upload a file before submitting for review');
      if (a.status !== 'DRAFT' && a.status !== 'CHANGES_REQUESTED') throw new ConflictException('Only drafts can be submitted');
      data = { status: 'IN_REVIEW', approvedAt: null };
    } else if (dto.decision === 'APPROVED' || dto.decision === 'CHANGES_REQUESTED') {
      if (!can('agency.creative.approve')) throw new ForbiddenException('You do not have permission to approve');
      if (a.status !== 'IN_REVIEW' && !(dto.decision === 'CHANGES_REQUESTED' && a.status === 'APPROVED')) {
        throw new ConflictException('Submit the creative for review first');
      }
      if (dto.decision === 'CHANGES_REQUESTED') {
        if (!dto.comment?.trim()) throw new BadRequestException('Say what needs to change');
        data = { status: 'CHANGES_REQUESTED', approvedAt: null };
      } else if (a.needsClientOk) {
        if (a.approvedAt) throw new ConflictException('Already approved internally; waiting for the client');
        data = { approvedAt: new Date() }; // internal OK; the client has the final say in the portal
      } else {
        data = { status: 'APPROVED', approvedAt: new Date() };
      }
    } else if (!dto.comment?.trim()) {
      throw new BadRequestException('Write a comment');
    }
    const byName = await this.access.userName(user.id);
    await this.prisma.$transaction([
      this.prisma.creativeAsset.update({ where: { id }, data }),
      this.prisma.creativeReview.create({
        data: { businessId: tenant.businessId, assetId: id, decision: dto.decision, comment: dto.comment?.trim() || null, version: a.version, byUserId: user.id, byName },
      }),
    ]);
    await this.audit.log(tenant, user, 'CreativeAsset', `agency.creative_${dto.decision.toLowerCase()}`, id, meta, { version: a.version });
    await this.notifyReview(tenant, user, a, dto);
    return this.get(tenant, user, id);
  }

  private async notifyReview(tenant: TenantContext, user: AuthUser, a: { id: string; title: string; ownerId: string | null; clientId: string | null; needsClientOk: boolean; approvedAt: Date | null }, dto: ReviewDto) {
    const link = `/agency/creative?asset=${a.id}`;
    const owner = a.ownerId ? (await this.prisma.agencyMember.findUnique({ where: { id: a.ownerId }, select: { userId: true } }))?.userId : null;
    const client = a.clientId
      ? await this.prisma.agencyClient.findUnique({ where: { id: a.clientId }, select: { accountManager: { select: { userId: true } }, customer: { select: { userId: true } } } })
      : null;
    const notMe = (ids: (string | null | undefined)[]) => ids.filter((u) => u && u !== user.id);
    if (dto.decision === 'SUBMITTED') {
      const approvers = await this.notifications.usersWithRole(tenant.businessId, ['agency-manager', 'marketing-manager']);
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: notMe([...approvers, client?.accountManager?.userId]),
        type: 'approval.requested',
        title: `Creative waiting for approval: ${a.title}`,
        link,
        dedupeKey: `asset-submit:${a.id}:${Date.now()}`,
      });
    } else if (dto.decision === 'APPROVED' && a.needsClientOk) {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: [client?.customer.userId],
        type: 'approval.requested',
        title: `Please review: ${a.title}`,
        link: '/portal',
        dedupeKey: `asset-client:${a.id}:${Date.now()}`,
      });
    } else if (dto.decision === 'APPROVED' || dto.decision === 'CHANGES_REQUESTED') {
      await this.notifications.notify({
        businessId: tenant.businessId,
        userIds: notMe([owner]),
        type: dto.decision === 'APPROVED' ? 'approval.approved' : 'approval.changes',
        title: dto.decision === 'APPROVED' ? `Approved: ${a.title}` : `Changes requested: ${a.title}`,
        body: dto.comment ?? undefined,
        link,
        dedupeKey: `asset-${dto.decision}:${a.id}:${Date.now()}`,
      });
    }
  }

  /** Authenticated download (tenant + visibility checked). */
  async download(tenant: TenantContext, user: AuthUser, fileId: string, meta: RequestMeta) {
    const f = await this.prisma.creativeFile.findFirst({ where: { id: fileId, businessId: tenant.businessId } });
    if (!f) throw new NotFoundException('File not found');
    await this.ensure(tenant, user, f.assetId);
    await this.audit.log(tenant, user, 'CreativeAsset', 'agency.creative_downloaded', f.assetId, meta, { version: f.version });
    return { file: f, data: await fileStorage().get(f.storageKey) };
  }

  /** Signed-URL access (no session): the HMAC is the authorization. */
  async signed(fileId: string, exp: number, sig: string) {
    if (!verifySignature(fileId, exp, sig, 'creative-file')) throw new NotFoundException('Link expired');
    const f = await this.prisma.creativeFile.findUnique({ where: { id: fileId } });
    if (!f) throw new NotFoundException('File not found');
    return { file: f, data: await fileStorage().get(f.storageKey) };
  }

  async ensure(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const a = await this.prisma.creativeAsset.findFirst({ where: { id, businessId: tenant.businessId, ...this.access.assetWhere(scope) } });
    if (!a) throw new NotFoundException('Creative not found');
    return a;
  }
}
