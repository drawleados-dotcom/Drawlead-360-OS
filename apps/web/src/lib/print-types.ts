// Print & Production OS: API shapes (mirror apps/api/src/print).

export type PrintPricing = 'PIECE' | 'AREA' | 'STITCH';
export type PrintStatus =
  | 'DRAFT' | 'QUOTED' | 'CONFIRMED' | 'PROOFING' | 'PRE_PRESS' | 'PRODUCTION' | 'FINISHING' | 'READY' | 'DELIVERED' | 'DECLINED' | 'CANCELLED';
export const STAGES: PrintStatus[] = ['CONFIRMED', 'PROOFING', 'PRE_PRESS', 'PRODUCTION', 'FINISHING', 'READY'];
export const STATUS_TONE: Record<PrintStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-600',
  QUOTED: 'bg-sky-50 text-sky-700',
  CONFIRMED: 'bg-indigo-50 text-indigo-700',
  PROOFING: 'bg-violet-50 text-violet-700',
  PRE_PRESS: 'bg-amber-50 text-amber-700',
  PRODUCTION: 'bg-blue-50 text-blue-700',
  FINISHING: 'bg-cyan-50 text-cyan-700',
  READY: 'bg-emerald-50 text-emerald-700',
  DELIVERED: 'bg-emerald-100 text-emerald-800',
  DECLINED: 'bg-red-50 text-red-600',
  CANCELLED: 'bg-slate-100 text-slate-400',
};
export const PRICING_LABEL: Record<PrintPricing, string> = { PIECE: 'Per piece', AREA: 'Per sq ft', STITCH: 'Per 1,000 stitches' };

export interface PrintOption { name: string; price: number; per: 'UNIT' | 'SQFT' | 'ORDER' }
export interface PrintSlab { minQty: number; rate: number }

export interface PrintSettings {
  numberPrefix: string;
  taxRate: number;
  quoteValidDays: number;
  turnaroundDays: number;
  stageLabels: Record<string, string>;
  machines: string[];
  paymentInstructions: string;
  group: string;
}

export interface PrintProduct {
  id: string;
  name: string;
  category: string | null;
  pricing: PrintPricing;
  unitLabel: string;
  rate: number;
  slabs: PrintSlab[];
  options: PrintOption[];
  setupCharge: number;
  minQty: number;
  turnaroundDays: number;
  description: string | null;
  isActive: boolean;
  used: number;
}

export interface PriceResult { rate: number; measure: number; perPiece: number; optionsTotal: number; setupCharge: number; amount: number }

export interface Named { id: string; name: string }

export interface PrintOrderRow {
  id: string;
  number: string;
  title: string;
  status: PrintStatus;
  rush: boolean;
  dueDate: string | null;
  total: number;
  delivery: string;
  machine: string | null;
  customer: { id: string; name: string; phone: string | null };
  items: number;
  latestProof: { version: number; status: 'PENDING' | 'APPROVED' | 'CHANGES' } | null;
  operator: Named | null;
  designer: Named | null;
  late: boolean;
  createdAt: string;
}

export interface PrintItem {
  id: string;
  productId: string | null;
  description: string;
  pricing: PrintPricing;
  unitLabel: string;
  quantity: number;
  width: number | null;
  height: number | null;
  stitches: number | null;
  rate: number;
  options: PrintOption[];
  setupCharge: number;
  amount: number;
  specs: string | null;
  product: { id: string; name: string; isActive: boolean } | null;
}

export interface PrintProof {
  id: string;
  version: number;
  note: string | null;
  status: 'PENDING' | 'APPROVED' | 'CHANGES';
  feedback: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  createdAt: string;
  file: { id: string; name: string; mimeType: string; url: string; downloadUrl: string } | null;
}

export interface PrintFile { id: string; kind: string; name: string; mimeType: string; size: number; createdAt: string; uploadedBy: string | null; url: string; downloadUrl: string }

export interface PrintOrder {
  id: string;
  number: string;
  title: string;
  status: PrintStatus;
  rush: boolean;
  dueDate: string | null;
  proofRequired: boolean;
  delivery: 'PICKUP' | 'DELIVERY' | 'INSTALLATION';
  deliveryAddress: string | null;
  machine: string | null;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  quotedAt: string | null;
  validUntil: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  deliveredAt: string | null;
  receivedBy: string | null;
  notes: string | null;
  createdAt: string;
  late: boolean;
  customer: { id: string; name: string; company: string | null; phone: string | null; email: string | null; address: string | null };
  designer: Named | null;
  operator: Named | null;
  createdBy: string | null;
  items: PrintItem[];
  proofs: PrintProof[];
  files: PrintFile[];
  events: { id: string; action: string; status: string | null; note: string | null; actorName: string | null; createdAt: string }[];
  invoice: null | {
    id: string; number: string; status: string; total?: number; amountPaid?: number; issueDate?: string; dueDate?: string | null;
    payments?: { id: string; amount: number; date: string; method: string | null; reference: string | null }[];
  };
  balance: number | null;
  canEditItems: boolean;
}

export interface PrintDashboard {
  counts: {
    estimates: number; estimatesValue: number; sentEstimates: number; inProduction: number; ready: number; late: number; dueToday: number;
    rush: number; proofsWaiting: number; deliveredThisMonth: number; ordersThisMonth: number; orderValueThisMonth: number;
  };
  board: { status: PrintStatus; count: number; value: number }[];
  upcoming: { id: string; number: string; title: string; status: PrintStatus; dueDate: string | null; rush: boolean; customer: { name: string } }[];
  estimates: { id: string; number: string; title: string; status: PrintStatus; total: number; validUntil: string | null; customer: { name: string } }[];
  money: null | { revenueThisMonth: number; outstanding: number; overdueInvoices: number; chart: { month: string; label: string; revenue: number }[] };
}

export interface PrintCustomerRow {
  id: string; name: string; company: string | null; phone: string | null; email: string | null; createdAt: string;
  orders: number; openOrders: number; outstanding: number; lastOrderAt: string | null;
}
