import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { SuperAdminGuard } from './super-admin.guard';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(SuperAdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('accounts')
  accounts() {
    return this.admin.listAccounts();
  }

  @Get('businesses')
  businesses() {
    return this.admin.listBusinesses();
  }

  @Get('signups')
  signups() {
    return this.admin.listSignups();
  }

  @Get('users')
  users() {
    return this.admin.listUsers();
  }

  @Get('industries')
  industries() {
    return this.admin.industries();
  }
}
