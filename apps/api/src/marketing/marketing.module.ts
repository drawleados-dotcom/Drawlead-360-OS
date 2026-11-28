import {
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CampaignStatus } from '@prisma/client';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { RbacModule } from '../rbac/rbac.module';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { RequirePermissions, Tenant } from '../common/decorators';
import { TenantContext } from '../common/types';
import { assertRefs, toDate } from '../common/refs';

const MAX_MONEY = 100_000_000_000;

export class CreateCampaignDto {
  @IsString() @Length(1, 160) name!: string;
  @IsString() @Length(1, 60) channel!: string;
  @IsOptional() @IsUUID() sourceId?: string;
  @IsOptional() @IsEnum(CampaignStatus) status?: CampaignStatus;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) budget?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) spent?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class UpdateCampaignDto {
  @IsOptional() @IsString() @Length(1, 160) name?: string;
  @IsOptional() @IsString() @Length(1, 60) channel?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() sourceId?: string | null;
  @IsOptional() @IsEnum(CampaignStatus) status?: CampaignStatus;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() startDate?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsDateString() endDate?: string | null;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) budget?: number;
  @IsOptional() @IsInt() @Min(0) @Max(MAX_MONEY) spent?: number;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

@Injectable()
export class MarketingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Campaigns with attributed results: leads from the campaign's lead source
   * created within the campaign window, how many were won, and their value.
   */
  async listCampaigns(tenant: TenantContext) {
    const campaigns = await this.prisma.campaign.findMany({
      where: { businessId: tenant.businessId },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: { source: { select: { id: true, name: true } } },
    });
    return Promise.all(
      campaigns.map(async (c) => {
        if (!c.sourceId) return { ...c, results: null };
        const where = {
          businessId: tenant.businessId,
          sourceId: c.sourceId,
          createdAt: {
            ...(c.startDate ? { gte: c.startDate } : {}),
            ...(c.endDate ? { lte: new Date(c.endDate.getTime() + 86_400_000) } : {}),
          },
        };
        const [leads, won] = await Promise.all([
          this.prisma.lead.count({ where }),
          this.prisma.lead.aggregate({ where: { ...where, stage: 'WON' }, _count: { _all: true }, _sum: { value: true } }),
        ]);
        const wonValue = won._sum.value ?? 0;
        return {
          ...c,
          results: {
            leads,
            won: won._count._all,
            wonValue,
            costPerLead: leads > 0 ? Math.round(c.spent / leads) : null,
            roi: c.spent > 0 ? Math.round(((wonValue - c.spent) / c.spent) * 100) : null,
          },
        };
      }),
    );
  }

  async createCampaign(tenant: TenantContext, dto: CreateCampaignDto) {
    await assertRefs(this.prisma, tenant, { sourceId: dto.sourceId });
    return this.prisma.campaign.create({
      data: {
        businessId: tenant.businessId,
        name: dto.name,
        channel: dto.channel,
        sourceId: dto.sourceId ?? null,
        status: dto.status ?? 'DRAFT',
        startDate: toDate(dto.startDate) ?? null,
        endDate: toDate(dto.endDate) ?? null,
        budget: dto.budget ?? 0,
        spent: dto.spent ?? 0,
        notes: dto.notes ?? null,
      },
    });
  }

  async updateCampaign(tenant: TenantContext, id: string, dto: UpdateCampaignDto) {
    await this.ensure(tenant, id);
    await assertRefs(this.prisma, tenant, { sourceId: dto.sourceId });
    return this.prisma.campaign.update({
      where: { id },
      data: {
        name: dto.name,
        channel: dto.channel,
        sourceId: dto.sourceId,
        status: dto.status,
        startDate: toDate(dto.startDate),
        endDate: toDate(dto.endDate),
        budget: dto.budget,
        spent: dto.spent,
        notes: dto.notes,
      },
    });
  }

  async removeCampaign(tenant: TenantContext, id: string) {
    await this.ensure(tenant, id);
    await this.prisma.campaign.delete({ where: { id } });
    return { ok: true };
  }

  /** Lead-source performance across all time + campaign spend totals. */
  async overview(tenant: TenantContext) {
    const businessId = tenant.businessId;
    const [sources, byStage, spend, active] = await Promise.all([
      this.prisma.leadSource.findMany({ where: { businessId }, select: { id: true, name: true } }),
      this.prisma.lead.groupBy({
        by: ['sourceId', 'stage'],
        where: { businessId },
        _count: { _all: true },
        _sum: { value: true },
      }),
      this.prisma.campaign.groupBy({
        by: ['sourceId'],
        where: { businessId },
        _sum: { spent: true, budget: true },
      }),
      this.prisma.campaign.count({ where: { businessId, status: 'ACTIVE' } }),
    ]);
    const rows = [...sources, { id: null as string | null, name: 'No source' }].map((s) => {
      const mine = byStage.filter((r) => r.sourceId === s.id);
      const leads = mine.reduce((n, r) => n + r._count._all, 0);
      const wonRow = mine.find((r) => r.stage === 'WON');
      const spent = spend.find((r) => r.sourceId === s.id)?._sum.spent ?? 0;
      const wonValue = wonRow?._sum.value ?? 0;
      return {
        source: s,
        leads,
        won: wonRow?._count._all ?? 0,
        wonValue,
        spent,
        conversionRate: leads > 0 ? Math.round(((wonRow?._count._all ?? 0) / leads) * 100) : 0,
        costPerLead: leads > 0 && spent > 0 ? Math.round(spent / leads) : null,
      };
    });
    const totalSpent = spend.reduce((n, r) => n + (r._sum.spent ?? 0), 0);
    const totalBudget = spend.reduce((n, r) => n + (r._sum.budget ?? 0), 0);
    // Campaign results (attributed leads / won value) for the performance list.
    const campaigns = await this.listCampaigns(tenant);
    const byStatus = { DRAFT: 0, ACTIVE: 0, PAUSED: 0, COMPLETED: 0 } as Record<CampaignStatus, number>;
    for (const c of campaigns) byStatus[c.status] += 1;
    return {
      activeCampaigns: active,
      campaignsByStatus: byStatus,
      campaigns: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        channel: c.channel,
        status: c.status,
        budget: c.budget,
        spent: c.spent,
        notes: c.notes,
        startDate: c.startDate,
        endDate: c.endDate,
        source: c.source,
        results: c.results,
      })),
      spend: { spent: totalSpent, budget: totalBudget },
      sources: rows.filter((r) => r.leads > 0 || r.spent > 0).sort((a, b) => b.leads - a.leads),
    };
  }

  private async ensure(tenant: TenantContext, id: string) {
    const row = await this.prisma.campaign.findFirst({ where: { id, businessId: tenant.businessId } });
    if (!row) throw new NotFoundException('Campaign not found');
    return row;
  }
}

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing')
@UseGuards(TenantGuard, PermissionsGuard)
export class MarketingController {
  constructor(private readonly marketing: MarketingService) {}

  @Get('overview')
  @RequirePermissions('marketing.dashboard.view')
  overview(@Tenant() tenant: TenantContext) {
    return this.marketing.overview(tenant);
  }

  @Get('campaigns')
  @RequirePermissions('marketing.campaign.read')
  list(@Tenant() tenant: TenantContext) {
    return this.marketing.listCampaigns(tenant);
  }

  @Post('campaigns')
  @RequirePermissions('marketing.campaign.manage')
  create(@Tenant() tenant: TenantContext, @Body() dto: CreateCampaignDto) {
    return this.marketing.createCampaign(tenant, dto);
  }

  @Patch('campaigns/:id')
  @RequirePermissions('marketing.campaign.manage')
  update(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    return this.marketing.updateCampaign(tenant, id, dto);
  }

  @Delete('campaigns/:id')
  @RequirePermissions('marketing.campaign.manage')
  remove(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.marketing.removeCampaign(tenant, id);
  }
}

@Module({
  imports: [RbacModule],
  providers: [MarketingService],
  controllers: [MarketingController],
})
export class MarketingModule {}
