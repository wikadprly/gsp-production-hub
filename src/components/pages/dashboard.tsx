import { useState } from "react";
import { daysUntil, formatDate } from "@/lib/format";
import type { Order, Page } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { AiLabel, RiskWithReason } from "@/components/ui/badges";
import { PageTitle, StatCard } from "@/components/ui/page-title";
import { EmptyState } from "@/components/orders/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export function Dashboard({
  orders,
  navigate,
  onFilter,
  onAi,
  loading,
}: {
  orders: Order[];
  navigate: (p: Page, id?: string) => void;
  onFilter: (filter: "Minggu ini" | "Terlambat") => void;
  onAi: (draft?: string) => void;
  loading: boolean;
}) {
  const [quickText, setQuickText] = useState("");
  const active = orders.filter((o) => !["Selesai", "Dikirim"].includes(o.status));
  const priority = [...active]
    .sort(
      (a, b) =>
        ({ Tinggi: 0, Sedang: 1, Rendah: 2 })[a.risk] - { Tinggi: 0, Sedang: 1, Rendah: 2 }[b.risk],
    )
    .slice(0, 5);
  const approaching = active.filter(
    (o) => daysUntil(o.deadline) >= 0 && daysUntil(o.deadline) <= 3,
  ).length;
  const overdue = active.filter((o) => daysUntil(o.deadline) < 0).length;
  const workingPcs = orders
    .filter((o) => o.status === "Sedang Dikerjakan")
    .reduce((total, order) => total + order.remaining, 0);
  const processes = Math.ceil(workingPcs / 12);
  if (loading) return <Skeleton />;
  return (
    <>
      <PageTitle
        title="Selamat pagi, Admin"
        subtitle="Berikut ringkasan produksi GSP Apparel hari ini."
        action={
          <button className="primary-btn" onClick={() => navigate("add")}>
            <Icon name="plus" />
            Tambah Pesanan
          </button>
        }
      />
      <section className="card dashboard-ai-card">
        <div className="dashboard-ai-copy">
          <span>
            <Icon name="spark" />
          </span>
          <div>
            <h2>
              Rapikan Pesanan dengan AI <AiLabel />
            </h2>
            <p>AI akan menyusun data pesanan, Anda tinjau dulu sebelum disimpan.</p>
          </div>
        </div>
        <textarea
          value={quickText}
          onChange={(event) => setQuickText(event.target.value)}
          placeholder="Tempel pesan pesanan dari WhatsApp atau Excel di sini..."
        />
        <div className="dashboard-ai-actions">
          <label>
            <Icon name="external" size={16} />
            Unggah Excel/CSV
            <input
              type="file"
              accept=".csv,.xls,.xlsx"
              onChange={() => setQuickText("Data pesanan dari file Excel/CSV siap dirapikan.")}
            />
          </label>
          <button className="primary-btn ai-button" onClick={() => onAi(quickText)}>
            <Icon name="spark" />
            Rapikan dengan AI
          </button>
        </div>
      </section>
      <div className="stats-grid">
        <StatCard
          label="Belum Dikerjakan"
          value={orders.filter((o) => o.status === "Belum Dikerjakan").length}
          icon="clock"
          tone="blue"
        />
        <StatCard
          label="Sedang Dikerjakan"
          value={orders.filter((o) => o.status === "Sedang Dikerjakan").length}
          icon="queue"
          tone="amber"
        />
        <StatCard
          label="Selesai"
          value={orders.filter((o) => o.status === "Selesai").length}
          icon="check"
          tone="green"
        />
        <StatCard
          label="Dikirim"
          value={orders.filter((o) => o.status === "Dikirim").length}
          icon="box"
          tone="purple"
        />
      </div>
      <div className="dashboard-insights">
        <button className="deadline-alert approaching" onClick={() => onFilter("Minggu ini")}>
          <span className="alert-icon">
            <Icon name="calendar" />
          </span>
          <span>
            <b>Mendekati tenggat</b>
            <small>H-3 atau kurang</small>
          </span>
          <strong>{approaching} pesanan</strong>
          <Icon name="arrow" />
        </button>
        <button className="deadline-alert overdue" onClick={() => onFilter("Terlambat")}>
          <span className="alert-icon">
            <Icon name="bell" />
          </span>
          <span>
            <b>Terlambat</b>
            <small>Perlu segera ditangani</small>
          </span>
          <strong>{overdue} pesanan</strong>
          <Icon name="arrow" />
        </button>
        <div className="production-load card">
          <span>
            <Icon name="queue" />
          </span>
          <div>
            <b>Beban Produksi Minggu Ini</b>
            <p>
              <strong>{workingPcs} pcs</strong> sedang dikerjakan · {processes} proses bordir
            </p>
          </div>
          {processes > 5 && <em>Beban melebihi kapasitas mingguan</em>}
        </div>
      </div>
      <section className="card table-card">
        <div className="card-heading">
          <div>
            <h2>Antrean Prioritas</h2>
            <p>Pesanan yang perlu segera ditangani berdasarkan risiko.</p>
          </div>
          <button className="text-btn" onClick={() => navigate("queue")}>
            Lihat semua <Icon name="arrow" size={16} />
          </button>
        </div>
        {priority.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pemesan</th>
                  <th>Produk</th>
                  <th>Tenggat</th>
                  <th>Sisa</th>
                  <th>Risiko</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {priority.map((o) => (
                  <tr key={o.id} onClick={() => navigate("detail", o.id)}>
                    <td>
                      <b>{o.customer}</b>
                      <small>{o.id}</small>
                    </td>
                    <td>{o.product}</td>
                    <td>
                      <span className={daysUntil(o.deadline) <= 3 ? "danger-text" : ""}>
                        {formatDate(o.deadline)}
                      </span>
                      <small>
                        {daysUntil(o.deadline) < 0
                          ? `${Math.abs(daysUntil(o.deadline))} hari terlambat`
                          : `${daysUntil(o.deadline)} hari lagi`}
                      </small>
                    </td>
                    <td>
                      <b>{o.remaining} pcs</b>
                    </td>
                    <td>
                      <RiskWithReason order={o} />
                    </td>
                    <td>
                      <Icon name="arrow" size={17} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState navigate={navigate} />
        )}
      </section>
    </>
  );
}
