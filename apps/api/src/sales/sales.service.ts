import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LeadStage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TenantContext } from '../common/types';
import { CreateCustomerDto, CreateLeadSourceDto, UpdateCustomerDto } from './sales.dto';

const OPEN_STAGES: LeadStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL'];

@Injectable()
export class SalesService {
  constructor(private readonly prisma: PrismaService) {}

  private branchFilter(tenant: TenantContext) {
    return tenant.allowedBranchIds
      ? { branchId: { in: tenant.allowedBranchIds } }
      : {};
  }

  // ── Lead sources ─────────────────────────────────────────────────────────
  listSources(tenant: TenantContext) {
    return this.prisma.leadSource.findMany({
      where: { businessId: tenant.businessId },
      orderBy: { name: 'asc' },
      include: { _count: { select: { leads: true } } },
    });
  }

  async createSource(tenant: TenantContext, dto: CreateLeadSourceDto) {
    const existing = await this.prisma.leadSource.findFirst({
      where: { businessId: tenant.businessId, name: dto.name },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Source already exists');
    return this.prisma.leadSource.create({
      data: { businessId: tenant.businessId, name: dto.name },
    });
  }

  // ── Customers ──────────────────────────────────────────────────────────────
  listCustomers(tenant: TenantContext, q?: string) {
    return this.prisma.customer.findMany({
      where: {
        businessId: tenant.businessId,
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { company: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      include: {
        portalUser: { select: { id: true, email: true } },
        _count: { select: { leads: true, projects: true, invoices: true } },
      },
    });
  }

  createCustomer(tenant: TenantContext, dto: CreateCustomerDto) {
    return this.prisma.customer.create({
      data: {
        businessId: tenant.businessId,
        name: dto.name,
        email: dto.email?.toLowerCase() ?? null,
        phone: dto.phone ?? null,
        company: dto.company ?? null,
        address: dto.address ?? null,
      },
    });
  }

  async updateCustomer(tenant: TenantContext, id: string, dto: UpdateCustomerDto) {
    const existing = await this.prisma.customer.findFirst({
      where: { id, businessId: tenant.businessId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Customer not found');
    return this.prisma.customer.update({
      where: { id },
      data: {
        name: dto.name,
        email: dto.email?.toLowerCase(),
        phone: dto.phone,
        company: dto.company,
        address: dto.address,
      },
    });
  }

  // ── Pipeline overview (the Sales 360 view) ─────────────────────────────────
  async overview(tenant: TenantContext) {
    const grouped = await this.prisma.lead.groupBy({
      by: ['stage'],
      where: { businessId: tenant.businessId, ...this.branchFilter(tenant) },
      _count: { _all: true },
      _sum: { value: true },
    });

    const byStage: Record<string, { count: number; value: number }> = {};
    for (const stage of [
      'NEW',
      'CONTACTED',
      'QUALIFIED',
      'PROPOSAL',
      'WON',
      'LOST',
    ] as LeadStage[]) {
      byStage[stage] = { count: 0, value: 0 };
    }
    for (const row of grouped) {
      byStage[row.stage] = {
        count: row._count._all,
        value: row._sum.value ?? 0,
      };
    }

    const total = Object.values(byStage).reduce((s, v) => s + v.count, 0);
    const won = byStage.WON.count;
    const lost = byStage.LOST.count;
    const openCount = OPEN_STAGES.reduce((s, st) => s + byStage[st].count, 0);
    const openValue = OPEN_STAGES.reduce((s, st) => s + byStage[st].value, 0);
    const closed = won + lost;

    const recent = await this.prisma.lead.findMany({
      where: { businessId: tenant.businessId, ...this.branchFilter(tenant) },
      orderBy: { createdAt: 'desc' },
      take: 6,
      include: {
        source: { select: { name: true } },
        owner: { select: { firstName: true, lastName: true } },
      },
    });

    // Lead volume and value per source (null source → "Direct").
    const sourceRows = await this.prisma.lead.groupBy({
      by: ['sourceId'],
      where: { businessId: tenant.businessId, ...this.branchFilter(tenant) },
      _count: { _all: true },
      _sum: { value: true },
    });
    const sourceNames = new Map(
      (
        await this.prisma.leadSource.findMany({
          where: { businessId: tenant.businessId, id: { in: sourceRows.flatMap((r) => (r.sourceId ? [r.sourceId] : [])) } },
          select: { id: true, name: true },
        })
      ).map((s) => [s.id, s.name]),
    );
    const bySource = sourceRows
      .map((r) => ({
        name: (r.sourceId && sourceNames.get(r.sourceId)) || 'Direct',
        count: r._count._all,
        value: r._sum.value ?? 0,
      }))
      .sort((a, b) => b.count - a.count || b.value - a.value);

    return {
      totals: {
        total,
        open: openCount,
        won,
        lost,
        openValue,
        wonValue: byStage.WON.value,
        conversionRate: closed > 0 ? Math.round((won / closed) * 100) : 0,
      },
      byStage,
      bySource,
      recent,
    };
  }
}
