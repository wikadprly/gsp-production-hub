import { useState } from "react";
import { PAYMENT_STATUSES } from "@/lib/constants";
import { daysUntil, formatCurrency, formatDate, formatDateTime } from "@/lib/format";
import type { DetailRow, Order, Page, PaymentStatusLabel, Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { DeadlineBadge, RiskBadge, StatusBadge } from "@/components/ui/badges";
import { PageTitle, SelectStatus } from "@/components/ui/page-title";
import { EmptyState } from "@/components/orders/empty-state";
import { OrderDetailsCard } from "@/components/detail/order-details-card";
import { HistoryList } from "@/components/detail/history-list";
import { Stepper } from "@/components/ui/stepper";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/ui/error-banner";

export function DetailPage({
  order,
  loading,
  error,
  onRetry,
  navigate,
  onStatus,
  onDelete,
  onDetails,
  onPaymentStatus,
  onReassessRisk,
  notify,
}: {
  order?: Order | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  navigate: (p: Page) => void;
  onStatus: (
    id: string,
    s: Status,
    meta?: { from?: Status; customer?: string },
  ) => Promise<unknown>;
  onDelete: (o: Order) => void;
  onDetails: (id: string, details: DetailRow[], syncQuantity?: boolean) => Promise<unknown>;
  onPaymentStatus: (id: string, paymentStatus: PaymentStatusLabel) => Promise<unknown>;
  onReassessRisk?: (id: string) => Promise<unknown>;
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [editing, setEditing] = useState(false);
  const [reassessing, setReassessing] = useState(false);

  if (error && !order) {
    return (
      <>
        <button className="back-btn" onClick={() => navigate("orders")}>
          ← Kembali ke daftar pesanan
        </button>
        <ErrorBanner title="Gagal memuat detail pesanan" message={error} onRetry={onRetry} />
      </>
    );
  }

  if (loading) return <Skeleton />;
  if (!order) return <EmptyState navigate={navigate} />;

  const isClosed = ["Selesai", "Dikirim"].includes(order.status);
  const batchSize = order.embroideryBatchSize || 12;

  return (
    <>
      <button className="back-btn" onClick={() => navigate("orders")}>
        ← Kembali ke daftar pesanan
      </button>
      <PageTitle
        title={order.id}
        subtitle={`${order.taskName} · ${order.product}`}
        action={
          <button className="danger-outline" onClick={() => onDelete(order)}>
            <Icon name="trash" />
            Hapus
          </button>
        }
      />
      <div className={`detail-layout ${isClosed ? "no-risk-layout" : ""}`}>
        <div className="detail-main">
          <section className="card detail-card">
            <div className="card-heading">
              <div>
                <h2>Informasi Pesanan</h2>
                <p>Detail utama pesanan produksi &amp; estimasi pengerjaan.</p>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <div className="info-grid">
              <div>
                <span>Pemesan</span>
                <b>{order.customer}</b>
              </div>
              <div>
                <span>Produk</span>
                <b>{order.product}</b>
              </div>
              <div>
                <span>Jumlah</span>
                <b>{order.quantity} pcs</b>
              </div>
              <div>
                <span>Sisa produksi</span>
                <b>{order.remaining} pcs</b>
              </div>
              <div>
                <span>Harga per pcs</span>
                <b>{order.unitPrice ? formatCurrency(order.unitPrice) : "-"}</b>
              </div>
              <div>
                <span>Pembayaran</span>
                <select
                  aria-label="Status pembayaran"
                  className="status-select compact"
                  value={order.paymentStatus}
                  onChange={(e) =>
                    void onPaymentStatus(order.id, e.target.value as PaymentStatusLabel)
                  }
                >
                  {PAYMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span>Tanggal masuk</span>
                <b>{formatDate(order.received)}</b>
              </div>
              <div>
                <span>Tenggat</span>
                <b>{formatDate(order.deadline)}</b>
                <DeadlineBadge deadline={order.deadline} />
              </div>
              <div>
                <span>Estimasi durasi</span>
                <b>
                  {order.estimatedDurationDays} hari (sisa {order.estimatedRemainingDays} hari)
                </b>
              </div>
            </div>
            {order.design && (
              <a className="design-link" href={order.design} target="_blank" rel="noreferrer">
                <span>
                  <Icon name="external" />
                  <span>
                    <small>Tautan desain</small>
                    <b>Buka desain di Google Drive</b>
                  </span>
                </span>
                <Icon name="arrow" />
              </a>
            )}
            {order.notes && (
              <div className="notes">
                <span>Catatan</span>
                <p>{order.notes}</p>
              </div>
            )}
          </section>

          <OrderDetailsCard order={order} onDetails={onDetails} notify={notify} />

          <section className="card detail-card">
            <div className="card-heading">
              <div>
                <h2>Status Produksi</h2>
                <p>Perbarui tahapan pengerjaan pesanan.</p>
              </div>
            </div>
            <Stepper status={order.status} />
            <div className="status-action">
              {order.status === "Dikirim" ? (
                <div className="status-final-notice">
                  <Icon name="check" size={16} />
                  <span>Pesanan sudah pada tahap akhir (Dikirim) dan tidak dapat dimundurkan.</span>
                </div>
              ) : editing ? (
                <>
                  <SelectStatus
                    value={order.status}
                    onChange={async (s) => {
                      const updated = await onStatus(order.id, s, {
                        from: order.status,
                        customer: order.customer,
                      });
                      if (updated) setEditing(false);
                    }}
                  />
                  <button className="secondary-btn" onClick={() => setEditing(false)}>
                    Batal
                  </button>
                  <small className="status-forward-hint">
                    Hanya tahap berikutnya yang tersedia; perubahan memerlukan konfirmasi.
                  </small>
                </>
              ) : (
                <button className="primary-btn" onClick={() => setEditing(true)}>
                  Ubah Status
                </button>
              )}
            </div>
          </section>

          <HistoryList history={order.history} />
        </div>

        {!isClosed && (
          <aside className="card risk-card">
            <div className="risk-card-title">
              <span>
                <Icon name="bell" />
              </span>
              <h2>Prediksi Risiko (Data Science)</h2>
            </div>
            <RiskBadge risk={order.risk} />
            <div className="risk-score">
              <strong>{order.riskScore}</strong>
              <span>/ 100</span>
            </div>
            <p>
              {order.riskReason ||
                `${
                  daysUntil(order.deadline) < 0
                    ? `Tenggat terlewati ${Math.abs(daysUntil(order.deadline))} hari.`
                    : `Tenggat ${daysUntil(order.deadline)} hari lagi,`
                } sisa ${order.remaining} pcs, estimasi sisa ${order.estimatedRemainingDays} hari.`}
            </p>
            {order.riskRecommendation && (
              <div className="risk-recommendation-box">
                <b>Rekomendasi Aksi</b>
                <p>{order.riskRecommendation}</p>
              </div>
            )}
            <div className="capacity">
              <span>
                {order.requiresEmbroidery ? "Estimasi proses bordir" : "Estimasi sisa pengerjaan"}
              </span>
              <b>
                {order.requiresEmbroidery
                  ? `${Math.ceil(order.remaining / batchSize)} proses`
                  : `${order.estimatedRemainingDays} hari`}
              </b>
            </div>

            {onReassessRisk && (
              <button
                type="button"
                className="secondary-btn full-btn"
                style={{ marginTop: "14px" }}
                disabled={reassessing}
                onClick={async () => {
                  setReassessing(true);
                  try {
                    await onReassessRisk(order.id);
                  } finally {
                    setReassessing(false);
                  }
                }}
              >
                {reassessing ? "Menghitung ulang risiko..." : "Hitung Ulang Skor Risiko"}
              </button>
            )}

            {order.riskHistory && order.riskHistory.length > 0 && (
              <div className="risk-history-box">
                <h3>Riwayat Penilaian Risiko</h3>
                <ul>
                  {order.riskHistory.slice(0, 4).map((item) => (
                    <li key={item.id}>
                      <div>
                        <b>
                          {item.score}/100 ({item.category})
                        </b>
                        <small>{formatDateTime(item.assessedAt)}</small>
                      </div>
                      <span>{item.modelVersion || "ds-baseline"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        )}
      </div>
    </>
  );
}
