import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { TECH } from '../common/products';
import { MAX_FILE_BYTES, UploadedFile as Upload } from '../real-estate/storage';
import {
  AcceptQuoteDto, CreatePackageDto, CreateQuoteDto, DeclineQuoteDto, PackageDto, ProofDecisionDto, ProofQueryDto, QuoteDto, QuoteQuery, TechCreativeService,
} from './tech-creative.service';

const ID = new ParseUUIDPipe();

/**
 * Creative Studio OS extras on the shared tech module set: service packages,
 * quotes that start projects, and client proofs with revision tracking.
 * The service checks the tech.* permission each action needs.
 */
@ApiTags('tech')
@ApiBearerAuth()
@Controller('tech')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TECH)
export class TechCreativeController {
  constructor(private readonly creative: TechCreativeService) {}

  @Get('packages')
  @RequirePermissions('tech.dashboard.view')
  packages(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query('all') all?: string) {
    return this.creative.packages(t, u, all === '1');
  }

  @Post('packages')
  @RequirePermissions('tech.settings.manage')
  createPackage(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePackageDto, @Req() req: RequestWithUser) {
    return this.creative.createPackage(t, u, dto, requestMeta(req));
  }

  @Patch('packages/:id')
  @RequirePermissions('tech.settings.manage')
  updatePackage(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PackageDto, @Req() req: RequestWithUser) {
    return this.creative.updatePackage(t, u, id, dto, requestMeta(req));
  }

  @Get('quotes')
  @RequirePermissions('tech.dashboard.view')
  quotes(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: QuoteQuery) {
    return this.creative.quotes(t, u, q);
  }

  @Post('quotes')
  @RequirePermissions('tech.dashboard.view')
  createQuote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateQuoteDto, @Req() req: RequestWithUser) {
    return this.creative.createQuote(t, u, dto, requestMeta(req));
  }

  @Get('quotes/:id')
  @RequirePermissions('tech.dashboard.view')
  quote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.creative.quote(t, u, id);
  }

  @Patch('quotes/:id')
  @RequirePermissions('tech.dashboard.view')
  updateQuote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: QuoteDto, @Req() req: RequestWithUser) {
    return this.creative.updateQuote(t, u, id, dto, requestMeta(req));
  }

  @Post('quotes/:id/send')
  @HttpCode(200)
  @RequirePermissions('tech.dashboard.view')
  sendQuote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.creative.sendQuote(t, u, id, requestMeta(req));
  }

  @Post('quotes/:id/accept')
  @HttpCode(200)
  @RequirePermissions('tech.dashboard.view')
  acceptQuote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AcceptQuoteDto, @Req() req: RequestWithUser) {
    return this.creative.acceptQuote(t, u, id, dto, requestMeta(req));
  }

  @Post('quotes/:id/decline')
  @HttpCode(200)
  @RequirePermissions('tech.dashboard.view')
  declineQuote(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: DeclineQuoteDto, @Req() req: RequestWithUser) {
    return this.creative.declineQuote(t, u, id, dto, requestMeta(req));
  }

  @Get('projects/:id/proofs')
  @RequirePermissions('tech.project.read')
  proofs(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.creative.proofs(t, u, id);
  }

  @Post('projects/:id/proofs')
  @RequirePermissions('tech.project.read')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  addProof(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Query() q: ProofQueryDto, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    return this.creative.addProof(t, u, id, q, file, requestMeta(req));
  }

  @Post('proofs/:id/decision')
  @HttpCode(200)
  @RequirePermissions('tech.project.read')
  decideProof(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProofDecisionDto, @Req() req: RequestWithUser) {
    return this.creative.decideProof(t, u, id, dto, requestMeta(req));
  }
}
