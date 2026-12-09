import { apiClient, setStoredToken } from "./api-client";
import type {
  AiLogItem,
  AiLogsListResponse,
  AiParseResponse,
  AuthUser,
  DashboardResponse,
  DetailRow,
  Order,
  OrdersListResponse,
  PaymentStatusLabel,
  ProductItem,
  QueueResponse,
  ServiceMode,
  Status,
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
  }) {
    const { data } = await apiClient.get<OrdersListResponse>("/orders", { params });
    return data;
  },
  async exportCsv(params: {
    sort?: string;
    q?: string;
    status?: string;
    deadline?: string;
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
    customer: string;
    product: string;
    quantity: number;
    received: string;
    deadline: string;
    design: string;
    notes: string;
    unitPrice: number;
    paymentStatus: PaymentStatusLabel;
    estimatedDurationDays?: number;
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
      paymentStatus?: PaymentStatusLabel;
      remaining?: number;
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
};
