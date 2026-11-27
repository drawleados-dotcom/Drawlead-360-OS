import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, PropertyStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { nextNumber } from '../common/numbering';
import { assertRefs, requireFields } from '../common/refs';
import { assertEstateRefs } from './re-common';
import { fileStorage, signedFilePath } from './storage';
import { CreatePropertyDto, ListPropertiesQuery, PropertyDto } from './real-estate.dto';

const CARD_SELECT = {
  id: true,
  code: true,
  title: true,
  category: true,
  propertyType: true,
  listingType: true,
  status: true,
  price: true,
  rent: true,
  deposit: true,
  area: true,
  areaUnit: true,
  bedrooms: true,
  bathrooms: true,
  furnishing: true,
  locality: true,
  city: true,
  featured: true,
  listedAt: true,
  coverFileId: true,
  agent: { select: { id: true, name: true, color: true } },
  _count: { select: { visits: true, deals: true, files: true } },
} satisfies Prisma.PropertySelect;

type Card = Prisma.PropertyGetPayload<{ select: typeof CARD_SELECT }>;

@Injectable()
export class PropertiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Cover photo: the chosen cover, else the first photo uploaded. */
  private async withCovers<T extends Card>(rows: T[]) {
    const missing = rows.filter((r) => !r.coverFileId).map((r) => r.id);
    const firsts = missing.length
      ? await this.prisma.estateFile.findMany({
          where: { propertyId: { in: missing }, kind: 'IMAGE' },
          orderBy: { createdAt: 'asc' },
          distinct: ['propertyId'],
          select: { id: true, propertyId: true },
        })
      : [];
    const byProperty = new Map(firsts.map((f) => [f.propertyId, f.id]));
    return rows.map((r) => {
      const cover = r.coverFileId ?? byProperty.get(r.id) ?? null;
      return { ...r, coverUrl: cover ? signedFilePath(cover) : null };
    });
  }

  async list(tenant: TenantContext, query: ListPropertiesQuery) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 24;
    const q = query.q?.trim();
    const priceField = query.listingType === 'RENT' ? 'rent' : 'price';
    const where: Prisma.PropertyWhereInput = {
      businessId: tenant.businessId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.listingType ? { listingType: query.listingType } : {}),
      ...(query.propertyType ? { propertyType: query.propertyType } : {}),
      ...(query.city ? { city: { equals: query.city, mode: 'insensitive' } } : {}),
      ...(query.agentId ? { agentId: query.agentId } : {}),
      ...(query.bedrooms != null ? { bedrooms: query.bedrooms >= 4 ? { gte: 4 } : query.bedrooms } : {}),
      ...(query.minPrice != null || query.maxPrice != null
        ? { [priceField]: { ...(query.minPrice != null ? { gte: query.minPrice } : {}), ...(query.maxPrice != null ? { lte: query.maxPrice } : {}) } }
        : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: 'insensitive' } },
              { code: { contains: q, mode: 'insensitive' } },
              { locality: { contains: q, mode: 'insensitive' } },
              { city: { contains: q, mode: 'insensitive' } },
              { address: { contains: q, mode: 'insensitive' } },
              { ownerName: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const orderBy: Prisma.PropertyOrderByWithRelationInput[] =
      query.sort === 'price_asc'
        ? [{ [priceField]: 'asc' }]
        : query.sort === 'price_desc'
          ? [{ [priceField]: 'desc' }]
          : query.sort === 'area_desc'
            ? [{ area: { sort: 'desc', nulls: 'last' } }]
            : [{ featured: 'desc' }, { listedAt: 'desc' }];
    const [total, rows, cities] = await Promise.all([
      this.prisma.property.count({ where }),
      this.prisma.property.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize, select: CARD_SELECT }),
      this.prisma.property.findMany({
        where: { businessId: tenant.businessId, city: { not: null } },
        distinct: ['city'],
        select: { city: true },
        orderBy: { city: 'asc' },
      }),
    ]);
    return {
      items: await this.withCovers(rows),
      total,
      page,
      pageSize,
      pages: Math.max(1, Math.ceil(total / pageSize)),
      cities: cities.map((c) => c.city).filter(Boolean),
    };
  }

  /** Small list for pickers (visit / deal forms). */
  async options(tenant: TenantContext) {
    return this.prisma.property.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ status: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, title: true, status: true, listingType: true, price: true, rent: true, deposit: true, agentId: true, locality: true, city: true },
    });
  }

  async get(tenant: TenantContext, id: string) {
    const p = await this.prisma.property.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        agent: { select: { id: true, name: true, phone: true, email: true, color: true } },
        branch: { select: { id: true, name: true } },
        files: { orderBy: { createdAt: 'asc' } },
        visits: {
          orderBy: { scheduledAt: 'desc' },
          take: 50,
          include: { agent: { select: { id: true, name: true } } },
        },
        deals: {
          orderBy: { createdAt: 'desc' },
          include: { customer: { select: { id: true, name: true } }, agent: { select: { id: true, name: true } } },
        },
      },
    });
    if (!p) throw new NotFoundException('Property not found');
    const files = p.files.map((f) => ({ ...f, url: signedFilePath(f.id), downloadUrl: signedFilePath(f.id, true) }));
    const photos = files.filter((f) => f.kind === 'IMAGE');
    return {
      ...p,
      amenities: (p.amenities as string[] | null) ?? [],
      photos,
      documents: files.filter((f) => f.kind === 'DOCUMENT'),
      files: undefined,
      coverUrl: (photos.find((f) => f.id === p.coverFileId) ?? photos[0])?.url ?? null,
      daysOnMarket: Math.round(((p.closedAt ?? new Date()).getTime() - p.listedAt.getTime()) / 86_400_000),
    };
  }

  private async nextCode(businessId: string) {
    return nextNumber(
      'PROP-',
      4,
      () => this.prisma.property.count({ where: { businessId } }),
      async (c) => !!(await this.prisma.property.findFirst({ where: { businessId, code: c }, select: { id: true } })),
    );
  }

  private data(dto: PropertyDto) {
    const { amenities, ...rest } = dto;
    return {
      ...rest,
      ...(amenities ? { amenities: [...new Set(amenities.map((a) => a.trim()).filter(Boolean))] } : {}),
    };
  }

  async create(tenant: TenantContext, user: AuthUser, dto: CreatePropertyDto, meta: RequestMeta) {
    requireFields(dto, ['title', 'propertyType']);
    await assertEstateRefs(this.prisma, tenant, { agentId: dto.agentId });
    await assertRefs(this.prisma, tenant, { branchId: dto.branchId });
    if ((dto.listingType ?? 'SALE') === 'SALE' && !dto.price) throw new BadRequestException('Set an asking price');
    if (dto.listingType === 'RENT' && !dto.rent) throw new BadRequestException('Set the monthly rent');
    let created;
    for (let attempt = 0; ; attempt++) {
      try {
        created = await this.prisma.property.create({
          data: {
            ...this.data(dto),
            title: dto.title!,
            propertyType: dto.propertyType!,
            businessId: tenant.businessId,
            code: await this.nextCode(tenant.businessId),
          },
        });
        break;
      } catch (e) {
        // Two simultaneous creates can pick the same code — retry once.
        if (attempt < 2 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
    await this.log(tenant, user, 'property.created', created.id, meta, { code: created.code, title: created.title });
    return created;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: PropertyDto, meta: RequestMeta) {
    await this.ensure(tenant, id);
    await assertEstateRefs(this.prisma, tenant, { agentId: dto.agentId });
    await assertRefs(this.prisma, tenant, { branchId: dto.branchId });
    const updated = await this.prisma.property.update({ where: { id }, data: this.data(dto) });
    await this.log(tenant, user, 'property.updated', id, meta, { fields: Object.keys(dto) });
    return updated;
  }

  async setStatus(tenant: TenantContext, user: AuthUser, id: string, status: PropertyStatus, meta: RequestMeta) {
    const p = await this.ensure(tenant, id);
    if (status === 'AVAILABLE') {
      const open = await this.prisma.deal.count({ where: { propertyId: id, status: { in: ['BOOKED', 'AGREEMENT', 'ACTIVE'] } } });
      if (open) throw new ConflictException('This property has an open booking — cancel or complete the deal first');
    }
    const closed = status === 'SOLD' || status === 'RENTED';
    const updated = await this.prisma.property.update({
      where: { id },
      data: { status, closedAt: closed ? (p.closedAt ?? new Date()) : null, ...(status === 'AVAILABLE' && p.status !== 'AVAILABLE' ? { listedAt: new Date() } : {}) },
    });
    await this.log(tenant, user, 'property.status_changed', id, meta, { from: p.status, to: status });
    return updated;
  }

  async setCover(tenant: TenantContext, user: AuthUser, id: string, fileId: string, meta: RequestMeta) {
    await this.ensure(tenant, id);
    const file = await this.prisma.estateFile.findFirst({ where: { id: fileId, businessId: tenant.businessId, propertyId: id, kind: 'IMAGE' } });
    if (!file) throw new BadRequestException('Photo not found on this property');
    await this.prisma.property.update({ where: { id }, data: { coverFileId: fileId } });
    await this.log(tenant, user, 'property.cover_changed', id, meta);
    return { ok: true };
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.ensure(tenant, id);
    if (await this.prisma.deal.count({ where: { propertyId: id } })) {
      throw new ConflictException('This property has deals on record — mark it Off market instead of deleting');
    }
    const files = await this.prisma.estateFile.findMany({ where: { propertyId: id }, select: { storageKey: true } });
    await this.prisma.property.delete({ where: { id } });
    await Promise.all(files.map((f) => fileStorage().remove(f.storageKey).catch(() => undefined)));
    await this.log(tenant, user, 'property.deleted', id, meta, { code: p.code, title: p.title });
    return { ok: true };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const p = await this.prisma.property.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!p) throw new NotFoundException('Property not found');
    return p;
  }

  private log(tenant: TenantContext, user: AuthUser, action: string, id: string, meta: RequestMeta, metadata?: Prisma.InputJsonValue) {
    return this.audit.log({
      action,
      entityType: 'Property',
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
