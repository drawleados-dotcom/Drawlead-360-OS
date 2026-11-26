import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../common/types';
import { slugify } from '../common/slug';
import {
  CreatePageDto,
  CreatePostDto,
  CreateProductDto,
  UpdatePageDto,
  UpdatePostDto,
  UpdateProductDto,
  UpdateSiteDto,
} from './website.dto';

@Injectable()
export class WebsiteService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Site ─────────────────────────────────────────────────────────────────
  async getOrCreateSite(tenant: TenantContext) {
    const existing = await this.prisma.site.findUnique({
      where: { businessId: tenant.businessId },
      include: { _count: { select: { posts: true, products: true } } },
    });
    if (existing) return existing;

    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: tenant.businessId },
      select: { name: true, slug: true },
    });
    const slug = await this.uniqueSiteSlug(slugify(business.slug || business.name));
    return this.prisma.site.create({
      data: {
        businessId: tenant.businessId,
        slug,
        headline: business.name,
        tagline: `Welcome to ${business.name}`,
      },
      include: { _count: { select: { posts: true, products: true } } },
    });
  }

  async updateSite(tenant: TenantContext, dto: UpdateSiteDto) {
    const site = await this.getOrCreateSite(tenant);

    if (dto.slug && dto.slug !== site.slug) {
      const clash = await this.prisma.site.findUnique({
        where: { slug: dto.slug },
        select: { id: true },
      });
      if (clash) throw new BadRequestException('That link is already taken');
    }

    return this.prisma.site.update({
      where: { id: site.id },
      data: {
        slug: dto.slug,
        published: dto.published,
        headline: dto.headline,
        tagline: dto.tagline,
        about: dto.about,
        primaryColor: dto.primaryColor,
        contactEmail: dto.contactEmail,
        contactPhone: dto.contactPhone,
        connectedDomain: dto.connectedDomain,
        shopifyDomain: dto.shopifyDomain,
      },
      include: { _count: { select: { posts: true, products: true } } },
    });
  }

  // ── Blog ─────────────────────────────────────────────────────────────────
  listPosts(tenant: TenantContext) {
    return this.prisma.blogPost.findMany({
      where: { businessId: tenant.businessId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createPost(tenant: TenantContext, dto: CreatePostDto) {
    const site = await this.getOrCreateSite(tenant);
    const slug = await this.uniquePostSlug(site.id, slugify(dto.title));
    return this.prisma.blogPost.create({
      data: {
        siteId: site.id,
        businessId: tenant.businessId,
        title: dto.title,
        slug,
        excerpt: dto.excerpt ?? null,
        content: dto.content ?? null,
        published: dto.published ?? false,
        publishedAt: dto.published ? new Date() : null,
      },
    });
  }

  async updatePost(tenant: TenantContext, id: string, dto: UpdatePostDto) {
    const post = await this.ensurePost(tenant, id);
    const nowPublished =
      dto.published === true && !post.published ? new Date() : undefined;
    return this.prisma.blogPost.update({
      where: { id },
      data: {
        title: dto.title,
        excerpt: dto.excerpt,
        content: dto.content,
        published: dto.published,
        ...(nowPublished ? { publishedAt: nowPublished } : {}),
      },
    });
  }

  async deletePost(tenant: TenantContext, id: string) {
    await this.ensurePost(tenant, id);
    await this.prisma.blogPost.delete({ where: { id } });
    return { id };
  }

  // ── Products ─────────────────────────────────────────────────────────────
  listProducts(tenant: TenantContext) {
    return this.prisma.product.findMany({
      where: { businessId: tenant.businessId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createProduct(tenant: TenantContext, dto: CreateProductDto) {
    const site = await this.getOrCreateSite(tenant);
    return this.prisma.product.create({
      data: {
        siteId: site.id,
        businessId: tenant.businessId,
        name: dto.name,
        description: dto.description ?? null,
        price: dto.price ?? 0,
        imageUrl: dto.imageUrl ?? null,
        active: dto.active ?? true,
      },
    });
  }

  async updateProduct(tenant: TenantContext, id: string, dto: UpdateProductDto) {
    await this.ensureProduct(tenant, id);
    return this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name,
        description: dto.description,
        price: dto.price,
        imageUrl: dto.imageUrl,
        active: dto.active,
      },
    });
  }

  async deleteProduct(tenant: TenantContext, id: string) {
    await this.ensureProduct(tenant, id);
    await this.prisma.product.delete({ where: { id } });
    return { id };
  }

  // ── Pages (custom HTML pages) ──────────────────────────────────────────────
  listPages(tenant: TenantContext) {
    return this.prisma.page.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        slug: true,
        seoTitle: true,
        published: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async getPage(tenant: TenantContext, id: string) {
    const page = await this.prisma.page.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!page) throw new NotFoundException('Page not found');
    return page;
  }

  async createPage(tenant: TenantContext, dto: CreatePageDto) {
    const site = await this.getOrCreateSite(tenant);
    const slug = await this.uniquePageSlug(site.id, slugify(dto.slug ?? dto.name));
    return this.prisma.page.create({
      data: {
        siteId: site.id,
        businessId: tenant.businessId,
        name: dto.name,
        slug,
        seoTitle: dto.seoTitle ?? null,
        seoDescription: dto.seoDescription ?? null,
        html: dto.html ?? null,
        published: dto.published ?? false,
      },
    });
  }

  async updatePage(tenant: TenantContext, id: string, dto: UpdatePageDto) {
    const page = await this.getPage(tenant, id);
    if (dto.slug && dto.slug !== page.slug) {
      const clash = await this.prisma.page.findFirst({
        where: { siteId: page.siteId, slug: dto.slug, NOT: { id } },
        select: { id: true },
      });
      if (clash) throw new BadRequestException('That page link is already taken');
    }
    return this.prisma.page.update({
      where: { id },
      data: {
        name: dto.name,
        slug: dto.slug,
        seoTitle: dto.seoTitle,
        seoDescription: dto.seoDescription,
        html: dto.html,
        published: dto.published,
      },
    });
  }

  async deletePage(tenant: TenantContext, id: string) {
    await this.getPage(tenant, id);
    await this.prisma.page.delete({ where: { id } });
    return { id };
  }

  // ── Public (no auth) ──────────────────────────────────────────────────────
  async getPublicSite(slug: string) {
    const site = await this.prisma.site.findFirst({
      where: { slug, published: true },
      include: {
        business: { select: { name: true } },
        posts: {
          where: { published: true },
          orderBy: { publishedAt: 'desc' },
          select: { id: true, title: true, slug: true, excerpt: true, publishedAt: true },
        },
        products: {
          where: { active: true },
          orderBy: { createdAt: 'desc' },
        },
        pages: {
          where: { published: true },
          orderBy: { sortOrder: 'asc' },
          select: { id: true, name: true, slug: true },
        },
      },
    });
    if (!site) throw new NotFoundException('Site not found');
    return site;
  }

  async getPublicPage(slug: string, pageSlug: string) {
    const site = await this.prisma.site.findFirst({
      where: { slug, published: true },
      select: { id: true, primaryColor: true, business: { select: { name: true } } },
    });
    if (!site) throw new NotFoundException('Site not found');
    const page = await this.prisma.page.findFirst({
      where: { siteId: site.id, slug: pageSlug, published: true },
    });
    if (!page) throw new NotFoundException('Page not found');
    return { site, page };
  }

  async getPublicPost(slug: string, postSlug: string) {
    const site = await this.prisma.site.findFirst({
      where: { slug, published: true },
      select: { id: true, headline: true, primaryColor: true, business: { select: { name: true } } },
    });
    if (!site) throw new NotFoundException('Site not found');
    const post = await this.prisma.blogPost.findFirst({
      where: { siteId: site.id, slug: postSlug, published: true },
    });
    if (!post) throw new NotFoundException('Post not found');
    return { site, post };
  }

  // ── helpers ────────────────────────────────────────────────────────────────
  private async ensurePost(tenant: TenantContext, id: string) {
    const post = await this.prisma.blogPost.findFirst({
      where: { id, businessId: tenant.businessId },
    });
    if (!post) throw new NotFoundException('Post not found');
    return post;
  }

  private async ensureProduct(tenant: TenantContext, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, businessId: tenant.businessId },
      select: { id: true },
    });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  private async uniqueSiteSlug(base: string): Promise<string> {
    let candidate = base || 'site';
    let n = 1;
    while (await this.prisma.site.findUnique({ where: { slug: candidate }, select: { id: true } })) {
      n += 1;
      candidate = `${base}-${n}`;
    }
    return candidate;
  }

  private async uniquePostSlug(siteId: string, base: string): Promise<string> {
    let candidate = base || 'post';
    let n = 1;
    while (
      await this.prisma.blogPost.findFirst({
        where: { siteId, slug: candidate },
        select: { id: true },
      })
    ) {
      n += 1;
      candidate = `${base}-${n}`;
    }
    return candidate;
  }

  private async uniquePageSlug(siteId: string, base: string): Promise<string> {
    let candidate = base || 'page';
    let n = 1;
    while (
      await this.prisma.page.findFirst({
        where: { siteId, slug: candidate },
        select: { id: true },
      })
    ) {
      n += 1;
      candidate = `${base}-${n}`;
    }
    return candidate;
  }
}

// referenced for tooling
export type _Json = Prisma.JsonValue;
