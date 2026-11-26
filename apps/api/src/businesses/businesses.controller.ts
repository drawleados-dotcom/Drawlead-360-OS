import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BusinessesService } from './businesses.service';
import { CreateBusinessDto, UpdateBusinessDto } from './businesses.dto';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import {
  AuthUser,
  RequestWithUser,
  TenantContext,
  requestMeta,
} from '../common/types';

@ApiTags('businesses')
@ApiBearerAuth()
@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  /** Businesses the current user can open (business switcher). */
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.businesses.listForUser(user);
  }

  /** Create a new business within an account the user administers. */
  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateBusinessDto,
    @Req() req: RequestWithUser,
  ) {
    return this.businesses.create(user, dto, requestMeta(req));
  }

  /** Details of the active business (X-Business-Id). */
  @Get('current')
  @UseGuards(TenantGuard)
  current(@Tenant() tenant: TenantContext) {
    return this.businesses.getCurrent(tenant);
  }

  @Patch('current')
  @UseGuards(TenantGuard, PermissionsGuard)
  @RequirePermissions('platform.business.manage')
  update(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateBusinessDto,
    @Req() req: RequestWithUser,
  ) {
    return this.businesses.updateCurrent(tenant, user, dto, requestMeta(req));
  }
}
