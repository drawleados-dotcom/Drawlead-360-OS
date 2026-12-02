import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestMeta, TenantContext } from '../common/types';
import { UploadedFile, fileStorage, newStorageKey, safeName, signedTechFilePath, validateUpload } from '../real-estate/storage';
import { TECH_MODULES, TECH_PRODUCTS, techProductFor } from './tech-products';
import { TechAudit, TechSettings, readSettings } from './tech-common';
import { TechSettingsDto } from './tech.dto';

const SECTIONS = ['profile', 'tax', 'invoice', 'customer', 'project', 'task', 'lead', 'employee', 'expense', 'subscription', 'notifications', 'workspace'] as const;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function validTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Trim list entries and drop blanks / duplicates. */
function tidyList(list: string[] | undefined): string[] | undefined {
  if (!list) return undefined;
  return [...new Set(list.map((x) => x.trim()).filter(Boolean))];
}

@Injectable()
export class TechService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: TechAudit,
  ) {}

  private business(tenant: TenantContext) {
    return this.prisma.business.findUniqueOrThrow({
      where: { id: tenant.businessId },
      select: { id: true, name: true, legalName: true, currency: true, timezone: true, industryKey: true, status: true, settings: true },
    });
  }

  private async logoUrl(businessId: string): Promise<string | null> {
    const logo = await this.prisma.techFile.findFirst({
      where: { businessId, entityType: 'LOGO', entityId: businessId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return logo ? signedTechFilePath(logo.id) : null;
  }

  // ── Workspace & product identity ────────────────────────────────────────────
  /** Who this organisation is, which of the 12 products it runs, and what this user can open. */
  async workspace(tenant: TenantContext, user: AuthUser) {
    const biz = await this.business(tenant);
    const product = techProductFor(biz.industryKey);
    const can = (perm: string) => user.isSuperAdmin || tenant.permissions.has(perm);
    const roles = await this.prisma.membership.findMany({
      where: { userId: user.id, accountId: tenant.accountId, status: 'ACTIVE', OR: [{ businessId: tenant.businessId }, { businessId: null }] },
      select: { scope: true, branch: { select: { name: true } }, role: { select: { name: true, slug: true } } },
    });
    return {
      organization: {
        id: biz.id,
        name: biz.name,
        legalName: biz.legalName,
        currency: biz.currency,
        timezone: biz.timezone,
        industryKey: biz.industryKey,
        status: biz.status,
        logoUrl: await this.logoUrl(biz.id),
      },
      product,
      category: product.category,
      modules: TECH_MODULES.map((m) => ({ ...m, allowed: can(m.permission) })),
      access: {
        // An owner has both an account-wide and a business membership with the same role: list it once.
        roles: [...new Map(roles.map((r) => [`${r.role.slug}:${r.branch?.name ?? ''}`, { name: r.role.name, slug: r.role.slug, scope: r.scope, branch: r.branch?.name ?? null }])).values()],
        dataScope: can('tech.data.all') ? 'ALL' : can('tech.data.department') ? 'DEPARTMENT' : 'OWN',
        permissionCount: [...tenant.permissions].filter((p) => p.startsWith('tech.')).length,
      },
    };
  }

  /** The central registry: all 12 products, with the one this organisation runs marked. */
  async products(tenant: TenantContext) {
    const biz = await this.business(tenant);
    const product = techProductFor(biz.industryKey);
    const list = product.creative ? [product, ...TECH_PRODUCTS] : TECH_PRODUCTS;
    return list.map((p) => ({ ...p, active: p.id === product.id }));
  }

  // ── Settings ────────────────────────────────────────────────────────────────
  async settings(tenant: TenantContext) {
    const biz = await this.business(tenant);
    return {
      organization: { name: biz.name, legalName: biz.legalName ?? '', currency: biz.currency, timezone: biz.timezone, industryKey: biz.industryKey },
      product: techProductFor(biz.industryKey),
      logoUrl: await this.logoUrl(biz.id),
      ...readSettings(biz.settings, biz.industryKey),
    };
  }

  async updateSettings(tenant: TenantContext, user: AuthUser, dto: TechSettingsDto, meta: RequestMeta) {
    const biz = await this.business(tenant);
    const org = dto.organization;
    if (org?.timezone && !validTimezone(org.timezone)) throw new BadRequestException('Unknown time zone');

    const current = readSettings(biz.settings, biz.industryKey);
    const next = { ...current } as Record<string, unknown>;
    const changed: string[] = [];
    for (const key of SECTIONS) {
      const raw = dto[key] as Record<string, unknown> | undefined;
      if (!raw) continue;
      // Validated DTOs carry every declared field; only the ones sent change anything.
      const patch = Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== undefined));
      const merged = { ...(current[key] as object), ...patch } as Record<string, unknown>;
      // Lists: trim, drop blanks & duplicates.
      for (const listKey of ['categories', 'lostReasons', 'sources'])
        if (Array.isArray(merged[listKey])) merged[listKey] = tidyList(merged[listKey] as string[]);
      next[key] = merged;
      changed.push(key);
    }
    const s = next as unknown as TechSettings;
    if (!s.employee.workDays.length) throw new BadRequestException('Choose at least one working day');
    if (!s.task.categories.length) throw new BadRequestException('Keep at least one task category');
    if (!s.customer.categories.length) throw new BadRequestException('Keep at least one customer category');
    if (!s.expense.categories.length) throw new BadRequestException('Keep at least one expense category');
    s.employee.workDays = [...new Set(s.employee.workDays)].sort();
    const names = s.employee.leaveTypes.map((l) => l.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) throw new BadRequestException('Leave type names must be different');

    const raw = isObj(biz.settings) ? biz.settings : {};
    const data: Prisma.BusinessUpdateInput = {};
    if (changed.length) data.settings = { ...raw, tech: next } as Prisma.InputJsonValue;
    if (org) {
      if (org.name !== undefined) data.name = org.name.trim();
      if (org.legalName !== undefined) data.legalName = org.legalName.trim() || null;
      if (org.currency !== undefined) data.currency = org.currency;
      if (org.timezone !== undefined) data.timezone = org.timezone;
      changed.push('organization');
    }
    if (changed.length) {
      await this.prisma.business.update({ where: { id: tenant.businessId }, data });
      await this.audit.log(tenant, user, 'Business', 'tech.settings.updated', tenant.businessId, meta, { sections: changed });
    }
    return this.settings(tenant);
  }

  // ── Company logo ────────────────────────────────────────────────────────────
  async uploadLogo(tenant: TenantContext, user: AuthUser, file: UploadedFile | undefined, meta: RequestMeta) {
    const rule = validateUpload(file, true);
    if (file!.size > 2 * 1024 * 1024) throw new BadRequestException('Logo must be 2 MB or smaller');
    const key = newStorageKey(tenant.businessId, rule.ext);
    const store = fileStorage();
    await store.put(key, file!.buffer);
    let oldKeys: string[] = [];
    try {
      oldKeys = await this.prisma.$transaction(async (tx) => {
        const old = await tx.techFile.findMany({ where: { businessId: tenant.businessId, entityType: 'LOGO', entityId: tenant.businessId }, select: { id: true, storageKey: true } });
        await tx.techFile.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
        await tx.techFile.create({
          data: {
            businessId: tenant.businessId,
            entityType: 'LOGO',
            entityId: tenant.businessId,
            name: safeName(file!.originalname),
            mimeType: file!.mimetype,
            size: file!.size,
            storageKey: key,
            uploadedByUserId: user.id,
          },
        });
        return old.map((o) => o.storageKey);
      });
    } catch (err) {
      await store.remove(key);
      throw err;
    }
    await Promise.all(oldKeys.map((k) => store.remove(k)));
    await this.audit.log(tenant, user, 'Business', 'tech.logo.updated', tenant.businessId, meta);
    return { logoUrl: await this.logoUrl(tenant.businessId) };
  }

  async removeLogo(tenant: TenantContext, user: AuthUser, meta: RequestMeta) {
    const old = await this.prisma.techFile.findMany({ where: { businessId: tenant.businessId, entityType: 'LOGO', entityId: tenant.businessId } });
    if (!old.length) return { logoUrl: null };
    await this.prisma.techFile.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
    await Promise.all(old.map((o) => fileStorage().remove(o.storageKey)));
    await this.audit.log(tenant, user, 'Business', 'tech.logo.removed', tenant.businessId, meta);
    return { logoUrl: null };
  }

  /** Bytes for a signed link (the signature already proved access to this file id). */
  async fileBytes(id: string) {
    const f = await this.prisma.techFile.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('File not found');
    return { name: f.name, mimeType: f.mimeType, data: await fileStorage().get(f.storageKey) };
  }
}
