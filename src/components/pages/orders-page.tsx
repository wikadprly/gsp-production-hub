import { useEffect, useState } from "react";
import { STATUSES } from "@/lib/constants";
import type { Order, OrdersListResponse, Page, Status } from "@/lib/types";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/orders/empty-state";
import { OrderTable } from "@/components/orders/order-table";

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
  onStatus: (id: string, s: Status) => Promise<Order | null>;
  onDelete: (o: Order) => void;
  preset: "Minggu ini" | "Terlambat" | null;
  onClearPreset: () => void;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [status, setStatus] = useState("Semua Status");
  const [deadline, setDeadline] = useState("Semua Tenggat");
  const [sort, setSort] = useState("Risiko Tertinggi");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrdersListResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (preset) {
      setDeadline(preset);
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "25",
      sort:
        sort === "Tenggat Terdekat"
          ? "deadline"
          : sort === "Terbaru"
            ? "newest"
            : "risk",
    });
    if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
    if (status !== "Semua Status") params.set("status", status);
    if (deadline !== "Semua Tenggat") params.set("deadline", deadline);

    (async () => {
      try {
        const res = await fetch(`/api/orders?${params.toString()}`, { cache: "no-store" });
        if (active && res.ok) {
          const json = (await res.json()) as OrdersListResponse;
          setData(json);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [page, debouncedSearch, status, deadline, sort, refreshKey]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  return (
    <>
      <PageTitle
        title="Daftar Pesanan"
        subtitle={`${total.toLocaleString("id-ID")} pesanan ditemukan di database.`}
        action={
          <button className="primary-btn" onClick={() => navigate("add")}>
            <Icon name="plus" />
            Tambah Pesanan
          </button>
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

        {loading && !items.length ? (
          <div style={{ padding: "40px 24px", textAlign: "center", color: "#64748b" }}>
            Memuat daftar pesanan dari database...
          </div>
        ) : items.length ? (
          <OrderTable
            orders={items}
            onStatus={(id, nextStatus) => {
              void onStatus(id, nextStatus);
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
