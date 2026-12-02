import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { AutoAudit } from '../automotive/auto-common';
import { PsService } from './ps.service';
import { PsJobsService } from './ps-jobs.service';
import { PsController, PsJobsController, PsPortalController } from './ps.controller';

/**
 * Property Services OS — cleaners, waste disposal, inspectors, valuers,
 * stagers, caretakers, consultants, title & tax services, utility dealers.
 * Every tenant route is product-gated (@RequireProduct('property-services'));
 * customers come from Sales, invoices & payments from Finance.
 */
@Module({
  imports: [RbacModule],
  providers: [AutoAudit, PsService, PsJobsService],
  controllers: [PsController, PsJobsController, PsPortalController],
})
export class PropertyServicesOsModule {}
