import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { BranchesService } from './branches.service';
import { CreateBranchDto, UpdateBranchDto } from './branches.dto';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import {
  AuthUser,
  RequestWithUser,
  TenantContext,
  requestMeta,
} from '../common/types';

@ApiTags('branches')
@ApiBearerAuth()
@Controller('branches')
@UseGuards(TenantGuard, PermissionsGuard)
export class BranchesController {
  constructor(private readonly branches: BranchesService) {}

  @Get()
  list(@Tenant() tenant: TenantContext) {
    return this.branches.list(tenant);
  }

  @Get(':id')
  get(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.branches.get(tenant, id);
  }

  @Post()
  @RequirePermissions('platform.branch.manage')
  create(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateBranchDto,
    @Req() req: RequestWithUser,
  ) {
    return this.branches.create(tenant, user, dto, requestMeta(req));
  }

  @Patch(':id')
  @RequirePermissions('platform.branch.manage')
  update(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
    @Req() req: RequestWithUser,
  ) {
    return this.branches.update(tenant, user, id, dto, requestMeta(req));
  }
}
