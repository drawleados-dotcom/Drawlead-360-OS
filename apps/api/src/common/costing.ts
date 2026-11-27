import { AttendanceStatus, WageType } from '@prisma/client';

/** Working days a monthly wage is spread over when costing a single day. */
export const WORKING_DAYS_PER_MONTH = 26;
export const HOURS_PER_DAY = 8;

/** Cost of one full working day for an employee's wage terms. */
export function dayRate(wageType: WageType, wageRate: number): number {
  switch (wageType) {
    case 'DAILY':
      return wageRate;
    case 'HOURLY':
      return wageRate * HOURS_PER_DAY;
    case 'MONTHLY':
    default:
      return wageRate / WORKING_DAYS_PER_MONTH;
  }
}

/** Fraction of a day paid for an attendance status. */
export function dayFraction(status: AttendanceStatus): number {
  if (status === 'PRESENT') return 1;
  if (status === 'HALF_DAY') return 0.5;
  return 0; // ABSENT, LEAVE (unpaid by default)
}

/**
 * Labour cost of a single attendance record: paid day fraction plus overtime
 * at the hourly-equivalent rate. Rounded to whole currency units.
 */
export function attendanceCost(
  employee: { wageType: WageType; wageRate: number },
  record: { status: AttendanceStatus; overtimeHours: number },
): number {
  const rate = dayRate(employee.wageType, employee.wageRate);
  const overtime = (record.overtimeHours || 0) * (rate / HOURS_PER_DAY);
  return Math.round(rate * dayFraction(record.status) + overtime);
}

/** Standard cost categories used by budgets and budget-vs-actual. */
export const COST_CATEGORIES = [
  'Materials',
  'Labour',
  'Equipment',
  'Subcontract',
  'Overheads',
  'Other',
] as const;
