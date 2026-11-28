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
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { ADVERTISING } from '../common/products';
import { MAX_CREATIVE_BYTES, UploadedFile as Upload } from '../real-estate/storage';
import { ClientsService } from './clients.service';
import { CampaignsService } from './campaigns.service';
import { SocialService } from './social.service';
import { CreativeService } from './creative.service';
import { WorkService } from './work.service';
import { TeamService } from './team.service';
import { BudgetService } from './budget.service';
import { InsightsService } from './insights.service';
import {
  AgencySettingsDto,
  AssetDto,
  CampaignDto,
  CampaignStatusDto,
  ClientDto,
  CreateCampaignDto,
  CreateClientDto,
  ExpenseDto,
  InteractionDto,
  ListAssetsQuery,
  ListCampaignsQuery,
  ListClientsQuery,
  ListExpensesQuery,
  ListPostsQuery,
  ListProjectsQuery,
  ListTasksQuery,
  MemberDto,
  MetricDto,
  PostActionDto,
  PostDto,
  PostMetricsDto,
  ProjectDto,
  RangeQuery,
  RetainerInvoiceDto,
  ReviewDto,
  SignedFileQuery,
  SocialAccountDto,
  TaskDto,
  VersionDto,
} from './agency.dto';

const ID = new ParseUUIDPipe();

function sendFile(res: Response, file: { mimeType: string; name: string }, data: Buffer, attachment: boolean) {
  res.set({
    'Content-Type': file.mimeType,
    'Content-Length': String(data.length),
    'Content-Disposition': `${attachment ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    'X-Content-Type-Options': 'nosniff',
    // Files are inert: never run scripts even if opened directly.
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
    // Previews are shown by the web app on another origin.
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'private, max-age=600',
  });
  res.send(data);
}

// ── Dashboard, reports, settings ──────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyInsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('dashboard')
  @RequirePermissions('agency.dashboard.view')
  dashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.insights.dashboard(t, u);
  }

  @Get('reports')
  @RequirePermissions('agency.report.read')
  reports(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    return this.insights.reports(t, u, q);
  }

  /** Read by every agency form (channels, categories, post types). */
  @Get('settings')
  @RequirePermissions('agency.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.insights.getSettings(t);
  }

  @Put('settings')
  @RequirePermissions('agency.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AgencySettingsDto, @Req() req: RequestWithUser) {
    return this.insights.updateSettings(t, u, dto, requestMeta(req));
  }
}

// ── Clients ───────────────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency/clients')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Get()
  @RequirePermissions('agency.client.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListClientsQuery) {
    return this.clients.list(t, u, q);
  }

  @Get('options')
  @RequirePermissions('agency.dashboard.view')
  options(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.clients.options(t, u);
  }

  @Get(':id')
  @RequirePermissions('agency.client.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.clients.get(t, u, id);
  }

  @Post()
  @RequirePermissions('agency.client.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateClientDto, @Req() req: RequestWithUser) {
    return this.clients.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('agency.client.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ClientDto, @Req() req: RequestWithUser) {
    return this.clients.update(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('agency.client.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.clients.remove(t, u, id, requestMeta(req));
  }

  @Post(':id/interactions')
  @RequirePermissions('agency.client.manage')
  interact(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: InteractionDto, @Req() req: RequestWithUser) {
    return this.clients.addInteraction(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id/interactions/:iid')
  @RequirePermissions('agency.client.manage')
  uninteract(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('iid', ID) iid: string, @Req() req: RequestWithUser) {
    return this.clients.removeInteraction(t, u, id, iid, requestMeta(req));
  }

  @Post(':id/retainer-invoice')
  @RequirePermissions('agency.budget.manage', 'finance.invoice.manage')
  retainer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RetainerInvoiceDto, @Req() req: RequestWithUser) {
    return this.clients.raiseRetainer(t, u, id, dto, requestMeta(req));
  }
}

// ── Campaigns ─────────────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency/campaigns')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyCampaignsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  @RequirePermissions('agency.campaign.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListCampaignsQuery) {
    return this.campaigns.list(t, u, q);
  }

  @Get('options')
  @RequirePermissions('agency.dashboard.view')
  options(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.campaigns.options(t, u);
  }

  @Get(':id')
  @RequirePermissions('agency.campaign.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.campaigns.get(t, u, id);
  }

  @Post()
  @RequirePermissions('agency.campaign.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateCampaignDto, @Req() req: RequestWithUser) {
    return this.campaigns.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('agency.campaign.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CampaignDto, @Req() req: RequestWithUser) {
    return this.campaigns.update(t, u, id, dto, requestMeta(req));
  }

  @Patch(':id/status')
  @RequirePermissions('agency.campaign.manage')
  status(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CampaignStatusDto, @Req() req: RequestWithUser) {
    return this.campaigns.setStatus(t, u, id, dto.status, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('agency.campaign.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.campaigns.remove(t, u, id, requestMeta(req));
  }

  @Put(':id/metrics')
  @RequirePermissions('agency.campaign.manage')
  metric(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: MetricDto, @Req() req: RequestWithUser) {
    return this.campaigns.upsertMetric(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id/metrics/:mid')
  @RequirePermissions('agency.campaign.manage')
  unmetric(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('mid', ID) mid: string, @Req() req: RequestWithUser) {
    return this.campaigns.removeMetric(t, u, id, mid, requestMeta(req));
  }
}

// ── Social media ──────────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency/social')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencySocialController {
  constructor(private readonly social: SocialService) {}

  @Get('accounts')
  @RequirePermissions('agency.social.read')
  accounts(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query('clientId') clientId?: string) {
    return this.social.accounts(t, u, clientId && /^[0-9a-f-]{36}$/i.test(clientId) ? clientId : undefined);
  }

  @Post('accounts')
  @RequirePermissions('agency.social.manage')
  createAccount(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: SocialAccountDto, @Req() req: RequestWithUser) {
    return this.social.createAccount(t, u, dto, requestMeta(req));
  }

  @Patch('accounts/:id')
  @RequirePermissions('agency.social.manage')
  updateAccount(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SocialAccountDto, @Req() req: RequestWithUser) {
    return this.social.updateAccount(t, u, id, dto, requestMeta(req));
  }

  @Delete('accounts/:id')
  @RequirePermissions('agency.social.manage')
  removeAccount(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.social.removeAccount(t, u, id, requestMeta(req));
  }

  @Get('posts')
  @RequirePermissions('agency.social.read')
  posts(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListPostsQuery) {
    return this.social.posts(t, u, q);
  }

  @Get('posts/:id')
  @RequirePermissions('agency.social.read')
  post(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.social.getPost(t, u, id);
  }

  @Post('posts')
  @RequirePermissions('agency.social.write')
  createPost(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: PostDto, @Req() req: RequestWithUser) {
    return this.social.createPost(t, u, dto, requestMeta(req));
  }

  @Patch('posts/:id')
  @RequirePermissions('agency.social.write')
  updatePost(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PostDto, @Req() req: RequestWithUser) {
    return this.social.updatePost(t, u, id, dto, requestMeta(req));
  }

  @Delete('posts/:id')
  @RequirePermissions('agency.social.write')
  removePost(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.social.removePost(t, u, id, requestMeta(req));
  }

  /** Each step checks its own permission (write / approve / manage). */
  @Post('posts/:id/action')
  @RequirePermissions('agency.social.read')
  act(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PostActionDto, @Req() req: RequestWithUser) {
    return this.social.act(t, u, id, dto, requestMeta(req));
  }

  @Put('posts/:id/metrics')
  @RequirePermissions('agency.social.manage')
  metrics(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PostMetricsDto, @Req() req: RequestWithUser) {
    return this.social.recordMetrics(t, u, id, dto, requestMeta(req));
  }
}

// ── Creatives ─────────────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency/creatives')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyCreativesController {
  constructor(private readonly creative: CreativeService) {}

  @Get()
  @RequirePermissions('agency.creative.read')
  list(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListAssetsQuery) {
    return this.creative.list(t, u, q);
  }

  @Get(':id')
  @RequirePermissions('agency.creative.read')
  get(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.creative.get(t, u, id);
  }

  @Post()
  @RequirePermissions('agency.creative.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: AssetDto, @Req() req: RequestWithUser) {
    return this.creative.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('agency.creative.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AssetDto, @Req() req: RequestWithUser) {
    return this.creative.update(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('agency.creative.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.creative.remove(t, u, id, requestMeta(req));
  }

  @Post(':id/versions')
  @ApiConsumes('multipart/form-data')
  @RequirePermissions('agency.creative.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_CREATIVE_BYTES, files: 1 } }))
  upload(
    @Tenant() t: TenantContext,
    @CurrentUser() u: AuthUser,
    @Param('id', ID) id: string,
    @UploadedFile() file: Upload | undefined,
    @Body() dto: VersionDto,
    @Req() req: RequestWithUser,
  ) {
    return this.creative.uploadVersion(t, u, id, file, dto.note, requestMeta(req));
  }

  /** Submit / approve / request changes / comment — each checks its own permission. */
  @Post(':id/review')
  @RequirePermissions('agency.creative.read')
  review(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ReviewDto, @Req() req: RequestWithUser) {
    return this.creative.review(t, u, id, dto, requestMeta(req));
  }
}

@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency/files')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyFilesController {
  constructor(private readonly creative: CreativeService) {}

  @Get(':id/download')
  @RequirePermissions('agency.creative.read')
  async download(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser, @Res() res: Response) {
    const { file, data } = await this.creative.download(t, u, id, requestMeta(req));
    sendFile(res, file, data, true);
  }
}

/** Signed-URL access for <img>/<video> previews and portal downloads (no session needed). */
@ApiTags('agency')
@Controller('agency/files')
export class AgencyFileLinkController {
  constructor(private readonly creative: CreativeService) {}

  @Public()
  @Get(':id/raw')
  async raw(@Param('id', ID) id: string, @Query() q: SignedFileQuery, @Res() res: Response) {
    const { file, data } = await this.creative.signed(id, q.exp, q.sig);
    sendFile(res, file, data, q.dl === '1');
  }
}

// ── Projects & tasks ──────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyWorkController {
  constructor(private readonly work: WorkService) {}

  @Get('projects')
  @RequirePermissions('operations.project.read')
  projects(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListProjectsQuery) {
    return this.work.projects(t, u, q);
  }

  @Post('projects')
  @RequirePermissions('operations.project.manage')
  createProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ProjectDto, @Req() req: RequestWithUser) {
    return this.work.createProject(t, u, dto, requestMeta(req));
  }

  @Patch('projects/:id')
  @RequirePermissions('operations.project.manage')
  updateProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProjectDto, @Req() req: RequestWithUser) {
    return this.work.updateProject(t, u, id, dto, requestMeta(req));
  }

  @Delete('projects/:id')
  @RequirePermissions('operations.project.manage')
  removeProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.work.removeProject(t, u, id, requestMeta(req));
  }

  @Get('tasks')
  @RequirePermissions('operations.task.read')
  tasks(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListTasksQuery) {
    return this.work.tasks(t, u, q);
  }

  @Get('people')
  @RequirePermissions('operations.task.read')
  people(@Tenant() t: TenantContext) {
    return this.work.people(t);
  }

  @Post('tasks')
  @RequirePermissions('operations.task.manage')
  createTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: TaskDto, @Req() req: RequestWithUser) {
    return this.work.createTask(t, u, dto, requestMeta(req));
  }

  @Patch('tasks/:id')
  @RequirePermissions('operations.task.manage')
  updateTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TaskDto, @Req() req: RequestWithUser) {
    return this.work.updateTask(t, u, id, dto, requestMeta(req));
  }

  @Delete('tasks/:id')
  @RequirePermissions('operations.task.manage')
  removeTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.work.removeTask(t, u, id, requestMeta(req));
  }
}

// ── Team ──────────────────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency/team')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyTeamController {
  constructor(private readonly team: TeamService) {}

  @Get()
  @RequirePermissions('agency.team.read')
  list(@Tenant() t: TenantContext) {
    return this.team.list(t);
  }

  @Get('options')
  @RequirePermissions('agency.dashboard.view')
  options(@Tenant() t: TenantContext) {
    return this.team.options(t);
  }

  @Post()
  @RequirePermissions('agency.team.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: MemberDto, @Req() req: RequestWithUser) {
    return this.team.create(t, u, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('agency.team.manage')
  update(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: MemberDto, @Req() req: RequestWithUser) {
    return this.team.update(t, u, id, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('agency.team.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.team.remove(t, u, id, requestMeta(req));
  }
}

// ── Budget & expenses ─────────────────────────────────────────────────────────
@ApiTags('agency')
@ApiBearerAuth()
@Controller('agency')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(ADVERTISING)
export class AgencyBudgetController {
  constructor(private readonly budget: BudgetService) {}

  @Get('budget')
  @RequirePermissions('agency.budget.read')
  overview(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    return this.budget.overview(t, u, q);
  }

  @Get('expenses')
  @RequirePermissions('agency.budget.read')
  expenses(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListExpensesQuery) {
    return this.budget.expenses(t, u, q);
  }

  @Post('expenses')
  @RequirePermissions('agency.budget.manage')
  create(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: ExpenseDto, @Req() req: RequestWithUser) {
    return this.budget.createExpense(t, u, dto, requestMeta(req));
  }

  @Delete('expenses/:id')
  @RequirePermissions('agency.budget.manage')
  remove(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.budget.removeExpense(t, u, id, requestMeta(req));
  }
}

