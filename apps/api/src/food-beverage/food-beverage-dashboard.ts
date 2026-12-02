import { isPlainObject, RecordsOp } from '../consulting/consulting-access';
import { closedKeys } from '../consulting/consulting-records.service';

export interface FoodBeverageDashboardData {
  totalProducts: number | null;
  totalOrders: number | null;
  totalCustomers: number | null;
  activeCustomers: number | null;
  availableStock: number | null;
  pendingOrders: number | null;
  lowStockItems: number | null;
  activeStaff: number | null;
  pendingActivities: number | null;
  recentActivities: { id: string; title: string; moduleKey: string; operation: string; at: Date }[];
}

interface FoodRecord {
  id: string;
  moduleKey: string;
  title: string;
  status: string;
  data: unknown;
  updatedAt: Date;
}

/** Summarises only the Food & Beverage records the caller's published OS exposes. */
export function foodBeverageDashboard(ops: readonly RecordsOp[], rows: readonly FoodRecord[]): FoodBeverageDashboardData {
  const foodOps = ops.filter((op) => op.key.startsWith('fb-'));
  const has = (key: string) => foodOps.some((op) => op.key === key);
  const rowsFor = (key: string) => rows.filter((row) => row.moduleKey === key);
  const orders = rowsFor('fb-customers-orders').filter((row) => isPlainObject(row.data) && row.data.record_type === 'Order');
  const customers = rowsFor('fb-customers-orders').filter((row) => isPlainObject(row.data) && row.data.record_type === 'Customer');
  const inventory = rowsFor('fb-inventory');
  const pending = (key: string) => {
    const op = foodOps.find((item) => item.key === key);
    return op ? rowsFor(key).filter((row) => !closedKeys(op.schema).includes(row.status)).length : 0;
  };
  const orderOp = foodOps.find((op) => op.key === 'fb-customers-orders');
  const procurementOp = foodOps.find((op) => op.key === 'fb-procurement');
  const stock = inventory.reduce((total, row) => {
    const data = isPlainObject(row.data) ? row.data : {};
    return ['EXPIRED', 'INACTIVE', 'ON_HOLD'].includes(row.status) ? total : total + (typeof data.quantity === 'number' ? data.quantity : 0);
  }, 0);
  const pendingPurchaseRecords = procurementOp ? rowsFor('fb-procurement').filter((row) => {
    const data = isPlainObject(row.data) ? row.data : {};
    return data.record_type !== 'Supplier' && !closedKeys(procurementOp.schema).includes(row.status);
  }).length : 0;

  return {
    totalProducts: has('fb-products') ? rowsFor('fb-products').length : null,
    totalOrders: has('fb-customers-orders') ? orders.length : null,
    totalCustomers: has('fb-customers-orders') ? customers.length : null,
    activeCustomers: has('fb-customers-orders') ? customers.filter((row) => row.status === 'ACTIVE').length : null,
    availableStock: has('fb-inventory') ? stock : null,
    pendingOrders: has('fb-customers-orders') && orderOp ? orders.filter((row) => !closedKeys(orderOp.schema).includes(row.status)).length : null,
    lowStockItems: has('fb-inventory') ? inventory.filter((row) => {
      if (['EXPIRED', 'INACTIVE', 'ON_HOLD'].includes(row.status)) return false;
      const data = isPlainObject(row.data) ? row.data : {};
      return row.status === 'LOW_STOCK' || (typeof data.quantity === 'number' && typeof data.reorder_level === 'number' && data.quantity <= data.reorder_level);
    }).length : null,
    activeStaff: has('fb-staff') ? rowsFor('fb-staff').filter((row) => row.status === 'ACTIVE').length : null,
    pendingActivities: has('fb-production') || has('fb-quality') || has('fb-procurement')
      ? pending('fb-production') + pending('fb-quality') + pendingPurchaseRecords
      : null,
    recentActivities: rows.filter((row) => foodOps.some((op) => op.key === row.moduleKey)).slice(0, 8).map((row) => ({
      id: row.id, title: row.title, moduleKey: row.moduleKey,
      operation: foodOps.find((op) => op.key === row.moduleKey)?.label ?? 'Food & Beverage', at: row.updatedAt,
    })),
  };
}
