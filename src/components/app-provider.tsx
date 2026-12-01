"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { daysUntil, DEMO_TODAY, initialHistory } from "@/lib/format";
import { initialOrders } from "@/lib/mock-data";
import type { OrderFormValues } from "@/lib/order-form";
import type { DetailRow, FinanceData, Order, Page, Status } from "@/lib/types";

type ToastState = { message: string; type: "success" | "error" };
type OrderPreset = "Minggu ini" | "Terlambat" | null;

type AppContextValue = {
  orders: Order[];
  loggedIn: boolean;
  loading: boolean;
  orderPreset: OrderPreset;
  aiDraft: string;
  guideOpen: boolean;
  deleteOrder: Order | null;
  toast: ToastState | null;
  navigate: (page: Page, id?: string) => void;
  login: () => void;
  logout: () => void;
  notify: (message: string, type?: "success" | "error") => void;
  statusChange: (id: string, status: Status) => void;
  saveOrder: (data: OrderFormValues, details: DetailRow[], openDetail?: boolean) => void;
  updateDetails: (id: string, details: DetailRow[]) => void;
  updateFinance: (id: string, finance: FinanceData) => void;
  setDeleteOrder: (order: Order | null) => void;
  setOrderPreset: (preset: OrderPreset) => void;
  setAiDraft: (draft: string) => void;
  openGuide: () => void;
  closeGuide: () => void;
  confirmDelete: () => void;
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
  const [loggedIn, setLoggedIn] = useState(false);
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [guideOpen, setGuideOpen] = useState(false);
  const [deleteOrder, setDeleteOrder] = useState<Order | null>(null);
  const [orderPreset, setOrderPreset] = useState<OrderPreset>(null);
  const [aiDraft, setAiDraft] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [loading, setLoading] = useState(false);

  const notify = (message: string, type: "success" | "error" = "success") =>
    setToast({ message, type });

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  const navigate = (next: Page, id?: string) => {
    if (next === "detail" && id) {
      router.push(`/orders/${id}`);
      return;
    }
    router.push(PAGE_PATHS[next] ?? "/");
  };

  const login = () => {
    setLoggedIn(true);
    setLoading(true);
    setTimeout(() => setLoading(false), 850);
  };

  const logout = () => {
    setLoggedIn(false);
    router.push("/");
  };

  const statusChange = (id: string, status: Status) => {
    setOrders((current) =>
      current.map((order) =>
        order.id === id
          ? {
              ...order,
              status,
              remaining: status === "Selesai" || status === "Dikirim" ? 0 : order.remaining,
              history:
                order.status === status
                  ? order.history
                  : [
                      ...order.history,
                      { from: order.status, to: status, at: new Date(DEMO_TODAY).toISOString() },
                    ],
            }
          : order,
      ),
    );
    notify("Status berhasil diperbarui");
  };

  const saveOrder = (data: OrderFormValues, details: DetailRow[], openDetail = false) => {
    const newId = `GSP-${1040 + orders.length + 1}`;
    const order: Order = {
      id: newId,
      customer: data.customer,
      product: data.product,
      quantity: Number(data.quantity),
      remaining: Number(data.quantity),
      received: data.received,
      deadline: data.deadline,
      status: "Belum Dikerjakan",
      risk:
        daysUntil(data.deadline) < 7
          ? "Tinggi"
          : daysUntil(data.deadline) < 14
            ? "Sedang"
            : "Rendah",
      design: data.design || "#",
      notes: data.notes,
      details,
      history: initialHistory(data.received),
      finance: {
        pricePerItem: Number(data.pricePerItem || 0),
        materialCost: Number(data.materialCost || 0),
        sewingCost: Number(data.sewingCost || 0),
        decorationCost: Number(data.decorationCost || 0),
        accessoriesCost: Number(data.accessoriesCost || 0),
        packingCost: Number(data.packingCost || 0),
        otherCost: Number(data.otherCost || 0),
        downPayment: Number(data.downPayment || 0),
        paid: Number(data.downPayment || 0),
      },
    };
    setOrders((current) => [order, ...current]);
    notify("Pesanan berhasil disimpan");
    navigate(openDetail ? "detail" : "orders", openDetail ? newId : undefined);
  };

  const updateDetails = (id: string, details: DetailRow[]) => {
    setOrders((current) =>
      current.map((order) => (order.id === id ? { ...order, details } : order)),
    );
  };

  const updateFinance = (id: string, finance: FinanceData) => {
    setOrders((current) =>
      current.map((order) => (order.id === id ? { ...order, finance } : order)),
    );
  };

  const confirmDelete = () => {
    if (!deleteOrder) return;
    setOrders((current) => current.filter((order) => order.id !== deleteOrder.id));
    setDeleteOrder(null);
    notify("Pesanan berhasil dihapus");
    navigate("orders");
  };

  const value: AppContextValue = {
    orders,
    loggedIn,
    loading,
    orderPreset,
    aiDraft,
    guideOpen,
    deleteOrder,
    toast,
    navigate,
    login,
    logout,
    notify,
    statusChange,
    saveOrder,
    updateDetails,
    updateFinance,
    setDeleteOrder,
    setOrderPreset,
    setAiDraft,
    openGuide: () => setGuideOpen(true),
    closeGuide: () => setGuideOpen(false),
    confirmDelete,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
