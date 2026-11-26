import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WebsiteService } from './website.service';
import {
  CreatePageDto,
  CreatePostDto,
  CreateProductDto,
  UpdatePageDto,
  UpdatePostDto,
  UpdateProductDto,
  UpdateSiteDto,
} from './website.dto';
import { TenantGuard, PermissionsGuard } from '../common/guards';
import { RequirePermissions, Tenant } from '../common/decorators';
import { TenantContext } from '../common/types';

@ApiTags('website')
@ApiBearerAuth()
@Controller('website')
@UseGuards(TenantGuard, PermissionsGuard)
export class WebsiteController {
  constructor(private readonly website: WebsiteService) {}

  @Get('site')
  @RequirePermissions('website.view')
  getSite(@Tenant() tenant: TenantContext) {
    return this.website.getOrCreateSite(tenant);
  }

  @Patch('site')
  @RequirePermissions('website.manage')
  updateSite(@Tenant() tenant: TenantContext, @Body() dto: UpdateSiteDto) {
    return this.website.updateSite(tenant, dto);
  }

  @Get('posts')
  @RequirePermissions('website.view')
  listPosts(@Tenant() tenant: TenantContext) {
    return this.website.listPosts(tenant);
  }

  @Post('posts')
  @RequirePermissions('website.manage')
  createPost(@Tenant() tenant: TenantContext, @Body() dto: CreatePostDto) {
    return this.website.createPost(tenant, dto);
  }

  @Patch('posts/:id')
  @RequirePermissions('website.manage')
  updatePost(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePostDto,
  ) {
    return this.website.updatePost(tenant, id, dto);
  }

  @Delete('posts/:id')
  @RequirePermissions('website.manage')
  deletePost(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.website.deletePost(tenant, id);
  }

  @Get('products')
  @RequirePermissions('website.view')
  listProducts(@Tenant() tenant: TenantContext) {
    return this.website.listProducts(tenant);
  }

  @Post('products')
  @RequirePermissions('website.manage')
  createProduct(@Tenant() tenant: TenantContext, @Body() dto: CreateProductDto) {
    return this.website.createProduct(tenant, dto);
  }

  @Patch('products/:id')
  @RequirePermissions('website.manage')
  updateProduct(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.website.updateProduct(tenant, id, dto);
  }

  @Delete('products/:id')
  @RequirePermissions('website.manage')
  deleteProduct(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.website.deleteProduct(tenant, id);
  }

  // ── Pages ──────────────────────────────────────────────────────────────────
  @Get('pages')
  @RequirePermissions('website.view')
  listPages(@Tenant() tenant: TenantContext) {
    return this.website.listPages(tenant);
  }

  @Get('pages/:id')
  @RequirePermissions('website.view')
  getPage(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.website.getPage(tenant, id);
  }

  @Post('pages')
  @RequirePermissions('website.manage')
  createPage(@Tenant() tenant: TenantContext, @Body() dto: CreatePageDto) {
    return this.website.createPage(tenant, dto);
  }

  @Patch('pages/:id')
  @RequirePermissions('website.manage')
  updatePage(
    @Tenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePageDto,
  ) {
    return this.website.updatePage(tenant, id, dto);
  }

  @Delete('pages/:id')
  @RequirePermissions('website.manage')
  deletePage(@Tenant() tenant: TenantContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.website.deletePage(tenant, id);
  }
}
