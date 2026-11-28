import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TransportDocument } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedTransportPath, validateUpload, verifySignature } from '../real-estate/storage';
import { ListDocumentsQuery, UpdateDocumentDto, UploadDocumentDto } from './transport.dto';
import { DAY_MS, Db, TransportAudit, day, driverScope, loadSettings, optDay, shipmentScope, todayUtc, userNames } from './tsp-common';

export const signedDocPath = (id: string, download = false) => signedTransportPath(id, download);

const DOC_LABEL: Record<string, string> = {
  RC: 'Registration certificate', INSURANCE: 'Insurance', PERMIT: 'Permit', FITNESS: 'Fitness certificate', PUC: 'Pollution certificate',
  LICENCE: 'Driving licence', ID_PROOF: 'ID proof', POD_PHOTO: 'Delivery photo', BL: 'Bill of lading', AWB: 'Air waybill',
  COMMERCIAL_INVOICE: 'Commercial invoice', PACKING_LIST: 'Packing list', COO: 'Certificate of origin', EWAY_BILL: 'E-way bill',
  CUSTOMS: 'Customs document', LR: 'Lorry receipt', OTHER: 'Document',
};

/** Vehicle expiry field kept in step with an uploaded paper. */
const VEHICLE_FIELD: Record<string, 'registrationExpiry' | 'insuranceExpiry' | 'permitExpiry' | 'fitnessExpiry' | 'pollutionExpiry'> = {
  RC: 'registrationExpiry', INSURANCE: 'insuranceExpiry', PERMIT: 'permitExpiry', FITNESS: 'fitnessExpiry', PUC: 'pollutionExpiry',
};

export function withUrls(d: TransportDocument) {
  const { storageKey, ...rest } = d;
  return { ...rest, hasFile: !!storageKey, url: storageKey ? signedDocPath(d.id) : null, downloadUrl: storageKey ? signedDocPath(d.id, true) : null };
}

async function entityExists(db: Db, businessId: string, type: string, id: string): Promise<string | null> {
  const where = { id, businessId };
  switch (type) {
    case 'VEHICLE': return (await db.vehicle.findFirst({ where, select: { registrationNo: true } }))?.registrationNo ?? null;
    case 'DRIVER': return (await db.driver.findFirst({ where, select: { name: true } }))?.name ?? null;
    case 'SHIPMENT': return (await db.shipment.findFirst({ where, select: { number: true } }))?.number ?? null;
    case 'FREIGHT': return (await db.freightBooking.findFirst({ where, select: { number: true } }))?.number ?? null;
    case 'TRIP': return (await db.trip.findFirst({ where, select: { number: true } }))?.number ?? null;
    default: return null;
  }
}

/**
 * Transport documents: vehicle papers, driver licences, shipping documents and
 * proof-of-delivery photos. Bytes live in file storage (never a public
 * folder); downloads are tenant-checked or signed, short-lived URLs.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TransportAudit,
  ) {}

  async list(tenant: TenantContext, q: ListDocumentsQuery) {
    const settings = await loadSettings(this.prisma, tenant.businessId);
    const today = todayUtc();
    const soon = new Date(today.getTime() + settings.expiryReminderDays * DAY_MS);
    const rows = await this.prisma.transportDocument.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q.entityType ? { entityType: q.entityType } : {}),
        ...(q.entityId ? { entityId: q.entityId } : {}),
        ...(q.view === 'expiring' ? { expiresOn: { gte: today, lte: soon } } : q.view === 'expired' ? { expiresOn: { lt: today } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const names = await userNames(this.prisma, rows.map((r) => r.uploadedByUserId));
    const labels = await this.entityLabels(tenant.businessId, rows);
    return rows.map((d) => ({
      ...withUrls(d),
      label: DOC_LABEL[d.docType] ?? d.docType,
      entityLabel: labels.get(`${d.entityType}:${d.entityId}`) ?? null,
      uploadedBy: d.uploadedByUserId ? names.get(d.uploadedByUserId) ?? null : null,
      daysLeft: d.expiresOn ? Math.round((d.expiresOn.getTime() - today.getTime()) / DAY_MS) : null,
    }));
  }

  private async entityLabels(businessId: string, rows: Pick<TransportDocument, 'entityType' | 'entityId'>[]) {
    const ids = (t: string) => [...new Set(rows.filter((r) => r.entityType === t).map((r) => r.entityId))];
    const [v, d, s, f, t] = await Promise.all([
      this.prisma.vehicle.findMany({ where: { businessId, id: { in: ids('VEHICLE') } }, select: { id: true, registrationNo: true } }),
      this.prisma.driver.findMany({ where: { businessId, id: { in: ids('DRIVER') } }, select: { id: true, name: true } }),
      this.prisma.shipment.findMany({ where: { businessId, id: { in: ids('SHIPMENT') } }, select: { id: true, number: true } }),
      this.prisma.freightBooking.findMany({ where: { businessId, id: { in: ids('FREIGHT') } }, select: { id: true, number: true } }),
      this.prisma.trip.findMany({ where: { businessId, id: { in: ids('TRIP') } }, select: { id: true, number: true } }),
    ]);
    return new Map<string, string>([
      ...v.map((x) => [`VEHICLE:${x.id}`, x.registrationNo] as [string, string]),
      ...d.map((x) => [`DRIVER:${x.id}`, x.name] as [string, string]),
      ...s.map((x) => [`SHIPMENT:${x.id}`, x.number] as [string, string]),
      ...f.map((x) => [`FREIGHT:${x.id}`, x.number] as [string, string]),
      ...t.map((x) => [`TRIP:${x.id}`, x.number] as [string, string]),
    ]);
  }

  /** Upload a file, or record a paper's details (number, expiry) without one. */
  async upload(tenant: TenantContext, user: AuthUser, file: UploadedFile | undefined, dto: UploadDocumentDto, meta: RequestMeta) {
    const label = await entityExists(this.prisma, tenant.businessId, dto.entityType, dto.entityId);
    if (!label) throw new BadRequestException(`${dto.entityType.toLowerCase()} not found in this business`);
    const hasFile = !!file?.buffer?.length;
    if (!hasFile && !dto.number && !dto.expiresOn) throw new BadRequestException('Choose a file, or enter the document number / expiry date');
    const rule = hasFile ? validateUpload(file, dto.docType === 'POD_PHOTO') : null;
    const key = rule ? newStorageKey(tenant.businessId, rule.ext) : null;
    if (key) await fileStorage().put(key, file!.buffer);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const doc = await tx.transportDocument.create({
          data: {
            businessId: tenant.businessId,
            entityType: dto.entityType,
            entityId: dto.entityId,
            docType: dto.docType,
            name: safeName(dto.name || (hasFile ? file!.originalname : `${DOC_LABEL[dto.docType] ?? 'Document'}, ${label}`)),
            number: dto.number ?? null,
            expiresOn: dto.expiresOn ? day(dto.expiresOn) : null,
            mimeType: hasFile ? file!.mimetype : null,
            size: hasFile ? file!.size : 0,
            storageKey: key,
            sharedWithClient: dto.sharedWithClient ?? false,
            uploadedByUserId: user.id,
          },
        });
        await this.syncExpiry(tx, tenant.businessId, doc);
        return doc;
      });
      await this.audit.log(tenant, user, 'TransportDocument', 'transport.document.uploaded', row.id, meta, { docType: row.docType, entityType: row.entityType, entityId: row.entityId });
      return withUrls(row);
    } catch (e) {
      if (key) await fileStorage().remove(key).catch(() => undefined);
      throw e;
    }
  }

  /** Driver app: delivery photo for a shipment assigned to the driver. */
  async uploadPodPhoto(tenant: TenantContext, user: AuthUser, shipmentId: string, file: UploadedFile | undefined, meta: RequestMeta) {
    const scope = await driverScope(this.prisma, tenant, user);
    const s = await this.prisma.shipment.findFirst({ where: { id: shipmentId, businessId: tenant.businessId, ...shipmentScope(scope) }, select: { id: true, number: true } });
    if (!s) throw new NotFoundException('Shipment not found');
    if (!file?.buffer?.length) throw new BadRequestException('Take or choose a photo');
    return this.upload(tenant, user, file, { entityType: 'SHIPMENT', entityId: s.id, docType: 'POD_PHOTO', name: `POD ${s.number}.jpg`, sharedWithClient: true }, meta);
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateDocumentDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    const row = await this.prisma.$transaction(async (tx) => {
      const doc = await tx.transportDocument.update({
        where: { id },
        data: {
          ...(dto.name ? { name: safeName(dto.name) } : {}),
          ...(dto.number !== undefined ? { number: dto.number } : {}),
          ...(dto.expiresOn !== undefined ? { expiresOn: optDay(dto.expiresOn) } : {}),
          ...(dto.sharedWithClient !== undefined ? { sharedWithClient: dto.sharedWithClient } : {}),
        },
      });
      await this.syncExpiry(tx, tenant.businessId, doc);
      return doc;
    });
    await this.audit.log(tenant, user, 'TransportDocument', 'transport.document.updated', id, meta, { fields: Object.keys(dto) });
    return withUrls(row);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const d = await this.ensure(tenant, id);
    await this.prisma.$transaction(async (tx) => {
      await tx.shipment.updateMany({ where: { podPhotoId: id, businessId: tenant.businessId }, data: { podPhotoId: null } });
      await tx.transportDocument.delete({ where: { id } });
    });
    if (d.storageKey) await fileStorage().remove(d.storageKey).catch(() => undefined);
    await this.audit.log(tenant, user, 'TransportDocument', 'transport.document.deleted', id, meta, { name: d.name });
    return { ok: true };
  }

  async download(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const d = await this.ensure(tenant, id);
    if (!d.storageKey) throw new NotFoundException('No file uploaded for this document');
    await this.audit.log(tenant, user, 'TransportDocument', 'transport.document.downloaded', id, meta);
    return { file: d, data: await fileStorage().get(d.storageKey) };
  }

  /** Signed-URL access (no session): the HMAC is the authorization. */
  async signed(id: string, exp: number, sig: string) {
    if (!verifySignature(id, exp, sig, 'transport-doc')) throw new NotFoundException('Link expired');
    const d = await this.prisma.transportDocument.findUnique({ where: { id } });
    if (!d?.storageKey) throw new NotFoundException('File not found');
    return { file: d, data: await fileStorage().get(d.storageKey) };
  }

  /** Uploaded papers update the expiry dates the reminders watch. */
  private async syncExpiry(tx: Prisma.TransactionClient, businessId: string, d: TransportDocument) {
    if (!d.expiresOn) return;
    if (d.entityType === 'VEHICLE' && VEHICLE_FIELD[d.docType]) {
      await tx.vehicle.updateMany({
        where: { id: d.entityId, businessId },
        data: { [VEHICLE_FIELD[d.docType]]: d.expiresOn, ...(d.docType === 'INSURANCE' && d.number ? { insurancePolicy: d.number } : {}) },
      });
    }
    if (d.entityType === 'DRIVER' && d.docType === 'LICENCE') {
      await tx.driver.updateMany({ where: { id: d.entityId, businessId }, data: { licenceExpiry: d.expiresOn, ...(d.number ? { licenceNo: d.number } : {}) } });
    }
  }

  private async ensure(tenant: TenantContext, id: string) {
    const d = await this.prisma.transportDocument.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!d) throw new NotFoundException('Document not found');
    return d;
  }
}
