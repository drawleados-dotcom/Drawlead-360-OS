import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '../common/decorators';
import { AuthUser, RequestWithUser, requestMeta } from '../common/types';
import { SuperAdminGuard } from '../admin/super-admin.guard';
import { PlatformCan } from '../admin/platform-access';
import { EventsService } from './events.service';
import { EventLeadSyncService } from './event-lead-sync.service';
import {
  DeviceDto,
  EventListQuery,
  EventRegistrationDto,
  HostsDto,
  LeadSyncConfigDto,
  LoginMessageDto,
  LoginMessageSentDto,
  OpenPreviewDto,
  PreviewFailedDto,
  PreviewSessionDto,
  RegistrationPageDto,
  RegistrationRefDto,
  ReleaseDto,
  ScheduleDto,
} from './events.dto';

const ID = new ParseUUIDPipe();

/** Open to visitors: the registration tablet and the preview link sent on WhatsApp. */
@ApiTags('events')
@Controller('events/:eventKey')
export class EventsPublicController {
  constructor(private readonly events: EventsService) {}

  /** Host numbers the registration popup offers (never the names). */
  @Public()
  @Get('host-numbers')
  hostNumbers(@Param('eventKey') eventKey: string) {
    return this.events.hostNumbers(eventKey);
  }

  /** Creates the visitor's workspace, numbers it and queues it. Returns no session. */
  @Public()
  @Post('registrations')
  register(@Param('eventKey') eventKey: string, @Body() dto: EventRegistrationDto, @Req() req: RequestWithUser) {
    return this.events.register(eventKey, dto, requestMeta(req));
  }

  /** Preview link (/{event}/{industry}/{customer}/{code}?k=…): a session for that customer's workspace. */
  @Public()
  @Post('preview-session')
  @HttpCode(200)
  previewSession(@Param('eventKey') eventKey: string, @Body() dto: PreviewSessionDto, @Req() req: RequestWithUser) {
    return this.events.previewSession(eventKey, dto, requestMeta(req));
  }
}

/** Public: the custom tablet URL /event/{slug} looks up its event here. */
@ApiTags('events')
@Controller('event-pages')
export class EventPagesController {
  constructor(private readonly events: EventsService) {}

  @Public()
  @Get(':slug')
  resolve(@Param('slug') slug: string) {
    return this.events.resolveRegistrationPage(slug);
  }
}

/**
 * Event screens (main display, manual-preview laptop) and Super Admin event
 * management. The screens run signed in as a platform Super Admin whose role
 * can manage customers; reading registrations and the queue needs only "view".
 */
@ApiTags('events')
@ApiBearerAuth()
@Controller('events/:eventKey')
@UseGuards(SuperAdminGuard)
@PlatformCan('customers')
export class EventsStaffController {
  constructor(
    private readonly events: EventsService,
    private readonly leadSync: EventLeadSyncService,
  ) {}

  // ── Main display ──
  @Post('display/sync')
  @HttpCode(200)
  sync(@Param('eventKey') eventKey: string, @Body() dto: DeviceDto) {
    return this.events.sync(eventKey, dto.deviceId);
  }

  @Post('display/whatsapp-click')
  @HttpCode(200)
  whatsappClick(@Param('eventKey') eventKey: string, @Body() dto: RegistrationRefDto) {
    return this.events.whatsappClicked(eventKey, dto.registrationId, dto.deviceId);
  }

  @Post('display/release')
  @HttpCode(200)
  release(@Param('eventKey') eventKey: string, @Body() dto: ReleaseDto) {
    return this.events.release(eventKey, dto);
  }

  // ── Previews ──
  @Post('manual-preview')
  @HttpCode(200)
  manualPreview(@Param('eventKey') eventKey: string, @Body() dto: OpenPreviewDto) {
    return this.events.openPreview(eventKey, dto, 'MANUAL');
  }

  @Post('admin-preview')
  @HttpCode(200)
  adminPreview(@Param('eventKey') eventKey: string, @Body() dto: OpenPreviewDto, @CurrentUser() user: AuthUser) {
    return this.events.openPreview(eventKey, dto, 'ADMIN', user.id);
  }

  /** Demo User's: a session for a website sign-up's workspace, for the preview tab's iframe. */
  @Post('website-signups/:id/preview')
  @HttpCode(200)
  websitePreview(
    @Param('eventKey') eventKey: string,
    @Param('id', ID) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithUser,
  ) {
    return this.events.websitePreview(eventKey, id, user.id, requestMeta(req));
  }

  @Post('previews/:id/started')
  @HttpCode(200)
  previewStarted(@Param('eventKey') eventKey: string, @Param('id', ID) id: string) {
    return this.events.previewStarted(eventKey, id);
  }

  @Post('previews/:id/ended')
  @HttpCode(200)
  previewEnded(@Param('eventKey') eventKey: string, @Param('id', ID) id: string) {
    return this.events.previewEnded(eventKey, id);
  }

  @Post('previews/:id/failed')
  @HttpCode(200)
  previewFailed(@Param('eventKey') eventKey: string, @Param('id', ID) id: string, @Body() dto: PreviewFailedDto) {
    return this.events.previewFailed(eventKey, id, dto.reason);
  }

  // ── Super Admin: registration page URL ──
  @Get('registration-page')
  @PlatformCan('view')
  registrationPage(@Param('eventKey') eventKey: string) {
    return this.events.registrationPage(eventKey);
  }

  @Put('registration-page')
  @PlatformCan('catalog')
  setRegistrationPage(
    @Param('eventKey') eventKey: string,
    @Body() dto: RegistrationPageDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithUser,
  ) {
    return this.events.setRegistrationSlug(eventKey, dto.slug, user.id, requestMeta(req));
  }

  // ── Super Admin: Config (hosts) ──
  @Get('hosts')
  @PlatformCan('view')
  hosts(@Param('eventKey') eventKey: string) {
    return this.events.hosts(eventKey);
  }

  @Put('hosts')
  @PlatformCan('catalog')
  setHosts(
    @Param('eventKey') eventKey: string,
    @Body() dto: HostsDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithUser,
  ) {
    return this.events.setHosts(eventKey, dto, user.id, requestMeta(req));
  }

  // ── Super Admin: Config (login message sent on WhatsApp) ──
  @Get('login-message')
  @PlatformCan('view')
  loginMessage(@Param('eventKey') eventKey: string) {
    return this.events.loginMessage(eventKey);
  }

  @Put('login-message')
  @PlatformCan('catalog')
  setLoginMessage(
    @Param('eventKey') eventKey: string,
    @Body() dto: LoginMessageDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithUser,
  ) {
    return this.events.setLoginMessage(eventKey, dto.template, user.id, requestMeta(req));
  }

  // ── Super Admin: Config (lead sync to Drawlead OS) ──
  @Get('lead-sync')
  @PlatformCan('view')
  leadSyncConfig(@Param('eventKey') eventKey: string) {
    return this.leadSync.config(eventKey);
  }

  @Put('lead-sync')
  @PlatformCan('catalog')
  setLeadSync(
    @Param('eventKey') eventKey: string,
    @Body() dto: LeadSyncConfigDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithUser,
  ) {
    return this.leadSync.setConfig(eventKey, dto, user.id, requestMeta(req));
  }

  @Post('lead-sync/test')
  @HttpCode(200)
  @PlatformCan('catalog')
  testLeadSync(@Param('eventKey') eventKey: string) {
    return this.leadSync.test(eventKey);
  }

  @Post('lead-sync/push')
  @HttpCode(200)
  @PlatformCan('catalog')
  pushLeads(@Param('eventKey') eventKey: string) {
    return this.leadSync.pushUnsent(eventKey);
  }

  // ── Super Admin: go-live schedule (before it, registrations are demo) ──
  @Get('schedule')
  @PlatformCan('view')
  schedule(@Param('eventKey') eventKey: string) {
    return this.events.schedule(eventKey);
  }

  @Put('schedule')
  @PlatformCan('catalog')
  setSchedule(
    @Param('eventKey') eventKey: string,
    @Body() dto: ScheduleDto,
    @CurrentUser() user: AuthUser,
    @Req() req: RequestWithUser,
  ) {
    return this.events.setSchedule(eventKey, dto.goLiveAt, user.id, requestMeta(req));
  }

  // ── Super Admin: registrations, queue, analytics ──
  @Get('registrations')
  @PlatformCan('view')
  list(@Param('eventKey') eventKey: string, @Query() q: EventListQuery) {
    return this.events.list(eventKey, q);
  }

  /** Demo registrations only: removes it and its test workspace. */
  @Delete('registrations/:code')
  @PlatformCan('customers.delete')
  @HttpCode(204)
  async deleteRegistration(@Param('eventKey') eventKey: string, @Param('code') code: string, @CurrentUser() user: AuthUser): Promise<void> {
    await this.events.deleteRegistration(eventKey, code, user.id);
  }

  @Get('registrations/:code')
  @PlatformCan('view')
  detail(@Param('eventKey') eventKey: string, @Param('code') code: string) {
    return this.events.detail(eventKey, code);
  }

  @Get('queue')
  @PlatformCan('view')
  queue(@Param('eventKey') eventKey: string) {
    return this.events.queue(eventKey);
  }

  @Post('registrations/:code/release')
  @HttpCode(200)
  adminRelease(@Param('eventKey') eventKey: string, @Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.events.adminRelease(eventKey, code, user.id);
  }

  @Post('registrations/:code/skip')
  @HttpCode(200)
  skip(@Param('eventKey') eventKey: string, @Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.events.adminSkip(eventKey, code, user.id);
  }

  @Post('registrations/:code/requeue')
  @HttpCode(200)
  requeue(@Param('eventKey') eventKey: string, @Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.events.adminRequeue(eventKey, code, user.id);
  }

  @Put('registrations/:code/login-message-sent')
  setLoginMessageSent(
    @Param('eventKey') eventKey: string,
    @Param('code') code: string,
    @Body() dto: LoginMessageSentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.events.setLoginMessageSent(eventKey, code, dto.sent, user.id);
  }

  @Post('registrations/:code/whatsapp/retry')
  @HttpCode(200)
  retryWhatsapp(@Param('eventKey') eventKey: string, @Param('code') code: string, @CurrentUser() user: AuthUser) {
    return this.events.retryWhatsapp(eventKey, code, user.id);
  }
}
