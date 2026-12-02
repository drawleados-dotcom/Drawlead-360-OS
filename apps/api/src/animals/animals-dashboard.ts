import { isPlainObject, RecordsOp } from '../consulting/consulting-access';
import { closedKeys } from '../consulting/consulting-records.service';

export interface AnimalsDashboardData {
  totalAnimals: number | null; petOwners: number | null; upcomingAppointments: number | null; todayAppointments: number | null;
  activeServices: number | null; boardingReservations: number | null; availableProducts: number | null; lowStockItems: number | null;
  activeStaff: number | null; recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}
interface AnimalRecord { id: string; moduleKey: string; title: string; status: string; data: unknown; updatedAt: Date; }
const today = new Date().toISOString().slice(0, 10);

export function animalsDashboard(ops: readonly RecordsOp[], rows: readonly AnimalRecord[]): AnimalsDashboardData {
  const animalsOps = ops.filter((op) => op.key.startsWith('an-'));
  const has = (key: string) => animalsOps.some((op) => op.key === key);
  const of = (key: string) => rows.filter((row) => row.moduleKey === key);
  const entries = (key: string) => of(key).filter((row) => isPlainObject(row.data));
  const dataOf = (row: AnimalRecord) => isPlainObject(row.data) ? row.data : {};
  const pets = entries('an-pets-owners').filter((row) => dataOf(row).record_type === 'Animal');
  const owners = entries('an-pets-owners').filter((row) => dataOf(row).record_type === 'Owner');
  const appointments = entries('an-services-appointments').filter((row) => dataOf(row).record_type === 'Appointment');
  const serviceOp = animalsOps.find((op) => op.key === 'an-services-appointments');
  const apptClosed = serviceOp ? closedKeys(serviceOp.schema) : [];
  const reservations = entries('an-boarding').filter((row) => dataOf(row).record_type === 'Reservation');
  const stock = entries('an-products-inventory').filter((row) => !['EXPIRED', 'INACTIVE', 'ON_HOLD'].includes(row.status));
  return {
    totalAnimals: has('an-pets-owners') ? pets.length : null,
    petOwners: has('an-pets-owners') ? owners.length : null,
    upcomingAppointments: has('an-services-appointments') ? appointments.filter((row) => typeof dataOf(row).appointment_date === 'string' && (dataOf(row).appointment_date as string) >= today && !apptClosed.includes(row.status)).length : null,
    todayAppointments: has('an-services-appointments') ? appointments.filter((row) => dataOf(row).appointment_date === today && !apptClosed.includes(row.status)).length : null,
    activeServices: has('an-services-appointments') ? entries('an-services-appointments').filter((row) => dataOf(row).record_type === 'Service' && row.status === 'ACTIVE').length : null,
    boardingReservations: has('an-boarding') ? reservations.filter((row) => !['COMPLETED', 'CANCELLED'].includes(row.status)).length : null,
    availableProducts: has('an-products-inventory') ? stock.length : null,
    lowStockItems: has('an-products-inventory') ? stock.filter((row) => row.status === 'LOW_STOCK' || (typeof dataOf(row).quantity === 'number' && typeof dataOf(row).reorder_level === 'number' && (dataOf(row).quantity as number) <= (dataOf(row).reorder_level as number))).length : null,
    activeStaff: has('an-staff') ? of('an-staff').filter((row) => row.status === 'ACTIVE').length : null,
    recentActivities: rows.filter((row) => animalsOps.some((op) => op.key === row.moduleKey)).slice(0, 8).map((row) => ({ id: row.id, title: row.title, moduleKey: row.moduleKey, operation: animalsOps.find((op) => op.key === row.moduleKey)?.label ?? 'Animals', at: row.updatedAt })),
  };
}
