import { Prisma, PrismaClient } from '@prisma/client';
import { attendanceCost } from './costing';

type Db = PrismaClient | Prisma.TransactionClient;

export type CostBreakdown = Record<string, number>;

export interface ProjectCost {
  byCategory: CostBreakdown;
  total: number;
}

/**
 * Actual cost per project, by category:
 *   • Expenses recorded against the project (their own category)
 *   • Materials = stock issued (OUT) to the project, at cost
 *   • Labour   = attendance at the project × each employee's wage terms
 *
 * Purchases into stock (IN) are not a project cost until issued.
 */
export async function projectCosts(
  db: Db,
  businessId: string,
  projectIds?: string[],
): Promise<Map<string, ProjectCost>> {
  const projectFilter = projectIds ? { in: projectIds } : { not: null };

  const [expenses, materials, attendance] = await Promise.all([
    db.expense.groupBy({
      by: ['projectId', 'category'],
      where: { businessId, projectId: projectFilter },
      _sum: { amount: true },
    }),
    db.stockMovement.groupBy({
      by: ['projectId'],
      where: { businessId, type: 'OUT', projectId: projectFilter },
      _sum: { totalCost: true },
    }),
    db.attendance.findMany({
      where: { businessId, projectId: projectFilter, status: { in: ['PRESENT', 'HALF_DAY'] } },
      select: {
        projectId: true,
        status: true,
        overtimeHours: true,
        employee: { select: { wageType: true, wageRate: true } },
      },
    }),
  ]);

  const result = new Map<string, ProjectCost>();
  const add = (projectId: string | null, category: string, amount: number) => {
    if (!projectId || !amount) return;
    const entry = result.get(projectId) ?? { byCategory: {}, total: 0 };
    entry.byCategory[category] = (entry.byCategory[category] ?? 0) + amount;
    entry.total += amount;
    result.set(projectId, entry);
  };

  for (const e of expenses) add(e.projectId, e.category, e._sum.amount ?? 0);
  for (const m of materials) add(m.projectId, 'Materials', m._sum.totalCost ?? 0);
  for (const a of attendance) add(a.projectId, 'Labour', attendanceCost(a.employee, a));

  return result;
}

export function emptyCost(): ProjectCost {
  return { byCategory: {}, total: 0 };
}
