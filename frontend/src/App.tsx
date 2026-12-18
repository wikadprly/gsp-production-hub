import { useCallback, useEffect, useState } from "react";
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from "react-router-dom";
import { dashboardApi, ordersApi, queueApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import type { DashboardResponse, Order, QueueResponse } from "@/lib/types";
import { AdminShell } from "@/components/app-frame";
import { useApp } from "@/components/app-provider";
import { Login } from "@/components/auth/login";
import Portfolio from "@/features/portfolio/pages/page";
import { Dashboard } from "@/components/pages/dashboard";
import { OrdersPage } from "@/components/pages/orders-page";
import { AddOrderPage } from "@/components/pages/add-order-page";
import { AiPage } from "@/components/pages/ai-page";
import { QueuePage } from "@/components/pages/queue-page";
import { DetailPage } from "@/components/pages/detail-page";
import { FinancePage } from "@/components/pages/finance-page";
import { CustomersPage } from "@/components/pages/customers-page";
import { CustomerDetailPage } from "@/components/pages/customer-detail-page";
import { SettingsPage } from "@/components/pages/settings-page";
import AdminPortfolioPage from "@/features/portfolio/pages/admin-portfolio";

function DashboardRoute() {
  const { loggedIn, refreshKey, navigate, setOrderPreset, setAiDraft } = useApp();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    setError(null);
    try {
      const response = await dashboardApi.get();
      setData(response);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat data Dashboard Produksi."));
    } finally {
      setLoading(false);
    }
  }, [loggedIn]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshKey]);

  return (
    <Dashboard
      data={data}
      navigate={navigate}
      loading={loading && !data}
      error={error}
      onRetry={() => void loadDashboard()}
      onFilter={(filter) => {
        setOrderPreset(filter);
        navigate("orders");
      }}
      onAi={(draft = "") => {
        setAiDraft(draft);
        navigate("ai");
      }}
    />
  );
}

function OrdersRoute() {
  const { refreshKey, navigate, statusChange, setDeleteOrder, orderPreset, setOrderPreset } =
    useApp();

  return (
    <OrdersPage
      refreshKey={refreshKey}
      navigate={navigate}
      onStatus={statusChange}
      onDelete={setDeleteOrder}
      preset={orderPreset}
      onClearPreset={() => setOrderPreset(null)}
    />
  );
}

function AddOrderRoute() {
  const { products, orderPrefill, saveOrder, navigate } = useApp();
  return (
    <AddOrderPage
      products={products}
      initial={orderPrefill}
      onSave={saveOrder}
      navigate={navigate}
    />
  );
}

function CustomersRoute() {
  const { refreshKey, navigate, setOrderPrefill, notify } = useApp();
  return (
    <CustomersPage
      refreshKey={refreshKey}
      navigate={navigate}
      onStartOrder={setOrderPrefill}
      notify={notify}
    />
  );
}

function CustomerDetailRoute() {
  const { id } = useParams<{ id: string }>();
  const { refreshKey, navigate, setOrderPrefill, notify } = useApp();
  if (!id) return <Navigate to="/customers" replace />;
  return (
    <CustomerDetailPage
      customerId={id}
      refreshKey={refreshKey}
      navigate={navigate}
      onStartOrder={setOrderPrefill}
      notify={notify}
    />
  );
}

function OrderDetailRoute() {
  const { id } = useParams<{ id: string }>();
  const {
    loggedIn,
    products,
    refreshKey,
    navigate,
    statusChange,
    setDeleteOrder,
    updateDetails,
    updateOrderMeta,
    addOrderShipment,
    removeOrderShipment,
    setOrderPrefill,
    reassessOrderRisk,
    notify,
  } = useApp();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = useCallback(async () => {
    if (!loggedIn || !id) return;
    setLoading(true);
    setError(null);
    try {
      const fetched = await ordersApi.getById(id);
      setOrder(fetched);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat detail pesanan."));
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [loggedIn, id]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder, refreshKey]);

  return (
    <DetailPage
      order={order}
      products={products}
      loading={loading && !order}
      error={error}
      onRetry={() => void loadOrder()}
      navigate={navigate}
      onStatus={async (orderId, status, meta) => {
        const updated = await statusChange(orderId, status, meta);
        if (updated) setOrder(updated);
        return updated;
      }}
      onDelete={setDeleteOrder}
      onDetails={async (orderId, details, syncQuantity) => {
        const updated = await updateDetails(orderId, details, syncQuantity);
        if (updated) setOrder(updated);
        return updated;
      }}
      onPaymentStatus={async (orderId, paymentStatus) => {
        const updated = await updateOrderMeta(orderId, { paymentStatus });
        if (updated) setOrder(updated);
      }}
      onUpdateOrder={async (orderId, patch) => {
        const updated = await updateOrderMeta(orderId, patch);
        if (updated) setOrder(updated);
        return updated;
      }}
      onAddShipment={async (orderId, payload) => {
        const updated = await addOrderShipment(orderId, payload);
        if (updated) setOrder(updated);
        return updated;
      }}
      onRemoveShipment={async (orderId, shipmentId) => {
        const updated = await removeOrderShipment(orderId, shipmentId);
        if (updated) setOrder(updated);
        return updated;
      }}
      onRepeatOrder={setOrderPrefill}
      onReassessRisk={async (orderId) => {
        const updated = await reassessOrderRisk(orderId);
        if (updated) setOrder(updated);
      }}
      notify={notify}
    />
  );
}

function AiRoute() {
  const { aiDraft, products, saveOrder, navigate, notify } = useApp();
  return (
    <AiPage
      draft={aiDraft}
      products={products}
      onSave={saveOrder}
      navigate={navigate}
      notify={notify}
    />
  );
}

function QueueRoute() {
  const { loggedIn, refreshKey, statusChange, navigate } = useApp();
  const [data, setData] = useState<QueueResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    if (!loggedIn) return;
    setLoading(true);
    setError(null);
    try {
      const response = await queueApi.get(40);
      setData(response);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat antrean prioritas produksi."));
    } finally {
      setLoading(false);
    }
  }, [loggedIn]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue, refreshKey]);

  return (
    <QueuePage
      data={data}
      loading={loading && !data}
      error={error}
      onRetry={() => void loadQueue()}
      onStatus={statusChange}
      navigate={navigate}
    />
  );
}

function FinanceRoute() {
  const { loggedIn, refreshKey, navigate } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    (async () => {
      try {
        const res = await ordersApi.list({ page: 1, pageSize: 50, sort: "newest" });
        if (active) setOrders(res.items);
      } catch {
        // halaman eksplorasi opsional
      }
    })();
    return () => {
      active = false;
    };
  }, [loggedIn, refreshKey]);

  return <FinancePage orders={orders} navigate={navigate} />;
}

function PortfolioRoute() {
  const { loggedIn } = useApp();
  return (
    <Portfolio
      isAdmin={loggedIn}
      onAdmin={() => {
        window.location.href = loggedIn ? "/admin" : "/admin/login";
      }}
    />
  );
}

function AdminLoginRoute() {
  const { loggedIn, login } = useApp();
  const location = useLocation();
  if (loggedIn) return <Navigate to="/admin" replace />;
  const next = new URLSearchParams(location.search).get("next") || "/admin";
  return (
    <Login
      onLogin={async (email, password) => {
        const result = await login(email, password);
        if (result.ok) window.location.replace(next.startsWith("/admin") ? next : "/admin");
        return result;
      }}
      onBack={() => (window.location.href = "/")}
    />
  );
}

function RequireAdmin() {
  const { authChecking, loggedIn } = useApp();
  const location = useLocation();
  if (authChecking) {
    return (
      <main className="login-page">
        <section className="login-card" style={{ textAlign: "center", padding: "48px 32px" }}>
          <span className="spinner" style={{ margin: "0 auto 14px" }} />
          <p style={{ color: "#64748b", fontSize: "13px" }}>Memeriksa sesi admin...</p>
        </section>
      </main>
    );
  }
  if (!loggedIn) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/admin/login?next=${next}`} replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PortfolioRoute />} />
      <Route path="/admin/login" element={<AdminLoginRoute />} />
      <Route path="/admin" element={<RequireAdmin />}>
        <Route element={<AdminShell />}>
          <Route index element={<DashboardRoute />} />
          <Route path="orders" element={<OrdersRoute />} />
          <Route path="orders/new" element={<AddOrderRoute />} />
          <Route path="orders/:id" element={<OrderDetailRoute />} />
          <Route path="customers" element={<CustomersRoute />} />
          <Route path="customers/:id" element={<CustomerDetailRoute />} />
          <Route path="ai" element={<AiRoute />} />
          <Route path="queue" element={<QueueRoute />} />
          <Route path="finance" element={<FinanceRoute />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="portfolio" element={<AdminPortfolioPage />} />
        </Route>
      </Route>
      <Route path="/orders/*" element={<Navigate to="/admin/orders" replace />} />
      <Route path="/customers/*" element={<Navigate to="/admin/customers" replace />} />
      <Route path="/queue" element={<Navigate to="/admin/queue" replace />} />
      <Route path="/ai" element={<Navigate to="/admin/ai" replace />} />
      <Route path="/finance" element={<Navigate to="/admin/finance" replace />} />
      <Route path="/login" element={<Navigate to="/admin/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
