import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

// NOTE: these are cross-tenant platform reads. In development Prisma connects as
// the DB owner so they work directly. In production (non-owner app role) the
// super-admin must use the owner/DIRECT connection or an RLS bypass — tracked as
// a Phase 5 hardening task in docs/security.md.
@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [accounts, businesses, users, leads, customers, industries] =
      await Promise.all([
        this.prisma.account.count(),
        this.prisma.business.count(),
        this.prisma.user.count(),
        this.prisma.lead.count(),
        this.prisma.customer.count(),
        this.prisma.industry.count(),
      ]);

    const byStatus = await this.prisma.business.groupBy({
      by: ['status'],
      _count: { _all: true },
    });

    return {
      counts: { accounts, businesses, users, leads, customers, industries },
      businessesByStatus: Object.fromEntries(
        byStatus.map((r) => [r.status, r._count._all]),
      ),
    };
  }

  listAccounts() {
    return this.prisma.account.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        owner: { select: { id: true, firstName: true, lastName: true, email: true } },
        _count: { select: { businesses: true, memberships: true } },
      },
    });
  }

  listBusinesses() {
    return this.prisma.business.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: {
        account: { select: { id: true, name: true } },
        _count: { select: { branches: true, memberships: true, leads: true } },
      },
    });
  }

  listUsers() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        status: true,
        isSuperAdmin: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
    });
  }

  /** Industry directory with how many businesses use each industry. */
  async industries() {
    const [directory, counts] = await Promise.all([
      this.prisma.industry.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.business.groupBy({
        by: ['industryKey'],
        _count: { _all: true },
      }),
    ]);

    const countByKey = new Map<string, number>();
    for (const row of counts) {
      if (row.industryKey) countByKey.set(row.industryKey, row._count._all);
    }

    return directory.map((i) => ({
      key: i.key,
      category: i.category,
      subIndustry: i.subIndustry,
      label: i.label,
      businessCount: countByKey.get(i.key) ?? 0,
    }));
  }
}
