import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { ProjectsService } from './projects.service';
import { TasksService } from './tasks.service';
import { InventoryService } from './inventory.service';
import {
  CreateItemDto,
  CreateMilestoneDto,
  CreateMovementDto,
  CreateProjectDto,
  CreateTaskDto,
  ListMovementsQuery,
  ListProjectsQuery,
  ListTasksQuery,
  UpdateItemDto,
  UpdateMilestoneDto,
  UpdateProjectDto,
  UpdateTaskDto,
} from './operations.dto';

@ApiTags('operations')
@ApiBearerAuth()
@Controller('operations')
@UseGuards(TenantGuard, PermissionsGuard)
export class OperationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly projects: ProjectsService,
    private readonly tasks: TasksService,
    private readonly inventory: InventoryService,
  ) {}

  @Get('overview')
  @RequirePermissions('operations.dashboard.view')
  async overview(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    const businessId = tenant.businessId;
    const now = new Date();
    const [byStatus, openTasks, overdueTasks, myTasks, items, upcoming] = await Promise.all([
      this.prisma.project.groupBy({ by: ['status'], where: { businessId }, _count: { _all: true } }),
      this.prisma.task.count({ where: { businessId, status: { not: 'DONE' } } }),
      this.prisma.task.count({ where: { businessId, status: { not: 'DONE' }, dueDate: { lt: now } } }),
      this.prisma.task.count({ where: { businessId, status: { not: 'DONE' }, assigneeUserId: user.id } }),
      this.prisma.inventoryItem.findMany({
        where: { businessId, isActive: true, reorderLevel: { gt: 0 } },
        select: { id: true, name: true, quantity: true, reorderLevel: true, unit: true },
      }),
      this.prisma.milestone.findMany({
        where: { businessId, status: { not: 'DONE' }, dueDate: { not: null } },
        orderBy: { dueDate: 'asc' },
        take: 6,
        include: { project: { select: { id: true, name: true, code: true } } },
      }),
    ]);
    const projects: Record<string, number> = {};
    for (const row of byStatus) projects[row.status] = row._count._all;
    const lowStock = items.filter((i) => i.quantity <= i.reorderLevel);
    return {
      projects,
      tasks: { open: openTasks, overdue: overdueTasks, mine: myTasks },
      lowStock,
      upcomingMilestones: upcoming,
    };
  }

  /**
   * Staff who can be assigned tasks / manage projects (active members, excluding
   * client-portal users). Lighter than /memberships, which needs member.manage.
   */
  @Get('people')
  @RequirePermissions('operations.task.read')
  async people(@Tenant() tenant: TenantContext) {
    const memberships = await this.prisma.membership.findMany({
      where: {
        accountId: tenant.accountId,
        status: 'ACTIVE',
        OR: [{ businessId: tenant.businessId }, { businessId: null }],
        NOT: { role: { slug: 'client' } },
      },
      select: { user: { select: { id: true, firstName: true, lastName: true } } },
    });
    const seen = new Map<string, { id: string; firstName: string; lastName: string }>();
    for (const m of memberships) seen.set(m.user.id, m.user);
    return [...seen.values()].sort((a, b) => a.firstName.localeCompare(b.firstName));
  }

  // ── Projects ───────────────────────────────────────────────────────────────
  @Get('projects')
  @RequirePermissions('operations.project.read')
  listProjects(@Tenant() tenant: TenantContext, @Query() query: ListProjectsQuery) {
    return this.projects.list(tenant, query);
  }

  @Get('projects/:id')
  @RequirePermissions('operations.project.read')
  getProject(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.get(tenant, id);
  }

  @Post('projects')
  @RequirePermissions('operations.project.manage')
  createProject(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateProjectDto,
    @Req() req: RequestWithUser,
  ) {
    return this.projects.create(tenant, user, dto, requestMeta(req));
  }

  @Patch('projects/:id')
  @RequirePermissions('operations.project.manage')
  updateProject(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(tenant, id, dto);
  }

  @Delete('projects/:id')
  @RequirePermissions('operations.project.manage')
  removeProject(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUser,
  ) {
    return this.projects.remove(tenant, user, id, requestMeta(req));
  }

  @Post('projects/:id/milestones')
  @RequirePermissions('operations.project.manage')
  addMilestone(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.projects.addMilestone(tenant, id, dto);
  }

  @Patch('milestones/:id')
  @RequirePermissions('operations.project.manage')
  updateMilestone(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMilestoneDto,
  ) {
    return this.projects.updateMilestone(tenant, id, dto);
  }

  @Delete('milestones/:id')
  @RequirePermissions('operations.project.manage')
  removeMilestone(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.projects.removeMilestone(tenant, id);
  }

  // ── Tasks ──────────────────────────────────────────────────────────────────
  @Get('tasks')
  @RequirePermissions('operations.task.read')
  listTasks(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Query() query: ListTasksQuery,
  ) {
    return this.tasks.list(tenant, user, query);
  }

  @Post('tasks')
  @RequirePermissions('operations.task.manage')
  createTask(@Tenant() tenant: TenantContext, @Body() dto: CreateTaskDto) {
    return this.tasks.create(tenant, dto);
  }

  @Patch('tasks/:id')
  @RequirePermissions('operations.task.manage')
  updateTask(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasks.update(tenant, id, dto);
  }

  @Delete('tasks/:id')
  @RequirePermissions('operations.task.manage')
  removeTask(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.tasks.remove(tenant, id);
  }

  // ── Inventory / materials ──────────────────────────────────────────────────
  @Get('inventory/items')
  @RequirePermissions('operations.inventory.read')
  listItems(@Tenant() tenant: TenantContext, @Query('q') q?: string) {
    return this.inventory.listItems(tenant, q);
  }

  @Post('inventory/items')
  @RequirePermissions('operations.inventory.manage')
  createItem(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateItemDto,
  ) {
    return this.inventory.createItem(tenant, user, dto);
  }

  @Patch('inventory/items/:id')
  @RequirePermissions('operations.inventory.manage')
  updateItem(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.inventory.updateItem(tenant, id, dto);
  }

  @Get('inventory/movements')
  @RequirePermissions('operations.inventory.read')
  listMovements(@Tenant() tenant: TenantContext, @Query() query: ListMovementsQuery) {
    return this.inventory.listMovements(tenant, query);
  }

  @Post('inventory/movements')
  @RequirePermissions('operations.inventory.manage')
  createMovement(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMovementDto,
  ) {
    return this.inventory.createMovement(tenant, user, dto);
  }
}
