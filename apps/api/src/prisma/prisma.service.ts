import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client';

export interface TenantScope {
  accountId?: string;
  businessId?: string;
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }

  /**
   * Runs `fn` inside a transaction with the tenant GUCs set, so Postgres RLS
   * policies filter every statement by the current account / business.
   *
   * In development (Prisma connects as the table owner) RLS is not forced, so
   * the GUCs are harmless. In production (non-owner `drawlead_app` role) they
   * are what makes tenant isolation enforceable at the database.
   */
  async withTenant<T>(
    scope: TenantScope,
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      if (scope.accountId) {
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_account_id', $1, true)`,
          scope.accountId,
        );
      }
      if (scope.businessId) {
        await tx.$executeRawUnsafe(
          `SELECT set_config('app.current_business_id', $1, true)`,
          scope.businessId,
        );
      }
      return fn(tx);
    });
  }
}
