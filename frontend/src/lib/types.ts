export type Status =
  | "Pengajuan"
  | "Diterima"
  | "Produksi"
  | "Selesai"
  | "Dikirim Sebagian"
  | "Dikirim";
export type Risk = "Rendah" | "Sedang" | "Tinggi";
export type PaymentStatusLabel = "Belum Bayar" | "DP" | "Lunas";
export type MessageIntentLabel = "Pemesanan" | "Tanya Produk" | "Keluhan" | "Lainnya";
export type ServiceMode = "live" | "fallback";
export type Page =
  | "dashboard"
  | "orders"
  | "customers"
  | "customerDetail"
  | "finance"
  | "add"
  | "ai"
  | "detail"
  | "queue";

export type CustomerItem = {
  id: string;
  customerCode: string;
  name: string;
  organization: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  ordersCount: number;
  activeOrdersCount: number;
  totalQuantity: number;
  totalSpent: number;
  isRepeatCustomer: boolean;
  lastOrderAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CustomersListResponse = {
  items: CustomerItem[];
  total: number;
  repeatTotal: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type OrderShipmentItem = {
  id: string;
  batchNumber: number;
  quantity: number;
  shippedAt: string;
  recipientName: string | null;
  courier: string | null;
  trackingNumber: string | null;
  notes: string | null;
  createdAt: string;
};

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
  completed?: boolean;
  completedAt?: string | null;
};

export type OrderHistoryItem = {
  id?: string;
  from: Status | null;
  to: Status;
  note?: string | null;
  at: string;
};

export type RiskAssessmentItem = {
  id: string;
  score: number;
  category: Risk;
  reason: string | null;
  modelVersion: string | null;
  estimatedRemainingDays: number;
  deadlineAtSnapshot: string;
  statusAtSnapshot: Status;
  factors: Record<string, unknown> | null;
  assessedAt: string;
};

export type Order = {
  id: string;
  dbId?: string;
  taskName: string;
  customerId: string;
  customerCode?: string;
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
  shippedQty: number;
  remainingShipment: number;
  allowPartialDelivery: boolean;
  received: string;
  deadline: string;
  estimatedDurationDays: number;
  estimatedRemainingDays: number;
  status: Status;
  risk: Risk;
  riskScore: number;
  riskReason?: string | null;
  riskAssessedAt?: string | null;
  riskRecommendation?: string;
  design: string;
  notes?: string;
  detailsCount: number;
  completedCount: number;
  shipmentsCount: number;
  details: DetailRow[];
  shipments: OrderShipmentItem[];
  history: OrderHistoryItem[];
  riskHistory?: RiskAssessmentItem[];
  finance?: FinanceData;
};

export type DsRecommendation = {
  id: string;
  level: "high" | "medium" | "info";
  title: string;
  description: string;
  metric?: string;
  actionOrderId?: string;
};

export type DashboardResponse = {
  stats: {
    total: number;
    pengajuan: number;
    diterima: number;
    produksi: number;
    selesai: number;
    dikirimSebagian: number;
    dikirim: number;
    approaching: number;
    overdue: number;
    workingPcs: number;
    remainingShipmentPcs: number;
    embroideryProcesses: number;
    totalCustomers: number;
    repeatCustomers: number;
  };
  priorityOrders: Order[];
  intentSummary: Record<MessageIntentLabel, number>;
  dsInsights: {
    modelVersion: string;
    serviceMode: ServiceMode;
    serviceNotice: string | null;
    riskDistribution: {
      rendah: number;
      sedang: number;
      tinggi: number;
    };
    averageActiveRiskScore: number;
    weeklyEmbroideryCapacityBatches: number;
    activeEmbroideryBatches: number;
    capacityUtilizationPercent: number;
    recommendations: DsRecommendation[];
  };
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
    mediumRiskCount: number;
    lowRiskCount: number;
    totalRemainingPcs: number;
    embroideryProcesses: number;
    weeklyCapacityBatches: number;
    modelVersion: string;
  };
  recommendations: DsRecommendation[];
};

export type AiParseResponse = {
  aiParseLogId: string;
  intent: MessageIntentLabel;
  intentCode: "PEMESANAN" | "TANYA_PRODUK" | "KELUHAN" | "LAINNYA";
  intentConfidence: number | null;
  modelName: string;
  promptVersion?: string | null;
  latencyMs?: number | null;
  serviceMode: ServiceMode;
  serviceNotice: string | null;
  needsReview: boolean;
  summary: string;
  extracted: {
    customer: string;
    product: string;
    quantity: string;
    received: string;
    deadline: string;
    unitPrice?: string;
    paymentStatus?: "" | "DP" | "Lunas";
    notes: string;
  };
  details: DetailRow[];
  uncertainFields: string[];
};

export type AiLogItem = {
  id: string;
  orderId: string | null;
  orderCode: string | null;
  sourceChannel: string;
  rawText: string;
  intent: MessageIntentLabel;
  intentCode: "PEMESANAN" | "TANYA_PRODUK" | "KELUHAN" | "LAINNYA";
  intentConfidence: number | null;
  status: "DRAFT" | "REVIEWED" | "SAVED" | "REJECTED" | "FAILED";
  modelName: string | null;
  errorMessage: string | null;
  needsReview: boolean;
  extractedData: Record<string, unknown> | null;
  createdAt: string;
  reviewedAt: string | null;
};

export type AiLogsListResponse = {
  items: AiLogItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
};

export type WhatsappMessageItem = {
  id: string;
  waMessageId: string | null;
  customerId: string | null;
  customerName: string | null;
  orderId: string | null;
  orderCode: string | null;
  aiParseLogId: string | null;
  phoneNumber: string;
  senderName: string | null;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  intent: MessageIntentLabel | null;
  intentCode: "PEMESANAN" | "TANYA_PRODUK" | "KELUHAN" | "LAINNYA" | null;
  intentConfidence: number | null;
  isAutoReply: boolean;
  handoffRequired: boolean;
  deliveryStatus: "RECEIVED" | "SENT" | "SIMULATED" | "FAILED";
  modelName: string | null;
  createdAt: string;
};

export type WhatsappStatusResponse = {
  connected: boolean;
  cloudApiConfigured: boolean;
  autoReplyEnabled: boolean;
  webhookPath: string;
  config: {
    phoneNumberId: string;
    businessAccountId: string;
    verifyToken: string;
    hasAccessToken: boolean;
    accessTokenMasked: string;
    hasAppSecret: boolean;
    verifiedName: string | null;
    displayPhoneNumber: string | null;
    qualityRating: string | null;
    lastVerifiedAt: string | null;
    source: "database" | "env" | "unconfigured";
  };
  stats: {
    totalMessages: number;
    autoReplies: number;
    handoffCount: number;
  };
};

export type AiReportItem = {
  id: string;
  title: string;
  periodLabel: string;
  dateFrom: string;
  dateTo: string;
  focusPrompt: string | null;
  summary: string;
  contentMd: string;
  metrics: Record<string, unknown>;
  modelName: string | null;
  serviceMode: string;
  createdAt: string;
};

export type VectorSearchStatus = {
  pgvectorInstalled: boolean;
  nativeVectorColumnReady: boolean;
  engine: "pgvector_native" | "postgresql_json_cosine";
  embeddingDim: number;
  documentCount: number;
  recommendation: string;
};

export type KnowledgeDocumentItem = {
  id: string;
  title: string;
  category: "PRODUK" | "FAQ" | "SOP" | "RIWAYAT_PESANAN";
  content: string;
  similarity?: number;
  updatedAt: string;
};
