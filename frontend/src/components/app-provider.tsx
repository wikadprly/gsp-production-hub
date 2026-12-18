import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { authApi, ordersApi, productsApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { getNextManualStatus } from "@/lib/order-rules";
import type { OrderFormValues } from "@/lib/order-form";
import type { PendingStatusChange } from "@/components/overlays/status-confirm-modal";
import type {
  AuthUser,
  DetailRow,
  Order,
  Page,
  PaymentStatusLabel,
  ProductItem,
  Status,
} from "@/lib/types";

type ToastState = { message: string; type: "success" | "error" | "info" };
type OrderPreset = "Minggu ini" | "Terlambat" | "Pengiriman Bertahap" | null;

type OrderMetaPatch = {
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
};

type AppContextValue = {
  user: AuthUser | null;
  loggedIn: boolean;
  authChecking: boolean;
  products: ProductItem[];
  refreshKey: number;
  orderPreset: OrderPreset;
  orderPrefill: Partial<OrderFormValues> | null;
  aiDraft: string;
  guideOpen: boolean;
  deleteOrder: Order | null;
  deleting: boolean;
  pendingStatus: PendingStatusChange | null;
  statusUpdating: boolean;
  toast: ToastState | null;
  navigate: (page: Page, id?: string) => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  notify: (message: string, type?: "success" | "error" | "info") => void;
  triggerRefresh: () => void;
  statusChange: (
    id: string,
    status: Status,
    meta?: { from?: Status; customer?: string },
  ) => Promise<Order | null>;
  cancelStatusChange: () => void;
  confirmStatusChange: (note?: string) => Promise<void>;
  saveOrder: (
    data: OrderFormValues,
    details: DetailRow[],
    openDetail?: boolean,
  ) => Promise<Order | null>;
  updateDetails: (
    id: string,
    details: DetailRow[],
    syncQuantity?: boolean,
  ) => Promise<Order | null>;
  updateOrderMeta: (id: string, patch: OrderMetaPatch) => Promise<Order | null>;
  addOrderShipment: (
    id: string,
    payload: {
      quantity: number;
      shippedAt?: string;
      recipientName?: string;
      courier?: string;
      trackingNumber?: string;
      notes?: string;
    },
  ) => Promise<Order | null>;
  removeOrderShipment: (id: string, shipmentId: string) => Promise<Order | null>;
  reassessOrderRisk: (id: string) => Promise<Order | null>;
  setDeleteOrder: (order: Order | null) => void;
  setOrderPreset: (preset: OrderPreset) => void;
  setOrderPrefill: (prefill: Partial<OrderFormValues> | null) => void;
  setAiDraft: (draft: string) => void;
  openGuide: () => void;
  closeGuide: () => void;
  confirmDelete: () => Promise<void>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp harus dipakai di dalam <AppProvider>");
  return context;
}

const PAGE_PATHS: Record<Page, string> = {
  dashboard: "/admin",
  orders: "/admin/orders",
  customers: "/admin/customers",
  customerDetail: "/admin/customers",
  finance: "/admin/finance",
  add: "/admin/orders/new",
  ai: "/admin/ai",
  queue: "/admin/queue",
  detail: "/admin/orders",
  settings: "/admin/settings",
  portfolio: "/admin/portfolio",
};

export function AppProvider({ children }: { children: ReactNode }) {
  const routerNavigate = useNavigate();
  const { pathname } = useLocation();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [deleteOrder, setDeleteOrder] = useState<Order | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<PendingStatusChange | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const statusResolverRef = useRef<((order: Order | null) => void) | null>(null);
  const [orderPreset, setOrderPreset] = useState<OrderPreset>(null);
  const [orderPrefill, setOrderPrefill] = useState<Partial<OrderFormValues> | null>(null);
  const [aiDraft, setAiDraft] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);

  const loggedIn = Boolean(user);

  const notify = useCallback((message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ message, type });
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  // Cek sesi aktif melalui Express backend via Axios
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const currentUser = await authApi.me();
        if (active) setUser(currentUser);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setAuthChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Muat master produk dari PostgreSQL saat admin login
  useEffect(() => {
    if (!user) {
      setProducts([]);
      return;
    }
    let active = true;
    (async () => {
      try {
        const items = await productsApi.list();
        if (active) setProducts(items);
      } catch {
        // fallback ke daftar produk default di constants
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  const navigate = useCallback(
    (next: Page, id?: string) => {
      if (next === "detail" && id) {
        routerNavigate(`/admin/orders/${encodeURIComponent(id)}`);
        return;
      }
      if (next === "customerDetail" && id) {
        routerNavigate(`/admin/customers/${encodeURIComponent(id)}`);
        return;
      }
      routerNavigate(PAGE_PATHS[next] ?? "/admin");
    },
    [routerNavigate],
  );

  const login = useCallback(async (email: string, password: string) => {
    try {
      const authUser = await authApi.login(email, password);
      setUser(authUser);
      setRefreshKey((v) => v + 1);
      notify(`Selamat datang, ${authUser.name}`);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: extractApiError(err, "Login gagal. Periksa email dan kata sandi."),
      };
    }
  }, [notify]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setUser(null);
      routerNavigate("/", { replace: true });
      notify("Anda telah keluar dari sesi admin.", "info");
    }
  }, [notify, routerNavigate]);

  const statusChange = useCallback(
    async (
      id: string,
      status: Status,
      meta?: { from?: Status; customer?: string },
    ): Promise<Order | null> => {
      const from = meta?.from ?? "Pengajuan";
      if (status === "Dikirim Sebagian" || status === "Dikirim") {
        notify("Gunakan fitur Catat Pengiriman untuk memperbarui status kirim.", "error");
        return null;
      }
      if (meta?.from && getNextManualStatus(meta.from) !== status) {
        notify("Status wajib maju satu tahap berurutan.", "error");
        return null;
      }

      if (statusResolverRef.current) {
        statusResolverRef.current(null);
        statusResolverRef.current = null;
      }

      return new Promise<Order | null>((resolve) => {
        statusResolverRef.current = resolve;
        setPendingStatus({
          id,
          customer: meta?.customer,
          from,
          to: status,
        });
      });
    },
    [notify],
  );

  const cancelStatusChange = useCallback(() => {
    if (statusUpdating) return;
    setPendingStatus(null);
    if (statusResolverRef.current) {
      statusResolverRef.current(null);
      statusResolverRef.current = null;
    }
  }, [statusUpdating]);

  const confirmStatusChange = useCallback(
    async (note?: string) => {
      if (!pendingStatus || statusUpdating) return;
      const target = pendingStatus;
      setStatusUpdating(true);
      try {
        const { order } = await ordersApi.updateStatus(target.id, target.to, note);
        setPendingStatus(null);
        setRefreshKey((v) => v + 1);
        notify(`Status ${target.id} berhasil diperbarui ke ${target.to}`);
        if (statusResolverRef.current) {
          statusResolverRef.current(order);
          statusResolverRef.current = null;
        }
      } catch (err) {
        notify(extractApiError(err, "Gagal memperbarui status pesanan."), "error");
        setPendingStatus(null);
        if (statusResolverRef.current) {
          statusResolverRef.current(null);
          statusResolverRef.current = null;
        }
      } finally {
        setStatusUpdating(false);
      }
    },
    [pendingStatus, statusUpdating, notify],
  );

  const saveOrder = useCallback(
    async (
      form: OrderFormValues,
      details: DetailRow[],
      openDetail = false,
    ): Promise<Order | null> => {
      try {
        const { order } = await ordersApi.create({
          customerId: form.customerId || undefined,
          customer: form.customer,
          customerContact: form.customerContact || undefined,
          product: form.product,
          quantity: Number(form.quantity),
          received: form.received,
          deadline: form.deadline,
          design: form.design,
          notes: form.notes,
          unitPrice: Number(form.unitPrice || 0),
          paymentStatus: form.paymentStatus,
          estimatedDurationDays: form.estimatedDurationDays
            ? Number(form.estimatedDurationDays)
            : undefined,
          allowPartialDelivery: Boolean(form.allowPartialDelivery),
          aiParseLogId: form.aiParseLogId,
          details,
        });
        setOrderPrefill(null);
        setRefreshKey((v) => v + 1);
        notify(`Pesanan ${order.id} berhasil disimpan`);
        navigate(openDetail ? "detail" : "orders", openDetail ? order.id : undefined);
        return order;
      } catch (err) {
        notify(extractApiError(err, "Gagal menyimpan pesanan."), "error");
        return null;
      }
    },
    [navigate, notify],
  );

  const updateDetails = useCallback(
    async (id: string, details: DetailRow[], syncQuantity = false): Promise<Order | null> => {
      try {
        const order = await ordersApi.updateItems(id, details, syncQuantity);
        setRefreshKey((v) => v + 1);
        notify(
          syncQuantity
            ? `Rincian disimpan & jumlah pesanan disesuaikan menjadi ${order.quantity} pcs`
            : "Rincian pesanan berhasil disimpan",
        );
        return order;
      } catch (err) {
        notify(extractApiError(err, "Gagal menyimpan rincian pesanan."), "error");
        return null;
      }
    },
    [notify],
  );

  const updateOrderMeta = useCallback(
    async (id: string, patch: OrderMetaPatch): Promise<Order | null> => {
      try {
        const order = await ordersApi.updateMeta(id, patch);
        setRefreshKey((v) => v + 1);
        notify("Data pesanan berhasil diperbarui");
        return order;
      } catch (err) {
        notify(extractApiError(err, "Gagal memperbarui data pesanan."), "error");
        return null;
      }
    },
    [notify],
  );

  const addOrderShipment = useCallback(
    async (
      id: string,
      payload: {
        quantity: number;
        shippedAt?: string;
        recipientName?: string;
        courier?: string;
        trackingNumber?: string;
        notes?: string;
      },
    ): Promise<Order | null> => {
      try {
        const order = await ordersApi.addShipment(id, payload);
        setRefreshKey((v) => v + 1);
        notify(
          order.remainingShipment === 0
            ? `Pengiriman selesai! Seluruh ${order.quantity} pcs telah terkirim.`
            : `Pengiriman ${payload.quantity} pcs dicatat. Sisa pengiriman: ${order.remainingShipment} pcs.`,
        );
        return order;
      } catch (err) {
        notify(extractApiError(err, "Gagal mencatat tahap pengiriman."), "error");
        return null;
      }
    },
    [notify],
  );

  const removeOrderShipment = useCallback(
    async (id: string, shipmentId: string): Promise<Order | null> => {
      try {
        const order = await ordersApi.removeShipment(id, shipmentId);
        setRefreshKey((v) => v + 1);
        notify("Catatan tahap pengiriman berhasil dibatalkan.");
        return order;
      } catch (err) {
        notify(extractApiError(err, "Gagal membatalkan tahap pengiriman."), "error");
        return null;
      }
    },
    [notify],
  );

  const reassessOrderRisk = useCallback(
    async (id: string): Promise<Order | null> => {
      try {
        const { order } = await ordersApi.reassessRisk(id);
        setRefreshKey((v) => v + 1);
        notify(`Skor risiko ${id} diperbarui: ${order.riskScore}/100 (${order.risk})`);
        return order;
      } catch (err) {
        notify(
          extractApiError(err, "Gagal menghitung ulang skor risiko. Silakan coba lagi."),
          "error",
        );
        return null;
      }
    },
    [notify],
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteOrder || deleting) return;
    const targetId = deleteOrder.id;
    setDeleting(true);
    try {
      await ordersApi.remove(targetId);
      setDeleteOrder(null);
      setRefreshKey((v) => v + 1);
      notify(`Pesanan ${targetId} berhasil dihapus`);
      if (pathname.startsWith("/admin/orders/")) {
        navigate("orders");
      }
    } catch (err) {
      notify(extractApiError(err, "Gagal menghapus pesanan."), "error");
    } finally {
      setDeleting(false);
    }
  }, [deleteOrder, deleting, navigate, notify, pathname]);

  const value: AppContextValue = {
    user,
    loggedIn,
    authChecking,
    products,
    refreshKey,
    orderPreset,
    orderPrefill,
    aiDraft,
    guideOpen,
    deleteOrder,
    deleting,
    pendingStatus,
    statusUpdating,
    toast,
    navigate,
    login,
    logout,
    notify,
    triggerRefresh,
    statusChange,
    cancelStatusChange,
    confirmStatusChange,
    saveOrder,
    updateDetails,
    updateOrderMeta,
    addOrderShipment,
    removeOrderShipment,
    reassessOrderRisk,
    setDeleteOrder,
    setOrderPreset,
    setOrderPrefill,
    setAiDraft,
    openGuide: () => setGuideOpen(true),
    closeGuide: () => setGuideOpen(false),
    confirmDelete,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
