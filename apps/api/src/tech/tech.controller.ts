import { Body, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { CurrentUser, Public, RequirePermissions, RequireProduct, Tenant } from '../common/decorators';
import { AuthUser, RequestWithUser, TenantContext, requestMeta } from '../common/types';
import { TECH } from '../common/products';
import { UploadedFile as Upload, verifySignature } from '../real-estate/storage';
import { TechService } from './tech.service';
import { SignedQuery, TechSettingsDto } from './tech.dto';

const ID = new ParseUUIDPipe();

export function sendBytes(res: Response, f: { name: string; mimeType: string; data: Buffer }, download = false) {
  res.set({
    'Content-Type': f.mimeType,
    'Content-Length': String(f.data.length),
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'Cache-Control': 'private, max-age=600',
  });
  res.send(f.data);
}

/**
 * Computer & Programming OS: workspace identity and organisation settings.
 * Every route needs the `tech` product (all 12 sub-industries) and a tech.* permission.
 */
@ApiTags('tech')
@ApiBearerAuth()
@Controller('tech')
@UseGuards(TenantGuard, PermissionsGuard)
@RequireProduct(TECH)
export class TechController {
  constructor(private readonly tech: TechService) {}

  @Get('workspace')
  @RequirePermissions('tech.dashboard.view')
  workspace(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser) {
    return this.tech.workspace(t, u);
  }

  @Get('products')
  @RequirePermissions('tech.dashboard.view')
  products(@Tenant() t: TenantContext) {
    return this.tech.products(t);
  }

  @Get('settings')
  @RequirePermissions('tech.dashboard.view')
  settings(@Tenant() t: TenantContext) {
    return this.tech.settings(t);
  }

  @Put('settings')
  @RequirePermissions('tech.settings.manage')
  updateSettings(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Body() dto: TechSettingsDto, @Req() req: RequestWithUser) {
    return this.tech.updateSettings(t, u, dto, requestMeta(req));
  }

  @Post('settings/logo')
  @RequirePermissions('tech.settings.manage')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  uploadLogo(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @UploadedFile() file: Upload | undefined, @Req() req: RequestWithUser) {
    return this.tech.uploadLogo(t, u, file, requestMeta(req));
  }

  @Delete('settings/logo')
  @RequirePermissions('tech.settings.manage')
  removeLogo(@Tenant() t: TenantContext, @CurrentUser() u: AuthUser, @Req() req: RequestWithUser) {
    return this.tech.removeLogo(t, u, requestMeta(req));
  }
}

/** Signed, short-lived links so <img> tags and downloads work without a token. */
@ApiTags('tech')
@Controller('tech/files')
export class TechFilesController {
  constructor(private readonly tech: TechService) {}

  @Public()
  @Get(':id/raw')
  async raw(@Param('id', ID) id: string, @Query() q: SignedQuery, @Res() res: Response) {
    if (!verifySignature(id, q.exp, q.sig, 'tech-file')) throw new NotFoundException('Link expired');
    sendBytes(res, await this.tech.fileBytes(id), q.dl === '1');
  }
}
