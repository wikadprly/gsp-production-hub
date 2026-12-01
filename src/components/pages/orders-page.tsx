import { useEffect, useMemo, useState } from "react";
import { daysUntil } from "@/lib/format";
import { STATUSES } from "@/lib/constants";
import type { Order, Page, Status } from "@/lib/types";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { EmptyState } from "@/components/orders/empty-state";
import { OrderTable } from "@/components/orders/order-table";

export function OrdersPage({
  orders,
  navigate,
  onStatus,
  onDelete,
  preset,
}: {
  orders: Order[];
  navigate: (p: Page, id?: string) => void;
  onStatus: (id: string, s: Status) => void;
  onDelete: (o: Order) => void;
  preset: "Minggu ini" | "Terlambat" | null;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Semua Status");
  const [deadline, setDeadline] = useState("Semua Tenggat");
  const [sort, setSort] = useState("Risiko Tertinggi");
  useEffect(() => {
    if (preset) setDeadline(preset);
  }, [preset]);
  const filtered = useMemo(() => {
    const riskOrder = { Tinggi: 0, Sedang: 1, Rendah: 2 };
    return orders
      .filter((o) => o.customer.toLowerCase().includes(search.toLowerCase()))
      .filter((o) => status === "Semua Status" || o.status === status)
      .filter(
        (o) =>
          deadline === "Semua Tenggat" ||
          (deadline === "Minggu ini"
            ? daysUntil(o.deadline) >= 0 && daysUntil(o.deadline) <= 7
            : daysUntil(o.deadline) < 0),
      )
      .sort((a, b) =>
        sort === "Risiko Tertinggi"
          ? riskOrder[a.risk] - riskOrder[b.risk]
          : new Date(a.deadline).getTime() - new Date(b.deadline).getTime(),
      );
  }, [orders, search, status, deadline, sort]);
  return (
    <>
      <PageTitle
        title="Daftar Pesanan"
        subtitle={`${orders.length} pesanan tersimpan di sistem.`}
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
              aria-label="Cari nama pemesan"
              placeholder="Cari nama pemesan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option>Semua Status</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Filter tenggat"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          >
            <option>Semua Tenggat</option>
            <option>Minggu ini</option>
            <option>Terlambat</option>
          </select>
          <select
            aria-label="Urutkan pesanan"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option>Risiko Tertinggi</option>
            <option>Tenggat Terdekat</option>
          </select>
        </div>
        {filtered.length ? (
          <OrderTable
            orders={filtered}
            onStatus={onStatus}
            onOpen={(id) => navigate("detail", id)}
            onDelete={onDelete}
          />
        ) : (
          <EmptyState navigate={navigate} />
        )}
        <div className="table-footer">
          Menampilkan <b>{filtered.length}</b> dari {orders.length} pesanan
        </div>
      </section>
    </>
  );
}
