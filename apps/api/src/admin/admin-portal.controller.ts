import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminPortalService } from './admin-portal.service';
import { SuperAdminGuard } from './super-admin.guard';
import { PlatformCan } from './platform-access';
import { CurrentUser } from '../common/decorators';
import { AuthUser, RequestWithUser, requestMeta } from '../common/types';
import {
  CreateRoleTemplateDto,
  CreateStaffDto,
  ModuleOverridesDto,
  PlanDto,
  RoleTemplateDto,
  SubscriptionDto,
  UpdateStaffDto,
} from './admin-portal.dto';

const ID = new ParseUUIDPipe();

/** Super Admin portal: board, plans, subscriptions, modules, role templates, staff. */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(SuperAdminGuard)
export class AdminPortalController {
  constructor(private readonly portal: AdminPortalService) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.portal.me(user.id);
  }

  @Get('board')
  board() {
    return this.portal.board();
  }

  // ── Plans & subscriptions ──
  @Get('plans')
  plans() {
    return this.portal.listPlans();
  }

  @Post('plans')
  @PlatformCan('billing')
  createPlan(@CurrentUser() u: AuthUser, @Body() dto: PlanDto, @Req() req: RequestWithUser) {
    return this.portal.createPlan(u.id, dto, requestMeta(req));
  }

  @Put('plans/:id')
  @PlatformCan('billing')
  updatePlan(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: PlanDto, @Req() req: RequestWithUser) {
    return this.portal.updatePlan(u.id, id, dto, requestMeta(req));
  }

  @Delete('plans/:id')
  @HttpCode(204)
  @PlatformCan('billing')
  async deletePlan(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser): Promise<void> {
    await this.portal.deletePlan(u.id, id, requestMeta(req));
  }

  @Patch('businesses/:id/subscription')
  @PlatformCan('billing')
  subscription(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: SubscriptionDto, @Req() req: RequestWithUser) {
    return this.portal.setSubscription(u.id, id, dto, requestMeta(req));
  }

  // ── Modules ──
  @Get('modules')
  modules() {
    return this.portal.moduleCatalog();
  }

  @Get('businesses/:id/modules')
  businessModules(@Param('id', ID) id: string) {
    return this.portal.businessModules(id);
  }

  @Put('businesses/:id/modules')
  @PlatformCan('catalog')
  setBusinessModules(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: ModuleOverridesDto, @Req() req: RequestWithUser) {
    return this.portal.setBusinessModules(u.id, id, dto, requestMeta(req));
  }

  // ── Customer role templates ──
  @Get('role-templates')
  roleTemplates() {
    return this.portal.listRoleTemplates();
  }

  @Get('role-templates/:id')
  roleTemplate(@Param('id', ID) id: string) {
    return this.portal.roleTemplate(id);
  }

  @Post('role-templates')
  @PlatformCan('catalog')
  createRoleTemplate(@CurrentUser() u: AuthUser, @Body() dto: CreateRoleTemplateDto, @Req() req: RequestWithUser) {
    return this.portal.createRoleTemplate(u.id, dto, requestMeta(req));
  }

  @Put('role-templates/:id')
  @PlatformCan('catalog')
  updateRoleTemplate(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: RoleTemplateDto, @Req() req: RequestWithUser) {
    return this.portal.updateRoleTemplate(u.id, id, dto, requestMeta(req));
  }

  @Post('role-templates/:id/apply')
  @PlatformCan('catalog')
  applyRoleTemplate(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Req() req: RequestWithUser) {
    return this.portal.applyRoleTemplate(u.id, id, requestMeta(req));
  }

  // ── Platform staff ──
  @Get('staff')
  staff() {
    return this.portal.listStaff();
  }

  @Post('staff')
  @PlatformCan('staff')
  createStaff(@CurrentUser() u: AuthUser, @Body() dto: CreateStaffDto, @Req() req: RequestWithUser) {
    return this.portal.createStaff(u.id, dto, requestMeta(req));
  }

  @Patch('staff/:id')
  @PlatformCan('staff')
  updateStaff(@CurrentUser() u: AuthUser, @Param('id', ID) id: string, @Body() dto: UpdateStaffDto, @Req() req: RequestWithUser) {
    return this.portal.updateStaff(u.id, id, dto, requestMeta(req));
  }
}
