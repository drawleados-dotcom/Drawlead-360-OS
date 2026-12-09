import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ProvisioningService } from '../rbac/provisioning.service';
import { AuditService } from '../audit/audit.service';
import { slugify } from '../common/slug';
import { nextWorkspaceUrl } from '../common/workspace-url';
import { AuthUser, RequestMeta } from '../common/types';
import { AccessService } from '../rbac/access.service';
import { ADVERTISING_KEYS, PROPERTY_SERVICES_KEYS, REAL_ESTATE_KEYS, namesOwnIndustry } from '../common/products';
import { FOOD_BEVERAGE_CATEGORY } from '../food-beverage/food-beverage-products';
import { ANIMALS_CATEGORY } from '../animals/animals-products';
import { EMPLOYMENT_ACTIVITIES_CATEGORY } from '../employment-activities/employment-activities-products';
import { EMPLOYMENT_ACTIVITIES_DEMO_BRANCH, EMPLOYMENT_ACTIVITIES_DEMO_NAME } from '../sample-data/employment-activities';
import { ORGANIZATIONS_CATEGORY } from '../organizations/organizations-products';
import { ORGANIZATIONS_DEMO_BRANCH, ORGANIZATIONS_DEMO_NAME } from '../sample-data/organizations';
import { REPAIR_CATEGORY } from '../repair/repair-products';
import { REPAIR_DEMO_BRANCH, REPAIR_DEMO_NAME } from '../sample-data/repair';
import { LoginDto, QuickWorkspaceDto, RegisterDto } from './auth.dto';
import { fillBusinessSample, SAMPLE_DATA_VERSION } from '../sample-data';

/** "boss2026-5041" as typed; an old short-year id ("boss26-5041") also finds it. */
function uniqueIdCandidates(id: string): string[] {
  const m = /^([a-z]+)26-(\d+)$/.exec(id);
  return m ? [id, `${m[1]}2026-${m[2]}`] : [id];
}

/** Same phone number, ignoring spaces, dashes and a country code (last 10 digits). */
function samePhone(stored: string, given: string): boolean {
  const a = stored.replace(/\D/g, '').slice(-10);
  const b = given.replace(/\D/g, '').slice(-10);
  return a.length >= 6 && a === b;
}

/** A registration, with the industry typed by hand when it is not in the directory. */
type WorkspaceInput = RegisterDto & Pick<QuickWorkspaceDto, 'customIndustry'>;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly provisioning: ProvisioningService,
    private readonly audit: AuditService,
    private readonly access: AccessService,
  ) {}

  // ── Public API ─────────────────────────────────────────────────────────────

  async register(dto: RegisterDto, meta: RequestMeta) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException('Email is already registered');
    }

    return this.createWorkspace(dto, meta);
  }

  /**
   * Workspace from the main-page popup. The phone is not verified, so it never
   * identifies an existing user: every call makes a new one. The user gets a
   * placeholder email and an unknown random password, so they stay signed in by
   * refresh token only and cannot use the login form until given credentials.
   */
  async quickWorkspace(dto: QuickWorkspaceDto, meta: RequestMeta) {
    return this.createWorkspace(this.quickWorkspaceInput(dto), meta, {
      source: 'main-page',
      ...(dto.customIndustry && { customIndustry: dto.customIndustry }),
    });
  }

  /**
   * The same workspace as quickWorkspace, without a session: for an exhibition
   * tablet that registers visitors one after another and must never stay signed
   * in as any of them. The session is issued later with sessionForUser.
   */
  async provisionQuickWorkspace(dto: QuickWorkspaceDto, meta: RequestMeta, auditMetadata: Prisma.InputJsonObject) {
    return this.provisionWorkspace(this.quickWorkspaceInput(dto), meta, {
      ...auditMetadata,
      ...(dto.customIndustry && { customIndustry: dto.customIndustry }),
    });
  }

  /** A fresh session for an active user (exhibition preview links); never for a Super Admin. */
  async sessionForUser(userId: string, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'ACTIVE' || user.isSuperAdmin) {
      throw new ForbiddenException('This workspace is not available');
    }
    return this.issueSession(user, meta);
  }

  /** Popup fields as a registration: placeholder email, unknown random password. */
  private quickWorkspaceInput(dto: QuickWorkspaceDto): WorkspaceInput {
    const [firstName, ...rest] = dto.name.split(/\s+/);
    return {
      email: `${dto.phone}.${randomBytes(8).toString('hex')}${NO_LOGIN_DOMAIN}`,
      password: randomBytes(32).toString('base64url'),
      firstName,
      lastName: rest.join(' '),
      phone: dto.phone,
      accountName: dto.businessName,
      businessName: dto.businessName,
      industryKey: dto.industryKey,
      customIndustry: dto.customIndustry,
      buildSeconds: dto.buildSeconds,
    };
  }

  private async createWorkspace(
    dto: WorkspaceInput,
    meta: RequestMeta,
    auditMetadata?: Prisma.InputJsonObject,
  ) {
    const { user, business } = await this.provisionWorkspace(dto, meta, auditMetadata);
    const session = await this.issueSession(user, meta);
    return { ...session, defaultBusinessId: business.id };
  }

  /** User, account, owner membership and first business, in one transaction, then audited. */
  private async provisionWorkspace(
    dto: WorkspaceInput,
    meta: RequestMeta,
    auditMetadata?: Prisma.InputJsonObject,
  ) {
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const { user, account, business } = await this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email.toLowerCase(),
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            phone: dto.phone.trim(),
            signupSeconds: dto.buildSeconds ?? null,
          },
        });

        const accountSlug = await this.uniqueAccountSlug(tx, slugify(dto.accountName));
        const account = await tx.account.create({
          data: {
            name: dto.accountName,
            slug: accountSlug,
            ...(await nextWorkspaceUrl(tx, dto.businessName ?? dto.accountName)),
            ownerUserId: user.id,
            status: 'TRIAL',
          },
        });

        // Account GUC for the account-scoped inserts that follow (RLS safe).
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_account_id', $1, true)`,
          account.id,
        );

        const accountOwnerRoleId = await this.cloneOwnerRoleForAccount(
          tx,
          account.id,
        );
        await tx.membership.create({
          data: {
            userId: user.id,
            accountId: account.id,
            roleId: accountOwnerRoleId,
            scope: 'ACCOUNT',
            status: 'ACTIVE',
            acceptedAt: new Date(),
          },
        });

        const { business } = await this.provisioning.createBusiness(tx, {
          accountId: account.id,
          ownerUserId: user.id,
          name: dto.businessName ?? 'My Business',
          industryKey: dto.industryKey ?? null,
          customIndustry: dto.customIndustry,
        });

        return { user, account, business };
      },
    );

    await this.audit.log({
      action: 'account.registered',
      entityType: 'Account',
      entityId: account.id,
      accountId: account.id,
      businessId: business.id,
      actorUserId: user.id,
      metadata: auditMetadata,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return { user, account, business };
  }

  /**
   * Email + password, or an event visitor's Unique ID ("boss2026-5041") with
   * the phone number they registered with as the password.
   */
  async login(dto: LoginDto, meta: RequestMeta) {
    const id = dto.email.trim().toLowerCase();
    let user: User | null;
    let ok = false;
    let method: 'PASSWORD' | 'UNIQUE_ID' = 'PASSWORD';
    let businessId: string | null = null;
    if (id.includes('@')) {
      user = await this.prisma.user.findUnique({ where: { email: id } });
      ok = user ? await bcrypt.compare(dto.password, user.passwordHash) : false;
    } else {
      method = 'UNIQUE_ID';
      const reg = await this.prisma.eventRegistration.findFirst({
        where: { uniqueId: { in: uniqueIdCandidates(id) }, userId: { not: null } },
        include: { user: true },
      });
      user = reg?.user ?? null;
      businessId = reg?.businessId ?? null;
      // Staff accounts never sign in this way.
      ok = !!reg && !!user && !user.isSuperAdmin && samePhone(reg.phone, dto.password);
    }
    if (!user || !ok) {
      throw new UnauthorizedException(
        method === 'UNIQUE_ID' ? 'Invalid user ID or phone number' : 'Invalid email or password',
      );
    }
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is not active');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await this.recordLogin(user.id, method, meta);

    const session = await this.issueSession(user, meta);
    // An event visitor lands on the Business OS made from their registration.
    return businessId ? { ...session, defaultBusinessId: businessId } : session;
  }

  /** Sign-in history (Super Admin: BOSS Events registration details). Never blocks a sign-in. */
  async recordLogin(userId: string, method: 'PASSWORD' | 'UNIQUE_ID' | 'PREVIEW_LINK', meta: RequestMeta) {
    try {
      await this.prisma.loginLog.create({
        data: { userId, method, ip: meta.ip ?? null, userAgent: meta.userAgent?.slice(0, 500) ?? null },
      });
    } catch {
      /* logging only */
    }
  }

  /**
   * Demo access for /demoac: one shared demo user owns a "Drawlead Demo"
   * account with one business per industry, created on first visit. Industries
   * with a seeded sample-data demo (health, construction, real estate) use that login
   * instead. Set DEMO_ACCESS=false to turn this off.
   */
  async demoLogin(industryKey: string, meta: RequestMeta) {
    if (this.config.get<string>('DEMO_ACCESS') === 'false') {
      throw new ForbiddenException('Demo access is disabled');
    }
    const industry = await this.prisma.industry.findUnique({
      where: { key: industryKey },
      select: { key: true, category: true, subIndustry: true, isActive: true },
    });
    if (!industry || !industry.isActive) {
      throw new NotFoundException('Unknown industry');
    }

    const seededEmail = SEEDED_DEMOS_BY_KEY[industry.key] ?? SEEDED_DEMOS[industry.key.split('.')[0]];
    if (seededEmail) {
      const seeded = await this.prisma.user.findUnique({ where: { email: seededEmail } });
      const account = seeded
        ? await this.prisma.account.findFirst({
            where: { ownerUserId: seeded.id },
            select: { id: true },
          })
        : null;
      const businessId = account
        ? await this.prisma.$transaction(async (tx) => {
            await tx.$executeRawUnsafe(
              `SELECT set_config('app.current_account_id', $1, true)`,
              account.id,
            );
            // A demo with one business per subcategory opens the one for the
            // chosen industry; single-business demos open their only business.
            const biz =
              (await tx.business.findFirst({
                where: { accountId: account.id, industryKey: industry.key },
                orderBy: { createdAt: 'asc' },
                select: { id: true },
              })) ??
              (await tx.business.findFirst({
                where: { accountId: account.id },
                orderBy: { createdAt: 'asc' },
                select: { id: true },
              }));
            return biz?.id;
          })
        : undefined;
      if (seeded && seeded.status === 'ACTIVE' && businessId) {
        const session = await this.issueSession(seeded, meta);
        return { ...session, defaultBusinessId: businessId };
      }
    }

    const { user, businessId } = await this.prisma.$transaction(async (tx) => {
      // Serialise concurrent first visits so each industry gets one business.
      await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext('drawlead-demo'))`);

      let user = await tx.user.findUnique({ where: { email: DEMO_EMAIL } });
      let account = user
        ? await tx.account.findFirst({ where: { ownerUserId: user.id, slug: { startsWith: 'drawlead-demo' } } })
        : null;

      if (!user) {
        // Random password: the demo user is only reachable through this endpoint.
        const passwordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
        user = await tx.user.create({
          data: { email: DEMO_EMAIL, passwordHash, firstName: 'Demo', lastName: 'User' },
        });
      }
      if (!account) {
        account = await tx.account.create({
          data: {
            name: 'Drawlead Demo',
            slug: await this.uniqueAccountSlug(tx, 'drawlead-demo'),
            ownerUserId: user.id,
            status: 'TRIAL',
          },
        });
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_account_id', $1, true)`,
          account.id,
        );
        await tx.membership.create({
          data: {
            userId: user.id,
            accountId: account.id,
            roleId: await this.cloneOwnerRoleForAccount(tx, account.id),
            scope: 'ACCOUNT',
            status: 'ACTIVE',
            acceptedAt: new Date(),
          },
        });
      }

      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_account_id', $1, true)`,
        account.id,
      );
      const existing = await tx.business.findFirst({
        where: { accountId: account.id, industryKey: industry.key },
        select: { id: true },
      });
      const businessId =
        existing?.id ??
        (
          await this.provisioning.createBusiness(tx, {
            accountId: account.id,
            ownerUserId: user.id,
            name: industry.key.startsWith(`${REPAIR_CATEGORY}.`) ? REPAIR_DEMO_NAME : industry.key.startsWith(`${ORGANIZATIONS_CATEGORY}.`) ? ORGANIZATIONS_DEMO_NAME : industry.key.startsWith(`${EMPLOYMENT_ACTIVITIES_CATEGORY}.`) ? EMPLOYMENT_ACTIVITIES_DEMO_NAME : industry.key.startsWith(`${ANIMALS_CATEGORY}.`) ? 'HappyPaws Animal Care Centre' : industry.key.startsWith('art-and-entertainment.') ? 'Rhythm & Canvas Creative Studio' : industry.key.startsWith('travel.') ? 'WanderWise Travels' : industry.key.startsWith('bni.') ? 'Prime Connect Professionals' : industry.key.startsWith('sports-and-leisure.') ? 'ActiveLife Sports & Fitness Centre' : industry.key.startsWith(`${FOOD_BEVERAGE_CATEGORY}.`) ? 'Food & Beverage Demo' : `${industry.subIndustry} Demo`,
            slug: `demo-${industry.key.replace(/\./g, '-')}`,
            industryKey: industry.key,
            ...(industry.key.startsWith(`${REPAIR_CATEGORY}.`) ? { branchName: REPAIR_DEMO_BRANCH, branchCity: 'Chennai', branchState: 'Tamil Nadu', branchAddress: 'Chennai, Tamil Nadu, India' } : industry.key.startsWith(`${ORGANIZATIONS_CATEGORY}.`) ? { branchName: ORGANIZATIONS_DEMO_BRANCH, branchCity: 'Chennai', branchState: 'Tamil Nadu', branchAddress: 'Chennai, Tamil Nadu, India' } : industry.key.startsWith(`${EMPLOYMENT_ACTIVITIES_CATEGORY}.`) ? { branchName: EMPLOYMENT_ACTIVITIES_DEMO_BRANCH, branchCity: 'Chennai', branchState: 'Tamil Nadu', branchAddress: 'Chennai, Tamil Nadu, India' } : industry.key.startsWith(`${ANIMALS_CATEGORY}.`) ? { branchName: 'HappyPaws Chennai Centre', branchCity: 'Chennai', branchState: 'Tamil Nadu', branchAddress: 'Chennai, Tamil Nadu, India' } : industry.key.startsWith('art-and-entertainment.') ? { branchName: 'Chennai Studio', branchCity: 'Chennai', branchState: 'Tamil Nadu', branchAddress: 'Chennai, Tamil Nadu, India' } : industry.key.startsWith('sports-and-leisure.') ? { branchName: 'Chennai Centre', branchCity: 'Chennai', branchState: 'Tamil Nadu', branchAddress: 'Chennai, Tamil Nadu, India' } : {}),
          })
        ).business.id;
      if (industry.key.startsWith(`${REPAIR_CATEGORY}.`)) {
        await tx.business.update({ where: { id: businessId }, data: { name: REPAIR_DEMO_NAME } });
        await tx.branch.updateMany({ where: { businessId, isPrimary: true }, data: { name: REPAIR_DEMO_BRANCH, city: 'Chennai', state: 'Tamil Nadu', country: 'IN', address: 'Chennai, Tamil Nadu, India' } });
      } else if (industry.key.startsWith(`${ORGANIZATIONS_CATEGORY}.`)) {
        await tx.business.update({ where: { id: businessId }, data: { name: ORGANIZATIONS_DEMO_NAME } });
        await tx.branch.updateMany({ where: { businessId, isPrimary: true }, data: { name: ORGANIZATIONS_DEMO_BRANCH, city: 'Chennai', state: 'Tamil Nadu', country: 'IN', address: 'Chennai, Tamil Nadu, India' } });
      } else if (industry.key.startsWith(`${EMPLOYMENT_ACTIVITIES_CATEGORY}.`)) {
        await tx.business.update({ where: { id: businessId }, data: { name: EMPLOYMENT_ACTIVITIES_DEMO_NAME } });
        await tx.branch.updateMany({ where: { businessId, isPrimary: true }, data: { name: EMPLOYMENT_ACTIVITIES_DEMO_BRANCH, city: 'Chennai', state: 'Tamil Nadu', country: 'IN', address: 'Chennai, Tamil Nadu, India' } });
      } else if (industry.key.startsWith(`${ANIMALS_CATEGORY}.`)) {
        await tx.business.update({ where: { id: businessId }, data: { name: 'HappyPaws Animal Care Centre' } });
        await tx.branch.updateMany({ where: { businessId, isPrimary: true }, data: { name: 'HappyPaws Chennai Centre', city: 'Chennai', state: 'Tamil Nadu', country: 'IN', address: 'Chennai, Tamil Nadu, India' } });
      } else if (industry.key.startsWith('sports-and-leisure.')) {
        await tx.branch.updateMany({
          where: { businessId, isPrimary: true },
          data: { name: 'Chennai Centre', city: 'Chennai', state: 'Tamil Nadu', country: 'IN', address: 'Chennai, Tamil Nadu, India' },
        });
      }
      // Sample data is filled when the app opens the business (ensureDemoData).
      return { user, businessId };
    }, { timeout: 30_000, maxWait: 10_000 });

    const session = await this.issueSession(user, meta);
    return { ...session, defaultBusinessId: businessId };
  }

  /**
   * Fills every section of the active business that is still empty with
   * sample data when it is opened, for every user with access to it (see
   * src/sample-data). Sample records belong to the account owner.
   *
   * Demo logins (@drawlead.os) are re-checked on every visit so their sample
   * data is always back-filled. Real businesses are filled once per
   * SAMPLE_DATA_VERSION (stored in business.settings.sampleDataVersion), so
   * samples the customer deletes don't come back. Super-admins looking at a
   * tenant never seed it.
   */
  async ensureDemoData(authUser: AuthUser, businessId: string) {
    if (authUser.isSuperAdmin) return { seeded: false };
    // Throws 403/404 unless the user is an active member of this business.
    const { accountId } = await this.access.resolveContext(authUser, businessId);
    const isDemoLogin = authUser.email.toLowerCase().endsWith(DEMO_DOMAIN);

    const biz = await this.prisma.withTenant({ accountId }, (tx) =>
      tx.business.findFirst({
        where: { id: businessId, accountId },
        select: { industryKey: true, settings: true, account: { select: { ownerUserId: true } } },
      }),
    );
    if (!biz) return { seeded: false };
    // Food & Beverage's sample records are exclusive to /demoac's dedicated
    // demo login, even when other Drawlead demo users open this industry.
    if (biz.industryKey?.startsWith(`${FOOD_BEVERAGE_CATEGORY}.`) && authUser.email.toLowerCase() !== DEMO_EMAIL) return { seeded: false };
    if (biz.industryKey?.startsWith(`${ANIMALS_CATEGORY}.`) && authUser.email.toLowerCase() !== DEMO_EMAIL) return { seeded: false };
    if (biz.industryKey?.startsWith(`${EMPLOYMENT_ACTIVITIES_CATEGORY}.`) && authUser.email.toLowerCase() !== DEMO_EMAIL) return { seeded: false };
    if (biz.industryKey?.startsWith(`${ORGANIZATIONS_CATEGORY}.`) && authUser.email.toLowerCase() !== DEMO_EMAIL) return { seeded: false };
    if (biz.industryKey?.startsWith(`${REPAIR_CATEGORY}.`) && authUser.email.toLowerCase() !== DEMO_EMAIL) return { seeded: false };
    const version = isPlainObject(biz.settings) ? Number(biz.settings.sampleDataVersion ?? 0) : 0;
    if (!isDemoLogin && version >= SAMPLE_DATA_VERSION) return { seeded: false };

    const industry = biz.industryKey
      ? await this.prisma.industry.findUnique({ where: { key: biz.industryKey }, select: { subIndustry: true } })
      : null;
    const customIndustry =
      namesOwnIndustry(biz.industryKey) && isPlainObject(biz.settings) && typeof biz.settings.customIndustry === 'string'
        ? biz.settings.customIndustry
        : null;
    const failed = await fillBusinessSample(this.prisma, {
      businessId,
      accountId,
      ownerUserId: biz.account.ownerUserId,
      industryKey: biz.industryKey,
      subIndustry: customIndustry ?? industry?.subIndustry ?? 'General',
    });

    // Mark real businesses as done only when every section went in, so a
    // failed section is retried next time.
    if (!isDemoLogin && failed.length === 0) {
      await this.prisma.withTenant({ accountId, businessId }, async (tx) => {
        const fresh = await tx.business.findUnique({ where: { id: businessId }, select: { settings: true } });
        const settings = isPlainObject(fresh?.settings) ? fresh.settings : {};
        await tx.business.update({
          where: { id: businessId },
          data: { settings: { ...settings, sampleDataVersion: SAMPLE_DATA_VERSION } as Prisma.InputJsonValue },
        });
      });
    }
    return { seeded: true, failed };
  }

  async refresh(refreshToken: string, meta: RequestMeta) {
    const tokenHash = this.hashToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Rotate: revoke the used token and issue a fresh pair.
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    if (stored.user.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is not active');
    }
    return this.issueSession(stored.user, meta);
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hashToken(refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Profile → Account details: the signed-in user's own name and phone. */
  async updateProfile(userId: string, dto: { firstName: string; lastName: string; phone?: string }) {
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        firstName: dto.firstName.trim(),
        lastName: dto.lastName.trim(),
        phone: dto.phone?.trim() || null,
      },
      select: { id: true, email: true, firstName: true, lastName: true, phone: true },
    });
  }

  /**
   * Profile → Security. The current password must match; the new one is
   * saved and every other signed-in session is ended (this one stays).
   */
  async changePassword(
    userId: string,
    dto: { currentPassword: string; newPassword: string; refreshToken?: string },
    meta: RequestMeta,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    const matches = user?.passwordHash
      ? await bcrypt.compare(dto.currentPassword, user.passwordHash)
      : false;
    if (!user || !matches) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current one');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    const keepHash = dto.refreshToken ? this.hashToken(dto.refreshToken) : null;
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
      this.prisma.refreshToken.updateMany({
        where: {
          userId,
          revokedAt: null,
          ...(keepHash ? { NOT: { tokenHash: keepHash } } : {}),
        },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.log({
      action: 'user.password_changed',
      entityType: 'User',
      entityId: userId,
      actorUserId: userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
    });
    return { ok: true };
  }

  // ── Internals ────────────────────────────────────────────────────────────

  private async issueSession(user: User, meta: RequestMeta) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, email: user.email, isSuperAdmin: user.isSuperAdmin },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: (this.config.get<string>('JWT_ACCESS_TTL') ??
          '15m') as unknown as number,
      },
    );

    const refreshToken = randomBytes(48).toString('base64url');
    const refreshTtl = this.config.get<string>('JWT_REFRESH_TTL') ?? '30d';
    const expiresAt = new Date(Date.now() + parseDurationMs(refreshTtl));
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt,
        userAgent: meta.userAgent ?? null,
        ip: meta.ip ?? null,
      },
    });

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer' as const,
      user: this.toPublicUser(user),
    };
  }

  private toPublicUser(user: User) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      isSuperAdmin: user.isSuperAdmin,
    };
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async uniqueAccountSlug(
    tx: Prisma.TransactionClient,
    base: string,
  ): Promise<string> {
    let candidate = base;
    let n = 1;
    while (await tx.account.findUnique({ where: { slug: candidate }, select: { id: true } })) {
      n += 1;
      candidate = `${base}-${n}`;
    }
    return candidate;
  }

  private async cloneOwnerRoleForAccount(
    tx: Prisma.TransactionClient,
    accountId: string,
  ): Promise<string> {
    const tpl = await tx.role.findFirstOrThrow({
      where: { isSystem: true, accountId: null, businessId: null, slug: 'owner' },
      include: { permissions: true },
    });
    const role = await tx.role.create({
      data: {
        name: tpl.name,
        slug: tpl.slug,
        description: tpl.description,
        isSystem: true,
        accountId,
        businessId: null,
        permissions: {
          create: tpl.permissions.map((rp) => ({ permissionId: rp.permissionId })),
        },
      },
    });
    return role.id;
  }
}

/** Placeholder addresses of users without a login; the web topbar shows their phone instead. */
export const NO_LOGIN_DOMAIN = '@nologin.drawlead.invalid';
const DEMO_EMAIL = 'demo@drawlead.os';
/** Every demo login (/demoac, seeded industry demos and their staff) uses this domain. */
const DEMO_DOMAIN = '@drawlead.os';

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

/** Category slug → seeded demo login that already has sample data. */
const SEEDED_DEMOS: Record<string, string> = {
  construction: 'construction@drawlead.os',
  agriculture: 'farm@drawlead.os',
  'transport-and-shipping': 'transport@drawlead.os',
  retail: 'retail@drawlead.os',
  'car-and-motorcycle': 'auto@drawlead.os',
  // BrightPath: one business per Training & Coaching subcategory (see demoLogin).
  'training-and-coaching': 'training@drawlead.os',
};

/** Exact industry key → seeded demo (these products cover only part of their category). */
const SEEDED_DEMOS_BY_KEY: Record<string, string> = Object.fromEntries([
  // Keep the clinic showcase for its own industry; other Health businesses
  // get their own demo workspace so the selected sub-category is preserved.
  ['health-and-wellness.medical-services', 'healthcare@drawlead.os'],
  ...REAL_ESTATE_KEYS.map((k) => [k, 'realestate@drawlead.os']),
  ...ADVERTISING_KEYS.map((k) => [k, 'agency@drawlead.os']),
  // Home automation gets its own demo workspace (installation jobs), not the cleaning / inspection showcase.
  ...PROPERTY_SERVICES_KEYS.filter((k) => k.startsWith('real-estate-services.')).map((k) => [k, 'services@drawlead.os']),
]);

/** Parses "15m" | "24h" | "30d" | "3600s" to milliseconds. */
function parseDurationMs(input: string): number {
  const match = /^(\d+)\s*(s|m|h|d)$/.exec(input.trim());
  if (!match) {
    return 30 * 24 * 60 * 60 * 1000; // default 30d
  }
  const value = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return value * multipliers[unit];
}
