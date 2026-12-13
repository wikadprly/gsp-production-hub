import { useCallback, useEffect, useState } from "react";
import { ordersApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { STATUSES } from "@/lib/constants";
import type { Order, OrdersListResponse, Page, Status } from "@/lib/types";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/orders/empty-state";
import { OrderTable } from "@/components/orders/order-table";
import { ErrorBanner } from "@/components/ui/error-banner";

export function OrdersPage({
  refreshKey,
  navigate,
  onStatus,
  onDelete,
  preset,
  onClearPreset,
}: {
  refreshKey: number;
  navigate: (p: Page, id?: string) => void;
  onStatus: (
    id: string,
    s: Status,
    meta?: { from?: Status; customer?: string },
  ) => Promise<Order | null>;
  onDelete: (o: Order) => void;
  preset: "Minggu ini" | "Terlambat" | "Pengiriman Bertahap" | null;
  onClearPreset: () => void;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("Semua Status");
  const [deadline, setDeadline] = useState("Semua Tenggat");
  const [partialOnly, setPartialOnly] = useState(false);
  const [sort, setSort] = useState("Risiko Tertinggi");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrdersListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    if (preset) {
      if (preset === "Pengiriman Bertahap") {
        setPartialOnly(true);
        setStatus("Semua Status");
        setDeadline("Semua Tenggat");
      } else {
        setPartialOnly(false);
        setDeadline(preset);
      }
      setPage(1);
      onClearPreset();
    }
  }, [preset, onClearPreset]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const json = await ordersApi.list({
        page,
        pageSize: 25,
        sort:
          sort === "Tenggat Terdekat"
            ? "deadline"
            : sort === "Terbaru"
              ? "newest"
              : "risk",
        q: debouncedSearch.trim() || undefined,
        status: status !== "Semua Status" ? status : undefined,
        deadline: deadline !== "Semua Tenggat" ? deadline : undefined,
        partialOnly: partialOnly || undefined,
      });
      setData(json);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat daftar pesanan."));
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, status, deadline, partialOnly, sort]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders, refreshKey]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  const handleExport = async () => {
    setExporting(true);
    setExportError(null);
    try {
      const params = {
        sort:
          sort === "Tenggat Terdekat"
            ? "deadline"
            : sort === "Terbaru"
              ? "newest"
              : "risk",
        q: debouncedSearch.trim() || undefined,
        status: status !== "Semua Status" ? status : undefined,
        deadline: deadline !== "Semua Tenggat" ? deadline : undefined,
      };
      const { blob, filename } = await ordersApi.exportCsv(params);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(extractApiError(err, "Gagal mengekspor data pesanan."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageTitle
        title="Daftar Pesanan"
        subtitle={`${total.toLocaleString("id-ID")} pesanan`}
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="secondary-btn" onClick={() => void handleExport()} disabled={exporting}>
              <Icon name="external" />
              {exporting ? "Mengekspor..." : "Export CSV"}
            </button>
            <button className="primary-btn" onClick={() => navigate("add")}>
              <Icon name="plus" />
              Tambah Pesanan
            </button>
          </div>
        }
      />
      <section className="card table-card">
        <div className="filters">
          <label className="search-box">
            <Icon name="search" />
            <input
              aria-label="Cari nama pemesan atau kode pesanan"
              placeholder="Cari pemesan, ID (GSP-...), atau produk..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option>Semua Status</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Filter tenggat"
            value={deadline}
            onChange={(e) => {
              setDeadline(e.target.value);
              setPage(1);
            }}
          >
            <option>Semua Tenggat</option>
            <option>Minggu ini</option>
            <option>Terlambat</option>
          </select>
          <select
            aria-label="Filter pengiriman"
            value={partialOnly ? "partial" : "all"}
            onChange={(e) => {
              setPartialOnly(e.target.value === "partial");
              setPage(1);
            }}
          >
            <option value="all">Semua Pengiriman</option>
            <option value="partial">Dikirim Sebagian</option>
          </select>
          <select
            aria-label="Urutkan pesanan"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option>Risiko Tertinggi</option>
            <option>Tenggat Terdekat</option>
            <option>Terbaru</option>
          </select>
        </div>

        {exportError && (
          <div style={{ padding: "12px 24px 0" }}>
            <ErrorBanner title="Gagal mengekspor CSV" message={exportError} />
          </div>
        )}
        {error ? (
          <div style={{ padding: "20px 24px" }}>
            <ErrorBanner
              title="Gagal memuat daftar pesanan"
              message={error}
              onRetry={() => void fetchOrders()}
            />
          </div>
        ) : loading && !items.length ? (
          <div style={{ padding: "40px 24px", textAlign: "center", color: "#64748b" }}>
            Memuat daftar pesanan...
          </div>
        ) : items.length ? (
          <OrderTable
            orders={items}
            onStatus={(order, nextStatus) => {
              void onStatus(order.id, nextStatus, {
                from: order.status,
                customer: order.customer,
              });
            }}
            onOpen={(id) => navigate("detail", id)}
            onDelete={onDelete}
          />
        ) : (
          <EmptyState navigate={navigate} />
        )}

        <div className="table-footer pagination-bar">
          <span>
            Menampilkan <b>{items.length}</b> dari <b>{total.toLocaleString("id-ID")}</b> pesanan
            {totalPages > 1 ? ` · Halaman ${page} / ${totalPages}` : ""}
          </span>
          {totalPages > 1 && (
            <div className="pagination-actions">
              <button
                type="button"
                className="secondary-btn"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                ← Sebelumnya
              </button>
              <button
                type="button"
                className="secondary-btn"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya →
              </button>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
