import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { EstateFile } from '@prisma/client';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { REAL_ESTATE } from '../common/products';
import { PropertiesService } from './properties.service';
import { VisitsService } from './visits.service';
import { DealsService } from './deals.service';
import { AgentsService } from './agents.service';
import { ClientsService } from './clients.service';
import { FilesService } from './files.service';
import { InsightsService } from './insights.service';
import { MAX_FILE_BYTES, UploadedFile as Upload } from './storage';
import {
  AddInstallmentDto,
  AgentDto,
  CommissionStatusDto,
  CreateAgentDto,
  CreateDealDto,
  CreatePropertyDto,
  CreateVisitDto,
  DealStatusDto,
  ListClientsQuery,
  ListCommissionsQuery,
  ListDealsQuery,
  ListFilesQuery,
  ListPropertiesQuery,
  ListVisitsQuery,
  PropertyDto,
  PropertyStatusDto,
  RealEstateSettingsDto,
  ReportsQuery,
  SignedFileQuery,
  UpdateClientDto,
  UpdateDealDto,
  UpdateFileDto,
  UpdateVisitDto,
  UploadFileDto,
} from './real-estate.dto';

// ── Properties ────────────────────────────────────────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate/properties')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class PropertiesController {
  constructor(private readonly properties: PropertiesService) {}

  @Get()
  @RequirePermissions('realestate.property.read')
  list(@Tenant() t: TenantContext, @Query() q: ListPropertiesQuery) {
    return this.properties.list(t, q);
  }

  @Get('options')
  @RequirePermissions('realestate.dashboard.view')
  options(@Tenant() t: TenantContext) {
    return this.properties.options(t);
  }

  @Get(':id')
  @RequirePermissions('realestate.property.read')
  get(@Tenant() t: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.properties.get(t, id);
  }

  @Post()
  @RequirePermissions('realestate.property.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreatePropertyDto, @Req() req: RequestWithUser) {
    return this.properties.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('realestate.property.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PropertyDto, @Req() req: RequestWithUser) {
    return this.properties.update(t, u, id, dto, requestMeta(req));
  }

  @Patch(':id/status')
  @RequirePermissions('realestate.property.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: PropertyStatusDto, @Req() req: RequestWithUser) {
    return this.properties.setStatus(t, u, id, dto.status, requestMeta(req));
  }

  @Put(':id/cover/:fileId')
  @RequirePermissions('realestate.property.manage')
  cover(
    @Tenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() req: RequestWithUser,
  ) {
    return this.properties.setCover(t, u, id, fileId, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('realestate.property.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.properties.remove(t, u, id, requestMeta(req));
  }
}

// ── Site visits ───────────────────────────────────────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate/visits')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Get()
  @RequirePermissions('realestate.visit.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListVisitsQuery) {
    return this.visits.list(t, u, q);
  }

  @Post()
  @RequirePermissions('realestate.visit.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateVisitDto, @Req() req: RequestWithUser) {
    return this.visits.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('realestate.visit.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateVisitDto, @Req() req: RequestWithUser) {
    return this.visits.update(t, u, id, dto, requestMeta(req));
  }
}

// ── Deals: sales & rentals ────────────────────────────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate/deals')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class DealsController {
  constructor(private readonly deals: DealsService) {}

  @Get()
  @RequirePermissions('realestate.deal.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListDealsQuery) {
    return this.deals.list(t, u, q);
  }

  @Get(':id')
  @RequirePermissions('realestate.deal.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.deals.get(t, u, id);
  }

  @Post()
  @RequirePermissions('realestate.deal.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateDealDto, @Req() req: RequestWithUser) {
    return this.deals.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('realestate.deal.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDealDto, @Req() req: RequestWithUser) {
    return this.deals.update(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/status')
  @RequirePermissions('realestate.deal.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DealStatusDto, @Req() req: RequestWithUser) {
    return this.deals.setStatus(t, u, id, dto, requestMeta(req));
  }

  @Post(':id/installments')
  @RequirePermissions('realestate.deal.manage')
  addInstallment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AddInstallmentDto, @Req() req: RequestWithUser) {
    return this.deals.addInstallment(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id/installments/:installmentId')
  @RequirePermissions('realestate.deal.manage')
  removeInstallment(
    @Tenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Req() req: RequestWithUser,
  ) {
    return this.deals.removeInstallment(t, u, id, installmentId, requestMeta(req));
  }

  /** Raise the Finance invoice for one schedule line. */
  @Post(':id/installments/:installmentId/invoice')
  @RequirePermissions('realestate.deal.read', 'finance.invoice.manage')
  invoice(
    @Tenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('installmentId', ParseUUIDPipe) installmentId: string,
    @Req() req: RequestWithUser,
  ) {
    return this.deals.raiseInvoice(t, u, id, installmentId, requestMeta(req));
  }
}

// ── Agents & commissions ──────────────────────────────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get('agents')
  @RequirePermissions('realestate.agent.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query('all') all?: string) {
    return this.agents.list(t, u, all === 'true');
  }

  /** Lightweight picker list (visit / deal / property forms). */
  @Get('agents/options')
  @RequirePermissions('realestate.dashboard.view')
  options(@Tenant() t: TenantContext) {
    return this.agents.options(t);
  }

  @Post('agents')
  @RequirePermissions('realestate.agent.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateAgentDto, @Req() req: RequestWithUser) {
    return this.agents.create(t, u, dto, requestMeta(req));
  }

  @Patch('agents/:id')
  @RequirePermissions('realestate.agent.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AgentDto, @Req() req: RequestWithUser) {
    return this.agents.update(t, u, id, dto, requestMeta(req));
  }

  @Get('commissions')
  @RequirePermissions('realestate.commission.read')
  commissions(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListCommissionsQuery) {
    return this.agents.commissions(t, u, q);
  }

  @Patch('commissions/:id')
  @RequirePermissions('realestate.commission.manage')
  commission(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CommissionStatusDto, @Req() req: RequestWithUser) {
    return this.agents.setCommissionStatus(t, u, id, dto, requestMeta(req));
  }
}

// ── Clients (customers + preferences + history) ───────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate/clients')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @RequirePermissions('realestate.client.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListClientsQuery) {
    return this.clients.list(t, u, q);
  }

  @Get(':id')
  @RequirePermissions('realestate.client.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.clients.get(t, u, id);
  }

  @Patch(':id')
  @RequirePermissions('realestate.client.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateClientDto, @Req() req: RequestWithUser) {
    return this.clients.update(t, u, id, dto, requestMeta(req));
  }
}

function sendFile(res: Response, file: EstateFile, data: Buffer, attachment: boolean) {
  const disposition = attachment ? 'attachment' : 'inline';
  res.set({
    'Content-Type': file.mimeType,
    'Content-Length': String(data.length),
    'Content-Disposition': `${disposition}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'X-Content-Type-Options': 'nosniff',
    // Files are inert: never run scripts even if opened directly.
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    // Photos are shown by the web app on another origin.
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'private, max-age=600',
  });
  res.send(data);
}

// ── Files (photos & documents) ────────────────────────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate/files')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Get()
  @RequirePermissions('realestate.document.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListFilesQuery) {
    return this.files.list(t, u, q);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @RequirePermissions('realestate.document.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  upload(
    @Tenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @UploadedFile() file: Upload | undefined,
    @Body() dto: UploadFileDto,
    @Req() req: RequestWithUser,
  ) {
    return this.files.upload(t, u, file, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('realestate.document.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateFileDto, @Req() req: RequestWithUser) {
    return this.files.update(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('realestate.document.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Req() req: RequestWithUser) {
    return this.files.remove(t, u, id, requestMeta(req));
  }

  @Get(':id/download')
  @RequirePermissions('realestate.document.read')
  async download(
    @Tenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUser,
    @Res() res: Response,
  ) {
    const { file, data } = await this.files.download(t, u, id, requestMeta(req));
    sendFile(res, file, data, true);
  }
}

/** Signed-URL access for <img> tags and portal downloads (no session needed). */
@ApiTags('real-estate')
@Controller('real-estate/files')
export class FileLinkController {
  constructor(private readonly files: FilesService) {}

  @Public()
  @Get(':id/raw')
  async raw(@Param('id', ParseUUIDPipe) id: string, @Query() q: SignedFileQuery, @Res() res: Response) {
    const { file, data } = await this.files.signed(id, q.exp, q.sig);
    sendFile(res, file, data, q.dl === '1');
  }
}

// ── Dashboard, reports, settings ──────────────────────────────────────────────
@ApiTags('real-estate')
@ApiBearerAuth()
@Controller('real-estate')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(REAL_ESTATE)
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('dashboard')
  @RequirePermissions('realestate.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.dashboard(t, u);
  }

  @Get('reports')
  @RequirePermissions('realestate.report.read')
  reports(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ReportsQuery) {
    return this.insights.reports(t, u, q);
  }

  /** Read by every Real Estate form (property types, amenities, defaults). */
  @Get('settings')
  @RequirePermissions('realestate.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.insights.getSettings(t);
  }

  @Put('settings')
  @RequirePermissions('realestate.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: RealEstateSettingsDto, @Req() req: RequestWithUser) {
    return this.insights.updateSettings(t, u, dto, requestMeta(req));
  }
}
