import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { OsOperationModule, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta } from '../common/types';
import { productsForIndustry, roleAppliesToIndustry } from '../common/products';
import { ICON_CHOICES, LINK_TARGETS } from './os-catalog';
import { suggestedFor } from './os-categories';
import { FIELD_TYPES, STATUS_TONES, validateSchema } from './os-schema';
import { bootstrapOsConfig, CONFIGURABLE_CATEGORIES } from './os-bootstrap';
import {
  ConfigChanges,
  canSee,
  diffSnapshots,
  fingerprint,
  hasChanges,
  parseSnapshot,
  snapshotItems,
  SnapshotItem,
  toWorkspaceOp,
} from './os-runtime';
import { CreateModuleDto, DraftItemDto, PublishDto, RevisionDto, SaveDraftDto, UpdateModuleDto } from './os-config.dto';

const CONFLICT =
  'Someone else saved or published this configuration after you opened it. Reload to get the latest version, then make your changes again.';

type Db = PrismaService | Prisma.TransactionClient;
type LoadedConfig = Prisma.OsConfigurationGetPayload<{ include: { items: { include: { module: true } } } }>;

export type ConfigStatus = 'DRAFT' | 'PUBLISHED' | 'CHANGES_PENDING';

const statusOf = (c: { publishedVersion: number; hasDraft: boolean }): ConfigStatus =>
  c.publishedVersion === 0 ? 'DRAFT' : c.hasDraft ? 'CHANGES_PENDING' : 'PUBLISHED';

function slugify(name: string): string {
  return name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'operation';
}

/**
 * OS Configuration Manager (platform Super Admin only). Each industry
 * sub-category has one configuration: a working draft (os_configuration_items)
 * and immutable published versions. Workspaces only ever read the published
 * version, so editing never disturbs a live OS until the Super Admin publishes.
 *
 * Concurrency: the editor sends the revision it loaded; every save / publish /
 * discard / restore is an UPDATE … WHERE revision = <loaded>, so of two
 * concurrent writers exactly one wins and the other gets 409 Conflict.
 */
@Injectable()
export class OsConfigService implements OnModuleInit {
  private readonly logger = new Logger(OsConfigService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async onModuleInit() {
    try {
      const r = await bootstrapOsConfig(this.prisma);
      if (r.modules || r.configurations) this.logger.log(`OS configuration: ${r.modules} operations and ${r.configurations} configurations added`);
    } catch (err) {
      this.logger.warn(`OS configuration bootstrap skipped: ${(err as Error).message}`);
    }
  }

  // ── Reference data ──────────────────────────────────────────────────────────
  /** Reference data for the editor. Roles are the ones a workspace of `categorySlug` gets (generic + that OS's own). */
  async meta(categorySlug?: string) {
    const category = categorySlug && CONFIGURABLE_CATEGORIES.includes(categorySlug) ? categorySlug : CONFIGURABLE_CATEGORIES[0];
    const templates = await this.prisma.role.findMany({
      where: { isSystem: true, accountId: null, businessId: null },
      select: { slug: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
    return {
      icons: ICON_CHOICES,
      fieldTypes: FIELD_TYPES,
      statusTones: STATUS_TONES,
      linkTargets: LINK_TARGETS,
      roles: templates.filter((r) => roleAppliesToIndustry(r.slug, `${category}.other`) && r.slug !== 'client'),
    };
  }

  async categories() {
    const industries = await this.prisma.industry.findMany({
      where: { isActive: true },
      select: { key: true, category: true },
      orderBy: [{ sortOrder: 'asc' }],
    });
    const groups = new Map<string, { slug: string; name: string; keys: string[] }>();
    for (const i of industries) {
      const slug = i.key.split('.')[0];
      const g = groups.get(slug) ?? { slug, name: i.category, keys: [] };
      g.keys.push(i.key);
      groups.set(slug, g);
    }
    const cfgs = await this.prisma.osConfiguration.findMany({ select: { categorySlug: true, publishedVersion: true, hasDraft: true } });
    return [...groups.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((g) => ({
        slug: g.slug,
        name: g.name,
        subcategories: g.keys.length,
        configurable: CONFIGURABLE_CATEGORIES.includes(g.slug),
        // Fixed (code-defined) industry products this category already runs.
        products: [...new Set(g.keys.flatMap((k) => productsForIndustry(k)))].filter((p) => !(CONFIGURABLE_CATEGORIES as string[]).includes(p)),
        published: cfgs.filter((c) => c.categorySlug === g.slug && c.publishedVersion > 0).length,
        pending: cfgs.filter((c) => c.categorySlug === g.slug && c.hasDraft).length,
      }));
  }

  async subcategories(categorySlug: string) {
    this.assertConfigurable(categorySlug);
    const industries = await this.prisma.industry.findMany({
      where: { key: { startsWith: `${categorySlug}.` } },
      select: { key: true, subIndustry: true },
      orderBy: [{ sortOrder: 'asc' }],
    });
    let cfgs = await this.prisma.osConfiguration.findMany({ where: { categorySlug }, include: { _count: { select: { items: true } } } });
    if (cfgs.length < industries.length) {
      await bootstrapOsConfig(this.prisma);
      cfgs = await this.prisma.osConfiguration.findMany({ where: { categorySlug }, include: { _count: { select: { items: true } } } });
    }
    const byKey = new Map(cfgs.map((c) => [c.industryKey, c]));
    const usage = await this.prisma.business.groupBy({
      by: ['industryKey'],
      where: { industryKey: { startsWith: `${categorySlug}.` } },
      _count: { _all: true },
    });
    const businesses = new Map(usage.map((u) => [u.industryKey, u._count._all]));
    const names = await this.userNames(cfgs.map((c) => c.updatedById));
    return industries.map((i) => {
      const c = byKey.get(i.key);
      return {
        industryKey: i.key,
        subcategory: i.subIndustry,
        osName: c?.name ?? null,
        status: c ? statusOf(c) : 'DRAFT',
        publishedVersion: c?.publishedVersion ?? 0,
        hasDraft: c?.hasDraft ?? false,
        operations: c?._count.items ?? 0,
        updatedAt: c?.updatedAt ?? null,
        updatedBy: c?.updatedById ? names.get(c.updatedById) ?? null : null,
        businesses: businesses.get(i.key) ?? 0,
      };
    });
  }

  // ── Rollout: enable switch and per-business version pins ───────────────────
  async setEnabled(industryKey: string, enabled: boolean, user: AuthUser, meta: RequestMeta) {
    const cfg = await this.load(industryKey);
    if (cfg.isEnabled === enabled) return { industryKey, isEnabled: enabled };
    await this.prisma.osConfiguration.update({ where: { id: cfg.id }, data: { isEnabled: enabled, updatedById: user.id } });
    await this.log(user, meta, enabled ? 'os_config.enabled' : 'os_config.disabled', cfg.id, { industryKey });
    return { industryKey, isEnabled: enabled };
  }

  async businesses(industryKey: string) {
    const cfg = await this.load(industryKey);
    const rows = await this.prisma.business.findMany({
      where: { industryKey },
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: { id: true, name: true, status: true, osConfigVersion: true, createdAt: true, account: { select: { name: true } } },
    });
    return {
      publishedVersion: cfg.publishedVersion,
      isEnabled: cfg.isEnabled,
      businesses: rows.map(({ account, ...b }) => ({
        ...b,
        workspace: account.name,
        // Unpinned businesses pin to the latest version the next time they open.
        version: b.osConfigVersion ?? cfg.publishedVersion,
      })),
    };
  }

  async upgrade(industryKey: string, businessIds: string[] | undefined, user: AuthUser, meta: RequestMeta) {
    const cfg = await this.load(industryKey);
    if (!cfg.publishedVersion) throw new BadRequestException('Publish this OS before upgrading businesses');
    const where: Prisma.BusinessWhereInput = {
      industryKey,
      ...(businessIds ? { id: { in: businessIds } } : {}),
      OR: [{ osConfigVersion: null }, { osConfigVersion: { not: cfg.publishedVersion } }],
    };
    const res = await this.prisma.business.updateMany({ where, data: { osConfigVersion: cfg.publishedVersion } });
    await this.log(user, meta, 'os_config.businesses_upgraded', cfg.id, {
      industryKey, version: cfg.publishedVersion, count: res.count, scope: businessIds ? 'selected' : 'all',
    });
    return { upgraded: res.count, version: cfg.publishedVersion };
  }

  // ── One configuration ───────────────────────────────────────────────────────
  async configuration(industryKey: string) {
    const cfg = await this.load(industryKey);
    const industry = await this.prisma.industry.findUnique({ where: { key: industryKey }, select: { subIndustry: true, category: true } });
    const draft = snapshotItems(cfg.items);
    const pub = await this.publishedVersion(this.prisma, cfg);
    const pubItems = pub ? parseSnapshot(pub.items) : [];
    const names = await this.userNames([cfg.updatedById, pub?.publishedById]);
    return {
      configuration: {
        id: cfg.id,
        industryKey: cfg.industryKey,
        categorySlug: cfg.categorySlug,
        category: industry?.category ?? cfg.categorySlug,
        subcategory: industry?.subIndustry ?? cfg.industryKey,
        name: cfg.name,
        revision: cfg.revision,
        status: statusOf(cfg),
        hasDraft: cfg.hasDraft,
        publishedVersion: cfg.publishedVersion,
        publishedAt: cfg.publishedAt,
        draftSavedAt: cfg.draftSavedAt,
        updatedAt: cfg.updatedAt,
        updatedBy: cfg.updatedById ? names.get(cfg.updatedById) ?? null : null,
        isEnabled: cfg.isEnabled,
      },
      items: cfg.items.map((it, i) => ({
        moduleId: it.moduleId,
        key: it.module.key,
        kind: it.module.kind,
        name: it.module.name,
        description: it.module.description,
        moduleIcon: it.module.icon,
        label: it.label,
        icon: it.icon,
        resolvedLabel: draft[i].label,
        resolvedIcon: draft[i].icon,
        visible: it.visible,
        roles: it.roles,
        isCommon: it.module.isCommon,
        archived: !!it.module.archivedAt,
        href: toWorkspaceOp(draft[i]).href,
      })),
      published: pub
        ? {
            version: pub.version,
            name: pub.name,
            note: pub.note,
            publishedAt: pub.publishedAt,
            publishedBy: pub.publishedById ? names.get(pub.publishedById) ?? null : 'System',
            items: pubItems.map((p) => ({ moduleId: p.moduleId, key: p.key, kind: p.kind, label: p.label, icon: p.icon, visible: p.visible, roles: p.roles })),
          }
        : null,
      changes: pub ? diffSnapshots(pub.name, pubItems, cfg.name, draft) : null,
    };
  }

  async saveDraft(industryKey: string, dto: SaveDraftDto, user: AuthUser, meta: RequestMeta) {
    const cfg = await this.load(industryKey);
    const modules = await this.validateItems(dto.items, cfg.categorySlug);
    await this.prisma.$transaction(async (tx) => {
      const bumped = await tx.osConfiguration.updateMany({
        where: { id: cfg.id, revision: dto.revision },
        data: { revision: { increment: 1 }, name: dto.name.trim(), draftSavedAt: new Date(), updatedById: user.id },
      });
      if (bumped.count === 0) throw new ConflictException(CONFLICT);
      await this.replaceItems(tx, cfg.id, dto.items, modules);
      await this.refreshDraftFlag(tx, cfg.id);
    });
    const view = await this.configuration(industryKey);
    await this.log(user, meta, 'os_config.draft_saved', cfg.id, { industryKey, revision: view.configuration.revision, operations: dto.items.length, changes: view.changes });
    return view;
  }

  async publish(industryKey: string, dto: PublishDto, user: AuthUser, meta: RequestMeta) {
    const cfg = await this.load(industryKey);
    if (cfg.revision !== dto.revision) throw new ConflictException(CONFLICT);
    if (cfg.items.some((i) => i.module.archivedAt)) {
      throw new BadRequestException(`Remove archived operations before publishing: ${cfg.items.filter((i) => i.module.archivedAt).map((i) => i.module.name).join(', ')}`);
    }
    const draft = snapshotItems(cfg.items);
    if (!draft.some((i) => i.visible)) throw new BadRequestException('Select at least one visible operation before publishing');
    const pub = await this.publishedVersion(this.prisma, cfg);
    const changes = pub ? diffSnapshots(pub.name, parseSnapshot(pub.items), cfg.name, draft) : null;
    if (changes && !hasChanges(changes)) throw new BadRequestException(`Nothing to publish: the draft is the same as version ${cfg.publishedVersion}`);

    const version = await this.prisma.$transaction(async (tx) => {
      const bumped = await tx.osConfiguration.updateMany({
        where: { id: cfg.id, revision: dto.revision },
        data: { revision: { increment: 1 }, publishedVersion: { increment: 1 }, publishedAt: new Date(), hasDraft: false, updatedById: user.id },
      });
      if (bumped.count === 0) throw new ConflictException(CONFLICT);
      // Snapshot exactly what is in the (now locked) draft.
      const fresh = await tx.osConfiguration.findUniqueOrThrow({
        where: { id: cfg.id },
        include: { items: { include: { module: true }, orderBy: { position: 'asc' } } },
      });
      await tx.osConfigurationVersion.create({
        data: {
          configurationId: cfg.id,
          version: fresh.publishedVersion,
          name: fresh.name,
          items: snapshotItems(fresh.items) as unknown as Prisma.InputJsonValue,
          note: dto.note?.trim() || null,
          publishedById: user.id,
        },
      });
      return fresh.publishedVersion;
    });
    await this.log(user, meta, 'os_config.published', cfg.id, { industryKey, version, note: dto.note ?? null, changes });
    return this.configuration(industryKey);
  }

  /** Throws the draft away: the draft becomes the published version again. */
  async discard(industryKey: string, dto: RevisionDto, user: AuthUser, meta: RequestMeta) {
    const cfg = await this.load(industryKey);
    const pub = await this.publishedVersion(this.prisma, cfg);
    if (!pub) throw new BadRequestException('This configuration has never been published, so there is nothing to go back to');
    const skipped = await this.loadSnapshotIntoDraft(cfg.id, dto.revision, pub.name, parseSnapshot(pub.items), user);
    await this.log(user, meta, 'os_config.draft_discarded', cfg.id, { industryKey, backTo: pub.version });
    return { ...(await this.configuration(industryKey)), skipped };
  }

  async versions(industryKey: string) {
    const cfg = await this.load(industryKey);
    const rows = await this.prisma.osConfigurationVersion.findMany({ where: { configurationId: cfg.id }, orderBy: { version: 'desc' } });
    const names = await this.userNames(rows.map((r) => r.publishedById));
    return rows.map((r) => ({
      version: r.version,
      name: r.name,
      note: r.note,
      publishedAt: r.publishedAt,
      publishedBy: r.publishedById ? names.get(r.publishedById) ?? '—' : 'System',
      operations: parseSnapshot(r.items).length,
      live: r.version === cfg.publishedVersion,
    }));
  }

  async version(industryKey: string, version: number) {
    const cfg = await this.load(industryKey);
    const row = await this.prisma.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version } } });
    if (!row) throw new NotFoundException('Version not found');
    return {
      version: row.version,
      name: row.name,
      note: row.note,
      publishedAt: row.publishedAt,
      live: row.version === cfg.publishedVersion,
      items: parseSnapshot(row.items).map((i) => ({ ...toWorkspaceOp(i), moduleId: i.moduleId })),
    };
  }

  /** Copies an older published version into the draft (publish it to make it live). */
  async restore(industryKey: string, version: number, dto: RevisionDto, user: AuthUser, meta: RequestMeta) {
    const cfg = await this.load(industryKey);
    const row = await this.prisma.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version } } });
    if (!row) throw new NotFoundException('Version not found');
    const skipped = await this.loadSnapshotIntoDraft(cfg.id, dto.revision, row.name, parseSnapshot(row.items), user);
    await this.log(user, meta, 'os_config.version_restored', cfg.id, { industryKey, version, skipped });
    return { ...(await this.configuration(industryKey)), skipped };
  }

  /**
   * The sidebar a workspace would get, from the draft or the live version,
   * optionally as a given role sees it (that role's template permissions).
   */
  async preview(industryKey: string, source: 'draft' | 'published' = 'draft', role?: string) {
    const cfg = await this.load(industryKey);
    let name = cfg.name;
    let items: SnapshotItem[];
    if (source === 'published') {
      const pub = await this.publishedVersion(this.prisma, cfg);
      if (!pub) throw new BadRequestException('Not published yet');
      name = pub.name;
      items = parseSnapshot(pub.items);
    } else {
      items = snapshotItems(cfg.items);
    }
    let has: (p: string) => boolean = () => true;
    if (role) {
      const tpl = await this.prisma.role.findFirst({
        where: { slug: role, isSystem: true, accountId: null, businessId: null },
        include: { permissions: { include: { permission: { select: { key: true } } } } },
      });
      if (!tpl) throw new BadRequestException('Unknown role');
      const perms = new Set(tpl.permissions.map((p) => p.permission.key));
      has = (p) => perms.has(p);
    }
    const ctx = { roleSlugs: role ? [role] : ['owner'], hidden: [], has, superAdmin: false };
    const ops = items.map(toWorkspaceOp);
    const visible = ops.filter((o) => canSee(o, ctx));
    return {
      name,
      source,
      role: role ?? null,
      dashboard: visible.find((o) => o.kind === 'DASHBOARD') ?? null,
      operations: visible.filter((o) => o.kind !== 'DASHBOARD').map(({ schema: _s, ...o }) => o),
      notShown: ops
        .filter((o) => !visible.includes(o))
        .map((o) => ({
          label: o.label,
          reason: !o.visible ? 'Hidden' : o.roles.length && role && !o.roles.includes(role) ? 'Not for this role' : 'Role lacks permission',
        })),
    };
  }

  async history(industryKey: string) {
    const cfg = await this.load(industryKey);
    const rows = await this.prisma.auditLog.findMany({
      where: { entityType: 'OsConfiguration', entityId: cfg.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { actor: { select: { firstName: true, lastName: true, email: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      at: r.createdAt,
      by: r.actor ? `${r.actor.firstName} ${r.actor.lastName}`.trim() || r.actor.email : 'System',
      metadata: r.metadata,
    }));
  }

  // ── Operation library ───────────────────────────────────────────────────────
  async modules(categorySlug?: string, includeArchived = false) {
    const rows = await this.prisma.osOperationModule.findMany({
      where: {
        ...(categorySlug ? { OR: [{ categorySlug }, { categorySlug: null }] } : {}),
        ...(includeArchived ? {} : { archivedAt: null }),
      },
      include: { items: { select: { configuration: { select: { industryKey: true, name: true } } } } },
      orderBy: [{ isCommon: 'desc' }, { name: 'asc' }],
    });
    return rows.map((m) => this.moduleView(m, m.items.map((i) => i.configuration)));
  }

  async createModule(dto: CreateModuleDto, user: AuthUser, meta: RequestMeta) {
    this.assertIcon(dto.icon);
    if (dto.categorySlug) this.assertConfigurable(dto.categorySlug);
    await this.assertUniqueName(dto.name, dto.categorySlug ?? null);
    let schema: Prisma.InputJsonValue | typeof Prisma.JsonNull = Prisma.JsonNull;
    let route: string | null = null;
    let permission: string | null = null;
    if (dto.kind === 'RECORDS') {
      if (!dto.schema) throw new BadRequestException('Add the fields and statuses of the new operation');
      schema = validateSchema(dto.schema) as unknown as Prisma.InputJsonValue;
    } else {
      const target = LINK_TARGETS.find((t) => t.route === dto.route);
      if (!target) throw new BadRequestException('Choose which shared page the operation opens');
      route = target.route;
      permission = target.permission;
    }
    const base = slugify(dto.name);
    let key = base;
    for (let n = 2; await this.prisma.osOperationModule.findUnique({ where: { key }, select: { id: true } }); n += 1) key = `${base}-${n}`;
    const m = await this.prisma.osOperationModule.create({
      data: {
        key,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        icon: dto.icon,
        kind: dto.kind,
        categorySlug: dto.categorySlug ?? null,
        isCommon: !dto.categorySlug,
        route,
        permission,
        schema,
        isSystem: false,
        createdById: user.id,
        updatedById: user.id,
      },
    });
    await this.log(user, meta, 'os_module.created', m.id, { key, name: m.name, kind: m.kind }, 'OsOperationModule');
    return this.moduleView(m, []);
  }

  async updateModule(id: string, dto: UpdateModuleDto, user: AuthUser, meta: RequestMeta) {
    const m = await this.prisma.osOperationModule.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Operation not found');
    if (m.archivedAt) throw new BadRequestException('Restore the operation before editing it');
    const data: Prisma.OsOperationModuleUpdateInput = { updatedById: user.id };
    if (dto.name !== undefined && dto.name.trim() !== m.name) {
      await this.assertUniqueName(dto.name, m.categorySlug, m.id);
      data.name = dto.name.trim();
    }
    if (dto.description !== undefined) data.description = dto.description?.trim() || null;
    if (dto.icon !== undefined) {
      this.assertIcon(dto.icon);
      data.icon = dto.icon;
    }
    if (dto.schema !== undefined) {
      if (m.kind !== 'RECORDS') throw new BadRequestException('Only record operations have fields');
      data.schema = validateSchema(dto.schema) as unknown as Prisma.InputJsonValue;
    }
    if (dto.route !== undefined) {
      if (m.kind !== 'LINK') throw new BadRequestException('Only shared-page operations open a route');
      const target = LINK_TARGETS.find((t) => t.route === dto.route);
      if (!target) throw new BadRequestException('Choose which shared page the operation opens');
      data.route = target.route;
      data.permission = target.permission;
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.osOperationModule.update({ where: { id }, data });
      // Library edits reach workspaces only when each configuration using it is published again.
      const cfgs = await tx.osConfiguration.findMany({ where: { items: { some: { moduleId: id } } }, select: { id: true } });
      for (const c of cfgs) await this.refreshDraftFlag(tx, c.id);
      return u;
    });
    await this.log(user, meta, 'os_module.updated', id, { key: m.key, fields: Object.keys(dto) }, 'OsOperationModule');
    const usedBy = await this.prisma.osConfigurationItem.findMany({ where: { moduleId: id }, select: { configuration: { select: { industryKey: true, name: true } } } });
    return this.moduleView(updated, usedBy.map((u) => u.configuration));
  }

  /**
   * Removes an operation from the library. Refused while a draft still uses it.
   * Custom operations never published are deleted; anything a published version
   * refers to is archived instead (live workspaces keep working until they are
   * published without it).
   */
  async archiveModule(id: string, user: AuthUser, meta: RequestMeta) {
    const m = await this.prisma.osOperationModule.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Operation not found');
    const usedBy = await this.prisma.osConfigurationItem.findMany({ where: { moduleId: id }, select: { configuration: { select: { name: true } } } });
    if (usedBy.length) {
      throw new ConflictException(`Remove "${m.name}" from these configurations first: ${usedBy.map((u) => u.configuration.name).join(', ')}`);
    }
    const [{ n }] = await this.prisma.$queryRaw<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM os_configuration_versions WHERE items::text LIKE ${`%${id}%`}`;
    if (!m.isSystem && n === 0) {
      await this.prisma.osOperationModule.delete({ where: { id } });
      await this.log(user, meta, 'os_module.deleted', id, { key: m.key, name: m.name }, 'OsOperationModule');
      return { deleted: true };
    }
    await this.prisma.osOperationModule.update({ where: { id }, data: { archivedAt: new Date(), updatedById: user.id } });
    await this.log(user, meta, 'os_module.archived', id, { key: m.key, name: m.name }, 'OsOperationModule');
    return { archived: true };
  }

  async restoreModule(id: string, user: AuthUser, meta: RequestMeta) {
    const m = await this.prisma.osOperationModule.findUnique({ where: { id } });
    if (!m) throw new NotFoundException('Operation not found');
    await this.assertUniqueName(m.name, m.categorySlug, m.id);
    const u = await this.prisma.osOperationModule.update({ where: { id }, data: { archivedAt: null, updatedById: user.id } });
    await this.log(user, meta, 'os_module.restored', id, { key: m.key }, 'OsOperationModule');
    return this.moduleView(u, []);
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────
  private assertConfigurable(categorySlug: string) {
    if (!CONFIGURABLE_CATEGORIES.includes(categorySlug)) {
      throw new NotFoundException('This industry category is not managed by the OS Configuration Manager yet');
    }
  }

  private assertIcon(icon: string) {
    if (!(ICON_CHOICES as readonly string[]).includes(icon)) throw new BadRequestException('Pick an icon from the list');
  }

  private async assertUniqueName(name: string, categorySlug: string | null, exceptId?: string) {
    const clash = await this.prisma.osOperationModule.findFirst({
      where: {
        name: { equals: name.trim(), mode: 'insensitive' },
        archivedAt: null,
        OR: [{ categorySlug }, { categorySlug: null }, ...(categorySlug === null ? [{ categorySlug: { not: null } }] : [])],
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException(`An operation called "${name.trim()}" already exists. Use it, or pick another name.`);
  }

  private async load(industryKey: string): Promise<LoadedConfig> {
    this.assertConfigurable(industryKey.split('.')[0]);
    const include = { items: { include: { module: true }, orderBy: { position: 'asc' as const } } };
    let cfg = await this.prisma.osConfiguration.findUnique({ where: { industryKey }, include });
    if (!cfg) {
      const industry = await this.prisma.industry.findUnique({ where: { key: industryKey }, select: { key: true } });
      if (!industry) throw new NotFoundException('Unknown sub-category');
      await bootstrapOsConfig(this.prisma);
      cfg = await this.prisma.osConfiguration.findUnique({ where: { industryKey }, include });
      if (!cfg) throw new NotFoundException('Configuration not found');
    }
    return cfg;
  }

  private publishedVersion(db: Db, cfg: { id: string; publishedVersion: number }) {
    if (!cfg.publishedVersion) return Promise.resolve(null);
    return db.osConfigurationVersion.findUnique({ where: { configurationId_version: { configurationId: cfg.id, version: cfg.publishedVersion } } });
  }

  /**
   * Every operation must exist, be active, appear once and belong to this
   * category (or be common); names must be distinct; roles must exist for it.
   */
  private async validateItems(items: DraftItemDto[], categorySlug: string): Promise<Map<string, OsOperationModule>> {
    const ids = items.map((i) => i.moduleId);
    const dup = ids.find((id, i) => ids.indexOf(id) !== i);
    const modules = await this.prisma.osOperationModule.findMany({ where: { id: { in: ids } } });
    const byId = new Map(modules.map((m) => [m.id, m]));
    if (dup) throw new BadRequestException(`"${byId.get(dup)?.name ?? 'An operation'}" is listed twice`);
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) throw new BadRequestException('Some operations no longer exist. Reload the page.');
    const archived = modules.filter((m) => m.archivedAt);
    if (archived.length) throw new BadRequestException(`Archived operations cannot be added: ${archived.map((m) => m.name).join(', ')}`);
    const foreign = modules.filter((m) => m.categorySlug && m.categorySlug !== categorySlug);
    if (foreign.length) throw new BadRequestException(`These operations belong to another industry category: ${foreign.map((m) => m.name).join(', ')}`);
    const roleSlugs = new Set((await this.meta(categorySlug)).roles.map((r) => r.slug));
    const labels = new Map<string, string>();
    for (const it of items) {
      const m = byId.get(it.moduleId)!;
      if (it.icon) this.assertIcon(it.icon);
      const badRole = it.roles.find((r) => !roleSlugs.has(r));
      if (badRole) throw new BadRequestException(`Unknown role "${badRole}" on ${m.name}`);
      const label = (it.label?.trim() || m.name).toLowerCase();
      if (labels.has(label)) throw new BadRequestException(`Two operations are both called "${it.label?.trim() || m.name}". Rename one of them.`);
      labels.set(label, m.id);
    }
    return byId;
  }

  private async replaceItems(tx: Prisma.TransactionClient, configurationId: string, items: DraftItemDto[], modules: Map<string, OsOperationModule>) {
    await tx.osConfigurationItem.deleteMany({ where: { configurationId } });
    if (!items.length) return;
    await tx.osConfigurationItem.createMany({
      data: items.map((it, i) => {
        const m = modules.get(it.moduleId)!;
        const label = it.label?.trim();
        return {
          configurationId,
          moduleId: it.moduleId,
          position: i,
          // Only store real overrides, so later library renames still flow through.
          label: label && label !== m.name ? label : null,
          icon: it.icon && it.icon !== m.icon ? it.icon : null,
          visible: it.visible,
          roles: [...new Set(it.roles)],
        };
      }),
    });
  }

  /** Writes a snapshot's operations into the draft (discard / restore). Returns operations it had to skip. */
  private async loadSnapshotIntoDraft(configurationId: string, revision: number, name: string, items: SnapshotItem[], user: AuthUser) {
    const modules = await this.prisma.osOperationModule.findMany({ where: { id: { in: items.map((i) => i.moduleId) } } });
    const live = new Map(modules.filter((m) => !m.archivedAt).map((m) => [m.id, m]));
    const keep = items.filter((i) => live.has(i.moduleId));
    const skipped = items.filter((i) => !live.has(i.moduleId)).map((i) => i.label);
    await this.prisma.$transaction(async (tx) => {
      const bumped = await tx.osConfiguration.updateMany({
        where: { id: configurationId, revision },
        data: { revision: { increment: 1 }, name, draftSavedAt: new Date(), updatedById: user.id },
      });
      if (bumped.count === 0) throw new ConflictException(CONFLICT);
      await this.replaceItems(
        tx,
        configurationId,
        keep.map((i) => ({ moduleId: i.moduleId, label: i.label, icon: i.icon, visible: i.visible, roles: i.roles })),
        live,
      );
      await this.refreshDraftFlag(tx, configurationId);
    });
    return skipped;
  }

  /** hasDraft = the draft (resolved against today's library) differs from the published version. */
  private async refreshDraftFlag(tx: Prisma.TransactionClient, configurationId: string) {
    const cfg = await tx.osConfiguration.findUniqueOrThrow({
      where: { id: configurationId },
      include: { items: { include: { module: true }, orderBy: { position: 'asc' } } },
    });
    const pub = await this.publishedVersion(tx, cfg);
    const hasDraft = !pub || fingerprint(cfg.name, snapshotItems(cfg.items)) !== fingerprint(pub.name, parseSnapshot(pub.items));
    if (hasDraft !== cfg.hasDraft) await tx.osConfiguration.update({ where: { id: configurationId }, data: { hasDraft } });
  }

  private moduleView(m: OsOperationModule, usedBy: { industryKey: string; name: string }[]) {
    return {
      id: m.id,
      key: m.key,
      name: m.name,
      description: m.description,
      icon: m.icon,
      kind: m.kind,
      categorySlug: m.categorySlug,
      isCommon: m.isCommon,
      isSystem: m.isSystem,
      route: m.route,
      permission: m.permission,
      schema: m.schema,
      archived: !!m.archivedAt,
      usedBy,
      suggestedFor: suggestedFor(m.key),
      updatedAt: m.updatedAt,
    };
  }

  private async userNames(ids: (string | null | undefined)[]) {
    const unique = [...new Set(ids.filter((i): i is string => !!i))];
    if (!unique.length) return new Map<string, string>();
    const users = await this.prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, firstName: true, lastName: true, email: true } });
    return new Map(users.map((u) => [u.id, `${u.firstName} ${u.lastName}`.trim() || u.email]));
  }

  private log(user: AuthUser, meta: RequestMeta, action: string, entityId: string, metadata: unknown, entityType = 'OsConfiguration') {
    return this.audit.log({
      action,
      entityType,
      entityId,
      actorUserId: user.id,
      metadata: (metadata ?? null) as Prisma.InputJsonValue,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
  }
}

export type { ConfigChanges };
