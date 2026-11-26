import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MembershipsService } from './memberships.service';
import { InviteMemberDto } from './memberships.dto';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import {
  AuthUser,
  RequestWithUser,
  TenantContext,
  requestMeta,
} from '../common/types';

@ApiTags('memberships')
@ApiBearerAuth()
@Controller('memberships')
@UseGuards(TenantGuard, PermissionsGuard)
export class MembershipsController {
  constructor(private readonly memberships: MembershipsService) {}

  @Get()
  @RequirePermissions('platform.member.manage')
  list(@Tenant() tenant: TenantContext) {
    return this.memberships.list(tenant);
  }

  @Post()
  @RequirePermissions('platform.member.manage')
  invite(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: InviteMemberDto,
    @Req() req: RequestWithUser,
  ) {
    return this.memberships.invite(tenant, user, dto, requestMeta(req));
  }

  @Delete(':id')
  @RequirePermissions('platform.member.manage')
  revoke(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: RequestWithUser,
  ) {
    return this.memberships.revoke(tenant, user, id, requestMeta(req));
  }
}
