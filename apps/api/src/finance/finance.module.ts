import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';

@Module({
  imports: [RbacModule],
  providers: [FinanceService],
  controllers: [FinanceController],
})
export class FinanceModule {}
