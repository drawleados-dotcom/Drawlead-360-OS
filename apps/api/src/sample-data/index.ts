import { Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { ADVERTISING, AGRICULTURE, ANIMALS, AUTOMOTIVE, ART_ENTERTAINMENT, EMPLOYMENT_ACTIVITIES, ORGANIZATIONS, REPAIR, PROPERTY_SERVICES, TRAVEL, BNI, CONSTRUCTION, CONFIGURABLE_PRODUCTS, FOOD_BEVERAGE, HEALTH, PRINT, ProductKey, productsForIndustry, REAL_ESTATE, RETAIL, TRANSPORT, SPORTS_LEISURE, TELECOM, TRAINING } from '../common/products';
import { ensureDemoLeads, ensureDemoMarketing } from '../auth/demo-leads';
import { ensureDemoOperations } from '../auth/demo-operations';
import { ensureDemoBackOffice } from '../auth/demo-backoffice';
import { fillAgencySample } from './agency';
import { fillHealthSample } from './health';
import { fillRealEstateSample } from './real-estate';
import { fillPropertyServicesSample } from './property-services';
import { fillPrintSample } from './print';
import { fillConsultingSample } from './consulting';
import { fillAutomotiveSample } from './automotive';
import { fillAgricultureSample } from './agriculture';
import { fillTransportSample } from './transport';
import { fillRetailSample } from './retail';
import { fillSportsLeisureSample } from './sports-leisure';
import { fillFoodBeverageSample } from './food-beverage';
import { fillAnimalsSample } from './animals';
import { fillArtEntertainmentSample } from './art-entertainment';
import { fillEmploymentActivitiesSample } from './employment-activities';
import { fillOrganizationsSample } from './organizations';
import { fillRepairSample } from './repair';
import { fillTravelSample } from './travel';
import { fillBniSample } from './bni';
import { fillTelecomSample } from './telecom';
import { fillTrainingSample } from './training';
import { fillCustomers, fillFinance, fillHr, fillInventory, fillProjects, GeneralCtx, StaffSet } from './general';

/** OSes that get shared customers + Finance + HR samples, with staff that fit the trade. */
const STAFF_SET: [ProductKey, StaffSet][] = [
  [BNI, 'bni'], [FOOD_BEVERAGE, 'food-beverage'], [ORGANIZATIONS, 'organizations'],
  [SPORTS_LEISURE, 'sports-leisure'], [TELECOM, 'telecom'], [TRAVEL, 'travel'],
];

/**
 * Bump when new sample sections are added: customers' businesses marked with
 * an older version get the new (still empty) sections topped up next time
 * they are opened.
 */
export const SAMPLE_DATA_VERSION = 14;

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

  const steps: [string, (tx: Prisma.TransactionClient) => Promise<void>][] = products.includes(TRAINING) || products.includes(FOOD_BEVERAGE) || products.includes(ANIMALS) || products.includes(EMPLOYMENT_ACTIVITIES) || products.includes(ORGANIZATIONS) || products.includes(REPAIR) ? [] : [
    ['sales', (tx) => ensureDemoLeads(tx, p)],
    ['marketing', (tx) => ensureDemoMarketing(tx, p)],
  ];
  if (products.includes(TRAINING)) {
    // Training enquiries are the Sales leads, so the generic sample leads are skipped.
    steps.push(['training', async (tx) => {
      // Codes (CRS-001, LRN-0001, ADM-0001…) are unique per business: only fill a workspace nobody has started.
      const used = await Promise.all([tx.trainingCourse.count({ where }), tx.trainingLearner.count({ where }), tx.trainingStaff.count({ where }), tx.trainingEnrollment.count({ where })]);
      if (used.some((n) => n > 0)) return;
      await fillTrainingSample(tx, { ...ctx, industryKey });
    }]);
    steps.push(['marketing', (tx) => ensureDemoMarketing(tx, p)]);
  } else if (products.includes(FOOD_BEVERAGE)) {
    steps.push(['food-beverage', async (tx) => {
      await fillFoodBeverageSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(REPAIR)) {
    steps.push(['repair', async (tx) => {
      await fillRepairSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(ORGANIZATIONS)) {
    steps.push(['organizations', async (tx) => {
      await fillOrganizationsSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(EMPLOYMENT_ACTIVITIES)) {
    steps.push(['employment-activities', async (tx) => {
      await fillEmploymentActivitiesSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(ANIMALS)) {
    steps.push(['animals', async (tx) => {
      await fillAnimalsSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(BNI)) {
    steps.push(['bni', async (tx) => {
      if (await tx.csRecord.count({ where: { businessId: t.businessId, moduleKey: { startsWith: 'bn-' }, title: { startsWith: '[DEMO]' } } })) return;
      await fillBniSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(TRAVEL)) {
    steps.push(['travel', async (tx) => {
      if (await tx.csRecord.count({ where: { businessId: t.businessId, moduleKey: { startsWith: 'tv-' }, title: { startsWith: '[DEMO]' } } })) return;
      await fillTravelSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(ART_ENTERTAINMENT)) {
    steps.push(['art-entertainment', async (tx) => {
      if (await tx.csRecord.count({ where: { businessId: t.businessId, moduleKey: { startsWith: 'ae-' }, title: { startsWith: '[DEMO]' } } })) return;
      await fillArtEntertainmentSample(tx, { ...p, subIndustry: t.subIndustry });
    }]);
  } else if (products.includes(TELECOM)) {
    steps.push(['telecom', async (tx) => {
      await fillTelecomSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
  } else if (products.includes(SPORTS_LEISURE)) {
    steps.push(['sports-leisure', async (tx) => {
      if (await tx.csRecord.count({ where: { businessId: t.businessId, moduleKey: { startsWith: 'sl-' } } })) return;
      await fillSportsLeisureSample(tx, { businessId: t.businessId, ownerUserId: t.ownerUserId, industryKey });
    }]);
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
  } else if (products.includes(PROPERTY_SERVICES)) {
    steps.push(['property-services', async (tx) => {
      // Job numbers (SJ-0001…) are unique per business: only fill a workspace nobody has started.
      if (await tx.psJob.count({ where })) return;
      await fillPropertyServicesSample(tx, { ...ctx, industryKey });
    }]);
  } else if (products.includes(PRINT)) {
    steps.push(['print', async (tx) => {
      // Order numbers (JB-0001…) are unique per business: only fill a shop nobody has started.
      if (await tx.printOrder.count({ where })) return;
      await fillPrintSample(tx, { ...ctx, industryKey });
    }]);
  } else if (CONFIGURABLE_PRODUCTS.some((p) => products.includes(p))) {
    // Configurable OS records (including Architecture & Engineering) come from the published configuration.
    steps.push(['consulting', async (tx) => {
      // Record numbers (BA-0001…) are per business + operation: only fill a workspace nobody has started.
      if ((await tx.csRecord.count({ where })) || (await tx.csMeeting.count({ where }))) return;
      await fillConsultingSample(tx, { ...ctx, industryKey });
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
  // These OSes keep their operations in configurable records, so they have no
  // sample customers of their own: add the shared ones first so Finance can
  // bill them, then Finance and HR (which also feed the Management reports).
  const staffSet = STAFF_SET.find(([product]) => products.includes(product))?.[1];
  if (staffSet) steps.push(['customers', (tx) => fillCustomers(tx, ctx)]);
  // Animals, Employment Activities and Repair demos keep only their own records.
  if (!products.includes(ANIMALS) && !products.includes(EMPLOYMENT_ACTIVITIES) && !products.includes(REPAIR)) steps.push(
    ['finance', (tx) => fillFinance(tx, ctx)],
    ['hr', (tx) => fillHr(tx, { ...ctx, staff: staffSet ?? (products.includes(HEALTH) ? 'health' : 'general') })],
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
