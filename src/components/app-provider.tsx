"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type { OrderFormValues } from "@/lib/order-form";
import type {
  AuthUser,
  DetailRow,
  Order,
  Page,
  PaymentStatusLabel,
  ProductItem,
  Status,
} from "@/lib/types";

type ToastState = { message: string; type: "success" | "error" };
type OrderPreset = "Minggu ini" | "Terlambat" | null;

type AppContextValue = {
  user: AuthUser | null;
  loggedIn: boolean;
  authChecking: boolean;
  products: ProductItem[];
  refreshKey: number;
  orderPreset: OrderPreset;
  aiDraft: string;
  guideOpen: boolean;
  deleteOrder: Order | null;
  toast: ToastState | null;
  navigate: (page: Page, id?: string) => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => Promise<void>;
  notify: (message: string, type?: "success" | "error") => void;
  triggerRefresh: () => void;
  statusChange: (id: string, status: Status) => Promise<Order | null>;
  saveOrder: (
    data: OrderFormValues,
    details: DetailRow[],
    openDetail?: boolean,
  ) => Promise<Order | null>;
  updateDetails: (id: string, details: DetailRow[]) => Promise<Order | null>;
  updateOrderMeta: (
    id: string,
    patch: { paymentStatus?: PaymentStatusLabel; remaining?: number; notes?: string; design?: string },
  ) => Promise<Order | null>;
  setDeleteOrder: (order: Order | null) => void;
  setOrderPreset: (preset: OrderPreset) => void;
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
  dashboard: "/",
  orders: "/orders",
  finance: "/finance",
  add: "/orders/new",
  ai: "/ai",
  queue: "/queue",
  detail: "/orders",
};

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [guideOpen, setGuideOpen] = useState(false);
  const [deleteOrder, setDeleteOrder] = useState<Order | null>(null);
  const [orderPreset, setOrderPreset] = useState<OrderPreset>(null);
  const [aiDraft, setAiDraft] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);

  const loggedIn = Boolean(user);

  const notify = useCallback((message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
  }, []);

  const triggerRefresh = useCallback(() => {
    setRefreshKey((value) => value + 1);
  }, []);

  // Cek sesi aktif dari httpOnly cookie saat aplikasi pertama kali dibuka
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (active && res.ok) {
          const data = (await res.json()) as { user: AuthUser | null };
          setUser(data.user);
        }
      } catch {
        // biarkan logged out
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
        const res = await fetch("/api/products", { cache: "no-store" });
        if (active && res.ok) {
          const data = (await res.json()) as { items: ProductItem[] };
          setProducts(data.items);
        }
      } catch {
        // fallback ke constants di OrderForm
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  const navigate = useCallback(
    (next: Page, id?: string) => {
      if (next === "detail" && id) {
        router.push(`/orders/${encodeURIComponent(id)}`);
        return;
      }
      router.push(PAGE_PATHS[next] ?? "/");
    },
    [router],
  );

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        return { ok: false, error: data.error || "Login gagal. Periksa email dan kata sandi." };
      }
      setUser(data.user);
      setRefreshKey((v) => v + 1);
      return { ok: true };
    } catch {
      return { ok: false, error: "Gagal terhubung ke server. Coba lagi." };
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      router.push("/");
    }
  }, [router]);

  const statusChange = useCallback(
    async (id: string, status: Status): Promise<Order | null> => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}/status`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const data = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok || !data.order) {
          notify(data.error || "Gagal memperbarui status pesanan.", "error");
          return null;
        }
        setRefreshKey((v) => v + 1);
        notify(`Status ${id} diperbarui ke ${status}`);
        return data.order;
      } catch {
        notify("Gagal menghubungi server saat memperbarui status.", "error");
        return null;
      }
    },
    [notify],
  );

  const saveOrder = useCallback(
    async (
      form: OrderFormValues,
      details: DetailRow[],
      openDetail = false,
    ): Promise<Order | null> => {
      try {
        const res = await fetch("/api/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customer: form.customer,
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
            aiParseLogId: form.aiParseLogId,
            details,
          }),
        });
        const data = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok || !data.order) {
          notify(data.error || "Gagal menyimpan pesanan.", "error");
          return null;
        }
        setRefreshKey((v) => v + 1);
        notify(`Pesanan ${data.order.id} berhasil disimpan ke database`);
        navigate(openDetail ? "detail" : "orders", openDetail ? data.order.id : undefined);
        return data.order;
      } catch {
        notify("Gagal menghubungi server saat menyimpan pesanan.", "error");
        return null;
      }
    },
    [navigate, notify],
  );

  const updateDetails = useCallback(
    async (id: string, details: DetailRow[]): Promise<Order | null> => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}/items`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ details }),
        });
        const data = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok || !data.order) {
          notify(data.error || "Gagal menyimpan rincian pesanan.", "error");
          return null;
        }
        setRefreshKey((v) => v + 1);
        notify("Rincian per orang berhasil disimpan");
        return data.order;
      } catch {
        notify("Gagal menghubungi server saat menyimpan rincian.", "error");
        return null;
      }
    },
    [notify],
  );

  const updateOrderMeta = useCallback(
    async (
      id: string,
      patch: {
        paymentStatus?: PaymentStatusLabel;
        remaining?: number;
        notes?: string;
        design?: string;
      },
    ): Promise<Order | null> => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        const data = (await res.json()) as { order?: Order; error?: string };
        if (!res.ok || !data.order) {
          notify(data.error || "Gagal memperbarui data pesanan.", "error");
          return null;
        }
        setRefreshKey((v) => v + 1);
        notify("Data pesanan berhasil diperbarui");
        return data.order;
      } catch {
        notify("Gagal menghubungi server saat memperbarui pesanan.", "error");
        return null;
      }
    },
    [notify],
  );

  const confirmDelete = useCallback(async () => {
    if (!deleteOrder) return;
    const targetId = deleteOrder.id;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(targetId)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        notify(data.error || "Gagal menghapus pesanan.", "error");
        return;
      }
      setDeleteOrder(null);
      setRefreshKey((v) => v + 1);
      notify(`Pesanan ${targetId} berhasil dihapus`);
      if (pathname.startsWith("/orders/")) {
        navigate("orders");
      }
    } catch {
      notify("Gagal menghubungi server saat menghapus pesanan.", "error");
    }
  }, [deleteOrder, navigate, notify, pathname]);

  const value: AppContextValue = {
    user,
    loggedIn,
    authChecking,
    products,
    refreshKey,
    orderPreset,
    aiDraft,
    guideOpen,
    deleteOrder,
    toast,
    navigate,
    login,
    logout,
    notify,
    triggerRefresh,
    statusChange,
    saveOrder,
    updateDetails,
    updateOrderMeta,
    setDeleteOrder,
    setOrderPreset,
    setAiDraft,
    openGuide: () => setGuideOpen(true),
    closeGuide: () => setGuideOpen(false),
    confirmDelete,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
