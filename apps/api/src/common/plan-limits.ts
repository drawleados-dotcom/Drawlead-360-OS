import { ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Blocks adding a team member or branch beyond the business's plan limit
 * (Plan.maxUsers / Plan.maxBranches; null or no plan = unlimited).
 */
export async function assertPlanLimit(prisma: PrismaService, businessId: string, what: 'users' | 'branches') {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { plan: { select: { name: true, maxUsers: true, maxBranches: true } } },
  });
  const plan = business?.plan;
  const limit = what === 'users' ? plan?.maxUsers : plan?.maxBranches;
  if (!plan || limit == null) return;
  const used =
    what === 'users'
      ? await prisma.membership.count({ where: { businessId, status: { not: 'REVOKED' } } })
      : await prisma.branch.count({ where: { businessId } });
  if (used >= limit) {
    const noun = what === 'users' ? (limit === 1 ? 'team member' : 'team members') : limit === 1 ? 'branch' : 'branches';
    throw new ForbiddenException(`The ${plan.name} plan allows ${limit} ${noun}. Ask Drawlead to upgrade the plan.`);
  }
}
