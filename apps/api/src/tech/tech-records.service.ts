import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedTechFilePath, validateUpload } from '../real-estate/storage';
import { TechAudit } from './tech-common';
import { EntityType, TechAccess } from './tech-access';
import { ActivityQuery, CreateActivityDto, EntityQuery } from './tech-work.dto';

const MODULE: Record<EntityType, string> = { CUSTOMER: 'customer', LEAD: 'lead', PROJECT: 'project', TASK: 'task' };
const MAX_FILES_PER_RECORD = 100;

/**
 * Notes, communication records, history and attachments shared by customers,
 * leads, projects and tasks. Reading needs the module's read permission,
 * writing its update permission, and the record must be visible to the caller.
 */
@Injectable()
export class TechRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
    private readonly audit: TechAudit,
  ) {}

  private async check(tenant: TenantContext, user: AuthUser, type: EntityType, id: string, write: boolean) {
    const perm = `tech.${MODULE[type]}.${write ? 'update' : 'read'}`;
    if (!this.access.can(tenant, user, perm)) throw new ForbiddenException('You do not have permission to do this');
    const scope = await this.access.scope(tenant, user);
    if (!(await this.access.visible(tenant, scope, type, id))) throw new NotFoundException('Record not found');
  }

  /** The customer a record rolls up to (for the customer's activity history). */
  private async customerOf(type: EntityType, id: string): Promise<string | null> {
    if (type === 'CUSTOMER') return id;
    if (type === 'LEAD') return (await this.prisma.lead.findUnique({ where: { id }, select: { customerId: true } }))?.customerId ?? null;
    if (type === 'PROJECT') return (await this.prisma.project.findUnique({ where: { id }, select: { customerId: true } }))?.customerId ?? null;
    return (await this.prisma.task.findUnique({ where: { id }, select: { project: { select: { customerId: true } } } }))?.project?.customerId ?? null;
  }

  // ── Activity ────────────────────────────────────────────────────────────────
  async activities(tenant: TenantContext, user: AuthUser, q: ActivityQuery) {
    await this.check(tenant, user, q.entityType, q.entityId, false);
    // A customer's history also shows what happened on its leads, projects and tasks
    // (only the kinds of record the caller may read).
    const rollup = (['LEAD', 'PROJECT', 'TASK'] as EntityType[]).filter((t) => this.access.can(tenant, user, `tech.${MODULE[t]}.read`));
    const where: Prisma.TechActivityWhereInput = {
      businessId: tenant.businessId,
      ...(q.kind ? { kind: q.kind } : {}),
      OR:
        q.entityType === 'CUSTOMER'
          ? [{ entityType: 'CUSTOMER', entityId: q.entityId }, { customerId: q.entityId, entityType: { in: rollup } }]
          : [{ entityType: q.entityType, entityId: q.entityId }],
    };
    const rows = await this.prisma.techActivity.findMany({ where, orderBy: [{ occurredAt: 'desc' }, { createdAt: 'desc' }], take: q.take ?? 100 });
    const names = await this.access.names(rows.map((r) => r.actorUserId));
    return rows.map((r) => ({
      id: r.id,
      entityType: r.entityType,
      entityId: r.entityId,
      kind: r.kind,
      subject: r.subject,
      content: r.content,
      metadata: r.metadata,
      actor: r.actorUserId ? { id: r.actorUserId, name: names.get(r.actorUserId) ?? '—' } : null,
      mine: r.actorUserId === user.id,
      occurredAt: r.occurredAt,
      createdAt: r.createdAt,
    }));
  }

  async addActivity(tenant: TenantContext, user: AuthUser, dto: CreateActivityDto) {
    await this.check(tenant, user, dto.entityType, dto.entityId, true);
    const occurredAt = dto.occurredAt ? new Date(dto.occurredAt) : new Date();
    if (occurredAt.getTime() > Date.now() + 5 * 60_000) throw new BadRequestException('A logged activity cannot be in the future');
    const a = await this.prisma.techActivity.create({
      data: {
        businessId: tenant.businessId,
        entityType: dto.entityType,
        entityId: dto.entityId,
        customerId: await this.customerOf(dto.entityType, dto.entityId),
        kind: dto.kind,
        subject: dto.subject?.trim() || null,
        content: dto.content.trim(),
        actorUserId: user.id,
        occurredAt,
      },
    });
    return a;
  }

  async removeActivity(tenant: TenantContext, user: AuthUser, id: string) {
    const a = await this.prisma.techActivity.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!a) throw new NotFoundException('Entry not found');
    if (a.kind === 'SYSTEM') throw new ForbiddenException('History entries cannot be deleted');
    await this.check(tenant, user, a.entityType as EntityType, a.entityId, true);
    if (a.actorUserId !== user.id && !this.access.can(tenant, user, 'tech.settings.manage')) throw new ForbiddenException('You can only delete your own notes');
    await this.prisma.techActivity.delete({ where: { id } });
    return { ok: true };
  }

  // ── Files ───────────────────────────────────────────────────────────────────
  async files(tenant: TenantContext, user: AuthUser, q: EntityQuery) {
    await this.check(tenant, user, q.entityType, q.entityId, false);
    const rows = await this.prisma.techFile.findMany({ where: { businessId: tenant.businessId, entityType: q.entityType, entityId: q.entityId }, orderBy: { createdAt: 'desc' } });
    const names = await this.access.names(rows.map((r) => r.uploadedByUserId));
    return rows.map((f) => ({
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      size: f.size,
      uploadedBy: f.uploadedByUserId ? names.get(f.uploadedByUserId) ?? null : null,
      mine: f.uploadedByUserId === user.id,
      createdAt: f.createdAt,
      url: signedTechFilePath(f.id),
      downloadUrl: signedTechFilePath(f.id, true),
    }));
  }

  async upload(tenant: TenantContext, user: AuthUser, q: EntityQuery, file: UploadedFile | undefined, meta: RequestMeta) {
    await this.check(tenant, user, q.entityType, q.entityId, true);
    const rule = validateUpload(file);
    const count = await this.prisma.techFile.count({ where: { businessId: tenant.businessId, entityType: q.entityType, entityId: q.entityId } });
    if (count >= MAX_FILES_PER_RECORD) throw new BadRequestException(`A record can hold up to ${MAX_FILES_PER_RECORD} files`);
    const key = newStorageKey(tenant.businessId, rule.ext);
    const store = fileStorage();
    await store.put(key, file!.buffer);
    try {
      const f = await this.prisma.$transaction(async (tx) => {
        const f = await tx.techFile.create({
          data: {
            businessId: tenant.businessId,
            entityType: q.entityType,
            entityId: q.entityId,
            name: safeName(file!.originalname),
            mimeType: file!.mimetype,
            size: file!.size,
            storageKey: key,
            uploadedByUserId: user.id,
          },
        });
        await this.access.activity(tx, tenant, user, {
          entityType: q.entityType,
          entityId: q.entityId,
          customerId: await this.customerOf(q.entityType, q.entityId),
          content: `File attached: ${f.name}`,
          metadata: { action: 'file.added', fileId: f.id },
        });
        return f;
      });
      await this.audit.log(tenant, user, 'TechFile', 'tech.file.uploaded', f.id, meta, { entityType: q.entityType, entityId: q.entityId });
      return { id: f.id, name: f.name, mimeType: f.mimeType, size: f.size, createdAt: f.createdAt, url: signedTechFilePath(f.id), downloadUrl: signedTechFilePath(f.id, true) };
    } catch (err) {
      await store.remove(key);
      throw err;
    }
  }

  async removeFile(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const f = await this.prisma.techFile.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!f || !MODULE[f.entityType as EntityType]) throw new NotFoundException('File not found');
    await this.check(tenant, user, f.entityType as EntityType, f.entityId, true);
    await this.prisma.techFile.delete({ where: { id } });
    await fileStorage().remove(f.storageKey);
    await this.access.activity(this.prisma, tenant, user, {
      entityType: f.entityType as EntityType,
      entityId: f.entityId,
      customerId: await this.customerOf(f.entityType as EntityType, f.entityId),
      content: `File removed: ${f.name}`,
      metadata: { action: 'file.removed' },
    });
    await this.audit.log(tenant, user, 'TechFile', 'tech.file.deleted', id, meta, { name: f.name });
    return { ok: true };
  }
}
