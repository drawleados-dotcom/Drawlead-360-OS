import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { AgentScope, EstateAccess, assertEstateRefs, day } from './re-common';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedFilePath, validateUpload, verifySignature } from './storage';
import { ListFilesQuery, UpdateFileDto, UploadFileDto } from './real-estate.dto';

const NO_MATCH = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: EstateAccess,
  ) {}

  /** Agents without "all data" don't see documents of other agents' deals. */
  private visibility(scope: AgentScope): Prisma.EstateFileWhereInput {
    if (scope.all) return {};
    return { OR: [{ dealId: null }, { deal: { agentId: scope.agentId ?? NO_MATCH } }] };
  }

  async list(tenant: TenantContext, user: AuthUser, q: ListFilesQuery) {
    const scope = await this.access.scope(tenant, user);
    const s = q.q?.trim();
    const rows = await this.prisma.estateFile.findMany({
      where: {
        businessId: tenant.businessId,
        AND: [
          this.visibility(scope),
          s ? { name: { contains: s, mode: 'insensitive' } } : {},
        ],
        ...(q.kind ? { kind: q.kind } : {}),
        ...(q.category ? { category: q.category } : {}),
        ...(q.propertyId ? { propertyId: q.propertyId } : {}),
        ...(q.dealId ? { dealId: q.dealId } : {}),
        ...(q.customerId ? { customerId: q.customerId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        property: { select: { id: true, code: true, title: true } },
        deal: { select: { id: true, number: true } },
        customer: { select: { id: true, name: true } },
      },
    });
    const uploaders = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.uploadedByUserId).filter((x): x is string => !!x))] } },
      select: { id: true, firstName: true, lastName: true },
    });
    const who = new Map(uploaders.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim()]));
    return rows.map((f) => ({
      ...f,
      url: signedFilePath(f.id),
      downloadUrl: signedFilePath(f.id, true),
      uploadedBy: f.uploadedByUserId ? (who.get(f.uploadedByUserId) ?? null) : null,
    }));
  }

  async upload(tenant: TenantContext, user: AuthUser, file: UploadedFile | undefined, dto: UploadFileDto, meta: RequestMeta) {
    const rule = validateUpload(file, dto.asPhoto);
    await assertEstateRefs(this.prisma, tenant, { propertyId: dto.propertyId, dealId: dto.dealId, customerId: dto.customerId });
    if (dto.asPhoto && !dto.propertyId) throw new BadRequestException('Photos belong to a property');
    if (dto.dealId) {
      const scope = await this.access.scope(tenant, user);
      const ok = await this.prisma.deal.findFirst({ where: { id: dto.dealId, ...this.access.agentFilter(scope) }, select: { id: true } });
      if (!ok) throw new NotFoundException('Deal not found');
    }
    const key = newStorageKey(tenant.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    try {
      const row = await this.prisma.estateFile.create({
        data: {
          businessId: tenant.businessId,
          kind: dto.asPhoto ? 'IMAGE' : 'DOCUMENT',
          category: dto.category ?? (dto.asPhoto ? 'Photo' : 'Other'),
          name: safeName(dto.name || file!.originalname),
          mimeType: file!.mimetype,
          size: file!.size,
          storageKey: key,
          propertyId: dto.propertyId ?? null,
          dealId: dto.dealId ?? null,
          customerId: dto.customerId ?? null,
          sharedWithClient: dto.sharedWithClient ?? false,
          expiresOn: dto.expiresOn ? day(dto.expiresOn) : null,
          uploadedByUserId: user.id,
        },
      });
      await this.log(tenant, user, 'file.uploaded', row.id, meta, { name: row.name, category: row.category, propertyId: row.propertyId, dealId: row.dealId });
      return { ...row, url: signedFilePath(row.id), downloadUrl: signedFilePath(row.id, true) };
    } catch (e) {
      await fileStorage().remove(key).catch(() => undefined);
      throw e;
    }
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateFileDto, meta: RequestMeta) {
    await this.ensure(tenant, user, id);
    const row = await this.prisma.estateFile.update({
      where: { id },
      data: {
        ...(dto.name ? { name: safeName(dto.name) } : {}),
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.sharedWithClient !== undefined ? { sharedWithClient: dto.sharedWithClient } : {}),
        ...(dto.expiresOn !== undefined ? { expiresOn: dto.expiresOn ? day(dto.expiresOn) : null } : {}),
      },
    });
    await this.log(tenant, user, 'file.updated', id, meta, { fields: Object.keys(dto), shared: row.sharedWithClient });
    return row;
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const f = await this.ensure(tenant, user, id);
    await this.prisma.$transaction([
      this.prisma.property.updateMany({ where: { coverFileId: id }, data: { coverFileId: null } }),
      this.prisma.estateFile.delete({ where: { id } }),
    ]);
    await fileStorage().remove(f.storageKey).catch(() => undefined);
    await this.log(tenant, user, 'file.deleted', id, meta, { name: f.name });
    return { ok: true };
  }

  /** Authenticated download (tenant + visibility checked). */
  async download(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const f = await this.ensure(tenant, user, id);
    await this.log(tenant, user, 'file.downloaded', id, meta, { name: f.name });
    return { file: f, data: await fileStorage().get(f.storageKey) };
  }

  /** Signed-URL download (no session): the HMAC is the authorization. */
  async signed(id: string, exp: number, sig: string) {
    if (!verifySignature(id, exp, sig)) throw new NotFoundException('Link expired');
    const f = await this.prisma.estateFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('File not found');
    return { file: f, data: await fileStorage().get(f.storageKey) };
  }

  private async ensure(tenant: TenantContext, user: AuthUser, id: string) {
    const scope = await this.access.scope(tenant, user);
    const f = await this.prisma.estateFile.findFirst({ where: { id, businessId: tenant.businessId, ...this.visibility(scope) } });
    if (!f) throw new NotFoundException('File not found');
    return f;
  }

  private log(tenant: TenantContext, user: AuthUser, action: string, id: string, meta: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType: 'EstateFile',
      entityId: id,
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      actorUserId: user.id,
      metadata,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }
}
