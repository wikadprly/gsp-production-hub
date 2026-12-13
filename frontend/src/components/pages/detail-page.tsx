import { useRef, useState, type FormEvent } from "react";
import { PAYMENT_STATUSES, PRODUCTS } from "@/lib/constants";
import { daysUntil, formatCurrency, formatDate, formatDateTime, isoFromNow } from "@/lib/format";
import {
  evaluateNextStatusGuard,
  evaluateShipmentGuard,
  isValidHttpUrl,
} from "@/lib/order-rules";
import type {
  DetailRow,
  Order,
  Page,
  PaymentStatusLabel,
  ProductItem,
  Status,
} from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { Icon } from "@/components/ui/icon";
import { DeadlineBadge, RiskBadge, StatusBadge } from "@/components/ui/badges";
import { PageTitle } from "@/components/ui/page-title";
import { Field } from "@/components/ui/field";
import { EmptyState } from "@/components/orders/empty-state";
import { OrderDetailsCard } from "@/components/detail/order-details-card";
import { HistoryList } from "@/components/detail/history-list";
import { Stepper } from "@/components/ui/stepper";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/ui/error-banner";

export function DetailPage({
  order,
  products,
  loading,
  error,
  onRetry,
  navigate,
  onStatus,
  onDelete,
  onDetails,
  onPaymentStatus,
  onUpdateOrder,
  onAddShipment,
  onRemoveShipment,
  onRepeatOrder,
  onReassessRisk,
  notify,
}: {
  order?: Order | null;
  products?: ProductItem[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  navigate: (p: Page, id?: string) => void;
  onStatus: (
    id: string,
    s: Status,
    meta?: { from?: Status; customer?: string },
  ) => Promise<unknown>;
  onDelete: (o: Order) => void;
  onDetails: (id: string, details: DetailRow[], syncQuantity?: boolean) => Promise<unknown>;
  onPaymentStatus: (id: string, paymentStatus: PaymentStatusLabel) => Promise<unknown>;
  onUpdateOrder: (
    id: string,
    patch: {
      customer?: string;
      customerContact?: string;
      product?: string;
      quantity?: number;
      received?: string;
      deadline?: string;
      estimatedDurationDays?: number;
      unitPrice?: number;
      paymentStatus?: PaymentStatusLabel;
      allowPartialDelivery?: boolean;
      design?: string;
      notes?: string;
    },
  ) => Promise<Order | null>;
  onAddShipment: (
    id: string,
    payload: {
      quantity: number;
      shippedAt?: string;
      recipientName?: string;
      courier?: string;
      trackingNumber?: string;
      notes?: string;
    },
  ) => Promise<Order | null>;
  onRemoveShipment: (id: string, shipmentId: string) => Promise<Order | null>;
  onRepeatOrder: (prefill: Partial<OrderFormValues>) => void;
  onReassessRisk?: (id: string) => Promise<unknown>;
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [reassessing, setReassessing] = useState(false);
  const shipmentSectionRef = useRef<HTMLElement | null>(null);

  // Full Order Edit Modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm, setEditForm] = useState({
    customer: "",
    customerContact: "",
    product: "",
    quantity: "",
    received: "",
    deadline: "",
    unitPrice: "",
    paymentStatus: "Belum Bayar" as PaymentStatusLabel,
    estimatedDurationDays: "",
    design: "",
    notes: "",
  });

  // Partial Delivery / Shipment Form state
  const [shipmentFormOpen, setShipmentFormOpen] = useState(false);
  const [shipmentSaving, setShipmentSaving] = useState(false);
  const [removingShipmentId, setRemovingShipmentId] = useState<string | null>(null);
  const [shipForm, setShipForm] = useState({
    quantity: "",
    shippedAt: isoFromNow(0),
    recipientName: "",
    courier: "",
    trackingNumber: "",
    notes: "",
  });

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
  const productOptions =
    products && products.length > 0 ? products.map((p) => p.name) : PRODUCTS;
  const shippedPct = order.quantity
    ? Math.min(100, Math.round((order.shippedQty / order.quantity) * 100))
    : 0;
  const statusGuard = evaluateNextStatusGuard(order);
  const shipGuard = evaluateShipmentGuard(order);
  const paymentLockedFromUnpaid = order.status !== "Pengajuan";
  const designRequiredOnEdit = ["Produksi", "Selesai", "Dikirim Sebagian", "Dikirim"].includes(
    order.status,
  );

  const openEditModal = () => {
    setEditForm({
      customer: order.customer,
      customerContact: order.customerContact || "",
      product: order.product,
      quantity: String(order.quantity),
      received: order.received,
      deadline: order.deadline,
      unitPrice: String(order.unitPrice || 0),
      paymentStatus: order.paymentStatus,
      estimatedDurationDays: String(order.estimatedDurationDays || 1),
      design: order.design || "",
      notes: order.notes || "",
    });
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(editForm.quantity);
    const price = Number(editForm.unitPrice);
    if (!editForm.customer.trim() || !editForm.product || !qty || qty < 1) {
      notify("Nama customer, produk, dan jumlah (> 0) wajib diisi.", "error");
      return;
    }
    if (!price || price < 1) {
      notify("Harga per pcs wajib lebih dari Rp0.", "error");
      return;
    }
    if (editForm.deadline < editForm.received) {
      notify("Tenggat tidak boleh lebih awal dari tanggal masuk.", "error");
      return;
    }
    if (editForm.design.trim() && !isValidHttpUrl(editForm.design)) {
      notify("Format URL desain harus http:// atau https://.", "error");
      return;
    }
    if (designRequiredOnEdit && !isValidHttpUrl(editForm.design)) {
      notify("Tautan desain URL valid wajib terisi setelah masuk Produksi.", "error");
      return;
    }
    if (qty < order.shippedQty) {
      notify(`Jumlah minimal ${order.shippedQty} pcs (sudah dikirim).`, "error");
      return;
    }
    if (order.detailsCount > 0 && qty !== order.detailsCount) {
      notify(
        `Jumlah rincian (${order.detailsCount} item) belum sesuai total pesanan (${qty} pcs). Ubah di Rincian per Orang.`,
        "error",
      );
      return;
    }
    setEditSaving(true);
    try {
      const updated = await onUpdateOrder(order.id, {
        customer: editForm.customer.trim(),
        customerContact: editForm.customerContact.trim(),
        product: editForm.product,
        quantity: qty,
        received: editForm.received,
        deadline: editForm.deadline,
        estimatedDurationDays: Number(editForm.estimatedDurationDays || 1),
        unitPrice: price,
        paymentStatus: editForm.paymentStatus,
        design: editForm.design.trim(),
        notes: editForm.notes.trim(),
      });
      if (updated) setEditModalOpen(false);
    } finally {
      setEditSaving(false);
    }
  };

  const openShipmentForm = () => {
    if (shipGuard.maxShippable <= 0) return;
    setShipForm({
      quantity: String(shipGuard.maxShippable),
      shippedAt: isoFromNow(0),
      recipientName: order.customer,
      courier: "",
      trackingNumber: "",
      notes: "",
    });
    setShipmentFormOpen(true);
    shipmentSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleAddShipment = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Number(shipForm.quantity);
    if (!qty || qty < 1 || qty > shipGuard.maxShippable) {
      notify(`Jumlah kirim harus antara 1 sampai ${shipGuard.maxShippable} pcs (siap kirim).`, "error");
      return;
    }
    setShipmentSaving(true);
    try {
      const updated = await onAddShipment(order.id, {
        quantity: qty,
        shippedAt: shipForm.shippedAt || undefined,
        recipientName: shipForm.recipientName.trim() || undefined,
        courier: shipForm.courier.trim() || undefined,
        trackingNumber: shipForm.trackingNumber.trim() || undefined,
        notes: shipForm.notes.trim() || undefined,
      });
      if (updated) setShipmentFormOpen(false);
    } finally {
      setShipmentSaving(false);
    }
  };

  return (
    <>
      <button className="back-btn" onClick={() => navigate("orders")}>
        ← Kembali ke daftar pesanan
      </button>
      <PageTitle
        title={order.id}
        subtitle={`${order.taskName} · ${order.product}`}
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="secondary-btn" onClick={openEditModal}>
              <Icon name="edit" size={16} />
              Edit Pesanan
            </button>
            <button
              className="secondary-btn"
              onClick={() => {
                onRepeatOrder({
                  customerId: order.customerId,
                  customer: order.customer,
                  customerContact: order.customerContact || "",
                  product: order.product,
                  quantity: String(order.quantity),
                  unitPrice: order.unitPrice ? String(order.unitPrice) : "",
                  design: order.design || "",
                  notes: order.notes || "",
                });
                navigate("add");
              }}
            >
              <Icon name="plus" size={16} />
              Pesan Ulang
            </button>
            <button className="danger-outline" onClick={() => onDelete(order)}>
              <Icon name="trash" />
              Hapus
            </button>
          </div>
        }
      />
      <div className={`detail-layout ${isClosed ? "no-risk-layout" : ""}`}>
        <div className="detail-main">
          <section className="card detail-card">
            <div className="card-heading">
              <div>
                <h2>Informasi Pesanan</h2>
              </div>
              <StatusBadge status={order.status} />
            </div>
            <div className="info-grid">
              <div>
                <span>Customer / Pemesan</span>
                <button
                  type="button"
                  className="customer-inline-link"
                  onClick={() => navigate("customerDetail", order.customerId)}
                >
                  <b>{order.customer}</b>
                  {order.customerCode && <small>({order.customerCode})</small>}
                </button>
              </div>
              <div>
                <span>Kontak WhatsApp</span>
                <b>{order.customerContact || "-"}</b>
              </div>
              <div>
                <span>Produk</span>
                <b>{order.product}</b>
              </div>
              <div>
                <span>Jumlah &amp; Sisa Produksi</span>
                <b>
                  {order.quantity} pcs (sisa produksi {order.remaining} pcs)
                </b>
              </div>
              <div>
                <span>Progres Pengiriman</span>
                <b>
                  {order.shippedQty}/{order.quantity} pcs terkirim
                  {order.remainingShipment > 0 ? ` · sisa kirim ${order.remainingShipment} pcs` : " (Lunas kirim)"}
                </b>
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
                    <option
                      key={status}
                      value={status}
                      disabled={paymentLockedFromUnpaid && status === "Belum Bayar"}
                    >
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

          {/* Kartu Pengiriman (Penuh / Sebagian) */}
          <section className="card detail-card" ref={shipmentSectionRef}>
            <div className="card-heading">
              <div>
                <h2>Pengiriman</h2>
              </div>
              {order.remainingShipment > 0 && !shipmentFormOpen && (
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  {shipGuard.blocker && (
                    <span className="blocker-chip">{shipGuard.blocker}</span>
                  )}
                  <button
                    className="primary-btn"
                    disabled={shipGuard.maxShippable <= 0}
                    onClick={openShipmentForm}
                  >
                    <Icon name="truck" size={16} />
                    Catat Pengiriman
                  </button>
                </div>
              )}
            </div>

            <div className="shipment-summary-bar shipment-summary-5">
              <div>
                <span>Total</span>
                <strong>{order.quantity} pcs</strong>
              </div>
              <div>
                <span>Siap Kirim</span>
                <strong style={{ color: shipGuard.maxShippable > 0 ? "#15803d" : "#64748b" }}>
                  {shipGuard.maxShippable} pcs
                </strong>
              </div>
              <div>
                <span>Terkirim</span>
                <strong style={{ color: "#0369a1" }}>{order.shippedQty} pcs</strong>
              </div>
              <div>
                <span>Sisa Kirim</span>
                <strong style={{ color: order.remainingShipment > 0 ? "#c2410c" : "#15803d" }}>
                  {order.remainingShipment} pcs
                </strong>
              </div>
              <div className="shipment-bar-track">
                <div className="shipment-bar-label">
                  <span>Progres</span>
                  <b>{shippedPct}%</b>
                </div>
                <div className="ds-progress-track">
                  <div
                    className="ds-progress-fill"
                    style={{
                      width: `${shippedPct}%`,
                      background: shippedPct === 100 ? "#16a34a" : "#0284c7",
                    }}
                  />
                </div>
              </div>
            </div>

            {shipmentFormOpen && (
              <form className="shipment-form-box" onSubmit={handleAddShipment}>
                <div className="shipment-form-head">
                  <h3>Pengiriman Tahap #{order.shipments.length + 1}</h3>
                  <div className="quick-qty-chips">
                    {shipGuard.maxShippable > 1 && (
                      <button
                        type="button"
                        className="example-link"
                        onClick={() =>
                          setShipForm((f) => ({
                            ...f,
                            quantity: String(Math.ceil(shipGuard.maxShippable / 2)),
                          }))
                        }
                      >
                        Sebagian ({Math.ceil(shipGuard.maxShippable / 2)} pcs)
                      </button>
                    )}
                    <button
                      type="button"
                      className="example-link"
                      onClick={() =>
                        setShipForm((f) => ({ ...f, quantity: String(shipGuard.maxShippable) }))
                      }
                    >
                      Siap Kirim ({shipGuard.maxShippable} pcs)
                    </button>
                  </div>
                </div>
                <div className="form-grid" style={{ marginTop: 12 }}>
                  <Field label={`Jumlah kirim (1–${shipGuard.maxShippable} pcs) *`}>
                    <input
                      type="number"
                      min={1}
                      max={shipGuard.maxShippable}
                      required
                      value={shipForm.quantity}
                      onChange={(e) => setShipForm((f) => ({ ...f, quantity: e.target.value }))}
                    />
                  </Field>
                  <Field label="Tanggal Kirim">
                    <input
                      type="date"
                      value={shipForm.shippedAt}
                      onChange={(e) => setShipForm((f) => ({ ...f, shippedAt: e.target.value }))}
                    />
                  </Field>
                  <Field label="Penerima">
                    <input
                      placeholder="Nama penerima"
                      value={shipForm.recipientName}
                      onChange={(e) => setShipForm((f) => ({ ...f, recipientName: e.target.value }))}
                    />
                  </Field>
                  <Field label="Kurir / Ekspedisi">
                    <input
                      placeholder="JNE / J&T / Ambil sendiri"
                      value={shipForm.courier}
                      onChange={(e) => setShipForm((f) => ({ ...f, courier: e.target.value }))}
                    />
                  </Field>
                  <Field label="No. Resi">
                    <input
                      placeholder="Opsional"
                      value={shipForm.trackingNumber}
                      onChange={(e) =>
                        setShipForm((f) => ({ ...f, trackingNumber: e.target.value }))
                      }
                    />
                  </Field>
                  <Field label="Catatan">
                    <input
                      placeholder="Opsional (mis. ukuran S & M dulu)"
                      value={shipForm.notes}
                      onChange={(e) => setShipForm((f) => ({ ...f, notes: e.target.value }))}
                    />
                  </Field>
                </div>
                <div className="form-actions" style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={shipmentSaving}
                    onClick={() => setShipmentFormOpen(false)}
                  >
                    Batal
                  </button>
                  <button type="submit" className="primary-btn" disabled={shipmentSaving}>
                    <Icon name="check" />
                    {shipmentSaving
                      ? "Menyimpan..."
                      : Number(shipForm.quantity) < order.remainingShipment
                        ? `Simpan Parsial (${Number(shipForm.quantity) || 0} pcs)`
                        : "Simpan & Selesai Kirim"}
                  </button>
                </div>
              </form>
            )}

            {order.shipments.length > 0 && (
              <ul className="shipment-list">
                {order.shipments.map((s) => (
                  <li key={s.id} className="shipment-row">
                    <div>
                      <div className="shipment-row-head">
                        <span className="shipment-batch-badge">Tahap #{s.batchNumber}</span>
                        <b>{s.quantity} pcs</b>
                        <small>{formatDate(s.shippedAt.slice(0, 10))}</small>
                      </div>
                      <p>
                        {s.courier || "Reguler"}
                        {s.trackingNumber ? ` · ${s.trackingNumber}` : ""}
                        {s.recipientName ? ` · ${s.recipientName}` : ""}
                      </p>
                      {s.notes && <small className="shipment-row-note">{s.notes}</small>}
                    </div>
                    <button
                      type="button"
                      className="delete-icon"
                      disabled={removingShipmentId === s.id}
                      aria-label="Hapus tahap pengiriman"
                      onClick={async () => {
                        setRemovingShipmentId(s.id);
                        try {
                          await onRemoveShipment(order.id, s.id);
                        } finally {
                          setRemovingShipmentId(null);
                        }
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <OrderDetailsCard order={order} onDetails={onDetails} notify={notify} />

          <section className="card detail-card">
            <div className="card-heading">
              <div>
                <h2>Status Produksi</h2>
              </div>
            </div>
            <Stepper status={order.status} />
            <div className="status-action">
              {order.status === "Dikirim" ? (
                <div className="status-final-notice">
                  <Icon name="check" size={16} />
                  <span>Terkirim penuh</span>
                </div>
              ) : statusGuard.nextStatus ? (
                <div className="status-next-bar">
                  <button
                    className="primary-btn"
                    disabled={!statusGuard.allowed}
                    onClick={() =>
                      void onStatus(order.id, statusGuard.nextStatus!, {
                        from: order.status,
                        customer: order.customer,
                      })
                    }
                  >
                    Lanjut ke {statusGuard.nextStatus} →
                  </button>
                  {!statusGuard.allowed && (
                    <div className="blocker-list">
                      {statusGuard.blockers.map((b) => (
                        <span key={b} className="blocker-chip">
                          × {b}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="status-next-bar">
                  <button
                    className="primary-btn"
                    disabled={shipGuard.maxShippable <= 0}
                    onClick={openShipmentForm}
                  >
                    <Icon name="truck" size={16} />
                    Catat Pengiriman ({shipGuard.maxShippable} pcs siap)
                  </button>
                  {shipGuard.blocker && <span className="blocker-chip">{shipGuard.blocker}</span>}
                </div>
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
              <h2>Prediksi Risiko</h2>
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
                      <span>{item.statusAtSnapshot}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Modal Edit Pesanan Penuh */}
      {editModalOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={() => {
            if (!editSaving) setEditModalOpen(false);
          }}
        >
          <div
            className="modal ai-message-modal"
            style={{ maxWidth: 720 }}
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2>Edit Pesanan {order.id}</h2>
              </div>
              <button type="button" onClick={() => setEditModalOpen(false)} aria-label="Tutup">
                ×
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="form-grid" style={{ marginBottom: 16 }}>
                <Field label="Nama Customer / Pemesan *">
                  <input
                    required
                    value={editForm.customer}
                    onChange={(e) => setEditForm((f) => ({ ...f, customer: e.target.value }))}
                  />
                </Field>
                <Field label="Kontak WhatsApp">
                  <input
                    value={editForm.customerContact}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, customerContact: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Produk *">
                  <select
                    value={editForm.product}
                    onChange={(e) => setEditForm((f) => ({ ...f, product: e.target.value }))}
                  >
                    {productOptions.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={
                    order.detailsCount > 0
                      ? `Jumlah (terkunci sesuai ${order.detailsCount} rincian)`
                      : order.shippedQty > 0
                        ? `Jumlah (min ${order.shippedQty} pcs) *`
                        : "Jumlah (pcs) *"
                  }
                >
                  <input
                    type="number"
                    min={Math.max(1, order.shippedQty)}
                    required
                    disabled={order.detailsCount > 0}
                    value={editForm.quantity}
                    onChange={(e) => setEditForm((f) => ({ ...f, quantity: e.target.value }))}
                  />
                </Field>
                <Field label="Tanggal Masuk *">
                  <input
                    type="date"
                    required
                    value={editForm.received}
                    onChange={(e) => setEditForm((f) => ({ ...f, received: e.target.value }))}
                  />
                </Field>
                <Field label="Tenggat *">
                  <input
                    type="date"
                    min={editForm.received || undefined}
                    required
                    value={editForm.deadline}
                    onChange={(e) => setEditForm((f) => ({ ...f, deadline: e.target.value }))}
                  />
                </Field>
                <Field label="Harga per pcs (Rp) *">
                  <input
                    type="number"
                    min={1}
                    required
                    value={editForm.unitPrice}
                    onChange={(e) => setEditForm((f) => ({ ...f, unitPrice: e.target.value }))}
                  />
                </Field>
                <Field label="Status Pembayaran">
                  <select
                    value={editForm.paymentStatus}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        paymentStatus: e.target.value as PaymentStatusLabel,
                      }))
                    }
                  >
                    {PAYMENT_STATUSES.map((st) => (
                      <option
                        key={st}
                        value={st}
                        disabled={paymentLockedFromUnpaid && st === "Belum Bayar"}
                      >
                        {st}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Estimasi Durasi (hari)">
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={editForm.estimatedDurationDays}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, estimatedDurationDays: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Tautan Desain Google Drive">
                  <input
                    type="url"
                    value={editForm.design}
                    onChange={(e) => setEditForm((f) => ({ ...f, design: e.target.value }))}
                  />
                </Field>
                <div className="full">
                  <Field label="Catatan">
                    <textarea
                      rows={3}
                      value={editForm.notes}
                      onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                    />
                  </Field>
                </div>
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={editSaving}
                  onClick={() => setEditModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" className="primary-btn" disabled={editSaving}>
                  <Icon name="check" />
                  {editSaving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
