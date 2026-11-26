import {
  ConflictException,
  ForbiddenException,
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
import { RequestMeta } from '../common/types';
import { LoginDto, RegisterDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly provisioning: ProvisioningService,
    private readonly audit: AuditService,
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

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const { user, account, business } = await this.prisma.$transaction(
      async (tx) => {
        const user = await tx.user.create({
          data: {
            email: dto.email.toLowerCase(),
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
          },
        });

        const accountSlug = await this.uniqueAccountSlug(tx, slugify(dto.accountName));
        const account = await tx.account.create({
          data: {
            name: dto.accountName,
            slug: accountSlug,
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
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    const session = await this.issueSession(user, meta);
    return { ...session, defaultBusinessId: business.id };
  }

  async login(dto: LoginDto, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    const ok = user
      ? await bcrypt.compare(dto.password, user.passwordHash)
      : false;
    if (!user || !ok) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException('This account is not active');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    return this.issueSession(user, meta);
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
