import { Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SuperAdminGuard } from '../admin/super-admin.guard';
import { CurrentUser } from '../common/decorators';
import { AuthUser, RequestWithUser, requestMeta } from '../common/types';
import { OsConfigService } from './os-config.service';
import { CreateModuleDto, ModulesQuery, PreviewQuery, PublishDto, RevisionDto, SaveDraftDto, SetEnabledDto, UpdateModuleDto, UpgradeDto } from './os-config.dto';

const ID = new ParseUUIDPipe();

/**
 * OS Configuration Manager: Drawlead platform Super Admins only (checked on
 * every route by SuperAdminGuard, never just hidden in the UI).
 */
@ApiTags('os-config')
@ApiBearerAuth()
@Controller('admin/os-config')
@UseGuards(SuperAdminGuard)
export class OsConfigController {
  constructor(private readonly svc: OsConfigService) {}

  @Get('meta')
  meta(@Query('category') category?: string) {
    return this.svc.meta(typeof category === 'string' ? category : undefined);
  }

  @Get('categories')
  categories() {
    return this.svc.categories();
  }

  @Get('categories/:slug/subcategories')
  subcategories(@Param('slug') slug: string) {
    return this.svc.subcategories(slug);
  }

  // ── Operation library ──
  @Get('modules')
  modules(@Query() q: ModulesQuery) {
    return this.svc.modules(q.category, q.archived === '1');
  }

  @Post('modules')
  createModule(@Body() dto: CreateModuleDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.createModule(dto, u, requestMeta(req));
  }

  @Patch('modules/:id')
  updateModule(@Param('id', ID) id: string, @Body() dto: UpdateModuleDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.updateModule(id, dto, u, requestMeta(req));
  }

  @Delete('modules/:id')
  archiveModule(@Param('id', ID) id: string, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.archiveModule(id, u, requestMeta(req));
  }

  @Post('modules/:id/restore')
  restoreModule(@Param('id', ID) id: string, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.restoreModule(id, u, requestMeta(req));
  }

  // ── One sub-category's configuration ──
  @Get('configurations/:industryKey')
  configuration(@Param('industryKey') key: string) {
    return this.svc.configuration(key);
  }

  @Put('configurations/:industryKey/draft')
  saveDraft(@Param('industryKey') key: string, @Body() dto: SaveDraftDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.saveDraft(key, dto, u, requestMeta(req));
  }

  @Post('configurations/:industryKey/publish')
  publish(@Param('industryKey') key: string, @Body() dto: PublishDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.publish(key, dto, u, requestMeta(req));
  }

  @Post('configurations/:industryKey/discard')
  discard(@Param('industryKey') key: string, @Body() dto: RevisionDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.discard(key, dto, u, requestMeta(req));
  }

  @Get('configurations/:industryKey/preview')
  preview(@Param('industryKey') key: string, @Query() q: PreviewQuery) {
    return this.svc.preview(key, q.source, q.role);
  }

  @Get('configurations/:industryKey/versions')
  versions(@Param('industryKey') key: string) {
    return this.svc.versions(key);
  }

  @Get('configurations/:industryKey/versions/:version')
  version(@Param('industryKey') key: string, @Param('version', ParseIntPipe) version: number) {
    return this.svc.version(key, version);
  }

  @Post('configurations/:industryKey/versions/:version/restore')
  restore(@Param('industryKey') key: string, @Param('version', ParseIntPipe) version: number, @Body() dto: RevisionDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.restore(key, version, dto, u, requestMeta(req));
  }

  /** Turns the OS on or off for every workspace on this sub-category. */
  @Patch('configurations/:industryKey/enabled')
  setEnabled(@Param('industryKey') key: string, @Body() dto: SetEnabledDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.setEnabled(key, dto.enabled, u, requestMeta(req));
  }

  /** Businesses on this OS and the version each is pinned to. */
  @Get('configurations/:industryKey/businesses')
  businesses(@Param('industryKey') key: string) {
    return this.svc.businesses(key);
  }

  @Post('configurations/:industryKey/upgrade')
  upgrade(@Param('industryKey') key: string, @Body() dto: UpgradeDto, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.svc.upgrade(key, dto.businessIds, u, requestMeta(req));
  }

  @Get('configurations/:industryKey/history')
  history(@Param('industryKey') key: string) {
    return this.svc.history(key);
  }
}
