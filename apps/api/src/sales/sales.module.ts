import { Module } from '@nestjs/common';
import { LeadsService } from './leads.service';
import { SalesService } from './sales.service';
import { LeadsController } from './leads.controller';
import { SalesController } from './sales.controller';
import { RbacModule } from '../rbac/rbac.module';

@Module({
  imports: [RbacModule],
  providers: [LeadsService, SalesService],
  controllers: [LeadsController, SalesController],
})
export class SalesModule {}
