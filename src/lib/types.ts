export type Status = "Pengajuan" | "Diterima" | "Produksi" | "Selesai" | "Dikirim";
export type Risk = "Rendah" | "Sedang" | "Tinggi";
export type PaymentStatusLabel = "Belum Bayar" | "DP" | "Lunas";
export type MessageIntentLabel = "Pemesanan" | "Tanya Produk" | "Keluhan" | "Lainnya";
export type Page = "dashboard" | "orders" | "finance" | "add" | "ai" | "detail" | "queue";

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN";
};

export type ProductItem = {
  id: string;
  name: string;
  slug: string;
  requiresEmbroidery: boolean;
  embroideryBatchSize: number;
  defaultMinDays: number | null;
  defaultMaxDays: number | null;
};

export type FinanceData = {
  pricePerItem: number;
  materialCost: number;
  sewingCost: number;
  decorationCost: number;
  accessoriesCost: number;
  packingCost: number;
  otherCost: number;
  downPayment: number;
  paid: number;
};

export type DetailRow = {
  id: string;
  name: string;
  size: string;
  sleeve: "Pendek" | "Panjang";
  nameTag: string;
  logo: string;
  extra: string;
  notes: string;
  uncertain?: boolean;
};

export type OrderHistoryItem = {
  id?: string;
  from: Status | null;
  to: Status;
  note?: string | null;
  at: string;
};

export type Order = {
  id: string; // orderCode (e.g. GSP-0001) untuk URL & tampilan
  dbId?: string; // cuid internal PostgreSQL
  taskName: string;
  customer: string;
  customerContact?: string | null;
  product: string;
  productId?: string;
  requiresEmbroidery?: boolean;
  embroideryBatchSize?: number;
  unitPrice: number;
  paymentStatus: PaymentStatusLabel;
  quantity: number;
  remaining: number;
  received: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  estimatedDurationDays: number;
  estimatedRemainingDays: number;
  status: Status;
  risk: Risk;
  riskScore: number;
  riskReason?: string | null;
  riskAssessedAt?: string | null;
  design: string;
  notes?: string;
  detailsCount: number;
  details: DetailRow[];
  history: OrderHistoryItem[];
  finance?: FinanceData;
};

export type DashboardResponse = {
  stats: {
    total: number;
    pengajuan: number;
    diterima: number;
    produksi: number;
    selesai: number;
    dikirim: number;
    approaching: number;
    overdue: number;
    workingPcs: number;
    embroideryProcesses: number;
  };
  priorityOrders: Order[];
  intentSummary: Record<MessageIntentLabel, number>;
};

export type OrdersListResponse = {
  items: Order[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type QueueResponse = {
  items: Order[];
  summary: {
    totalActive: number;
    displayedCount: number;
    highRiskCount: number;
    totalRemainingPcs: number;
    embroideryProcesses: number;
  };
};

export type AiParseResponse = {
  aiParseLogId: string;
  intent: MessageIntentLabel;
  intentCode: "PEMESANAN" | "TANYA_PRODUK" | "KELUHAN" | "LAINNYA";
  intentConfidence: number;
  modelName: string;
  needsReview: boolean;
  summary: string;
  extracted: {
    customer: string;
    product: string;
    quantity: string;
    received: string;
    deadline: string;
    notes: string;
  };
  details: DetailRow[];
  uncertainFields: string[];
};
