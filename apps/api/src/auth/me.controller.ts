import { Body, Controller, Get, HttpCode, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { AccessService } from '../rbac/access.service';
import { CurrentUser, Tenant } from '../common/decorators';
import { TenantGuard } from '../common/guards';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { AuthService } from './auth.service';
import { ChangePasswordDto, UpdateProfileDto } from './auth.dto';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly auth: AuthService,
  ) {}

  /** Profile → Account details. */
  @Patch()
  updateProfile(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(user.id, dto);
  }

  /** Profile → Security: change password after confirming the old one. */
  @Post('password')
  @HttpCode(200)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() req: RequestWithUser,
  ) {
    return this.auth.changePassword(user.id, dto, requestMeta(req));
  }

  /** Current user profile + accounts and businesses they can open. */
  @Get()
  async me(@CurrentUser() user: AuthUser) {
    const [profile, accounts, businesses] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: user.id },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatarUrl: true,
          isSuperAdmin: true,
          platformRole: true,
          status: true,
          lastLoginAt: true,
        },
      }),
      this.access.listAccessibleAccounts(user),
      this.access.listAccessibleBusinesses(user),
    ]);
    return { user: profile, accounts, businesses };
  }

  /** Effective permissions + scope for the active business (X-Business-Id). */
  @Get('context')
  @UseGuards(TenantGuard)
  async context(@Tenant() tenant: TenantContext) {
    const business = await this.prisma.business.findUnique({
      where: { id: tenant.businessId },
      select: { industryKey: true },
    });
    // Products already include the Super Admin's per-business module switches.
    return {
      accountId: tenant.accountId,
      businessId: tenant.businessId,
      branchId: tenant.branchId,
      allowedBranchIds: tenant.allowedBranchIds,
      permissions: [...tenant.permissions].sort(),
      industryKey: business?.industryKey ?? null,
      // Industry products switched on for this business (e.g. ["construction"]).
      products: tenant.products,
    };
  }
}
