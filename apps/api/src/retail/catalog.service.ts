import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RetailProductType } from '@prisma/client';
import { randomInt } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedRetailImagePath, validateUpload } from '../real-estate/storage';
import { NO_MATCH, RetailAudit, TX, assertRefs, day, loadSettings, num, r2, r3 } from './retail-common';
import { add, putBatch, receiveSerials } from './stock';
import { CategoryDto, ImportDto, ListProductsQuery, OpeningStockDto, ProductDto, SearchQuery, UpdateProductDto, VariantInputDto } from './retail.dto';
import { FRACTIONAL_UNITS, defaultLocation } from './sales-core';

type Tx = Prisma.TransactionClient;
const MAX_IMAGES = 12;

export const imageUrl = (id: string) => signedRetailImagePath(id);

/** Upper-case letters/digits from a name, for SKU prefixes. */
const stem = (s: string, n = 3) => (s.normalize('NFKD').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'ITEM').slice(0, n);

/**
 * Product catalogue: categories (one level of subcategories), brands,
 * products with variants (size / colour / weight / material / model), SKUs and
 * barcodes, prices and GST, images, CSV import / export.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: RetailAudit,
  ) {}

  // ── Categories & brands ─────────────────────────────────────────────────────
  async categories(tenant: TenantContext) {
    const rows = await this.prisma.retailCategory.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
    const top = rows.filter((r) => !r.parentId);
    return top.map((t) => ({ ...t, children: rows.filter((r) => r.parentId === t.id) }));
  }

  async saveCategory(tenant: TenantContext, user: AuthUser, id: string | null, dto: CategoryDto, meta: RequestMeta) {
    if (dto.parentId) {
      const parent = await this.prisma.retailCategory.findFirst({ where: { id: dto.parentId, businessId: tenant.businessId } });
      if (!parent) throw new BadRequestException('Parent category not found');
      if (parent.parentId) throw new BadRequestException('Subcategories cannot have their own subcategories');
      if (id && parent.id === id) throw new BadRequestException('A category cannot be its own parent');
    }
    const clash = await this.prisma.retailCategory.findFirst({ where: { businessId: tenant.businessId, parentId: dto.parentId ?? null, name: { equals: dto.name.trim(), mode: 'insensitive' }, id: { not: id ?? NO_MATCH } } });
    if (clash) throw new ConflictException('A category with this name already exists here');
    const data = { name: dto.name.trim(), parentId: dto.parentId ?? null, sortOrder: dto.sortOrder ?? 0 };
    if (id) {
      const c = await this.prisma.retailCategory.findFirst({ where: { id, businessId: tenant.businessId }, include: { _count: { select: { children: true } } } });
      if (!c) throw new NotFoundException('Category not found');
      if (dto.parentId && c._count.children) throw new BadRequestException('This category has subcategories, so it cannot become one');
    }
    const row = id
      ? await this.prisma.retailCategory.update({ where: { id }, data })
      : await this.prisma.retailCategory.create({ data: { businessId: tenant.businessId, ...data } });
    await this.audit.log(tenant, user, 'RetailCategory', id ? 'retail.category.updated' : 'retail.category.created', row.id, meta);
    return row;
  }

  async deleteCategory(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const c = await this.prisma.retailCategory.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!c) throw new NotFoundException('Category not found');
    // Products in it keep existing, uncategorised.
    await this.prisma.retailCategory.delete({ where: { id } });
    await this.audit.log(tenant, user, 'RetailCategory', 'retail.category.deleted', id, meta, { name: c.name });
    return { ok: true };
  }

  brands(tenant: TenantContext) {
    return this.prisma.retailBrand.findMany({ where: { businessId: tenant.businessId }, orderBy: { name: 'asc' }, include: { _count: { select: { products: true } } } });
  }

  async saveBrand(tenant: TenantContext, user: AuthUser, id: string | null, name: string, meta: RequestMeta) {
    const clash = await this.prisma.retailBrand.findFirst({ where: { businessId: tenant.businessId, name: { equals: name.trim(), mode: 'insensitive' }, id: { not: id ?? NO_MATCH } } });
    if (clash) throw new ConflictException('This brand already exists');
    if (id && !(await this.prisma.retailBrand.findFirst({ where: { id, businessId: tenant.businessId } }))) throw new NotFoundException('Brand not found');
    const row = id ? await this.prisma.retailBrand.update({ where: { id }, data: { name: name.trim() } }) : await this.prisma.retailBrand.create({ data: { businessId: tenant.businessId, name: name.trim() } });
    await this.audit.log(tenant, user, 'RetailBrand', id ? 'retail.brand.updated' : 'retail.brand.created', row.id, meta);
    return row;
  }

  async deleteBrand(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    if (!(await this.prisma.retailBrand.findFirst({ where: { id, businessId: tenant.businessId } }))) throw new NotFoundException('Brand not found');
    await this.prisma.retailBrand.delete({ where: { id } });
    await this.audit.log(tenant, user, 'RetailBrand', 'retail.brand.deleted', id, meta);
    return { ok: true };
  }

  // ── Products ────────────────────────────────────────────────────────────────
  async list(tenant: TenantContext, q: ListProductsQuery) {
    const page = q.page ?? 1;
    const size = q.pageSize ?? 25;
    const term = q.q?.trim();
    const where: Prisma.RetailProductWhereInput = {
      businessId: tenant.businessId,
      ...(q.status ? { status: q.status } : { status: { not: 'ARCHIVED' } }),
      ...(q.type ? { productType: q.type } : {}),
      ...(q.brandId ? { brandId: q.brandId } : {}),
      ...(q.categoryId ? { OR: [{ categoryId: q.categoryId }, { category: { parentId: q.categoryId } }] } : {}),
      ...(term
        ? { AND: [{ OR: [{ name: { contains: term, mode: 'insensitive' } }, { variants: { some: { OR: [{ sku: { contains: term, mode: 'insensitive' } }, { barcode: term }] } } }, { brand: { name: { contains: term, mode: 'insensitive' } } }] }] }
        : {}),
    };
    if (q.stock) {
      const ids = await this.stockFilter(tenant.businessId, q.stock, q.locationId);
      where.id = { in: ids.length ? ids : [NO_MATCH] };
    }
    const [rows, total] = await Promise.all([
      this.prisma.retailProduct.findMany({
        where,
        orderBy: [{ name: 'asc' }],
        skip: (page - 1) * size,
        take: size,
        include: {
          category: { select: { id: true, name: true, parent: { select: { name: true } } } },
          brand: { select: { id: true, name: true } },
          images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { id: true } },
          variants: { where: { active: true }, orderBy: { sortOrder: 'asc' }, select: { id: true, name: true, sku: true, barcode: true, sellingPrice: true, mrp: true, purchasePrice: true, reorderLevel: true } },
        },
      }),
      this.prisma.retailProduct.count({ where }),
    ]);
    const stock = await this.prisma.retailStock.groupBy({
      by: ['variantId'],
      where: { variantId: { in: rows.flatMap((r) => r.variants.map((v) => v.id)) }, ...(q.locationId ? { locationId: q.locationId } : {}) },
      _sum: { onHand: true, reserved: true },
    });
    const sm = new Map(stock.map((s) => [s.variantId, { onHand: num(s._sum.onHand), reserved: num(s._sum.reserved) }]));
    return {
      page, pages: Math.max(1, Math.ceil(total / size)), total,
      rows: rows.map((p) => {
        const onHand = r3(p.variants.reduce((a, v) => a + (sm.get(v.id)?.onHand ?? 0), 0));
        const reserved = r3(p.variants.reduce((a, v) => a + (sm.get(v.id)?.reserved ?? 0), 0));
        const prices = p.variants.map((v) => num(v.sellingPrice));
        const low = p.variants.some((v) => (sm.get(v.id)?.onHand ?? 0) - (sm.get(v.id)?.reserved ?? 0) <= num(v.reorderLevel));
        return {
          ...p,
          imageUrl: p.images[0] ? imageUrl(p.images[0].id) : null,
          images: undefined,
          priceMin: prices.length ? Math.min(...prices) : 0,
          priceMax: prices.length ? Math.max(...prices) : 0,
          onHand,
          available: r3(onHand - reserved),
          lowStock: low,
          variants: p.variants.map((v) => ({ ...v, onHand: sm.get(v.id)?.onHand ?? 0, available: r3((sm.get(v.id)?.onHand ?? 0) - (sm.get(v.id)?.reserved ?? 0)) })),
        };
      }),
    };
  }

  /** Product ids with a variant low / out of stock (at a location, or across all). */
  private async stockFilter(businessId: string, kind: string, locationId?: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ productId: string }[]>`
      SELECT DISTINCT v."productId" FROM "retail_variants" v
      LEFT JOIN (
        SELECT "variantId", SUM("onHand" - "reserved") AS avail FROM "retail_stock"
        WHERE "businessId" = ${businessId}::uuid ${locationId ? Prisma.sql`AND "locationId" = ${locationId}::uuid` : Prisma.empty}
        GROUP BY "variantId"
      ) s ON s."variantId" = v."id"
      WHERE v."businessId" = ${businessId}::uuid AND v."active" = true
        AND ${kind === 'out' ? Prisma.sql`COALESCE(s.avail, 0) <= 0` : Prisma.sql`COALESCE(s.avail, 0) <= v."reorderLevel"`}`;
    return rows.map((r) => r.productId);
  }

  async get(tenant: TenantContext, id: string) {
    const p = await this.prisma.retailProduct.findFirst({
      where: { id, businessId: tenant.businessId },
      include: {
        category: { select: { id: true, name: true, parentId: true } },
        brand: { select: { id: true, name: true } },
        images: { orderBy: { sortOrder: 'asc' } },
        variants: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
      },
    });
    if (!p) throw new NotFoundException('Product not found');
    const vids = p.variants.map((v) => v.id);
    const [stock, batches, serials, sold] = await Promise.all([
      this.prisma.retailStock.findMany({ where: { variantId: { in: vids } }, include: { location: { select: { id: true, name: true, type: true } } } }),
      p.trackBatches ? this.prisma.retailBatch.findMany({ where: { variantId: { in: vids }, quantity: { gt: 0 } }, orderBy: { expiryDate: 'asc' }, include: { location: { select: { name: true } } } }) : [],
      p.trackSerials ? this.prisma.retailSerial.groupBy({ by: ['variantId', 'status'], where: { variantId: { in: vids } }, _count: true }) : [],
      this.prisma.retailOrderItem.aggregate({ where: { variantId: { in: vids }, order: { status: { in: ['COMPLETED', 'DELIVERED'] }, completedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } } }, _sum: { quantity: true, lineTotal: true } }),
    ]);
    return {
      ...p,
      images: p.images.map((i) => ({ id: i.id, name: i.name, url: imageUrl(i.id), sortOrder: i.sortOrder })),
      variants: p.variants.map((v) => ({
        ...v,
        stock: stock.filter((s) => s.variantId === v.id).map((s) => ({ locationId: s.locationId, location: s.location.name, type: s.location.type, onHand: num(s.onHand), reserved: num(s.reserved), available: r3(num(s.onHand) - num(s.reserved)) })),
        serials: (serials as { variantId: string; status: string; _count: number }[]).filter((s) => s.variantId === v.id).map((s) => ({ status: s.status, count: s._count })),
      })),
      batches,
      sold30: { quantity: num(sold._sum.quantity), value: num(sold._sum.lineTotal) },
    };
  }

  /** POS / order search by name, SKU or barcode, with stock at a location. */
  async search(tenant: TenantContext, q: SearchQuery) {
    const term = q.q.trim();
    const variants = await this.prisma.retailVariant.findMany({
      where: {
        businessId: tenant.businessId, active: true, product: { status: 'ACTIVE' },
        OR: [{ barcode: term }, { sku: { equals: term, mode: 'insensitive' } }, { sku: { contains: term, mode: 'insensitive' } }, { product: { name: { contains: term, mode: 'insensitive' } } }, { name: { contains: term, mode: 'insensitive' } }, { product: { brand: { name: { contains: term, mode: 'insensitive' } } } }],
      },
      take: 30,
      orderBy: [{ product: { name: 'asc' } }, { sortOrder: 'asc' }],
      include: { product: { select: { id: true, name: true, unit: true, taxRate: true, taxInclusive: true, trackSerials: true, trackBatches: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { id: true } }, brand: { select: { name: true } } } } },
    });
    // Exact barcode / SKU hits first, so a scan lands on the right item.
    variants.sort((a, b) => Number(b.barcode === term || b.sku.toLowerCase() === term.toLowerCase()) - Number(a.barcode === term || a.sku.toLowerCase() === term.toLowerCase()));
    return this.withStock(variants, q.locationId);
  }

  async barcode(tenant: TenantContext, code: string, locationId?: string) {
    const v = await this.prisma.retailVariant.findMany({
      where: { businessId: tenant.businessId, OR: [{ barcode: code.trim() }, { sku: { equals: code.trim(), mode: 'insensitive' } }] },
      include: { product: { select: { id: true, name: true, unit: true, taxRate: true, taxInclusive: true, trackSerials: true, trackBatches: true, status: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { id: true } }, brand: { select: { name: true } } } } },
      take: 1,
    });
    if (!v.length) {
      // A scanned serial number (IMEI) finds its product too.
      const serial = await this.prisma.retailSerial.findFirst({ where: { businessId: tenant.businessId, serialNo: code.trim() }, include: { variant: { include: { product: { select: { id: true, name: true, unit: true, taxRate: true, taxInclusive: true, trackSerials: true, trackBatches: true, status: true, images: { orderBy: { sortOrder: 'asc' }, take: 1, select: { id: true } }, brand: { select: { name: true } } } } } } } });
      if (!serial) throw new NotFoundException(`No product with barcode / SKU ${code}`);
      const [row] = await this.withStock([serial.variant], locationId);
      return { ...row, serialNo: serial.serialNo, serialStatus: serial.status };
    }
    const [row] = await this.withStock(v, locationId);
    return row;
  }

  private async withStock<T extends { id: string; product: { images: { id: string }[] } }>(variants: T[], locationId?: string) {
    const stock = await this.prisma.retailStock.findMany({ where: { variantId: { in: variants.map((v) => v.id) }, ...(locationId ? { locationId } : {}) } });
    return variants.map((v) => {
      const rows = stock.filter((s) => s.variantId === v.id);
      const onHand = rows.reduce((a, s) => a + num(s.onHand), 0);
      const reserved = rows.reduce((a, s) => a + num(s.reserved), 0);
      return { ...v, imageUrl: v.product.images[0] ? imageUrl(v.product.images[0].id) : null, onHand: r3(onHand), available: r3(onHand - reserved) };
    });
  }

  private async uniqueSku(tx: Tx, businessId: string, base: string, taken: Set<string>): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const sku = `${base}-${randomInt(10000, 99999)}`;
      if (taken.has(sku.toUpperCase())) continue;
      if (!(await tx.retailVariant.findFirst({ where: { businessId, sku: { equals: sku, mode: 'insensitive' } }, select: { id: true } }))) return sku;
    }
    throw new ConflictException('Could not generate a SKU, please enter one');
  }

  private variantName(v: VariantInputDto): string {
    if (v.name?.trim()) return v.name.trim();
    const opts = Object.values(v.options ?? {}).filter(Boolean);
    return opts.length ? opts.join(' / ') : 'Default';
  }

  private async checkCodes(tx: Tx, businessId: string, variants: VariantInputDto[]) {
    const skus = variants.map((v) => v.sku?.trim().toUpperCase()).filter((x): x is string => !!x);
    if (new Set(skus).size !== skus.length) throw new BadRequestException('Two variants have the same SKU');
    const codes = variants.map((v) => v.barcode?.trim()).filter((x): x is string => !!x);
    if (new Set(codes).size !== codes.length) throw new BadRequestException('Two variants have the same barcode');
    const ids = variants.map((v) => v.id).filter((x): x is string => !!x);
    const clashes = await tx.retailVariant.findMany({
      where: { businessId, id: { notIn: ids.length ? ids : [NO_MATCH] }, OR: [{ sku: { in: variants.map((v) => v.sku?.trim()).filter((x): x is string => !!x), mode: 'insensitive' } }, ...(codes.length ? [{ barcode: { in: codes } }] : [])] },
      select: { sku: true, barcode: true, product: { select: { name: true } } },
    });
    if (clashes.length) {
      const c = clashes[0];
      throw new ConflictException(`SKU / barcode already used by ${c.product.name} (${c.sku})`);
    }
  }

  private async brandFor(tx: Tx, businessId: string, dto: { brandId?: string | null; brandName?: string }) {
    if (dto.brandId !== undefined || !dto.brandName?.trim()) return dto.brandId;
    const name = dto.brandName.trim();
    const existing = await tx.retailBrand.findFirst({ where: { businessId, name: { equals: name, mode: 'insensitive' } } });
    return (existing ?? (await tx.retailBrand.create({ data: { businessId, name } }))).id;
  }

  private validateUnit(unit: string, units: string[]) {
    if (!units.includes(unit)) throw new BadRequestException(`Unit "${unit}" is not in your units list (Retail Settings → Units)`);
  }

  async create(tenant: TenantContext, user: AuthUser, dto: ProductDto, meta: RequestMeta) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    await assertRefs(this.prisma, tenant, { categoryIds: [dto.categoryId], brandId: dto.brandId, locationIds: (dto.openingStock ?? []).map((o) => o.locationId) });
    const unit = dto.unit ?? 'pcs';
    this.validateUnit(unit, s.units);
    const product = await this.prisma.$transaction(async (tx) => {
      await this.checkCodes(tx, tenant.businessId, dto.variants);
      const brandId = await this.brandFor(tx, tenant.businessId, dto);
      const p = await tx.retailProduct.create({
        data: {
          businessId: tenant.businessId, name: dto.name.trim(), description: dto.description ?? null, productType: dto.productType ?? defaultType(tenant),
          categoryId: dto.categoryId ?? null, brandId: brandId ?? null, unit, hsnCode: dto.hsnCode ?? null, taxRate: dto.taxRate ?? s.defaultTaxRate,
          taxInclusive: dto.taxInclusive ?? s.pricesIncludeTax, trackBatches: dto.trackBatches ?? false, trackSerials: dto.trackSerials ?? false,
          variantOptions: (dto.variantOptions ?? []) as unknown as Prisma.InputJsonValue, attributes: (dto.attributes ?? {}) as Prisma.InputJsonValue, status: dto.status ?? 'ACTIVE',
        },
      });
      const ids = await this.writeVariants(tx, tenant.businessId, p.id, dto.name, dto.variants, []);
      if (dto.openingStock?.length) await this.openingStock(tx, tenant, user, p.id, dto.openingStock, ids, { trackBatches: p.trackBatches, trackSerials: p.trackSerials, unit });
      return p;
    }, TX);
    await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.created', product.id, meta, { name: product.name, variants: dto.variants.length });
    return this.get(tenant, product.id);
  }

  /** Creates / updates variants in order; returns their ids (same order as input). */
  private async writeVariants(tx: Tx, businessId: string, productId: string, productName: string, variants: VariantInputDto[], existingIds: string[]) {
    const taken = new Set(variants.map((v) => v.sku?.trim().toUpperCase()).filter((x): x is string => !!x));
    const ids: string[] = [];
    for (const [i, v] of variants.entries()) {
      const name = this.variantName(v);
      const base = `${stem(productName)}${name !== 'Default' ? `-${stem(name.replace(/\//g, ''), 4)}` : ''}`;
      const sku = v.sku?.trim() || (await this.uniqueSku(tx, businessId, base, taken));
      taken.add(sku.toUpperCase());
      const data = {
        name, options: (v.options ?? {}) as Prisma.InputJsonValue, sku, barcode: v.barcode?.trim() || null,
        purchasePrice: r2(v.purchasePrice), sellingPrice: r2(v.sellingPrice), mrp: v.mrp == null ? null : r2(v.mrp),
        reorderLevel: r3(v.reorderLevel ?? 0), active: v.active ?? true, isDefault: i === 0, sortOrder: i,
      };
      if (v.id) {
        if (!existingIds.includes(v.id)) throw new BadRequestException('Variant does not belong to this product');
        await tx.retailVariant.update({ where: { id: v.id }, data });
        ids.push(v.id);
      } else {
        const row = await tx.retailVariant.create({ data: { businessId, productId, ...data } });
        ids.push(row.id);
      }
    }
    return ids;
  }

  private async openingStock(tx: Tx, tenant: TenantContext, user: AuthUser, productId: string, rows: OpeningStockDto[], variantIds: string[], p: { trackBatches: boolean; trackSerials: boolean; unit: string }) {
    for (const o of rows) {
      const variantId = /^\d+$/.test(o.variant) ? variantIds[Number(o.variant)] : variantIds.find((id) => id === o.variant);
      if (!variantId) throw new BadRequestException('Opening stock refers to an unknown variant');
      if (o.quantity <= 0) continue;
      if (!FRACTIONAL_UNITS.has(p.unit) && Math.round(o.quantity) !== o.quantity) throw new BadRequestException(`Stock in ${p.unit} must be a whole number`);
      const k = { businessId: tenant.businessId, variantId, locationId: o.locationId };
      if (p.trackSerials) {
        const serials = (o.serials ?? []).map((x) => x.trim()).filter(Boolean);
        if (serials.length !== o.quantity) throw new BadRequestException(`Enter ${o.quantity} serial number(s) for the opening stock`);
        await receiveSerials(tx, k, serials);
      }
      const v = await tx.retailVariant.findUniqueOrThrow({ where: { id: variantId }, select: { purchasePrice: true } });
      await add(tx, k, o.quantity, { type: 'OPENING', refType: 'ADJUSTMENT', note: 'Opening stock', userId: user.id, unitCost: num(v.purchasePrice), batchNo: o.batchNo ?? null });
      if (p.trackBatches) await putBatch(tx, k, o.batchNo?.trim() || 'OPENING', o.quantity, { expiryDate: o.expiryDate ? day(o.expiryDate) : null, costPrice: num(v.purchasePrice) });
    }
    void productId;
  }

  async update(tenant: TenantContext, user: AuthUser, id: string, dto: UpdateProductDto, meta: RequestMeta) {
    const p = await this.prisma.retailProduct.findFirst({ where: { id, businessId: tenant.businessId }, include: { variants: { select: { id: true } } } });
    if (!p) throw new NotFoundException('Product not found');
    const s = await loadSettings(this.prisma, tenant.businessId);
    await assertRefs(this.prisma, tenant, { categoryIds: [dto.categoryId], brandId: dto.brandId, locationIds: (dto.openingStock ?? []).map((o) => o.locationId) });
    if (dto.unit) this.validateUnit(dto.unit, s.units);
    if (dto.trackSerials === false && p.trackSerials) {
      const n = await this.prisma.retailSerial.count({ where: { variantId: { in: p.variants.map((v) => v.id) }, status: 'IN_STOCK' } });
      if (n) throw new ConflictException(`${n} serial-numbered unit(s) are in stock; serial tracking cannot be switched off`);
    }
    await this.prisma.$transaction(async (tx) => {
      const brandId = await this.brandFor(tx, tenant.businessId, dto);
      await tx.retailProduct.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.productType ? { productType: dto.productType } : {}),
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(brandId !== undefined ? { brandId } : {}),
          ...(dto.unit ? { unit: dto.unit } : {}),
          ...(dto.hsnCode !== undefined ? { hsnCode: dto.hsnCode } : {}),
          ...(dto.taxRate !== undefined ? { taxRate: dto.taxRate } : {}),
          ...(dto.taxInclusive !== undefined ? { taxInclusive: dto.taxInclusive } : {}),
          ...(dto.trackBatches !== undefined ? { trackBatches: dto.trackBatches } : {}),
          ...(dto.trackSerials !== undefined ? { trackSerials: dto.trackSerials } : {}),
          ...(dto.variantOptions ? { variantOptions: dto.variantOptions as unknown as Prisma.InputJsonValue } : {}),
          ...(dto.attributes ? { attributes: dto.attributes as Prisma.InputJsonValue } : {}),
          ...(dto.status ? { status: dto.status } : {}),
        },
      });
      if (dto.variants) {
        await this.checkCodes(tx, tenant.businessId, dto.variants);
        const existing = p.variants.map((v) => v.id);
        const ids = await this.writeVariants(tx, tenant.businessId, id, dto.name ?? p.name, dto.variants, existing);
        const dropped = existing.filter((v) => !ids.includes(v));
        for (const vid of dropped) {
          const used = (await tx.retailOrderItem.count({ where: { variantId: vid } })) + (await tx.retailStockMovement.count({ where: { variantId: vid } }));
          if (used) await tx.retailVariant.update({ where: { id: vid }, data: { active: false, isDefault: false } });
          else await tx.retailVariant.delete({ where: { id: vid } });
        }
        if (dto.openingStock?.length) {
          const prod = await tx.retailProduct.findUniqueOrThrow({ where: { id } });
          await this.openingStock(tx, tenant, user, id, dto.openingStock, ids, prod);
        }
      }
    }, TX);
    await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.updated', id, meta);
    return this.get(tenant, id);
  }

  async remove(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    const p = await this.prisma.retailProduct.findFirst({ where: { id, businessId: tenant.businessId }, include: { variants: { select: { id: true } }, images: true } });
    if (!p) throw new NotFoundException('Product not found');
    const vids = p.variants.map((v) => v.id);
    const used = (await this.prisma.retailOrderItem.count({ where: { variantId: { in: vids } } })) + (await this.prisma.retailStockMovement.count({ where: { variantId: { in: vids } } })) + (await this.prisma.retailPurchaseOrderItem.count({ where: { variantId: { in: vids } } }));
    if (used) {
      await this.prisma.retailProduct.update({ where: { id }, data: { status: 'ARCHIVED' } });
      await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.archived', id, meta);
      return { archived: true };
    }
    await this.prisma.retailProduct.delete({ where: { id } });
    for (const img of p.images) await fileStorage().remove(img.storageKey).catch(() => undefined);
    await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.deleted', id, meta, { name: p.name });
    return { deleted: true };
  }

  // ── Images ──────────────────────────────────────────────────────────────────
  async addImage(tenant: TenantContext, user: AuthUser, productId: string, file: UploadedFile | undefined, meta: RequestMeta) {
    const p = await this.prisma.retailProduct.findFirst({ where: { id: productId, businessId: tenant.businessId }, include: { _count: { select: { images: true } } } });
    if (!p) throw new NotFoundException('Product not found');
    if (p._count.images >= MAX_IMAGES) throw new BadRequestException(`Up to ${MAX_IMAGES} photos per product`);
    const rule = validateUpload(file, true);
    const key = newStorageKey(tenant.businessId, rule.ext);
    await fileStorage().put(key, file!.buffer);
    try {
      const img = await this.prisma.retailProductImage.create({ data: { businessId: tenant.businessId, productId, name: safeName(file!.originalname), mimeType: file!.mimetype, size: file!.size, storageKey: key, sortOrder: p._count.images } });
      await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.image_added', productId, meta, { imageId: img.id });
      return { id: img.id, name: img.name, url: imageUrl(img.id), sortOrder: img.sortOrder };
    } catch (e) {
      await fileStorage().remove(key).catch(() => undefined);
      throw e;
    }
  }

  async removeImage(tenant: TenantContext, user: AuthUser, productId: string, imageId: string, meta: RequestMeta) {
    const img = await this.prisma.retailProductImage.findFirst({ where: { id: imageId, productId, businessId: tenant.businessId } });
    if (!img) throw new NotFoundException('Photo not found');
    await this.prisma.retailProductImage.delete({ where: { id: imageId } });
    await fileStorage().remove(img.storageKey).catch(() => undefined);
    await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.image_removed', productId, meta);
    return { ok: true };
  }

  async reorderImages(tenant: TenantContext, productId: string, ids: string[]) {
    const imgs = await this.prisma.retailProductImage.findMany({ where: { productId, businessId: tenant.businessId }, select: { id: true } });
    if (imgs.length !== ids.length || !imgs.every((i) => ids.includes(i.id))) throw new BadRequestException('Send every photo id of this product');
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.retailProductImage.update({ where: { id }, data: { sortOrder: i } })));
    return { ok: true };
  }

  async imageFile(id: string) {
    const img = await this.prisma.retailProductImage.findUnique({ where: { id } });
    if (!img) throw new NotFoundException('Photo not found');
    return { name: img.name, mimeType: img.mimeType, data: await fileStorage().get(img.storageKey) };
  }

  // ── Import / export ─────────────────────────────────────────────────────────
  static readonly CSV_COLUMNS = [
    'name', 'variant', 'option1_name', 'option1_value', 'option2_name', 'option2_value', 'sku', 'barcode', 'category', 'subcategory', 'brand', 'type',
    'unit', 'hsn', 'gst_rate', 'price_includes_gst', 'purchase_price', 'selling_price', 'mrp', 'reorder_level', 'opening_stock', 'description', 'status',
  ];

  async exportCsv(tenant: TenantContext) {
    const rows = await this.prisma.retailVariant.findMany({
      where: { businessId: tenant.businessId, product: { status: { not: 'ARCHIVED' } } },
      orderBy: [{ product: { name: 'asc' } }, { sortOrder: 'asc' }],
      include: { product: { include: { category: { include: { parent: true } }, brand: true } } },
      take: 50_000,
    });
    const stock = await this.prisma.retailStock.groupBy({ by: ['variantId'], where: { businessId: tenant.businessId }, _sum: { onHand: true } });
    const sm = new Map(stock.map((s) => [s.variantId, num(s._sum.onHand)]));
    const lines = [CatalogService.CSV_COLUMNS.join(',')];
    for (const v of rows) {
      const p = v.product;
      const opts = Object.entries((v.options as Record<string, string>) ?? {});
      const cat = p.category?.parent ? [p.category.parent.name, p.category.name] : [p.category?.name ?? '', ''];
      lines.push(
        [
          p.name, v.name === 'Default' ? '' : v.name, opts[0]?.[0] ?? '', opts[0]?.[1] ?? '', opts[1]?.[0] ?? '', opts[1]?.[1] ?? '', v.sku, v.barcode ?? '', cat[0], cat[1], p.brand?.name ?? '',
          p.productType, p.unit, p.hsnCode ?? '', num(p.taxRate), p.taxInclusive ? 'yes' : 'no', num(v.purchasePrice), num(v.sellingPrice), v.mrp == null ? '' : num(v.mrp),
          num(v.reorderLevel), sm.get(v.id) ?? 0, p.description ?? '', p.status,
        ].map(csvCell).join(','),
      );
    }
    return lines.join('\r\n');
  }

  /**
   * Bulk import (CSV with the export's columns). Rows with the same product
   * name become its variants. Existing SKUs are updated (prices, barcode,
   * reorder level); new ones are created with optional opening stock.
   */
  async importCsv(tenant: TenantContext, user: AuthUser, dto: ImportDto, meta: RequestMeta) {
    const s = await loadSettings(this.prisma, tenant.businessId);
    const table = parseCsv(dto.csv);
    if (table.length < 2) throw new BadRequestException('The file has no rows');
    const head = table[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
    if (!head.includes('name') || !head.includes('selling_price')) throw new BadRequestException('Columns "name" and "selling_price" are required (download the template)');
    const col = (r: string[], k: string) => (head.indexOf(k) >= 0 ? (r[head.indexOf(k)] ?? '').trim() : '');
    const rows = table.slice(1).filter((r) => r.some((c) => c.trim()));
    if (rows.length > 5000) throw new BadRequestException('Import up to 5,000 rows at a time');
    const locationId = dto.locationId ?? (await defaultLocation(this.prisma, tenant.businessId, null));
    const errors: string[] = [];
    let created = 0;
    let updated = 0;
    const groups = new Map<string, { line: number; r: string[] }[]>();
    rows.forEach((r, i) => {
      const name = col(r, 'name');
      if (!name) return errors.push(`Row ${i + 2}: name is empty`);
      const k = name.toLowerCase();
      groups.set(k, [...(groups.get(k) ?? []), { line: i + 2, r }]);
    });
    const types = new Set(Object.values(RetailProductType));
    for (const items of groups.values()) {
      try {
        await this.prisma.$transaction(async (tx) => {
          const first = items[0].r;
          const name = col(first, 'name');
          const unit = col(first, 'unit').toLowerCase() || 'pcs';
          if (!s.units.includes(unit)) throw new BadRequestException(`unit "${unit}" is not in your units list`);
          const categoryId = await this.categoryByName(tx, tenant.businessId, col(first, 'category'), col(first, 'subcategory'));
          const brandName = col(first, 'brand');
          const brandId = brandName ? (await tx.retailBrand.findFirst({ where: { businessId: tenant.businessId, name: { equals: brandName, mode: 'insensitive' } } }))?.id ?? (await tx.retailBrand.create({ data: { businessId: tenant.businessId, name: brandName } })).id : null;
          const typeRaw = col(first, 'type').toUpperCase();
          const productType = types.has(typeRaw as RetailProductType) ? (typeRaw as RetailProductType) : defaultType(tenant);
          let product = await tx.retailProduct.findFirst({ where: { businessId: tenant.businessId, name: { equals: name, mode: 'insensitive' }, status: { not: 'ARCHIVED' } } });
          const gst = col(first, 'gst_rate');
          const incl = col(first, 'price_includes_gst').toLowerCase();
          const status = col(first, 'status').toUpperCase();
          const pdata = {
            unit, categoryId, brandId, productType, hsnCode: col(first, 'hsn') || null, description: col(first, 'description') || null,
            taxRate: gst ? numOrThrow(gst, 'gst_rate') : s.defaultTaxRate, taxInclusive: incl ? ['yes', 'y', 'true', '1'].includes(incl) : s.pricesIncludeTax,
            status: (['ACTIVE', 'DRAFT', 'ARCHIVED'].includes(status) ? status : 'ACTIVE') as 'ACTIVE' | 'DRAFT' | 'ARCHIVED',
          };
          const optionNames = [col(first, 'option1_name'), col(first, 'option2_name')].filter(Boolean);
          const optionValues = optionNames.map((n, i) => ({ name: n, values: [...new Set(items.map((it) => col(it.r, `option${i + 1}_value`)).filter(Boolean))] }));
          product = product
            ? await tx.retailProduct.update({ where: { id: product.id }, data: { ...pdata, ...(optionNames.length ? { variantOptions: optionValues as unknown as Prisma.InputJsonValue } : {}) } })
            : await tx.retailProduct.create({ data: { businessId: tenant.businessId, name, ...pdata, variantOptions: optionValues as unknown as Prisma.InputJsonValue } });
          for (const [idx, { r }] of items.entries()) {
            const sku = col(r, 'sku');
            const options: Record<string, string> = {};
            optionNames.forEach((n, i) => {
              const v = col(r, `option${i + 1}_value`);
              if (v) options[n] = v;
            });
            const vname = col(r, 'variant') || Object.values(options).join(' / ') || 'Default';
            const vdata = {
              name: vname, options, barcode: col(r, 'barcode') || null,
              purchasePrice: r2(numOrThrow(col(r, 'purchase_price') || '0', 'purchase_price')), sellingPrice: r2(numOrThrow(col(r, 'selling_price'), 'selling_price')),
              mrp: col(r, 'mrp') ? r2(numOrThrow(col(r, 'mrp'), 'mrp')) : null, reorderLevel: r3(numOrThrow(col(r, 'reorder_level') || '0', 'reorder_level')),
            };
            const existing = sku ? await tx.retailVariant.findFirst({ where: { businessId: tenant.businessId, sku: { equals: sku, mode: 'insensitive' } } }) : await tx.retailVariant.findFirst({ where: { productId: product.id, name: vname } });
            if (existing && existing.productId !== product.id) throw new BadRequestException(`SKU ${sku} belongs to another product`);
            if (vdata.barcode) {
              const b = await tx.retailVariant.findFirst({ where: { businessId: tenant.businessId, barcode: vdata.barcode, id: { not: existing?.id ?? NO_MATCH } }, select: { sku: true } });
              if (b) throw new BadRequestException(`barcode ${vdata.barcode} is already used by ${b.sku}`);
            }
            if (existing) {
              await tx.retailVariant.update({ where: { id: existing.id }, data: { ...vdata, active: true } });
              updated++;
            } else {
              const taken = new Set<string>();
              const v = await tx.retailVariant.create({
                data: { businessId: tenant.businessId, productId: product.id, ...vdata, sku: sku || (await this.uniqueSku(tx, tenant.businessId, `${stem(name)}${vname !== 'Default' ? `-${stem(vname, 4)}` : ''}`, taken)), isDefault: idx === 0, sortOrder: idx },
              });
              created++;
              const opening = Number(col(r, 'opening_stock') || 0);
              if (opening > 0 && !product.trackSerials) {
                await add(tx, { businessId: tenant.businessId, variantId: v.id, locationId }, opening, { type: 'OPENING', refType: 'ADJUSTMENT', note: 'Imported opening stock', userId: user.id, unitCost: vdata.purchasePrice });
                if (product.trackBatches) await putBatch(tx, { businessId: tenant.businessId, variantId: v.id, locationId }, 'OPENING', opening, { costPrice: vdata.purchasePrice });
              }
            }
          }
        }, TX);
      } catch (e) {
        errors.push(`Rows ${items.map((i) => i.line).join(', ')} (${col(items[0].r, 'name')}): ${(e as Error).message}`);
      }
    }
    await this.audit.log(tenant, user, 'RetailProduct', 'retail.product.imported', tenant.businessId, meta, { created, updated, errors: errors.length });
    return { created, updated, errors: errors.slice(0, 100), errorCount: errors.length };
  }

  private async categoryByName(tx: Tx, businessId: string, name: string, sub: string) {
    if (!name) return null;
    const top = (await tx.retailCategory.findFirst({ where: { businessId, parentId: null, name: { equals: name, mode: 'insensitive' } } })) ?? (await tx.retailCategory.create({ data: { businessId, name } }));
    if (!sub) return top.id;
    const child = (await tx.retailCategory.findFirst({ where: { businessId, parentId: top.id, name: { equals: sub, mode: 'insensitive' } } })) ?? (await tx.retailCategory.create({ data: { businessId, name: sub, parentId: top.id } }));
    return child.id;
  }
}

function numOrThrow(v: string, field: string): number {
  const n = Number(v.replace(/,/g, ''));
  if (!Number.isFinite(n) || n < 0) throw new BadRequestException(`${field} "${v}" is not a number`);
  return n;
}

/** Product type suggested by the business's industry (e.g. jewellery store → JEWELLERY). */
function defaultType(tenant: TenantContext): RetailProductType {
  void tenant;
  return 'GENERAL';
}

export function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  // Formula injection guard for spreadsheet apps.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
