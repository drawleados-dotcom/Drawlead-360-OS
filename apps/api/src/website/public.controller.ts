import { Controller, Get, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WebsiteService } from './website.service';
import { Public } from '../common/decorators';

// Public, unauthenticated rendering of a business's published site.
@ApiTags('public')
@Controller('public')
export class PublicController {
  constructor(private readonly website: WebsiteService) {}

  @Public()
  @Get('site/:slug')
  site(@Param('slug') slug: string) {
    return this.website.getPublicSite(slug);
  }

  @Public()
  @Get('site/:slug/posts/:postSlug')
  post(@Param('slug') slug: string, @Param('postSlug') postSlug: string) {
    return this.website.getPublicPost(slug, postSlug);
  }

  @Public()
  @Get('site/:slug/pages/:pageSlug')
  page(@Param('slug') slug: string, @Param('pageSlug') pageSlug: string) {
    return this.website.getPublicPage(slug, pageSlug);
  }
}
