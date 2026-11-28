import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { TransportAudit } from './tsp-common';
import { RoutingService } from './routing.service';
import { FleetService } from './fleet.service';
import { DriversService } from './drivers.service';
import { ShipmentsService } from './shipments.service';
import { TripsService } from './trips.service';
import { WarehouseService } from './warehouse.service';
import { FreightService } from './freight.service';
import { EnquiriesService } from './enquiries.service';
import { DocumentsService } from './documents.service';
import { InsightsService } from './insights.service';
import { TransportScheduler } from './tsp-scheduler.service';
import { PublicTrackingController, TransportPortalController, TransportPortalService } from './tsp-portal';
import {
  TransportDocumentLinkController,
  TransportDocumentsController,
  TransportDriverAppController,
  TransportDriversController,
  TransportEnquiriesController,
  TransportFleetController,
  TransportFreightController,
  TransportInsightsController,
  TransportShipmentsController,
  TransportTripsController,
  TransportWarehouseController,
} from './transport.controller';

/**
 * Transport & Shipping OS — the logistics industry product. Every tenant
 * route is product-gated (@RequireProduct('transport')); customers, invoices,
 * payments and expenses are the generic Sales and Finance records, driver
 * attendance is HR attendance. The public tracking link and signed document
 * URLs are the only routes without a session.
 */
@Module({
  imports: [RbacModule],
  providers: [
    TransportAudit, RoutingService, FleetService, DriversService, ShipmentsService, TripsService, WarehouseService,
    FreightService, EnquiriesService, DocumentsService, InsightsService, TransportScheduler, TransportPortalService,
  ],
  controllers: [
    TransportInsightsController, TransportWarehouseController, TransportFleetController, TransportDriversController,
    TransportShipmentsController, TransportTripsController, TransportDriverAppController, TransportFreightController,
    TransportEnquiriesController, TransportDocumentsController, TransportDocumentLinkController,
    TransportPortalController, PublicTrackingController,
  ],
})
export class TransportOsModule {}
