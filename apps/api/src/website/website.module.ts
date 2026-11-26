import { Module } from '@nestjs/common';
import { WebsiteService } from './website.service';
import { WebsiteController } from './website.controller';
import { PublicController } from './public.controller';
import { RbacModule } from '../rbac/rbac.module';

@Module({
  imports: [RbacModule],
  providers: [WebsiteService],
  controllers: [WebsiteController, PublicController],
})
export class WebsiteModule {}
