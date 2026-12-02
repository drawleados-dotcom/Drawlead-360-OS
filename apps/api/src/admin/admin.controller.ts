import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { SuperAdminGuard } from './super-admin.guard';
import { CurrentUser } from '../common/decorators';
import { AuthUser } from '../common/types';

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

  /** Permanently deletes a user and the workspaces they own. */
  @Delete('users/:id')
  @HttpCode(204)
  async deleteUser(
    @CurrentUser() actor: AuthUser,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<void> {
    await this.admin.deleteUser(actor.id, id);
  }

  @Get('industries')
  industries() {
    return this.admin.industries();
  }
}
