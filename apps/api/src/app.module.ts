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
  ],
  controllers: [HealthController],
  providers: [
    // Authenticate every route by default; opt out with @Public().
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
