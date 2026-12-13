import { useCallback, useEffect, useState, type FormEvent } from "react";
import { customersApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { formatCurrency, formatDate } from "@/lib/format";
import type { CustomerItem, Order, Page } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { StatusBadge, RiskBadge } from "@/components/ui/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/ui/error-banner";

export function CustomerDetailPage({
  customerId,
  refreshKey,
  navigate,
  onStartOrder,
  notify,
}: {
  customerId: string;
  refreshKey: number;
  navigate: (p: Page, id?: string) => void;
  onStartOrder: (prefill: Partial<OrderFormValues>) => void;
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [customer, setCustomer] = useState<CustomerItem | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    organization: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
  });

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await customersApi.getById(customerId);
      setCustomer(res.customer);
      setOrders(res.orders);
      setForm({
        name: res.customer.name,
        organization: res.customer.organization || "",
        phone: res.customer.phone || "",
        email: res.customer.email || "",
        address: res.customer.address || "",
        notes: res.customer.notes || "",
      });
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat profil customer."));
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail, refreshKey]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!customer || !form.name.trim()) return;
    setSaving(true);
    try {
      const updated = await customersApi.update(customer.id, {
        name: form.name.trim(),
        organization: form.organization.trim() || "",
        phone: form.phone.trim() || "",
        email: form.email.trim() || "",
        address: form.address.trim() || "",
        notes: form.notes.trim() || "",
      });
      setCustomer(updated);
      setEditing(false);
      notify("Profil customer berhasil diperbarui.");
      void loadDetail();
    } catch (err) {
      notify(extractApiError(err, "Gagal memperbarui profil customer."), "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !customer) return <Skeleton />;
  if (error && !customer) {
    return (
      <>
        <button className="back-btn" onClick={() => navigate("customers")}>
          ← Kembali ke daftar customer
        </button>
        <ErrorBanner title="Gagal memuat profil customer" message={error} onRetry={() => void loadDetail()} />
      </>
    );
  }
  if (!customer) return null;

  return (
    <>
      <button className="back-btn" onClick={() => navigate("customers")}>
        ← Kembali ke daftar customer
      </button>

      <PageTitle
        title={customer.name}
        subtitle={`${customer.customerCode} · ${customer.ordersCount} pesanan · ${customer.totalQuantity.toLocaleString("id-ID")} pcs`}
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="secondary-btn" onClick={() => setEditing((v) => !v)}>
              <Icon name="edit" size={16} />
              {editing ? "Tutup Edit" : "Edit Profil"}
            </button>
            <button
              className="primary-btn"
              onClick={() => {
                onStartOrder({
                  customerId: customer.id,
                  customer: customer.name,
                  customerContact: customer.phone || "",
                });
                navigate("add");
              }}
            >
              <Icon name="plus" />
              Tambah Pesanan Baru
            </button>
          </div>
        }
      />

      <section className="card detail-card" style={{ marginBottom: 20 }}>
        <div className="card-heading">
          <div>
            <h2>Profil Customer</h2>
          </div>
        </div>

        {editing ? (
          <form onSubmit={handleSaveProfile} style={{ marginTop: 12 }}>
            <div className="form-grid">
              <Field label="Nama customer / organisasi *">
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </Field>
              <Field label="Instansi / Organisasi">
                <input
                  value={form.organization}
                  onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                />
              </Field>
              <Field label="Nomor WhatsApp">
                <input
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </Field>
              <div className="full">
                <Field label="Alamat Pengiriman">
                  <input
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  />
                </Field>
              </div>
              <div className="full">
                <Field label="Catatan">
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  />
                </Field>
              </div>
            </div>
            <div className="form-actions" style={{ marginTop: 16 }}>
              <button type="button" className="secondary-btn" onClick={() => setEditing(false)}>
                Batal
              </button>
              <button type="submit" className="primary-btn" disabled={saving}>
                <Icon name="check" />
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        ) : (
          <div className="info-grid">
            <div>
              <span>Kode Customer</span>
              <b>{customer.customerCode}</b>
            </div>
            <div>
              <span>Organisasi / Instansi</span>
              <b>{customer.organization || "-"}</b>
            </div>
            <div>
              <span>Nomor WhatsApp</span>
              <b>{customer.phone || "-"}</b>
            </div>
            <div>
              <span>Email</span>
              <b>{customer.email || "-"}</b>
            </div>
            <div>
              <span>Total Pesanan</span>
              <b>
                {customer.ordersCount} pesanan ({customer.activeOrdersCount} aktif)
              </b>
            </div>
            <div>
              <span>Total Nilai Transaksi</span>
              <b>{customer.totalSpent > 0 ? formatCurrency(customer.totalSpent) : "-"}</b>
            </div>
            <div>
              <span>Alamat</span>
              <b>{customer.address || "-"}</b>
            </div>
            <div>
              <span>Catatan</span>
              <b>{customer.notes || "-"}</b>
            </div>
          </div>
        )}
      </section>

      <section className="card table-card">
        <div className="card-heading">
          <div>
            <h2>Riwayat Pesanan ({orders.length})</h2>
          </div>
        </div>

        {orders.length ? (
          <div className="table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Produk</th>
                  <th>Jumlah &amp; Pengiriman</th>
                  <th>Tenggat</th>
                  <th>Status</th>
                  <th>Risiko</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} onClick={() => navigate("detail", o.id)}>
                    <td>
                      <span className="id-link">{o.id}</span>
                      <small style={{ display: "block", color: "#64748b" }}>
                        Masuk {formatDate(o.received)}
                      </small>
                    </td>
                    <td>
                      <b>{o.product}</b>
                      <small style={{ display: "block", color: "#64748b" }}>
                        {o.unitPrice ? `${formatCurrency(o.unitPrice)}/pcs` : "-"} · {o.paymentStatus}
                      </small>
                    </td>
                    <td>
                      <b>{o.quantity} pcs</b>
                      {o.shippedQty > 0 && o.remainingShipment > 0 && (
                        <small className="partial-ship-pill">
                          Terkirim {o.shippedQty}/{o.quantity} · Sisa kirim {o.remainingShipment} pcs
                        </small>
                      )}
                      {o.remainingShipment === 0 && o.shippedQty > 0 && (
                        <small style={{ display: "block", color: "#15803d" }}>
                          Terkirim penuh ({o.shippedQty} pcs)
                        </small>
                      )}
                    </td>
                    <td>{formatDate(o.deadline)}</td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td>
                      {["Selesai", "Dikirim"].includes(o.status) ? (
                        <span className="no-risk">-</span>
                      ) : (
                        <RiskBadge risk={o.risk} score={o.riskScore} />
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="secondary-btn"
                          style={{ padding: "6px 10px", fontSize: 12, minHeight: 32 }}
                          onClick={() => {
                            onStartOrder({
                              customerId: customer.id,
                              customer: customer.name,
                              customerContact: customer.phone || "",
                              product: o.product,
                              quantity: String(o.quantity),
                              unitPrice: o.unitPrice ? String(o.unitPrice) : "",
                              design: o.design || "",
                              notes: o.notes || "",
                            });
                            navigate("add");
                          }}
                        >
                          Pesan Ulang
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate("detail", o.id)}
                          aria-label={`Buka ${o.id}`}
                        >
                          <Icon name="arrow" size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ padding: "36px 24px", textAlign: "center", color: "#64748b" }}>
            Customer ini belum memiliki pesanan. Klik <b>Tambah Pesanan Baru</b> di kanan atas.
          </div>
        )}
      </section>
    </>
  );
}
