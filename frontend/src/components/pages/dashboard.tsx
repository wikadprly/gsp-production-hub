import { useState } from "react";
import { daysUntil, formatDate } from "@/lib/format";
import type { DashboardResponse, Page } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { AiLabel, RiskWithReason } from "@/components/ui/badges";
import { PageTitle, StatCard } from "@/components/ui/page-title";
import { EmptyState } from "@/components/orders/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/ui/error-banner";

export function Dashboard({
  data,
  navigate,
  onFilter,
  onAi,
  loading,
  error,
  onRetry,
}: {
  data: DashboardResponse | null;
  navigate: (p: Page, id?: string) => void;
  onFilter: (filter: "Minggu ini" | "Terlambat" | "Pengiriman Bertahap") => void;
  onAi: (draft?: string) => void;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const [quickText, setQuickText] = useState("");

  if (error && !data) {
    return (
      <>
        <PageTitle
          title="Dashboard Produksi"
          subtitle="Pantau pesanan konveksi, prediksi risiko, dan antrean prioritas."
        />
        <ErrorBanner
          title="Gagal memuat Dashboard Produksi"
          message={error}
          onRetry={onRetry}
        />
      </>
    );
  }

  if (loading || !data) return <Skeleton />;

  const { stats, priorityOrders, intentSummary, dsInsights } = data;
  const riskTotal = Math.max(
    1,
    dsInsights.riskDistribution.rendah +
      dsInsights.riskDistribution.sedang +
      dsInsights.riskDistribution.tinggi,
  );
  const tinggiPct = Math.round((dsInsights.riskDistribution.tinggi / riskTotal) * 100);
  const sedangPct = Math.round((dsInsights.riskDistribution.sedang / riskTotal) * 100);
  const rendahPct = Math.max(0, 100 - tinggiPct - sedangPct);

  return (
    <>
      <PageTitle
        title="Dashboard Produksi"
        subtitle={`${stats.total.toLocaleString("id-ID")} pesanan`}
        action={
          <button className="primary-btn" onClick={() => navigate("add")}>
            <Icon name="plus" />
            Tambah Pesanan
          </button>
        }
      />

      {error && (
        <ErrorBanner
          title="Sebagian data gagal diperbarui"
          message={error}
          onRetry={onRetry}
        />
      )}

      <section className="card dashboard-ai-card">
        <div className="dashboard-ai-copy">
          <span>
            <Icon name="spark" />
          </span>
          <div>
            <h2>
              Rapikan Pesanan dengan AI <AiLabel />
            </h2>
          </div>
        </div>
        <textarea
          value={quickText}
          onChange={(event) => setQuickText(event.target.value)}
          placeholder="Tempel chat pesanan WhatsApp / CSV di sini..."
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

      <div className="stats-grid stats-grid-6">
        <StatCard label="Pengajuan" value={stats.pengajuan} icon="bell" tone="slate" />
        <StatCard label="Diterima" value={stats.diterima} icon="clock" tone="blue" />
        <StatCard label="Produksi" value={stats.produksi} icon="queue" tone="amber" />
        <StatCard label="Selesai" value={stats.selesai} icon="check" tone="green" />
        <StatCard label="Dikirim Sebagian" value={stats.dikirimSebagian} icon="truck" tone="teal" />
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
        <button className="deadline-alert partial" onClick={() => onFilter("Pengiriman Bertahap")}>
          <span className="alert-icon">
            <Icon name="truck" />
          </span>
          <span>
            <b>Sisa Pengiriman Bertahap</b>
            <small>{stats.dikirimSebagian} pesanan aktif parsial</small>
          </span>
          <strong>{stats.remainingShipmentPcs.toLocaleString("id-ID")} pcs</strong>
          <Icon name="arrow" />
        </button>
        <button className="deadline-alert customers-card" onClick={() => navigate("customers")}>
          <span className="alert-icon">
            <Icon name="users" />
          </span>
          <span>
            <b>Customer Terdaftar</b>
            <small>{stats.repeatCustomers.toLocaleString("id-ID")} pelanggan berulang</small>
          </span>
          <strong>{stats.totalCustomers.toLocaleString("id-ID")} customer</strong>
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
          {stats.embroideryProcesses > dsInsights.weeklyEmbroideryCapacityBatches && (
            <em>Beban melebihi kapasitas mingguan</em>
          )}
        </div>
      </div>

      {/* Panel Wawasan & Prediksi Tim Data Science + Ringkasan Intent Gen AI */}
      <div className="ds-dashboard-grid">
        <section className="card ds-panel">
          <div className="card-heading">
            <div>
              <h2>Analisis Risiko</h2>
              <p>
                Rata-rata skor aktif: <b>{dsInsights.averageActiveRiskScore}/100</b>
              </p>
            </div>
          </div>

          <div className="ds-risk-bars">
            <div className="ds-risk-bar-row">
              <div className="ds-risk-bar-label">
                <span>Risiko Tinggi (67–100)</span>
                <b>
                  {dsInsights.riskDistribution.tinggi.toLocaleString("id-ID")} ({tinggiPct}%)
                </b>
              </div>
              <div className="ds-progress-track">
                <div className="ds-progress-fill fill-high" style={{ width: `${tinggiPct}%` }} />
              </div>
            </div>
            <div className="ds-risk-bar-row">
              <div className="ds-risk-bar-label">
                <span>Risiko Sedang (34–66)</span>
                <b>
                  {dsInsights.riskDistribution.sedang.toLocaleString("id-ID")} ({sedangPct}%)
                </b>
              </div>
              <div className="ds-progress-track">
                <div className="ds-progress-fill fill-medium" style={{ width: `${sedangPct}%` }} />
              </div>
            </div>
            <div className="ds-risk-bar-row">
              <div className="ds-risk-bar-label">
                <span>Risiko Rendah (0–33)</span>
                <b>
                  {dsInsights.riskDistribution.rendah.toLocaleString("id-ID")} ({rendahPct}%)
                </b>
              </div>
              <div className="ds-progress-track">
                <div className="ds-progress-fill fill-low" style={{ width: `${rendahPct}%` }} />
              </div>
            </div>
          </div>

          <div className="ds-recommendations">
            {dsInsights.recommendations.map((rec) => (
              <div key={rec.id} className={`ds-rec-item level-${rec.level}`}>
                <div>
                  <b>{rec.title}</b>
                  <p>{rec.description}</p>
                </div>
                <div className="ds-rec-meta">
                  {rec.metric && <span className="ds-rec-metric">{rec.metric}</span>}
                  {rec.actionOrderId && (
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => navigate("detail", rec.actionOrderId)}
                    >
                      Buka {rec.actionOrderId} →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="card intent-summary-panel">
          <div className="card-heading">
            <div>
              <h2>Pesan Masuk AI</h2>
            </div>
            <button type="button" className="text-btn" onClick={() => navigate("ai")}>
              Riwayat <Icon name="arrow" size={16} />
            </button>
          </div>
          <div className="intent-grid">
            {(
              [
                ["Pemesanan", intentSummary.Pemesanan, "pemesanan"],
                ["Tanya Produk", intentSummary["Tanya Produk"], "tanya_produk"],
                ["Keluhan", intentSummary.Keluhan, "keluhan"],
                ["Lainnya", intentSummary.Lainnya, "lainnya"],
              ] as const
            ).map(([label, count, tone]) => (
              <div key={label} className={`intent-stat-card tone-${tone}`}>
                <span>{label}</span>
                <strong>{count.toLocaleString("id-ID")}</strong>
                <small>pesan tercatat</small>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card table-card">
        <div className="card-heading">
          <div>
            <h2>Antrean Prioritas</h2>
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
