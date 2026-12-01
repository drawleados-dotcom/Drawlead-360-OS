import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CsDocument, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, safeName, validateUpload } from '../real-estate/storage';
import { ConsultingAccess } from './consulting-access';
import { DocumentQuery, NewVersionDto, UpdateDocumentDto, UploadDocumentDto } from './consulting.dto';

export const DEFAULT_DOC_CATEGORIES = [
  'Proposal', 'Contract', 'Agreement', 'Report', 'Financials', 'Tax', 'Legal', 'Court filing', 'Identity / KYC', 'Correspondence', 'Deliverable', 'Photo', 'Other',
];

const todayUtc = () => new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
const ROLE_SLUG = /^[a-z0-9][a-z0-9-]{0,59}$/;

/**
 * Documents & files: categorised, versioned, access-controlled. Files are
 * stored outside the database (FILE_STORAGE_DIR) and only ever downloaded
 * through an authenticated, tenant- and access-checked route; every download
 * is written to the audit log.
 */
@Injectable()
export class ConsultingDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ConsultingAccess,
    private readonly audit: AuditService,
  ) {}

  private view(d: CsDocument & { customer?: { id: string; name: string } | null }, names: Map<string, string>, u: AuthUser, canManage: boolean) {
    return {
      id: d.id,
      title: d.title,
      category: d.category,
      description: d.description,
      customer: d.customer ?? null,
      recordId: d.recordId,
      access: d.access,
      accessRoles: d.accessRoles,
      expiresOn: d.expiresOn ? d.expiresOn.toISOString().slice(0, 10) : null,
      expired: !!d.expiresOn && d.expiresOn < todayUtc(),
      version: d.version,
      fileName: d.fileName,
      mimeType: d.mimeType,
      size: d.size,
      uploadedBy: d.uploadedById ? names.get(d.uploadedById) ?? '—' : null,
      updatedBy: d.updatedById ? names.get(d.updatedById) ?? '—' : null,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt,
      canEdit: canManage || d.uploadedById === u.id,
    };
  }

  /** A record the user may attach files to (its operation must be in their workspace). */
  private async attachableRecord(t: TenantContext, u: AuthUser, recordId: string) {
    const rec = await this.prisma.csRecord.findFirst({ where: { AND: [{ id: recordId, businessId: t.businessId }, this.access.recordScope(t, u)] }, select: { id: true, moduleKey: true, customerId: true } });
    if (!rec) throw new BadRequestException('Record not found');
    await this.access.recordsOp(t, u, rec.moduleKey);
    return rec;
  }

  async list(t: TenantContext, u: AuthUser, q: DocumentQuery) {
    this.access.need(t, u, 'consult.document.read');
    if (q.recordId) await this.attachableRecord(t, u, q.recordId);
    else await this.access.op(t, u, 'DOCUMENTS');
    const term = q.q?.trim();
    const where: Prisma.CsDocumentWhereInput = {
      AND: [
        { businessId: t.businessId },
        await this.access.documentScope(t, u),
        ...(q.category ? [{ category: q.category }] : []),
        ...(q.clientId ? [{ customerId: q.clientId }] : []),
        ...(q.recordId ? [{ recordId: q.recordId }] : []),
        ...(q.expiry === 'expired' ? [{ expiresOn: { lt: todayUtc() } }] : []),
        ...(q.expiry === 'soon' ? [{ expiresOn: { gte: todayUtc(), lt: new Date(todayUtc().getTime() + 30 * 86_400_000) } }] : []),
        ...(term ? [{ OR: [{ title: { contains: term, mode: 'insensitive' as const } }, { fileName: { contains: term, mode: 'insensitive' as const } }, { description: { contains: term, mode: 'insensitive' as const } }] }] : []),
      ],
    };
    const pageSize = q.pageSize ?? 25;
    const page = q.page ?? 1;
    const [rows, total, cats] = await Promise.all([
      this.prisma.csDocument.findMany({ where, orderBy: { updatedAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: { customer: { select: { id: true, name: true } } } }),
      this.prisma.csDocument.count({ where }),
      this.categories(t),
    ]);
    const names = await this.access.names(rows.flatMap((r) => [r.uploadedById, r.updatedById]));
    const canManage = this.access.can(t, u, 'consult.document.manage');
    return {
      rows: rows.map((r) => this.view(r, names, u, canManage)),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      categories: cats,
      canUpload: canManage,
    };
  }

  async categories(t: TenantContext) {
    const used = await this.prisma.csDocument.findMany({ where: { businessId: t.businessId }, distinct: ['category'], select: { category: true } });
    return [...new Set([...DEFAULT_DOC_CATEGORIES, ...used.map((c) => c.category)])].sort();
  }

  private async findVisible(t: TenantContext, u: AuthUser, id: string) {
    this.access.need(t, u, 'consult.document.read');
    const d = await this.prisma.csDocument.findFirst({ where: { AND: [{ id, businessId: t.businessId }, await this.access.documentScope(t, u)] } });
    if (!d) throw new NotFoundException('Document not found');
    // Opened from the Documents page, or as an attachment of a record the user can open.
    if (d.recordId && !(await this.access.hasOp(t, u, 'DOCUMENTS'))) await this.attachableRecord(t, u, d.recordId);
    else if (!d.recordId) await this.access.op(t, u, 'DOCUMENTS');
    return d;
  }

  private canEdit(t: TenantContext, u: AuthUser, d: CsDocument) {
    if (!(this.access.can(t, u, 'consult.document.manage') || d.uploadedById === u.id)) {
      throw new ForbiddenException('Only the uploader or a document manager can change this document');
    }
  }

  private parseRoles(csv?: string): string[] {
    const roles = (csv ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    if (roles.length > 20 || roles.some((r) => !ROLE_SLUG.test(r))) throw new BadRequestException('Invalid role list');
    return [...new Set(roles)];
  }

  async upload(t: TenantContext, u: AuthUser, file: UploadedFile | undefined, dto: UploadDocumentDto, meta: RequestMeta) {
    let customerId = dto.customerId ?? null;
    if (dto.recordId) {
      // Attaching to a record needs the right to edit that record.
      this.access.need(t, u, 'consult.record.update');
      const rec = await this.attachableRecord(t, u, dto.recordId);
      customerId = customerId ?? rec.customerId;
    } else {
      await this.access.op(t, u, 'DOCUMENTS');
      this.access.need(t, u, 'consult.document.manage');
    }
    if (customerId) await this.access.assertClient(t, customerId);
    const rule = validateUpload(file);
    const accessRoles = this.parseRoles(dto.accessRoles);
    const access = dto.access ?? 'ALL_STAFF';
    if (access === 'RESTRICTED' && !accessRoles.length) throw new BadRequestException('Choose which roles may open a restricted document');
    const name = safeName(file!.originalname);
    const key = newStorageKey(t.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    try {
      const doc = await this.prisma.$transaction(async (tx) => {
        const d = await tx.csDocument.create({
          data: {
            businessId: t.businessId,
            title: dto.title?.trim() || name,
            category: dto.category?.trim() || 'Other',
            description: dto.description?.trim() || null,
            customerId,
            recordId: dto.recordId ?? null,
            access,
            accessRoles: access === 'RESTRICTED' ? accessRoles : [],
            expiresOn: dto.expiresOn ? new Date(`${dto.expiresOn}T00:00:00Z`) : null,
            version: 1,
            fileName: name,
            mimeType: file!.mimetype,
            size: file!.size,
            storageKey: key,
            uploadedById: u.id,
            updatedById: u.id,
          },
        });
        await tx.csDocumentVersion.create({
          data: { businessId: t.businessId, documentId: d.id, version: 1, fileName: name, mimeType: file!.mimetype, size: file!.size, storageKey: key, note: 'First upload', uploadedById: u.id },
        });
        if (dto.recordId) {
          await tx.csRecordEvent.create({ data: { businessId: t.businessId, recordId: dto.recordId, kind: 'FILE', content: `File attached: ${name}`, actorUserId: u.id } });
        }
        return d;
      });
      await this.log(t, u, meta, 'consulting.document.uploaded', doc.id, { title: doc.title, fileName: name });
      return this.view(doc, await this.access.names([u.id]), u, this.access.can(t, u, 'consult.document.manage'));
    } catch (err) {
      await fileStorage().remove(key).catch(() => undefined);
      throw err;
    }
  }

  async newVersion(t: TenantContext, u: AuthUser, id: string, file: UploadedFile | undefined, dto: NewVersionDto, meta: RequestMeta) {
    const d = await this.findVisible(t, u, id);
    this.canEdit(t, u, d);
    const rule = validateUpload(file);
    const name = safeName(file!.originalname);
    const key = newStorageKey(t.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        // Bump only from the version we read: two uploads at once cannot both become "v3".
        const bumped = await tx.csDocument.updateMany({
          where: { id, version: d.version },
          data: { version: d.version + 1, fileName: name, mimeType: file!.mimetype, size: file!.size, storageKey: key, updatedById: u.id },
        });
        if (!bumped.count) throw new BadRequestException('Someone uploaded a new version at the same moment. Reload and try again.');
        await tx.csDocumentVersion.create({
          data: { businessId: t.businessId, documentId: id, version: d.version + 1, fileName: name, mimeType: file!.mimetype, size: file!.size, storageKey: key, note: dto.note?.trim() || null, uploadedById: u.id },
        });
        if (d.recordId) {
          await tx.csRecordEvent.create({ data: { businessId: t.businessId, recordId: d.recordId, kind: 'FILE', content: `New version (v${d.version + 1}) of ${d.title}`, actorUserId: u.id } });
        }
        return tx.csDocument.findUniqueOrThrow({ where: { id }, include: { customer: { select: { id: true, name: true } } } });
      });
      await this.log(t, u, meta, 'consulting.document.versioned', id, { title: d.title, version: updated.version });
      return this.view(updated, await this.access.names([updated.uploadedById, updated.updatedById]), u, this.access.can(t, u, 'consult.document.manage'));
    } catch (err) {
      await fileStorage().remove(key).catch(() => undefined);
      throw err;
    }
  }

  async update(t: TenantContext, u: AuthUser, id: string, dto: UpdateDocumentDto, meta: RequestMeta) {
    const d = await this.findVisible(t, u, id);
    this.canEdit(t, u, d);
    if (dto.customerId) await this.access.assertClient(t, dto.customerId);
    const access = dto.access ?? d.access;
    const accessRoles = dto.accessRoles !== undefined ? [...new Set(dto.accessRoles)] : d.accessRoles;
    if (access === 'RESTRICTED' && !accessRoles.length) throw new BadRequestException('Choose which roles may open a restricted document');
    const updated = await this.prisma.csDocument.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
        ...(dto.customerId !== undefined ? { customerId: dto.customerId } : {}),
        ...(dto.expiresOn !== undefined ? { expiresOn: dto.expiresOn ? new Date(`${dto.expiresOn}T00:00:00Z`) : null } : {}),
        access,
        accessRoles: access === 'RESTRICTED' ? accessRoles : [],
        updatedById: u.id,
      },
      include: { customer: { select: { id: true, name: true } } },
    });
    if (access !== d.access || accessRoles.join() !== d.accessRoles.join()) {
      await this.log(t, u, meta, 'consulting.document.access_changed', id, { title: d.title, from: d.access, to: access, roles: accessRoles });
    }
    return this.view(updated, await this.access.names([updated.uploadedById, updated.updatedById]), u, this.access.can(t, u, 'consult.document.manage'));
  }

  async versions(t: TenantContext, u: AuthUser, id: string) {
    await this.findVisible(t, u, id);
    const rows = await this.prisma.csDocumentVersion.findMany({ where: { documentId: id, businessId: t.businessId }, orderBy: { version: 'desc' } });
    const names = await this.access.names(rows.map((r) => r.uploadedById));
    return rows.map((r) => ({
      version: r.version,
      fileName: r.fileName,
      mimeType: r.mimeType,
      size: r.size,
      note: r.note,
      uploadedBy: r.uploadedById ? names.get(r.uploadedById) ?? '—' : null,
      createdAt: r.createdAt,
    }));
  }

  async download(t: TenantContext, u: AuthUser, id: string, version: number | undefined, meta: RequestMeta) {
    const d = await this.findVisible(t, u, id);
    let file = { name: d.fileName, mimeType: d.mimeType, storageKey: d.storageKey, version: d.version };
    if (version && version !== d.version) {
      const v = await this.prisma.csDocumentVersion.findUnique({ where: { documentId_version: { documentId: id, version } } });
      if (!v || v.businessId !== t.businessId) throw new NotFoundException('Version not found');
      file = { name: v.fileName, mimeType: v.mimeType, storageKey: v.storageKey, version: v.version };
    }
    const data = await fileStorage().get(file.storageKey).catch(() => {
      throw new NotFoundException('The file is missing from storage');
    });
    await this.log(t, u, meta, 'consulting.document.downloaded', id, { title: d.title, version: file.version });
    return { name: file.name, mimeType: file.mimeType, data };
  }

  async remove(t: TenantContext, u: AuthUser, id: string, meta: RequestMeta) {
    const d = await this.findVisible(t, u, id);
    this.canEdit(t, u, d);
    const versions = await this.prisma.csDocumentVersion.findMany({ where: { documentId: id }, select: { storageKey: true } });
    await this.prisma.csDocument.delete({ where: { id } });
    for (const key of new Set([d.storageKey, ...versions.map((v) => v.storageKey)])) await fileStorage().remove(key).catch(() => undefined);
    await this.log(t, u, meta, 'consulting.document.deleted', id, { title: d.title, versions: d.version });
    return { ok: true };
  }

  private log(t: TenantContext, u: AuthUser, meta: RequestMeta, action: string, entityId: string, metadata: Prisma.InputJsonValue) {
    return this.audit.log({ action, entityType: 'CsDocument', entityId, accountId: t.accountId, businessId: t.businessId, actorUserId: u.id, metadata, ip: meta.ip, userAgent: meta.userAgent });
  }
}
