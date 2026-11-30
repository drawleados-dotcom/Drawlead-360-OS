import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { AutoAudit } from './auto-common';
import { WorkshopService } from './workshop.service';
import { JobCardsService } from './jobcards.service';
import { AutoPortalController, AutoPortalService } from './auto-portal';
import { AutoJobCardsController, AutoWorkshopController } from './auto.controller';

/**
 * Car & Motorcycle OS — the workshop industry product. Every tenant route is
 * product-gated (@RequireProduct('automotive')); customers come from Sales,
 * invoices & payments from Finance and spare parts from Operations inventory.
 */
@Module({
  imports: [RbacModule],
  providers: [AutoAudit, WorkshopService, JobCardsService, AutoPortalService],
  controllers: [AutoWorkshopController, AutoJobCardsController, AutoPortalController],
})
export class AutomotiveOsModule {}
