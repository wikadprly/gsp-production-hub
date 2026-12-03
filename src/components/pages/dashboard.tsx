import { useState } from "react";
import { daysUntil, formatDate } from "@/lib/format";
import type { DashboardResponse, Page } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { AiLabel, RiskWithReason } from "@/components/ui/badges";
import { PageTitle, StatCard } from "@/components/ui/page-title";
import { EmptyState } from "@/components/orders/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export function Dashboard({
  data,
  navigate,
  onFilter,
  onAi,
  loading,
}: {
  data: DashboardResponse | null;
  navigate: (p: Page, id?: string) => void;
  onFilter: (filter: "Minggu ini" | "Terlambat") => void;
  onAi: (draft?: string) => void;
  loading: boolean;
}) {
  const [quickText, setQuickText] = useState("");

  if (loading || !data) return <Skeleton />;

  const { stats, priorityOrders } = data;

  return (
    <>
      <PageTitle
        title="Dashboard Produksi"
        subtitle={`Ringkasan ${stats.total.toLocaleString("id-ID")} pesanan tersimpan di PostgreSQL GSP Apparel.`}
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
            <p>AI akan mengklasifikasi intent &amp; menyusun data pesanan, Anda tinjau dulu sebelum disimpan.</p>
          </div>
        </div>
        <textarea
          value={quickText}
          onChange={(event) => setQuickText(event.target.value)}
          placeholder="Tempel pesan pesanan dari WhatsApp atau CSV di sini..."
        />
        <div className="dashboard-ai-actions">
          <label>
            <Icon name="external" size={16} />
            Unggah CSV/TXT
            <input
              type="file"
              accept=".csv,.txt,.tsv"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                const content = await file.text();
                setQuickText(content.slice(0, 4000));
              }}
            />
          </label>
          <button className="primary-btn ai-button" onClick={() => onAi(quickText)}>
            <Icon name="spark" />
            Rapikan dengan AI
          </button>
        </div>
      </section>

      <div className="stats-grid stats-grid-5">
        <StatCard label="Pengajuan" value={stats.pengajuan} icon="bell" tone="slate" />
        <StatCard label="Diterima" value={stats.diterima} icon="clock" tone="blue" />
        <StatCard label="Produksi" value={stats.produksi} icon="queue" tone="amber" />
        <StatCard label="Selesai" value={stats.selesai} icon="check" tone="green" />
        <StatCard label="Dikirim" value={stats.dikirim} icon="box" tone="purple" />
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
          <strong>{stats.approaching.toLocaleString("id-ID")} pesanan</strong>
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
          <strong>{stats.overdue.toLocaleString("id-ID")} pesanan</strong>
          <Icon name="arrow" />
        </button>
        <div className="production-load card">
          <span>
            <Icon name="queue" />
          </span>
          <div>
            <b>Beban Produksi Aktif</b>
            <p>
              <strong>{stats.workingPcs.toLocaleString("id-ID")} pcs</strong> sedang diproduksi ·{" "}
              {stats.embroideryProcesses.toLocaleString("id-ID")} proses bordir
            </p>
          </div>
          {stats.embroideryProcesses > 5 && <em>Beban melebihi kapasitas mingguan</em>}
        </div>
      </div>

      <section className="card table-card">
        <div className="card-heading">
          <div>
            <h2>Antrean Prioritas</h2>
            <p>5 pesanan aktif dengan skor risiko keterlambatan tertinggi.</p>
          </div>
          <button className="text-btn" onClick={() => navigate("queue")}>
            Lihat semua <Icon name="arrow" size={16} />
          </button>
        </div>
        {priorityOrders.length ? (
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
                {priorityOrders.map((o) => (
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
