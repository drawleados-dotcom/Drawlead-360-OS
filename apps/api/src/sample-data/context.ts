import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

/**
 * Shared plumbing for the sample-data fillers. The same filler runs in two
 * places:
 *   - prisma/seed-*.ts (logins: true) builds the showcase demo businesses and
 *     gives every role its own @drawlead.os login;
 *   - the app (logins: false) fills a customer's business with the same
 *     records, but staff are plain records: nobody can sign in as them.
 */
export interface SampleCtx {
  businessId: string;
  accountId: string;
  /** Account owner: author of sample records that need a user. */
  ownerUserId: string;
  logins: boolean;
}

/** A sample staff member. Without logins, `id` is the owner (for "created by" fields) and `login` is false. */
export interface Person {
  id: string;
  email: string | null;
  login: boolean;
}

export const DEMO_PASSWORD = 'Demo123!';

/** Returns a `demoUser(email, first, last, roleSlug)` that creates a login only when ctx.logins. */
export function personFactory(prisma: Prisma.TransactionClient, ctx: SampleCtx) {
  let hash: string | null = null;
  return async (email: string, firstName: string, lastName: string, roleSlug: string): Promise<Person> => {
    if (!ctx.logins) return { id: ctx.ownerUserId, email: null, login: false };
    hash ??= await bcrypt.hash(DEMO_PASSWORD, 10);
    const role = await prisma.role.findFirstOrThrow({ where: { businessId: ctx.businessId, slug: roleSlug } });
    const user =
      (await prisma.user.findUnique({ where: { email } })) ??
      (await prisma.user.create({ data: { email, passwordHash: hash, firstName, lastName } }));
    await prisma.membership.create({
      data: { userId: user.id, accountId: ctx.accountId, businessId: ctx.businessId, roleId: role.id, scope: 'BUSINESS', status: 'ACTIVE', acceptedAt: new Date() },
    });
    return { id: user.id, email: user.email, login: true };
  };
}

/** The user id to store in a login link (Employee.userId, Doctor.userId…): null for staff without a login. */
export const linkId = (p: Person | null | undefined): string | null => (p?.login ? p.id : null);

/**
 * Adds product settings and (for the showcase demo) business fields without
 * overwriting anything the customer already configured.
 */
export async function mergeBusinessSettings(
  prisma: Prisma.TransactionClient,
  ctx: SampleCtx,
  settings: Record<string, unknown>,
  showcaseFields: { legalName?: string } = {},
) {
  const biz = await prisma.business.findUnique({ where: { id: ctx.businessId }, select: { settings: true } });
  const current = biz?.settings && typeof biz.settings === 'object' && !Array.isArray(biz.settings) ? (biz.settings as Record<string, unknown>) : {};
  const merged = { ...current };
  for (const [key, value] of Object.entries(settings)) if (!(key in merged)) merged[key] = value;
  await prisma.business.update({
    where: { id: ctx.businessId },
    data: { settings: merged as Prisma.InputJsonValue, ...(ctx.logins ? showcaseFields : {}) },
  });
}
