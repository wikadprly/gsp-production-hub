import { useState } from "react";
import { daysUntil, formatDate } from "@/lib/format";
import type { DetailRow, FinanceData, Order, Page, Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { DeadlineBadge, RiskBadge, StatusBadge } from "@/components/ui/badges";
import { PageTitle, SelectStatus } from "@/components/ui/page-title";
import { EmptyState } from "@/components/orders/empty-state";
import { FinanceCard } from "@/components/detail/finance-card";
import { OrderDetailsCard } from "@/components/detail/order-details-card";
import { HistoryList } from "@/components/detail/history-list";
import { Stepper } from "@/components/ui/stepper";

export function DetailPage({
  order,
  navigate,
  onStatus,
  onDelete,
  onDetails,
  onFinance,
  notify,
}: {
  order?: Order;
  navigate: (p: Page) => void;
  onStatus: (id: string, s: Status) => void;
  onDelete: (o: Order) => void;
  onDetails: (id: string, details: DetailRow[]) => void;
  onFinance: (id: string, finance: FinanceData) => void;
  notify: (message: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  if (!order) return <EmptyState navigate={navigate} />;
  return (
    <>
      <button className="back-btn" onClick={() => navigate("orders")}>
        ← Kembali ke daftar pesanan
      </button>
      <PageTitle
        title={order.id}
        subtitle={`Pesanan dari ${order.customer}`}
        action={
          <button className="danger-outline" onClick={() => onDelete(order)}>
            <Icon name="trash" />
            Hapus
          </button>
        }
      />
      <div
        className={`detail-layout ${["Selesai", "Dikirim"].includes(order.status) ? "no-risk-layout" : ""}`}
      >
        <div className="detail-main">
          <section className="card detail-card">
            <div className="card-heading">
              <div>
                <h2>Informasi Pesanan</h2>
                <p>Detail utama pesanan produksi.</p>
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
                <span>Tanggal masuk</span>
                <b>{formatDate(order.received)}</b>
              </div>
              <div>
                <span>Tenggat</span>
                <b>{formatDate(order.deadline)}</b>
                <DeadlineBadge deadline={order.deadline} />
              </div>
              <div>
                <span>Sisa produksi</span>
                <b>{order.remaining} pcs</b>
              </div>
            </div>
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
            {order.notes && (
              <div className="notes">
                <span>Catatan</span>
                <p>{order.notes}</p>
              </div>
            )}
          </section>
          <FinanceCard order={order} onFinance={onFinance} notify={notify} />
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
              {editing ? (
                <>
                  <SelectStatus
                    value={order.status}
                    onChange={(s) => {
                      onStatus(order.id, s);
                      setEditing(false);
                    }}
                  />
                  <button className="secondary-btn" onClick={() => setEditing(false)}>
                    Batal
                  </button>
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
        {!["Selesai", "Dikirim"].includes(order.status) && (
          <aside className="card risk-card">
            <div className="risk-card-title">
              <span>
                <Icon name="bell" />
              </span>
              <h2>Risiko Keterlambatan</h2>
            </div>
            <RiskBadge risk={order.risk} />
            <div className="risk-score">
              <strong>
                {order.risk === "Tinggi" ? "86" : order.risk === "Sedang" ? "58" : "24"}
              </strong>
              <span>/ 100</span>
            </div>
            <p>
              {daysUntil(order.deadline) < 0
                ? `Tenggat terlewati ${Math.abs(daysUntil(order.deadline))} hari.`
                : `Tenggat ${daysUntil(order.deadline)} hari lagi,`}{" "}
              sisa {order.remaining} pcs, kapasitas bordir 12 pcs per proses.
            </p>
            <div className="capacity">
              <span>Estimasi proses bordir</span>
              <b>{Math.ceil(order.remaining / 12)} proses</b>
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
