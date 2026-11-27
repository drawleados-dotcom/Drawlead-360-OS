import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, RequirePermissions, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { HrService } from './hr.service';
import {
  AttendanceQuery,
  ClockActionDto,
  CreateEmployeeDto,
  EmployeeLoginDto,
  ListEmployeesQuery,
  MarkAttendanceDto,
  MonthQuery,
  UpdateEmployeeDto,
} from './hr.dto';

@ApiTags('hr')
@ApiBearerAuth()
@Controller('hr')
@UseGuards(TenantGuard, PermissionsGuard)
export class HrController {
  constructor(private readonly hr: HrService) {}

  @Get('overview')
  @RequirePermissions('hr.dashboard.view')
  overview(@Tenant() tenant: TenantContext) {
    return this.hr.overview(tenant);
  }

  @Get('employees')
  @RequirePermissions('hr.employee.read')
  list(@Tenant() tenant: TenantContext, @Query() query: ListEmployeesQuery) {
    return this.hr.listEmployees(tenant, query);
  }

  @Post('employees')
  @RequirePermissions('hr.employee.manage')
  create(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateEmployeeDto,
    @Req() req: RequestWithUser,
  ) {
    return this.hr.createEmployee(tenant, user, dto, requestMeta(req));
  }

  @Patch('employees/:id')
  @RequirePermissions('hr.employee.manage')
  update(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
  ) {
    return this.hr.updateEmployee(tenant, id, dto);
  }

  @Post('employees/:id/login')
  @RequirePermissions('hr.employee.manage', 'platform.member.manage')
  createLogin(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EmployeeLoginDto,
    @Req() req: RequestWithUser,
  ) {
    return this.hr.createLogin(tenant, user, id, dto, requestMeta(req));
  }

  /** Self-service time clock: any member of the business, no HR permission needed. */
  @Get('clock/me')
  myClock(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser) {
    return this.hr.myClock(tenant, user).then((entry) => ({ entry }));
  }

  @Post('clock')
  clock(@Tenant() tenant: TenantContext, @CurrentUser() user: AuthUser, @Body() dto: ClockActionDto) {
    return this.hr.clock(tenant, user, dto.action).then((entry) => ({ entry }));
  }

  @Get('attendance')
  @RequirePermissions('hr.attendance.read')
  attendance(@Tenant() tenant: TenantContext, @Query() query: AttendanceQuery) {
    return this.hr.attendanceForDay(tenant, query.date, query.projectId);
  }

  @Put('attendance')
  @RequirePermissions('hr.attendance.manage')
  mark(
    @Tenant() tenant: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: MarkAttendanceDto,
  ) {
    return this.hr.markAttendance(tenant, user, dto);
  }

  /** Monthly attendance summary; wages included only with payroll access. */
  @Get('payroll')
  @RequirePermissions('hr.attendance.read')
  payroll(@Tenant() tenant: TenantContext, @Query() query: MonthQuery) {
    return this.hr.payroll(tenant, query.month, tenant.permissions.has('hr.payroll.read'));
  }
}
