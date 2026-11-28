import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { RetailAudit } from './retail-common';
import { CatalogService } from './catalog.service';
import { InventoryService } from './inventory.service';
import { OrdersService } from './orders.service';
import { PosService } from './pos.service';
import { CustomersService } from './customers.service';
import { SuppliersService } from './suppliers.service';
import { LocationsService } from './locations.service';
import { DeliveryService } from './delivery.service';
import { ReturnsService } from './returns.service';
import { AnalyticsService } from './analytics.service';
import { PromotionsService } from './promotions.service';
import { RetailSettingsService } from './settings.service';
import { RetailScheduler } from './retail-scheduler.service';
import { WhatsAppService } from './whatsapp/whatsapp.service';
import { WhatsAppWorker } from './whatsapp/worker.service';
import { WhatsAppWebhookController } from './whatsapp/webhook.controller';
import {
  RetailCatalogController,
  RetailCoreController,
  RetailCustomersController,
  RetailDeliveriesController,
  RetailFilesController,
  RetailInsightsController,
  RetailInventoryController,
  RetailOrdersController,
  RetailPortalController,
  RetailPortalService,
  RetailPosController,
  RetailPromotionsController,
  RetailPurchasingController,
  RetailReturnsController,
  RetailWhatsAppController,
} from './retail.controller';

/**
 * Retail OS: the industry product for every retail business. Tenant routes
 * are product-gated (@RequireProduct('retail')); the WhatsApp webhook and the
 * signed photo links are the only routes without a session.
 */
@Module({
  imports: [RbacModule, MembershipsModule],
  providers: [
    RetailAudit, CatalogService, InventoryService, OrdersService, PosService, CustomersService, SuppliersService, LocationsService,
    DeliveryService, ReturnsService, AnalyticsService, PromotionsService, RetailSettingsService, RetailScheduler,
    WhatsAppService, WhatsAppWorker, RetailPortalService,
  ],
  controllers: [
    RetailCoreController, RetailCatalogController, RetailFilesController, RetailInventoryController, RetailOrdersController, RetailPosController,
    RetailCustomersController, RetailPurchasingController, RetailDeliveriesController, RetailReturnsController, RetailInsightsController,
    RetailPromotionsController, RetailWhatsAppController, RetailPortalController, WhatsAppWebhookController,
  ],
})
export class RetailOsModule {}
