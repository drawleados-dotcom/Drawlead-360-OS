import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RolesService } from './roles.service';
import { namesOwnIndustry } from '../common/products';
import { slugify } from '../common/slug';

type Db = Prisma.TransactionClient;

const DEFAULT_LEAD_SOURCES = [
  'Website',
  'Referral',
  'Walk-in',
  'Phone',
  'Meta Ads',
  'Google Ads',
  'WhatsApp',
];

export interface CreateBusinessParams {
  accountId: string;
  ownerUserId: string;
  name: string;
  slug?: string;
  industryKey?: string | null;
  /** Industry typed by the owner; only kept for "Other" (see namesOwnIndustry). */
  customIndustry?: string | null;
  legalName?: string | null;
  timezone?: string;
  currency?: string;
  country?: string;
  branchName?: string;
  branchCode?: string;
  branchCity?: string;
  branchState?: string;
  branchAddress?: string;
}

@Injectable()
export class ProvisioningService {
  constructor(private readonly roles: RolesService) {}

  /**
   * Provisions a business inside an existing transaction: default roles, a
   * primary branch, and an owner membership for the creator.
   */
  async createBusiness(db: Db, params: CreateBusinessParams) {
    // Set the account GUC so inserts pass RLS WITH CHECK when the app runs as
    // the non-owner production role. Harmless under the dev owner role.
    await db.$executeRawUnsafe(
      `SELECT set_config('app.current_account_id', $1, true)`,
      params.accountId,
    );

    const slug = await this.ensureUniqueBusinessSlug(
      db,
      params.accountId,
      slugify(params.slug ?? params.name),
    );

    const business = await db.business.create({
      data: {
        accountId: params.accountId,
        name: params.name,
        slug,
        legalName: params.legalName ?? null,
        industryKey: params.industryKey ?? null,
        ...(namesOwnIndustry(params.industryKey) && params.customIndustry && { settings: { customIndustry: params.customIndustry } }),
        timezone: params.timezone ?? 'Asia/Kolkata',
        currency: params.currency ?? 'INR',
        country: params.country ?? 'IN',
        status: 'ACTIVE',
      },
    });

    // Now that the business exists, set its GUC so business-scoped inserts
    // (roles, branch) pass RLS WITH CHECK under the production role.
    await db.$executeRawUnsafe(
      `SELECT set_config('app.current_business_id', $1, true)`,
      business.id,
    );

    const roleMap = await this.roles.cloneTemplatesForBusiness(
      db,
      params.accountId,
      business.id,
      business.industryKey,
    );
    if (!roleMap.owner) {
      throw new InternalServerErrorException(
        'System role templates are missing. Run `pnpm db:seed` before provisioning businesses.',
      );
    }

    const branch = await db.branch.create({
      data: {
        businessId: business.id,
        name: params.branchName ?? 'Main Branch',
        code: params.branchCode ?? 'MAIN',
        city: params.branchCity ?? null,
        state: params.branchState ?? null,
        address: params.branchAddress ?? null,
        isPrimary: true,
      },
    });

    await db.membership.create({
      data: {
        userId: params.ownerUserId,
        accountId: params.accountId,
        businessId: business.id,
        roleId: roleMap.owner,
        scope: 'BUSINESS',
        status: 'ACTIVE',
        acceptedAt: new Date(),
      },
    });

    // Starter lead sources so the Sales department is usable immediately.
    await db.leadSource.createMany({
      data: DEFAULT_LEAD_SOURCES.map((name) => ({ businessId: business.id, name })),
      skipDuplicates: true,
    });

    return { business, branch, roleMap };
  }

  private async ensureUniqueBusinessSlug(
    db: Db,
    accountId: string,
    base: string,
  ): Promise<string> {
    let candidate = base;
    let n = 1;
    // Unique per account (schema: @@unique([accountId, slug])).
    while (
      await db.business.findFirst({
        where: { accountId, slug: candidate },
        select: { id: true },
      })
    ) {
      n += 1;
      candidate = `${base}-${n}`;
    }
    return candidate;
  }
}
