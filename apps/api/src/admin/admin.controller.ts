import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { AdminDirectoryService } from './admin-directory.service';
import { AdminIndustriesService } from './admin-industries.service';
import { SuperAdminGuard } from './super-admin.guard';
import { PlatformCan } from './platform-access';
import { CurrentUser } from '../common/decorators';
import { AuthUser, RequestWithUser, requestMeta } from '../common/types';
import {
  AccountStatusDto,
  AdminListQuery,
  UserListQuery,
  BusinessStatusDto,
  CreateIndustryDto,
  ReviewSignupDto,
  UpdateIndustryDto,
  UserStatusDto,
} from './admin.dto';

const ID = new ParseUUIDPipe();

/**
 * Platform administration (Level 1). Every route requires a platform Super
 * Admin (SuperAdminGuard re-checks the JWT's isSuperAdmin claim, which is only
 * issued from users.isSuperAdmin); the services validate each target record.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(SuperAdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly directory: AdminDirectoryService,
    private readonly industryAdmin: AdminIndustriesService,
  ) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  // ── Signups ──
  @Get('signups')
  signups() {
    return this.admin.listSignups();
  }

  @Patch('signups/:id/review')
  @PlatformCan('customers')
  reviewSignup(@CurrentUser() actor: AuthUser, @Param('id', ID) id: string, @Body() dto: ReviewSignupDto, @Req() req: RequestWithUser) {
    return this.admin.reviewSignup(actor.id, id, dto, requestMeta(req));
  }

  // ── Accounts ──
  @Get('accounts')
  accounts(@Query() q: AdminListQuery) {
    return this.directory.listAccounts(q);
  }

  @Get('accounts/:id')
  account(@Param('id', ID) id: string) {
    return this.directory.accountDetail(id);
  }

  @Patch('accounts/:id/status')
  @PlatformCan('customers')
  accountStatus(@CurrentUser() actor: AuthUser, @Param('id', ID) id: string, @Body() dto: AccountStatusDto, @Req() req: RequestWithUser) {
    return this.directory.setAccountStatus(actor.id, id, dto, requestMeta(req));
  }

  // ── Businesses ──
  @Get('businesses')
  businesses(@Query() q: AdminListQuery) {
    return this.directory.listBusinesses(q);
  }

  @Get('businesses/:id')
  business(@Param('id', ID) id: string) {
    return this.directory.businessDetail(id);
  }

  @Patch('businesses/:id/status')
  @PlatformCan('customers')
  businessStatus(@CurrentUser() actor: AuthUser, @Param('id', ID) id: string, @Body() dto: BusinessStatusDto, @Req() req: RequestWithUser) {
    return this.directory.setBusinessStatus(actor.id, id, dto, requestMeta(req));
  }

  // ── Users ──
  @Get('users')
  users(@Query() q: UserListQuery) {
    return this.directory.listUsers(q);
  }

  @Patch('users/:id/status')
  @PlatformCan('customers')
  userStatus(@CurrentUser() actor: AuthUser, @Param('id', ID) id: string, @Body() dto: UserStatusDto, @Req() req: RequestWithUser) {
    return this.directory.setUserStatus(actor.id, id, dto, requestMeta(req));
  }

  /** Permanently deletes a user and the workspaces they own. */
  @Delete('users/:id')
  @PlatformCan('customers.delete')
  @HttpCode(204)
  async deleteUser(@CurrentUser() actor: AuthUser, @Param('id', ID) id: string): Promise<void> {
    await this.admin.deleteUser(actor.id, id);
  }

  // ── Industries ──
  @Get('industries')
  industries() {
    return this.industryAdmin.list();
  }

  @Post('industries')
  createIndustry(@CurrentUser() actor: AuthUser, @Body() dto: CreateIndustryDto, @Req() req: RequestWithUser) {
    return this.industryAdmin.create(actor.id, dto, requestMeta(req));
  }

  @Patch('industries/:key')
  updateIndustry(@CurrentUser() actor: AuthUser, @Param('key') key: string, @Body() dto: UpdateIndustryDto, @Req() req: RequestWithUser) {
    return this.industryAdmin.update(actor.id, key, dto, requestMeta(req));
  }
}
