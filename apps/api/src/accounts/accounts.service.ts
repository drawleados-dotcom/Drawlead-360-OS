import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../rbac/access.service';
import { RolesService } from '../rbac/roles.service';
import { AuditService } from '../audit/audit.service';
import { AuthUser, RequestMeta } from '../common/types';
import { CreateAccountDto } from './accounts.dto';
import { slugify } from '../common/slug';

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly roles: RolesService,
    private readonly audit: AuditService,
  ) {}

  list(user: AuthUser) {
    return this.access.listAccessibleAccounts(user);
  }

  async get(user: AuthUser, id: string) {
    const account = await this.prisma.account.findUnique({
      where: { id },
      include: {
        businesses: {
          orderBy: { name: 'asc' },
          select: { id: true, name: true, slug: true, industryKey: true, status: true },
        },
        _count: { select: { businesses: true, memberships: true } },
      },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }

    if (!user.isSuperAdmin) {
      const membership = await this.prisma.membership.findFirst({
        where: { userId: user.id, accountId: id, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!membership && account.ownerUserId !== user.id) {
        throw new ForbiddenException('You do not have access to this account');
      }
    }
    return account;
  }

  async create(user: AuthUser, dto: CreateAccountDto, meta: RequestMeta) {
    const account = await this.prisma.$transaction(async (tx) => {
      const slug = await this.uniqueSlug(tx, slugify(dto.name));
      const account = await tx.account.create({
        data: { name: dto.name, slug, ownerUserId: user.id, status: 'TRIAL' },
      });

      await tx.$executeRawUnsafe(
        `SELECT set_config('app.current_account_id', $1, true)`,
        account.id,
      );

      const ownerRoleId = await this.roles.cloneTemplateForAccount(
        tx,
        account.id,
        'owner',
      );
      await tx.membership.create({
        data: {
          userId: user.id,
          accountId: account.id,
          roleId: ownerRoleId,
          scope: 'ACCOUNT',
          status: 'ACTIVE',
          acceptedAt: new Date(),
        },
      });
      return account;
    });

    await this.audit.log({
      action: 'account.created',
      entityType: 'Account',
      entityId: account.id,
      accountId: account.id,
      actorUserId: user.id,
      metadata: { name: account.name },
      ip: meta.ip,
      userAgent: meta.userAgent,
    });

    return account;
  }

  private async uniqueSlug(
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
}
