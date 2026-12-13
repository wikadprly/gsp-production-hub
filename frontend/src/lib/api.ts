import { apiClient, setStoredToken } from "./api-client";
import type {
  AiLogItem,
  AiLogsListResponse,
  AiParseResponse,
  AiReportItem,
  AuthUser,
  CustomerItem,
  CustomersListResponse,
  DashboardResponse,
  DetailRow,
  KnowledgeDocumentItem,
  Order,
  OrdersListResponse,
  PaymentStatusLabel,
  ProductItem,
  QueueResponse,
  ServiceMode,
  Status,
  VectorSearchStatus,
  WhatsappMessageItem,
  WhatsappStatusResponse,
} from "./types";

export const authApi = {
  async me() {
    const { data } = await apiClient.get<{ user: AuthUser | null }>("/auth/me");
    return data.user;
  },
  async login(email: string, password: string) {
    const { data } = await apiClient.post<{ user: AuthUser; token?: string }>("/auth/login", {
      email,
      password,
    });
    if (data.token) setStoredToken(data.token);
    return data.user;
  },
  async logout() {
    try {
      await apiClient.post("/auth/logout");
    } finally {
      setStoredToken(null);
    }
  },
};

export const productsApi = {
  async list() {
    const { data } = await apiClient.get<{ items: ProductItem[] }>("/products");
    return data.items;
  },
};

export const customersApi = {
  async list(params?: {
    q?: string;
    sort?: "recent" | "orders" | "name";
    repeatOnly?: boolean;
    page?: number;
    pageSize?: number;
  }) {
    const { data } = await apiClient.get<CustomersListResponse>("/customers", { params });
    return data;
  },
  async getById(id: string) {
    const { data } = await apiClient.get<{ customer: CustomerItem; orders: Order[] }>(
      `/customers/${encodeURIComponent(id)}`,
    );
    return data;
  },
  async create(payload: {
    name: string;
    organization?: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
  }) {
    const { data } = await apiClient.post<{ customer: CustomerItem }>("/customers", payload);
    return data.customer;
  },
  async update(
    id: string,
    payload: {
      name?: string;
      organization?: string;
      phone?: string;
      email?: string;
      address?: string;
      notes?: string;
    },
  ) {
    const { data } = await apiClient.patch<{ customer: CustomerItem }>(
      `/customers/${encodeURIComponent(id)}`,
      payload,
    );
    return data.customer;
  },
  async remove(id: string) {
    const { data } = await apiClient.delete<{ ok: boolean; id: string }>(
      `/customers/${encodeURIComponent(id)}`,
    );
    return data;
  },
};

export const dashboardApi = {
  async get() {
    const { data } = await apiClient.get<DashboardResponse>("/dashboard");
    return data;
  },
};

export const queueApi = {
  async get(limit = 40) {
    const { data } = await apiClient.get<QueueResponse>("/queue", {
      params: { limit },
    });
    return data;
  },
};

export const ordersApi = {
  async list(params: {
    page?: number;
    pageSize?: number;
    sort?: string;
    q?: string;
    status?: string;
    deadline?: string;
    customerId?: string;
    partialOnly?: boolean;
  }) {
    const { data } = await apiClient.get<OrdersListResponse>("/orders", { params });
    return data;
  },
  async exportCsv(params: {
    sort?: string;
    q?: string;
    status?: string;
    deadline?: string;
    customerId?: string;
    partialOnly?: boolean;
  }) {
    const response = await apiClient.get<Blob>("/orders/export", {
      params,
      responseType: "blob",
    });
    const disposition = response.headers["content-disposition"] as string | undefined;
    const match = disposition?.match(/filename="?([^";]+)"?/i);
    const filename = match?.[1] || `pesanan-gsp-${new Date().toISOString().slice(0, 10)}.csv`;
    return { blob: response.data as Blob, filename };
  },
  async getById(id: string) {
    const { data } = await apiClient.get<{ order: Order }>(`/orders/${encodeURIComponent(id)}`);
    return data.order;
  },
  async create(payload: {
    customerId?: string;
    customer: string;
    customerContact?: string;
    product: string;
    quantity: number;
    received: string;
    deadline: string;
    design: string;
    notes: string;
    unitPrice: number;
    paymentStatus: PaymentStatusLabel;
    estimatedDurationDays?: number;
    allowPartialDelivery?: boolean;
    aiParseLogId?: string;
    details: DetailRow[];
  }) {
    const { data } = await apiClient.post<{
      order: Order;
      riskService?: { mode: ServiceMode; modelVersion: string; notice: string | null };
    }>("/orders", payload);
    return data;
  },
  async updateMeta(
    id: string,
    patch: {
      customerId?: string;
      customer?: string;
      customerContact?: string;
      taskName?: string;
      product?: string;
      quantity?: number;
      received?: string;
      deadline?: string;
      estimatedDurationDays?: number;
      unitPrice?: number;
      paymentStatus?: PaymentStatusLabel;
      remaining?: number;
      allowPartialDelivery?: boolean;
      notes?: string;
      design?: string;
    },
  ) {
    const { data } = await apiClient.patch<{ order: Order }>(
      `/orders/${encodeURIComponent(id)}`,
      patch,
    );
    return data.order;
  },
  async addShipment(
    id: string,
    payload: {
      quantity: number;
      shippedAt?: string;
      recipientName?: string;
      courier?: string;
      trackingNumber?: string;
      notes?: string;
    },
  ) {
    const { data } = await apiClient.post<{ order: Order }>(
      `/orders/${encodeURIComponent(id)}/shipments`,
      payload,
    );
    return data.order;
  },
  async removeShipment(id: string, shipmentId: string) {
    const { data } = await apiClient.delete<{ order: Order }>(
      `/orders/${encodeURIComponent(id)}/shipments/${encodeURIComponent(shipmentId)}`,
    );
    return data.order;
  },
  async updateStatus(id: string, status: Status, note?: string) {
    const { data } = await apiClient.patch<{
      order: Order;
      riskService?: { mode: ServiceMode; modelVersion: string; notice: string | null };
    }>(`/orders/${encodeURIComponent(id)}/status`, { status, note });
    return data;
  },
  async updateItems(id: string, details: DetailRow[], syncQuantity = false) {
    const { data } = await apiClient.put<{ order: Order }>(
      `/orders/${encodeURIComponent(id)}/items`,
      { details, syncQuantity },
    );
    return data.order;
  },
  async reassessRisk(id: string) {
    const { data } = await apiClient.post<{
      order: Order;
      riskService?: { mode: ServiceMode; modelVersion: string; notice: string | null };
    }>(`/orders/${encodeURIComponent(id)}/risk/reassess`);
    return data;
  },
  async remove(id: string) {
    const { data } = await apiClient.delete<{ ok: boolean; id: string }>(
      `/orders/${encodeURIComponent(id)}`,
    );
    return data;
  },
};

export const aiApi = {
  async parse(text: string, sourceChannel: "WHATSAPP" | "INSTAGRAM" | "OFFLINE" | "EXCEL" = "WHATSAPP") {
    const { data } = await apiClient.post<AiParseResponse>(
      "/ai/parse",
      {
        text,
        sourceChannel,
      },
      {
        timeout: 45000,
      },
    );
    return data;
  },
  async parseNames(text: string, product?: string) {
    const { data } = await apiClient.post<{ rows: DetailRow[] }>("/ai/parse-names", {
      text,
      product,
    });
    return data.rows;
  },
  async listLogs(params?: {
    intent?: string;
    status?: string;
    page?: number;
    pageSize?: number;
  }) {
    const { data } = await apiClient.get<AiLogsListResponse>("/ai/logs", { params });
    return data;
  },
  async getLog(id: string) {
    const { data } = await apiClient.get<{ log: AiLogItem }>(`/ai/logs/${encodeURIComponent(id)}`);
    return data.log;
  },
  async updateLogStatus(id: string, status: "DRAFT" | "REVIEWED" | "REJECTED") {
    const { data } = await apiClient.patch<{ success: boolean; log: AiLogItem }>(
      `/ai/logs/${encodeURIComponent(id)}/status`,
      { status },
    );
    return data.log;
  },
  async removeLog(id: string) {
    const { data } = await apiClient.delete<{ success: boolean; ok: boolean; id: string }>(
      `/ai/logs/${encodeURIComponent(id)}`,
    );
    return data;
  },
  async generateReport(payload: {
    periodPreset: "7d" | "30d" | "month" | "custom";
    dateFrom?: string;
    dateTo?: string;
    focusPrompt?: string;
  }) {
    const { data } = await apiClient.post<{ report: AiReportItem }>(
      "/ai/reports/generate",
      payload,
      { timeout: 45000 },
    );
    return data.report;
  },
  async listReports() {
    const { data } = await apiClient.get<{ items: AiReportItem[]; total: number }>("/ai/reports");
    return data;
  },
  async removeReport(id: string) {
    const { data } = await apiClient.delete<{ ok: boolean; id: string }>(
      `/ai/reports/${encodeURIComponent(id)}`,
    );
    return data;
  },
  async searchKnowledge(params?: { q?: string; category?: string; limit?: number }) {
    const { data } = await apiClient.get<{
      query: string;
      vectorStatus: VectorSearchStatus;
      items: KnowledgeDocumentItem[];
    }>("/ai/knowledge", { params });
    return data;
  },
  async addKnowledge(payload: {
    title: string;
    category: "PRODUK" | "FAQ" | "SOP" | "RIWAYAT_PESANAN";
    content: string;
  }) {
    const { data } = await apiClient.post<{ document: KnowledgeDocumentItem }>(
      "/ai/knowledge",
      payload,
    );
    return data.document;
  },
  async removeKnowledge(id: string) {
    const { data } = await apiClient.delete<{ ok: boolean; id: string }>(
      `/ai/knowledge/${encodeURIComponent(id)}`,
    );
    return data;
  },
};

export const whatsappApi = {
  async status() {
    const { data } = await apiClient.get<WhatsappStatusResponse>("/whatsapp/status");
    return data;
  },
  async saveConfig(payload: {
    phoneNumberId?: string;
    businessAccountId?: string;
    accessToken?: string;
    verifyToken?: string;
    appSecret?: string;
    autoReplyEnabled?: boolean;
  }) {
    const { data } = await apiClient.put<{
      cloudApiConfigured: boolean;
      autoReplyEnabled: boolean;
      config: WhatsappStatusResponse["config"];
    }>("/whatsapp/config", payload);
    return data;
  },
  async testConnection() {
    const { data } = await apiClient.post<{
      verifiedName: string | null;
      displayPhoneNumber: string | null;
      qualityRating: string | null;
      lastVerifiedAt: string | null;
    }>("/whatsapp/test-connection");
    return data;
  },
  async testSend(payload: { phoneNumber: string; text?: string }) {
    const { data } = await apiClient.post<{ message: WhatsappMessageItem }>(
      "/whatsapp/test-send",
      payload,
    );
    return data.message;
  },
  async listMessages(params?: {
    phoneNumber?: string;
    customerId?: string;
    filter?: "all" | "handoff" | "order" | "complaint";
    limit?: number;
  }) {
    const { data } = await apiClient.get<{ items: WhatsappMessageItem[]; total: number }>(
      "/whatsapp/messages",
      { params },
    );
    return data;
  },
  async reply(payload: {
    phoneNumber: string;
    customerId?: string;
    orderId?: string;
    text: string;
  }) {
    const { data } = await apiClient.post<{ message: WhatsappMessageItem }>(
      "/whatsapp/reply",
      payload,
    );
    return data;
  },
};
