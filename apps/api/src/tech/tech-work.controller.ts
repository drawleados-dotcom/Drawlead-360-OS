import {
  Body, Controller, Delete, ForbiddenException, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { TECH } from '../common/products';
import { MAX_FILE_BYTES, UploadedFile as Upload } from '../real-estate/storage';
import { TechAccess } from './tech-access';
import { TechCrmService } from './tech-crm.service';
import { TechLeadsService } from './tech-leads.service';
import { TechProjectsService } from './tech-projects.service';
import { TechTasksService } from './tech-tasks.service';
import { TechRecordsService } from './tech-records.service';
import { TechDashboardService } from './tech-dashboard.service';
import {
  ActivityQuery, AddressDto, CommentDto, ContactDto, ConvertLeadDto, CreateActivityDto, CreateAddressDto, CreateContactDto, CreateCustomerDto, CreateLeadDto,
  CreateProjectDto, CreateTaskDto, CustomerDto, EntityQuery, FollowUpDto, LeadDto, ListCustomersQuery, ListLeadsQuery, ListProjectsQuery, ListTasksQuery,
  PageQuery, ProjectDto, ProjectMemberDto, RangeQuery, RejectLeadDto, TaskDto, UpdateFollowUpDto,
} from './tech-work.dto';

const ID = new ParseUUIDPipe();

/**
 * Computer & Programming OS, Phase 2: dashboard, CRM, leads, projects, tasks,
 * and the notes / history / files shared by those records. Product-gated;
 * every route checks a tech.* permission and the services apply the data scope.
 */
@ApiTags('tech')
@ApiBearerAuth()
@Controller('tech')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TECH)
export class TechWorkController {
  constructor(
    private readonly access: TechAccess,
    private readonly crm: TechCrmService,
    private readonly leads: TechLeadsService,
    private readonly projects: TechProjectsService,
    private readonly tasks: TechTasksService,
    private readonly records: TechRecordsService,
    private readonly dashboard: TechDashboardService,
  ) {}

  /** For pickers used by several modules: any one of the permissions will do. */
  private any(t: TenantContext, u: AuthUser, perms: string[]) {
    if (!perms.some((p) => this.access.can(t, u, p))) throw new ForbiddenException(`Missing permission: one of ${perms.join(', ')}`);
  }

  // ── Dashboard & people ──────────────────────────────────────────────────────
  @Get('dashboard')
  @RequirePermissions('tech.dashboard.view')
  getDashboard(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.dashboard.get(t, u);
  }

  @Get('people')
  @RequirePermissions('tech.dashboard.view')
  people(@Tenant() t: TenantContext) {
    return this.access.people(t);
  }

  // ── Customers ───────────────────────────────────────────────────────────────
  @Get('customers')
  @RequirePermissions('tech.customer.read')
  listCustomers(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListCustomersQuery) {
    return this.crm.list(t, u, q);
  }

  @Get('customers/options')
  @RequirePermissions('tech.dashboard.view')
  customerOptions(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: PageQuery) {
    this.any(t, u, ['tech.customer.read', 'tech.project.create', 'tech.project.update', 'tech.lead.update']);
    return this.crm.options(t, u, q.q);
  }

  @Post('customers')
  @RequirePermissions('tech.customer.create')
  createCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateCustomerDto, @Req() req: RequestWithUser) {
    return this.crm.create(t, u, dto, requestMeta(req));
  }

  @Get('customers/:id')
  @RequirePermissions('tech.customer.read')
  getCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.crm.get(t, u, id);
  }

  @Patch('customers/:id')
  @RequirePermissions('tech.customer.update')
  updateCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CustomerDto, @Req() req: RequestWithUser) {
    return this.crm.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('customers/:id')
  @RequirePermissions('tech.customer.delete')
  removeCustomer(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.crm.remove(t, u, id, requestMeta(req));
  }

  @Post('customers/:id/contacts')
  @RequirePermissions('tech.customer.update')
  addContact(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CreateContactDto) {
    return this.crm.addContact(t, u, id, dto);
  }

  @Patch('contacts/:id')
  @RequirePermissions('tech.customer.update')
  updateContact(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ContactDto) {
    return this.crm.updateContact(t, u, id, dto);
  }

  @Delete('contacts/:id')
  @RequirePermissions('tech.customer.update')
  removeContact(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.crm.removeContact(t, u, id);
  }

  @Post('customers/:id/addresses')
  @RequirePermissions('tech.customer.update')
  addAddress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CreateAddressDto) {
    return this.crm.addAddress(t, u, id, dto);
  }

  @Patch('addresses/:id')
  @RequirePermissions('tech.customer.update')
  updateAddress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: AddressDto) {
    return this.crm.updateAddress(t, u, id, dto);
  }

  @Delete('addresses/:id')
  @RequirePermissions('tech.customer.update')
  removeAddress(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.crm.removeAddress(t, u, id);
  }

  // ── Leads ───────────────────────────────────────────────────────────────────
  @Get('leads')
  @RequirePermissions('tech.lead.read')
  listLeads(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListLeadsQuery) {
    return this.leads.list(t, u, q);
  }

  @Get('leads/analytics')
  @RequirePermissions('tech.lead.read')
  leadAnalytics(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: RangeQuery) {
    return this.leads.analytics(t, u, q);
  }

  @Get('leads/sources')
  @RequirePermissions('tech.lead.read')
  leadSources(@Tenant() t: TenantContext) {
    return this.leads.sources(t);
  }

  @Post('leads')
  @RequirePermissions('tech.lead.create')
  createLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateLeadDto, @Req() req: RequestWithUser) {
    return this.leads.create(t, u, dto, requestMeta(req));
  }

  @Get('leads/:id')
  @RequirePermissions('tech.lead.read')
  getLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.leads.get(t, u, id);
  }

  @Patch('leads/:id')
  @RequirePermissions('tech.lead.update')
  updateLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: LeadDto, @Req() req: RequestWithUser) {
    return this.leads.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('leads/:id')
  @RequirePermissions('tech.lead.delete')
  removeLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.leads.remove(t, u, id, requestMeta(req));
  }

  @Post('leads/:id/follow-ups')
  @RequirePermissions('tech.lead.update')
  addFollowUp(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: FollowUpDto) {
    return this.leads.addFollowUp(t, u, id, dto);
  }

  @Patch('follow-ups/:id')
  @RequirePermissions('tech.lead.update')
  updateFollowUp(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateFollowUpDto) {
    return this.leads.updateFollowUp(t, u, id, dto);
  }

  @Post('leads/:id/convert')
  @RequirePermissions('tech.lead.update')
  convertLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ConvertLeadDto, @Req() req: RequestWithUser) {
    return this.leads.convert(t, u, id, dto, requestMeta(req));
  }

  @Post('leads/:id/reject')
  @RequirePermissions('tech.lead.update')
  rejectLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RejectLeadDto, @Req() req: RequestWithUser) {
    return this.leads.reject(t, u, id, dto, requestMeta(req));
  }

  @Post('leads/:id/reopen')
  @RequirePermissions('tech.lead.update')
  reopenLead(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.leads.reopen(t, u, id, requestMeta(req));
  }

  // ── Projects ────────────────────────────────────────────────────────────────
  @Get('projects')
  @RequirePermissions('tech.project.read')
  listProjects(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListProjectsQuery) {
    return this.projects.list(t, u, q);
  }

  @Get('projects/options')
  @RequirePermissions('tech.dashboard.view')
  projectOptions(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    this.any(t, u, ['tech.project.read', 'tech.task.read']);
    return this.projects.options(t, u);
  }

  @Post('projects')
  @RequirePermissions('tech.project.create')
  createProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateProjectDto, @Req() req: RequestWithUser) {
    return this.projects.create(t, u, dto, requestMeta(req));
  }

  @Get('projects/:id')
  @RequirePermissions('tech.project.read')
  getProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.projects.get(t, u, id);
  }

  @Patch('projects/:id')
  @RequirePermissions('tech.project.update')
  updateProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProjectDto, @Req() req: RequestWithUser) {
    return this.projects.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('projects/:id')
  @RequirePermissions('tech.project.delete')
  removeProject(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.projects.remove(t, u, id, requestMeta(req));
  }

  @Post('projects/:id/members')
  @RequirePermissions('tech.project.update')
  addMember(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ProjectMemberDto) {
    return this.projects.addMember(t, u, id, dto);
  }

  @Delete('projects/:id/members/:userId')
  @RequirePermissions('tech.project.update')
  removeMember(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Param('userId', ID) userId: string) {
    return this.projects.removeMember(t, u, id, userId);
  }

  // ── Tasks ───────────────────────────────────────────────────────────────────
  @Get('tasks')
  @RequirePermissions('tech.task.read')
  listTasks(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ListTasksQuery) {
    return this.tasks.list(t, u, q);
  }

  @Post('tasks')
  @RequirePermissions('tech.task.create')
  createTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateTaskDto, @Req() req: RequestWithUser) {
    return this.tasks.create(t, u, dto, requestMeta(req));
  }

  @Get('tasks/:id')
  @RequirePermissions('tech.task.read')
  getTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.tasks.get(t, u, id);
  }

  @Patch('tasks/:id')
  @RequirePermissions('tech.task.update')
  updateTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: TaskDto, @Req() req: RequestWithUser) {
    return this.tasks.update(t, u, id, dto, requestMeta(req));
  }

  @Delete('tasks/:id')
  @RequirePermissions('tech.task.delete')
  removeTask(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.tasks.remove(t, u, id, requestMeta(req));
  }

  @Post('tasks/:id/comments')
  @RequirePermissions('tech.task.update')
  addComment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CommentDto) {
    return this.tasks.addComment(t, u, id, dto);
  }

  @Patch('comments/:id')
  @RequirePermissions('tech.task.update')
  updateComment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: CommentDto) {
    return this.tasks.updateComment(t, u, id, dto);
  }

  @Delete('comments/:id')
  @RequirePermissions('tech.task.update')
  removeComment(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.tasks.removeComment(t, u, id);
  }

  // ── Notes, communication records, history & attachments ────────────────────
  // Read / update permission of the record's module is checked in the service.
  @Get('activities')
  @RequirePermissions('tech.dashboard.view')
  activities(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: ActivityQuery) {
    return this.records.activities(t, u, q);
  }

  @Post('activities')
  @RequirePermissions('tech.dashboard.view')
  addActivity(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: CreateActivityDto) {
    return this.records.addActivity(t, u, dto);
  }

  @Delete('activities/:id')
  @RequirePermissions('tech.dashboard.view')
  removeActivity(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string) {
    return this.records.removeActivity(t, u, id);
  }

  @Get('attachments')
  @RequirePermissions('tech.dashboard.view')
  files(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: EntityQuery) {
    return this.records.files(t, u, q);
  }

  @Post('attachments')
  @RequirePermissions('tech.dashboard.view')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }))
  upload(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Query() q: EntityQuery, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    return this.records.upload(t, u, q, file, requestMeta(req));
  }

  @Delete('attachments/:id')
  @RequirePermissions('tech.dashboard.view')
  removeFile(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.records.removeFile(t, u, id, requestMeta(req));
  }
}
