import { Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { ADVERTISING, AGRICULTURE, AUTOMOTIVE, CONSTRUCTION, HEALTH, productsForIndustry, REAL_ESTATE, RETAIL, TRAINING, TRANSPORT } from '../common/products';
import { ensureDemoLeads, ensureDemoMarketing } from '../auth/demo-leads';
import { ensureDemoOperations } from '../auth/demo-operations';
import { ensureDemoBackOffice } from '../auth/demo-backoffice';
import { fillAgencySample } from './agency';
import { fillHealthSample } from './health';
import { fillRealEstateSample } from './real-estate';
import { fillAutomotiveSample } from './automotive';
import { fillAgricultureSample } from './agriculture';
import { fillTransportSample } from './transport';
import { fillRetailSample } from './retail';
import { fillTrainingSample } from './training';
import { fillCustomers, fillFinance, fillHr, fillInventory, fillProjects, GeneralCtx } from './general';

/**
 * Bump when new sample sections are added: customers' businesses marked with
 * an older version get the new (still empty) sections topped up next time
 * they are opened.
 */
export const SAMPLE_DATA_VERSION = 6;

const logger = new Logger('SampleData');

export interface SampleTarget {
  businessId: string;
  accountId: string;
  ownerUserId: string;
  industryKey: string | null;
  subIndustry: string;
}

/**
 * Fills every section of a business that is still empty with sample data:
 * Sales & Marketing, the industry product (agency, clinic, real estate,
 * construction) or the generic Operations, then Finance and HR. Each section
 * runs in its own transaction so one failure doesn't block the rest; returns
 * the names of the sections that failed.
 */
export async function fillBusinessSample(prisma: PrismaClient, t: SampleTarget): Promise<string[]> {
  const products = productsForIndustry(t.industryKey);
  const industryKey = t.industryKey ?? '';
  const ctx: GeneralCtx = { businessId: t.businessId, accountId: t.accountId, ownerUserId: t.ownerUserId, logins: false, subIndustry: t.subIndustry };
  const p = { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey, subIndustry: t.subIndustry };
  const where = { businessId: t.businessId };

  const steps: [string, (tx: Prisma.TransactionClient) => Promise<void>][] = [];
  if (products.includes(TRAINING)) {
    // Training enquiries are the Sales leads, so the generic sample leads are skipped.
    steps.push(['training', async (tx) => {
      // Codes (CRS-001, LRN-0001, ADM-0001…) are unique per business: only fill a workspace nobody has started.
      const used = await Promise.all([tx.trainingCourse.count({ where }), tx.trainingLearner.count({ where }), tx.trainingStaff.count({ where }), tx.trainingEnrollment.count({ where })]);
      if (used.some((n) => n > 0)) return;
      await fillTrainingSample(tx, { ...ctx, industryKey });
    }]);
  } else {
    steps.push(['sales', (tx) => ensureDemoLeads(tx, p)]);
  }
  steps.push(['marketing', (tx) => ensureDemoMarketing(tx, p)]);
  if (products.includes(TRAINING)) {
    // Filled above.
  } else if (products.includes(CONSTRUCTION)) {
    steps.push(['construction', async (tx) => {
      await ensureDemoOperations(tx, p);
      await ensureDemoBackOffice(tx, p);
    }]);
  } else if (products.includes(ADVERTISING)) {
    steps.push(['agency', async (tx) => {
      if ((await tx.agencyClient.count({ where })) || (await tx.adCampaign.count({ where }))) return;
      await fillAgencySample(tx, ctx);
    }]);
  } else if (products.includes(HEALTH)) {
    steps.push(['health', async (tx) => {
      if ((await tx.patient.count({ where })) || (await tx.doctor.count({ where }))) return;
      await fillHealthSample(tx, ctx);
    }]);
  } else if (products.includes(AGRICULTURE)) {
    steps.push(['agriculture', async (tx) => {
      if (await tx.farm.count({ where })) return;
      await fillAgricultureSample(tx, ctx);
    }]);
  } else if (products.includes(TRANSPORT)) {
    steps.push(['transport', async (tx) => {
      // Codes (HUB-001, SHP-00001…) are unique per business: only fill a transport workspace nobody has started.
      const used = await Promise.all([tx.vehicle.count({ where }), tx.shipment.count({ where }), tx.transportHub.count({ where }), tx.driver.count({ where }), tx.trip.count({ where }), tx.transportRoute.count({ where }), tx.freightBooking.count({ where }), tx.transportEnquiry.count({ where })]);
      if (used.some((n) => n > 0)) return;
      await fillTransportSample(tx, ctx);
    }]);
  } else if (products.includes(RETAIL)) {
    steps.push(['retail', async (tx) => {
      // Codes (ST-01, ORD-00001, GRN-0001…) are unique per business: only fill a retail workspace nobody has started.
      const used = await Promise.all([tx.retailLocation.count({ where }), tx.retailProduct.count({ where }), tx.retailOrder.count({ where }), tx.retailSupplier.count({ where }), tx.retailCustomer.count({ where }), tx.retailWaConversation.count({ where })]);
      if (used.some((n) => n > 0)) return;
      await fillRetailSample(tx, ctx);
    }]);
  } else if (products.includes(AUTOMOTIVE)) {
    steps.push(['automotive', async (tx) => {
      // Job card numbers (JC-0001…) and registrations are unique per business: only fill a workshop nobody has started.
      const used = await Promise.all([tx.autoVehicle.count({ where }), tx.autoJobCard.count({ where }), tx.autoAppointment.count({ where })]);
      if (used.some((n) => n > 0)) return;
      await fillAutomotiveSample(tx, ctx);
    }]);
  } else if (products.includes(REAL_ESTATE)) {
    steps.push(['real-estate', async (tx) => {
      if ((await tx.property.count({ where })) || (await tx.agent.count({ where }))) return;
      await fillRealEstateSample(tx, ctx);
    }]);
  } else {
    steps.push(
      ['customers', (tx) => fillCustomers(tx, ctx)],
      ['projects', (tx) => fillProjects(tx, ctx)],
      ['inventory', (tx) => fillInventory(tx, ctx)],
    );
  }
  // Finance and HR for everyone (each only fills what is still empty).
  steps.push(
    ['finance', (tx) => fillFinance(tx, ctx)],
    ['hr', (tx) => fillHr(tx, { ...ctx, staff: products.includes(HEALTH) ? 'health' : 'general' })],
  );

  const failed: string[] = [];
  for (const [name, run] of steps) {
    try {
      await prisma.$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe(`SELECT pg_advisory_xact_lock(hashtext($1))`, `drawlead-sample-${t.businessId}`);
          await tx.$executeRawUnsafe(`SELECT set_config('app.current_account_id', $1, true)`, t.accountId);
          await tx.$executeRawUnsafe(`SELECT set_config('app.current_business_id', $1, true)`, t.businessId);
          await run(tx);
        },
        { timeout: 120_000, maxWait: 20_000 },
      );
    } catch (err) {
      failed.push(name);
      logger.error(`Sample data "${name}" failed for business ${t.businessId}: ${(err as Error).message}`);
    }
  }
  return failed;
}
