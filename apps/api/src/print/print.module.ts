import { Module } from '@nestjs/common';
import { RbacModule } from '../rbac/rbac.module';
import { AutoAudit } from '../automotive/auto-common';
import { PrintService } from './print.service';
import { PrintOrdersService } from './print-orders.service';
import { PrintController, PrintFilesController } from './print.controller';

/**
 * Print & Production OS: printers (digital, offset, large format), embroidery,
 * promotional products and sign makers. Every tenant route is product-gated
 * (@RequireProduct('print')) and permission-checked.
 */
@Module({
  imports: [RbacModule],
  providers: [AutoAudit, PrintService, PrintOrdersService],
  controllers: [PrintController, PrintFilesController],
})
export class PrintOsModule {}
