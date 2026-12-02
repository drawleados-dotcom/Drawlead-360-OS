import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedTechFilePath, validateUpload } from '../real-estate/storage';
import { TechAudit } from './tech-common';
import { TechAccess, createWithCode, day } from './tech-access';
import { TechProjectsService } from './tech-projects.service';
import { creativeKind } from './tech-products';

const MAX_MONEY = 1_000_000_000;
const DAY_MS = 86_400_000;
const required = ValidateIf(() => true);
const nullable = ValidateIf((_, v) => v !== null);

// ── DTOs ──────────────────────────────────────────────────────────────────────
export class PackageDto {
  @IsOptional() @IsString() @Length(1, 120) name?: string;
  @IsOptional() @nullable @IsString() @MaxLength(60) category?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) price?: number;
  @IsOptional() @IsString() @Length(1, 30) unit?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(120, { each: true }) deliverables?: string[];
  @IsOptional() @IsInt() @Min(0) @Max(50) revisions?: number;
  @IsOptional() @IsInt() @Min(0) @Max(365) turnaroundDays?: number;
  @IsOptional() @nullable @IsString() @MaxLength(1000) description?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
export class CreatePackageDto extends PackageDto {
  @required @IsString() @Length(1, 120) declare name: string;
  @required @IsInt() @Min(0) @Max(MAX_MONEY) declare price: number;
}

export class QuoteItemDto {
  @IsOptional() @IsUUID() packageId?: string;
  @IsOptional() @IsString() @Length(1, 200) description?: string;
  @IsInt() @Min(1) @Max(100_000) quantity!: number;
  /** Override the package price (or the price of a custom line). */
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) rate?: number;
}
export class QuoteDto {
  @IsOptional() @IsString() @Length(1, 200) title?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => QuoteItemDto) items?: QuoteItemDto[];
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) discount?: number;
  @IsOptional() @nullable @Matches(/^\d{4}-\d{2}-\d{2}$/) validUntil?: string | null;
  @IsOptional() @nullable @IsString() @MaxLength(4000) notes?: string | null;
}
export class CreateQuoteDto extends QuoteDto {
  @IsUUID() customerId!: string;
  @IsOptional() @IsUUID() leadId?: string;
  @required @IsString() @Length(1, 200) declare title: string;
}
export class QuoteQuery {
  @IsOptional() @IsIn(['DRAFT', 'SENT', 'ACCEPTED', 'DECLINED']) status?: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED';
  @IsOptional() @IsUUID() customerId?: string;
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}
export class AcceptQuoteDto {
  @IsString() @Length(1, 120) acceptedBy!: string;
  /** Start the project now (default true). */
  @IsOptional() @IsBoolean() createProject?: boolean;
  @IsOptional() @IsUUID() managerUserId?: string;
}
export class DeclineQuoteDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
export class ProofQueryDto {
  @IsString() @Length(1, 120) title!: string;
  @IsOptional() @IsString() @MaxLength(500) link?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
export class ProofDecisionDto {
  @IsIn(['APPROVED', 'CHANGES']) decision!: 'APPROVED' | 'CHANGES';
  @IsString() @Length(1, 120) decidedBy!: string;
  @IsOptional() @IsString() @MaxLength(2000) feedback?: string;
}

// ── Starter packages by kind of studio ────────────────────────────────────────
type Pkg = { name: string; category: string; price: number; unit: string; revisions: number; turnaroundDays: number; deliverables: string[] };
const k = (name: string, category: string, price: number, unit: string, revisions: number, turnaroundDays: number, deliverables: string[]): Pkg => ({ name, category, price, unit, revisions, turnaroundDays, deliverables });
const PACKAGES: Record<string, Pkg[]> = {
  design: [
    k('Logo design', 'Branding', 5000, 'package', 3, 7, ['3 initial concepts', 'Final logo in all formats (AI, SVG, PNG)', 'Colour & font sheet']),
    k('Brand identity kit', 'Branding', 25000, 'package', 3, 21, ['Logo suite', 'Brand guidelines (PDF)', 'Business card & letterhead', 'Social media kit']),
    k('Social media creatives (pack of 10)', 'Social media', 8000, 'pack', 2, 5, ['10 post designs', 'Sized for Instagram & Facebook', 'Editable source files']),
    k('Brochure / flyer design', 'Print', 4000, 'design', 2, 4, ['Print-ready PDF', 'Source file']),
    k('Packaging design', 'Packaging', 15000, 'package', 3, 14, ['Dieline layout', '2 concepts', 'Print-ready files']),
    k('Design work (hourly)', 'Other', 800, 'hour', 0, 1, []),
  ],
  photo: [
    k('Wedding photography (full day)', 'Wedding', 75000, 'day', 1, 30, ['2 photographers', '600+ edited photos', 'Online gallery']),
    k('Pre-wedding shoot', 'Wedding', 25000, 'shoot', 1, 14, ['Half-day shoot, 2 locations', '60 edited photos']),
    k('Product photography', 'Commercial', 400, 'photo', 1, 5, ['White background', 'E-commerce sizes']),
    k('Corporate headshots', 'Corporate', 1500, 'person', 1, 5, ['3 retouched photos per person']),
    k('Event coverage (half day)', 'Events', 15000, 'event', 1, 7, ['200+ edited photos', 'Online gallery']),
    k('Photo album (40 pages)', 'Prints', 12000, 'album', 2, 21, ['Layout design', 'Printed hard-cover album']),
  ],
  video: [
    k('Corporate film (2–3 min)', 'Corporate', 60000, 'film', 2, 21, ['Script & storyboard', '1-day shoot', 'Edited film with music', 'Subtitles']),
    k('Wedding film', 'Wedding', 90000, 'film', 2, 45, ['Highlight film (5 min)', 'Full-length film', 'Teaser for social media']),
    k('Ad film (30 sec)', 'Advertising', 80000, 'film', 3, 21, ['Concept & script', 'Shoot', '30 s + 15 s cut']),
    k('Reels pack (5 reels)', 'Social media', 15000, 'pack', 2, 7, ['5 vertical reels', 'Captions & music']),
    k('YouTube video editing', 'Editing', 4000, 'video', 2, 3, ['Edit up to 15 min', 'Thumbnail']),
    k('Drone footage (per day)', 'Shoot', 12000, 'day', 0, 3, ['Licensed pilot', 'Raw 4K footage']),
  ],
  audio: [
    k('Podcast episode editing', 'Editing', 3000, 'episode', 1, 3, ['Noise clean-up', 'Intro / outro', 'Loudness mastered']),
    k('Full episode production', 'Production', 8000, 'episode', 1, 5, ['Studio recording', 'Editing & mixing', 'Publishing to platforms']),
    k('Podcast launch package', 'Launch', 25000, 'package', 2, 21, ['Trailer', '3 episodes', 'Cover art', 'Platform set-up']),
    k('Show notes & transcript', 'Content', 1200, 'episode', 1, 2, ['Show notes', 'Full transcript']),
    k('Studio hire', 'Studio', 1500, 'hour', 0, 1, []),
  ],
  publishing: [
    k('Manuscript editing', 'Editing', 400, '1,000 words', 1, 21, ['Copy-edit', 'Tracked changes']),
    k('Book cover design', 'Design', 8000, 'cover', 3, 10, ['2 concepts', 'Front, spine & back', 'eBook cover']),
    k('Interior layout', 'Design', 60, 'page', 2, 14, ['Typeset pages', 'Print-ready PDF']),
    k('ISBN & publishing support', 'Publishing', 5000, 'title', 0, 14, ['ISBN registration', 'Distribution set-up']),
    k('eBook conversion', 'Digital', 4000, 'title', 1, 7, ['EPUB & Kindle files']),
  ],
  web: [
    k('5-page business website', 'Websites', 35000, 'website', 2, 21, ['Design & build', 'Mobile friendly', 'Contact form', '1 month support']),
    k('E-commerce store', 'E-commerce', 75000, 'store', 3, 35, ['Store set-up', 'Payment gateway', '50 products uploaded', 'Training']),
    k('Landing page', 'Websites', 12000, 'page', 2, 7, ['Design & build', 'Lead form']),
    k('Shopify / WooCommerce set-up', 'E-commerce', 45000, 'store', 2, 21, ['Theme customisation', 'Apps & payments', 'Product import']),
    k('Website maintenance', 'Support', 3000, 'month', 0, 30, ['Updates & backups', 'Small content changes']),
    k('Development work (hourly)', 'Other', 1200, 'hour', 0, 1, []),
  ],
};

const asItems = (v: Prisma.JsonValue) => (Array.isArray(v) ? (v as unknown as { packageId?: string; description: string; quantity: number; rate: number; amount: number; revisions?: number }[]) : []);

@Injectable()
export class TechCreativeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: TechAccess,
    private readonly audit: TechAudit,
    private readonly projects: TechProjectsService,
  ) {}

  private can(t: TenantContext, u: AuthUser, p: string) {
    return this.access.can(t, u, p);
  }
  private need(t: TenantContext, u: AuthUser, ...any: string[]) {
    if (!any.some((p) => this.can(t, u, p))) throw new ForbiddenException(`Missing permission: ${any.join(' or ')}`);
  }

  // ── Packages ────────────────────────────────────────────────────────────────
  async packages(tenant: TenantContext, user: AuthUser, includeInactive = false) {
    this.need(tenant, user, 'tech.lead.read', 'tech.project.read');
    if (!(await this.prisma.techPackage.count({ where: { businessId: tenant.businessId } }))) {
      const b = await this.prisma.business.findUniqueOrThrow({ where: { id: tenant.businessId }, select: { industryKey: true } });
      const list = PACKAGES[creativeKind(b.industryKey) ?? 'design'];
      await this.prisma.techPackage.createMany({ data: list.map((p) => ({ ...p, businessId: tenant.businessId })), skipDuplicates: true });
    }
    const rows = await this.prisma.techPackage.findMany({ where: { businessId: tenant.businessId, ...(includeInactive ? {} : { isActive: true }) }, orderBy: [{ isActive: 'desc' }, { category: 'asc' }, { name: 'asc' }] });
    return rows.map((r) => ({ ...r, deliverables: Array.isArray(r.deliverables) ? (r.deliverables as string[]) : [] }));
  }

  private pkgData(dto: PackageDto) {
    return {
      name: dto.name?.trim(), category: dto.category === undefined ? undefined : dto.category?.trim() || null, price: dto.price, unit: dto.unit?.trim(),
      deliverables: dto.deliverables ? (dto.deliverables.map((d) => d.trim()).filter(Boolean) as unknown as Prisma.InputJsonValue) : undefined,
      revisions: dto.revisions, turnaroundDays: dto.turnaroundDays, description: dto.description === undefined ? undefined : dto.description?.trim() || null, isActive: dto.isActive,
    };
  }

  async createPackage(tenant: TenantContext, user: AuthUser, dto: CreatePackageDto, meta: RequestMeta) {
    try {
      const p = await this.prisma.techPackage.create({ data: { ...this.pkgData(dto), businessId: tenant.businessId, name: dto.name.trim(), price: dto.price } });
      await this.audit.log(tenant, user, 'TechPackage', 'tech.package.created', p.id, meta);
      return p;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('A package with this name already exists');
      throw e;
    }
  }

  async updatePackage(tenant: TenantContext, user: AuthUser, id: string, dto: PackageDto, meta: RequestMeta) {
    if (!(await this.prisma.techPackage.findFirst({ where: { id, businessId: tenant.businessId }, select: { id: true } }))) throw new NotFoundException('Package not found');
    try {
      const p = await this.prisma.techPackage.update({ where: { id }, data: this.pkgData(dto) });
      await this.audit.log(tenant, user, 'TechPackage', 'tech.package.updated', id, meta);
      return p;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('A package with this name already exists');
      throw e;
    }
  }

  // ── Quotes ──────────────────────────────────────────────────────────────────
  private async quoteWhere(tenant: TenantContext, user: AuthUser): Promise<Prisma.TechQuoteWhereInput> {
    const scope = await this.access.scope(tenant, user);
    if (scope.all) return { businessId: tenant.businessId };
    return { businessId: tenant.businessId, OR: [{ createdByUserId: { in: scope.users } }, { customer: this.access.customerWhere(scope) }] };
  }

  private async findQuote(tenant: TenantContext, user: AuthUser, id: string) {
    const q = await this.prisma.techQuote.findFirst({ where: { id, ...(await this.quoteWhere(tenant, user)) } });
    if (!q) throw new NotFoundException('Quote not found');
    return q;
  }

  async quotes(tenant: TenantContext, user: AuthUser, q: QuoteQuery) {
    this.need(tenant, user, 'tech.lead.read');
    const s = q.q?.trim();
    const base = await this.quoteWhere(tenant, user);
    const where: Prisma.TechQuoteWhereInput = {
      AND: [base, q.status ? { status: q.status } : {}, q.customerId ? { customerId: q.customerId } : {}, s ? { OR: [{ number: { contains: s, mode: 'insensitive' } }, { title: { contains: s, mode: 'insensitive' } }, { customer: { name: { contains: s, mode: 'insensitive' } } }] } : {}],
    };
    const [rows, counts] = await Promise.all([
      this.prisma.techQuote.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200, include: { customer: { select: { id: true, name: true } }, project: { select: { id: true, code: true } } } }),
      this.prisma.techQuote.groupBy({ by: ['status'], where: base, _count: { _all: true }, _sum: { total: true } }),
    ]);
    return {
      rows: rows.map(({ items, ...r }) => ({ ...r, lines: asItems(items).length })),
      counts: Object.fromEntries(counts.map((c) => [c.status, { count: c._count._all, value: c._sum.total ?? 0 }])),
    };
  }

  async quote(tenant: TenantContext, user: AuthUser, id: string) {
    this.need(tenant, user, 'tech.lead.read');
    await this.findQuote(tenant, user, id);
    const q = await this.prisma.techQuote.findUniqueOrThrow({
      where: { id },
      include: { customer: { select: { id: true, name: true, company: true, email: true, phone: true } }, project: { select: { id: true, code: true, name: true } } },
    });
    const names = await this.access.names([q.createdByUserId]);
    return { ...q, items: asItems(q.items), createdBy: q.createdByUserId ? names.get(q.createdByUserId) ?? null : null };
  }

  /** Lines priced from packages (or custom), plus totals. */
  private async priceQuote(tenant: TenantContext, items: QuoteItemDto[], discount: number, taxRate: number) {
    const ids = items.map((i) => i.packageId).filter((x): x is string => !!x);
    const pkgs = ids.length ? await this.prisma.techPackage.findMany({ where: { id: { in: ids }, businessId: tenant.businessId } }) : [];
    const lines = items.map((i) => {
      const p = i.packageId ? pkgs.find((x) => x.id === i.packageId) : null;
      if (i.packageId && !p) throw new BadRequestException('Package does not belong to this business');
      if (!p && (!i.description?.trim() || i.rate === undefined)) throw new BadRequestException('A custom line needs a description and a price');
      const rate = i.rate ?? p!.price;
      return {
        ...(p ? { packageId: p.id, revisions: p.revisions } : {}),
        description: i.description?.trim() || `${p!.name}${p!.unit !== 'package' ? ` (per ${p!.unit})` : ''}`,
        quantity: i.quantity,
        rate,
        amount: rate * i.quantity,
      };
    });
    const subtotal = lines.reduce((n, l) => n + l.amount, 0);
    const d = Math.min(discount, subtotal);
    const taxAmount = Math.round(((subtotal - d) * taxRate) / 100);
    return { items: lines as unknown as Prisma.InputJsonValue, subtotal, discount: d, taxAmount, total: subtotal - d + taxAmount };
  }

  async createQuote(tenant: TenantContext, user: AuthUser, dto: CreateQuoteDto, meta: RequestMeta) {
    this.need(tenant, user, 'tech.lead.update');
    await this.access.assertCustomer(this.prisma, tenant, dto.customerId);
    if (dto.leadId && !(await this.prisma.lead.findFirst({ where: { id: dto.leadId, businessId: tenant.businessId }, select: { id: true } }))) throw new BadRequestException('Lead does not belong to this business');
    const s = await this.access.settings(tenant);
    const priced = await this.priceQuote(tenant, dto.items ?? [], dto.discount ?? 0, s.tax.defaultRate);
    const q = await createWithCode(
      'QT-',
      () => this.prisma.techQuote.count({ where: { businessId: tenant.businessId } }),
      async (code) => !!(await this.prisma.techQuote.findFirst({ where: { businessId: tenant.businessId, number: code }, select: { id: true } })),
      (number) =>
        this.prisma.techQuote.create({
          data: {
            businessId: tenant.businessId, number, customerId: dto.customerId, leadId: dto.leadId ?? null, title: dto.title.trim(), ...priced, taxRate: s.tax.defaultRate,
            validUntil: dto.validUntil ? day(dto.validUntil) : new Date(Date.now() + 15 * DAY_MS), notes: dto.notes?.trim() || null, createdByUserId: user.id,
          },
        }),
    );
    await this.access.activity(this.prisma, tenant, user, { entityType: 'CUSTOMER', entityId: dto.customerId, content: `Quote ${q.number} prepared: ${q.title} (${q.total})`, metadata: { action: 'quote.created', quoteId: q.id } });
    await this.audit.log(tenant, user, 'TechQuote', 'tech.quote.created', q.id, meta);
    return this.quote(tenant, user, q.id);
  }

  async updateQuote(tenant: TenantContext, user: AuthUser, id: string, dto: QuoteDto, meta: RequestMeta) {
    this.need(tenant, user, 'tech.lead.update');
    const q = await this.findQuote(tenant, user, id);
    if (q.status === 'ACCEPTED' || q.status === 'DECLINED') throw new ConflictException('This quote is closed');
    const items = dto.items ?? asItems(q.items).map((i) => ({ packageId: i.packageId, description: i.description, quantity: i.quantity, rate: i.rate }));
    const priced = await this.priceQuote(tenant, items, dto.discount ?? q.discount, q.taxRate);
    await this.prisma.techQuote.update({
      where: { id },
      data: {
        title: dto.title?.trim(), ...priced, validUntil: dto.validUntil === undefined ? undefined : dto.validUntil ? day(dto.validUntil) : null,
        notes: dto.notes === undefined ? undefined : dto.notes?.trim() || null,
        // A changed sent quote goes back to draft: it has to be sent again.
        ...(q.status === 'SENT' && (dto.items || dto.discount !== undefined) ? { status: 'DRAFT', sentAt: null } : {}),
      },
    });
    await this.audit.log(tenant, user, 'TechQuote', 'tech.quote.updated', id, meta);
    return this.quote(tenant, user, id);
  }

  async sendQuote(tenant: TenantContext, user: AuthUser, id: string, meta: RequestMeta) {
    this.need(tenant, user, 'tech.lead.update');
    const q = await this.findQuote(tenant, user, id);
    if (q.status !== 'DRAFT') throw new ConflictException('Only a draft quote can be sent');
    if (!asItems(q.items).length) throw new BadRequestException('Add at least one line first');
    await this.prisma.techQuote.update({ where: { id }, data: { status: 'SENT', sentAt: new Date() } });
    await this.access.activity(this.prisma, tenant, user, { entityType: 'CUSTOMER', entityId: q.customerId, kind: 'EMAIL', subject: `Quote ${q.number} sent`, content: `${q.title}: ${q.total}`, metadata: { action: 'quote.sent', quoteId: id } });
    await this.audit.log(tenant, user, 'TechQuote', 'tech.quote.sent', id, meta);
    return this.quote(tenant, user, id);
  }

  async acceptQuote(tenant: TenantContext, user: AuthUser, id: string, dto: AcceptQuoteDto, meta: RequestMeta) {
    this.need(tenant, user, 'tech.lead.update');
    const q = await this.findQuote(tenant, user, id);
    if (q.status === 'ACCEPTED' || q.status === 'DECLINED') throw new ConflictException('This quote is already closed');
    const items = asItems(q.items);
    if (!items.length) throw new BadRequestException('Add at least one line first');
    const startProject = dto.createProject !== false;
    if (startProject && !this.can(tenant, user, 'tech.project.create')) throw new ForbiddenException('You cannot create projects');
    let projectId: string | null = null;
    if (startProject) {
      const p = await this.projects.create(tenant, user, {
        name: q.title, customerId: q.customerId, budget: q.total, status: 'NOT_STARTED', managerUserId: dto.managerUserId,
        description: items.map((i) => `• ${i.quantity} × ${i.description}`).join('\n'),
      }, meta);
      projectId = p.id;
      const revisions = Math.max(0, ...items.map((i) => i.revisions ?? 0));
      await this.prisma.techProjectProfile.update({ where: { projectId: p.id }, data: { revisionsIncluded: revisions || null } });
    }
    await this.prisma.techQuote.update({ where: { id }, data: { status: 'ACCEPTED', acceptedAt: new Date(), acceptedBy: dto.acceptedBy.trim(), projectId } });
    await this.access.activity(this.prisma, tenant, user, { entityType: 'CUSTOMER', entityId: q.customerId, content: `Quote ${q.number} accepted by ${dto.acceptedBy.trim()}${projectId ? '; project started' : ''}`, metadata: { action: 'quote.accepted', quoteId: id, projectId } });
    await this.audit.log(tenant, user, 'TechQuote', 'tech.quote.accepted', id, meta, { projectId });
    return this.quote(tenant, user, id);
  }

  async declineQuote(tenant: TenantContext, user: AuthUser, id: string, dto: DeclineQuoteDto, meta: RequestMeta) {
    this.need(tenant, user, 'tech.lead.update');
    const q = await this.findQuote(tenant, user, id);
    if (q.status === 'ACCEPTED' || q.status === 'DECLINED') throw new ConflictException('This quote is already closed');
    await this.prisma.techQuote.update({ where: { id }, data: { status: 'DECLINED', declineReason: dto.reason?.trim() || null } });
    await this.access.activity(this.prisma, tenant, user, { entityType: 'CUSTOMER', entityId: q.customerId, content: `Quote ${q.number} declined${dto.reason?.trim() ? `: ${dto.reason.trim()}` : ''}`, metadata: { action: 'quote.declined', quoteId: id } });
    await this.audit.log(tenant, user, 'TechQuote', 'tech.quote.declined', id, meta);
    return this.quote(tenant, user, id);
  }

  // ── Proofs on projects ──────────────────────────────────────────────────────
  private async project(tenant: TenantContext, user: AuthUser, projectId: string, write: boolean) {
    this.need(tenant, user, 'tech.project.read');
    if (write) this.need(tenant, user, 'tech.project.update', 'tech.task.update');
    const scope = await this.access.scope(tenant, user);
    if (!(await this.access.visible(tenant, scope, 'PROJECT', projectId))) throw new NotFoundException('Project not found');
    return this.prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { id: true, customerId: true, techProfile: { select: { revisionsIncluded: true } } } });
  }

  async proofs(tenant: TenantContext, user: AuthUser, projectId: string) {
    const p = await this.project(tenant, user, projectId, false);
    const rows = await this.prisma.techProof.findMany({ where: { projectId, businessId: tenant.businessId }, orderBy: { version: 'desc' } });
    const files = await this.prisma.techFile.findMany({ where: { id: { in: rows.map((r) => r.fileId).filter((x): x is string => !!x) } }, select: { id: true, name: true } });
    const names = await this.access.names(rows.map((r) => r.recordedByUserId));
    const changes = rows.filter((r) => r.status === 'CHANGES').length;
    return {
      revisionsIncluded: p.techProfile?.revisionsIncluded ?? null,
      revisionsUsed: changes,
      proofs: rows.map((r) => {
        const f = files.find((x) => x.id === r.fileId);
        return { ...r, recordedBy: r.recordedByUserId ? names.get(r.recordedByUserId) ?? null : null, file: f ? { ...f, url: signedTechFilePath(f.id), downloadUrl: signedTechFilePath(f.id, true) } : null };
      }),
    };
  }

  async addProof(tenant: TenantContext, user: AuthUser, projectId: string, dto: ProofQueryDto, file: UploadedFile | undefined, meta: RequestMeta) {
    const p = await this.project(tenant, user, projectId, true);
    const last = await this.prisma.techProof.findFirst({ where: { projectId }, orderBy: { version: 'desc' } });
    if (last?.status === 'PENDING') throw new ConflictException(`Version ${last.version} is still waiting for the client`);
    const rule = file ? validateUpload(file) : null;
    const key = rule ? newStorageKey(tenant.businessId, rule.ext) : null;
    if (key) await fileStorage().put(key, file!.buffer);
    try {
      await this.prisma.$transaction(async (tx) => {
        const f = key
          ? await tx.techFile.create({ data: { businessId: tenant.businessId, entityType: 'PROJECT', entityId: projectId, name: safeName(file!.originalname), mimeType: file!.mimetype, size: file!.size, storageKey: key, uploadedByUserId: user.id } })
          : null;
        const version = (last?.version ?? 0) + 1;
        await tx.techProof.create({ data: { businessId: tenant.businessId, projectId, version, title: dto.title.trim(), fileId: f?.id ?? null, link: dto.link?.trim() || null, note: dto.note?.trim() || null, recordedByUserId: user.id } });
        await this.access.activity(tx, tenant, user, { entityType: 'PROJECT', entityId: projectId, customerId: p.customerId, content: `Version ${version} sent to the client: ${dto.title.trim()}`, metadata: { action: 'proof.sent', version } });
      });
    } catch (e) {
      if (key) await fileStorage().remove(key);
      throw e;
    }
    await this.audit.log(tenant, user, 'Project', 'tech.proof.sent', projectId, meta);
    return this.proofs(tenant, user, projectId);
  }

  async decideProof(tenant: TenantContext, user: AuthUser, proofId: string, dto: ProofDecisionDto, meta: RequestMeta) {
    const pr = await this.prisma.techProof.findFirst({ where: { id: proofId, businessId: tenant.businessId } });
    if (!pr) throw new NotFoundException('Proof not found');
    const p = await this.project(tenant, user, pr.projectId, true);
    if (pr.status !== 'PENDING') throw new ConflictException('This version already has an answer');
    await this.prisma.$transaction(async (tx) => {
      await tx.techProof.update({ where: { id: proofId }, data: { status: dto.decision, decidedAt: new Date(), decidedBy: dto.decidedBy.trim(), feedback: dto.feedback?.trim() || null } });
      await this.access.activity(tx, tenant, user, {
        entityType: 'PROJECT', entityId: pr.projectId, customerId: p.customerId,
        content: dto.decision === 'APPROVED' ? `Version ${pr.version} approved by ${dto.decidedBy.trim()}` : `Changes asked on version ${pr.version} by ${dto.decidedBy.trim()}${dto.feedback?.trim() ? `: ${dto.feedback.trim()}` : ''}`,
        metadata: { action: dto.decision === 'APPROVED' ? 'proof.approved' : 'proof.changes', version: pr.version },
      });
    });
    await this.audit.log(tenant, user, 'Project', `tech.proof.${dto.decision.toLowerCase()}`, pr.projectId, meta);
    return this.proofs(tenant, user, pr.projectId);
  }
}
