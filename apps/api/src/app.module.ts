import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { AuditModule } from './audit/audit.module';
import { RbacModule } from './rbac/rbac.module';
import { AuthModule } from './auth/auth.module';
import { AccountsModule } from './accounts/accounts.module';
import { BusinessesModule } from './businesses/businesses.module';
import { BranchesModule } from './branches/branches.module';
import { MembershipsModule } from './memberships/memberships.module';
import { SalesModule } from './sales/sales.module';
import { WebsiteModule } from './website/website.module';
import { AdminModule } from './admin/admin.module';
import { OperationsModule } from './operations/operations.module';
import { HrModule } from './hr/hr.module';
import { FinanceModule } from './finance/finance.module';
import { MarketingModule } from './marketing/marketing.module';
import { ManagementModule } from './management/management.module';
import { PortalModule } from './portal/portal.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthOsModule } from './health-os/health-os.module';
import { RealEstateOsModule } from './real-estate/real-estate.module';
import { AdvertisingOsModule } from './agency/agency.module';
import { AgricultureOsModule } from './agriculture/agriculture.module';
import { TransportOsModule } from './transport/transport.module';
import { RetailOsModule } from './retail/retail.module';
import { AutomotiveOsModule } from './automotive/automotive.module';
import { PropertyServicesOsModule } from './property-services/property-services.module';
import { TechOsModule } from './tech/tech.module';
import { PrintOsModule } from './print/print.module';
import { ConsultingOsModule } from './consulting/consulting.module';
import { TrainingOsModule } from './training/training.module';
import { EventsModule } from './events/events.module';
import { HealthController } from './health/health.controller';
import { JwtAuthGuard } from './auth/jwt-auth.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // Loads apps/api/.env first, then the repo-root .env as a fallback.
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    AuditModule,
    RbacModule,
    AuthModule,
    AccountsModule,
    BusinessesModule,
    BranchesModule,
    MembershipsModule,
    SalesModule,
    WebsiteModule,
    AdminModule,
    OperationsModule,
    HrModule,
    FinanceModule,
    MarketingModule,
    ManagementModule,
    PortalModule,
    NotificationsModule,
    HealthOsModule,
    RealEstateOsModule,
    AdvertisingOsModule,
    AgricultureOsModule,
    TransportOsModule,
    RetailOsModule,
    AutomotiveOsModule,
    TrainingOsModule,
    PropertyServicesOsModule,
    TechOsModule,
    PrintOsModule,
    ConsultingOsModule,
    EventsModule,
  ],
  controllers: [HealthController],
  providers: [
    // Authenticate every route by default; opt out with @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
