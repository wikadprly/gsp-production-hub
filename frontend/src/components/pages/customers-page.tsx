import { useCallback, useEffect, useState, type FormEvent } from "react";
import { customersApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { formatCurrency, formatDate } from "@/lib/format";
import type { CustomerItem, CustomersListResponse, Page } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { ErrorBanner } from "@/components/ui/error-banner";

export function CustomersPage({
  refreshKey,
  navigate,
  onStartOrder,
  notify,
}: {
  refreshKey: number;
  navigate: (p: Page, id?: string) => void;
  onStartOrder: (prefill: Partial<OrderFormValues>) => void;
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [sort, setSort] = useState<"recent" | "orders" | "name">("recent");
  const [repeatOnly, setRepeatOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CustomersListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    organization: "",
    phone: "",
    email: "",
    address: "",
    notes: "",
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await customersApi.list({
        q: debouncedSearch.trim() || undefined,
        sort,
        repeatOnly: repeatOnly || undefined,
        page,
        pageSize: 25,
      });
      setData(res);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat daftar customer."));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, sort, repeatOnly, page]);

  useEffect(() => {
    void fetchCustomers();
  }, [fetchCustomers, refreshKey]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      notify("Nama customer wajib diisi.", "error");
      return;
    }
    setSaving(true);
    try {
      const created = await customersApi.create({
        name: form.name.trim(),
        organization: form.organization.trim() || undefined,
        phone: form.phone.trim() || undefined,
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined,
        notes: form.notes.trim() || undefined,
      });
      notify(`Customer ${created.name} (${created.customerCode}) berhasil ditambahkan.`);
      setCreateOpen(false);
      setForm({ name: "", organization: "", phone: "", email: "", address: "", notes: "" });
      void fetchCustomers();
    } catch (err) {
      notify(extractApiError(err, "Gagal menambah customer."), "error");
    } finally {
      setSaving(false);
    }
  };

  const items: CustomerItem[] = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;

  return (
    <>
      <PageTitle
        title="Customer"
        subtitle={`${total.toLocaleString("id-ID")} customer`}
        action={
          <button className="primary-btn" onClick={() => setCreateOpen(true)}>
            <Icon name="plus" />
            Tambah Customer
          </button>
        }
      />

      <section className="card table-card">
        <div className="filters">
          <label className="search-box">
            <Icon name="search" />
            <input
              aria-label="Cari customer"
              placeholder="Cari nama, kode (CUST-...), organisasi, atau nomor WA..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter tipe customer"
            value={repeatOnly ? "repeat" : "all"}
            onChange={(e) => {
              setRepeatOnly(e.target.value === "repeat");
              setPage(1);
            }}
          >
            <option value="all">Semua Customer</option>
            <option value="repeat">Pernah Pesan Ulang (≥ 2)</option>
          </select>
          <select
            aria-label="Urutkan customer"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as "recent" | "orders" | "name");
              setPage(1);
            }}
          >
            <option value="recent">Pesanan Terbaru</option>
            <option value="orders">Pesanan Terbanyak</option>
            <option value="name">Nama (A–Z)</option>
          </select>
        </div>

        {error ? (
          <div style={{ padding: "20px 24px" }}>
            <ErrorBanner
              title="Gagal memuat daftar customer"
              message={error}
              onRetry={() => void fetchCustomers()}
            />
          </div>
        ) : loading && !items.length ? (
          <div style={{ padding: "40px 24px", textAlign: "center", color: "#64748b" }}>
            Memuat daftar customer...
          </div>
        ) : items.length ? (
          <div className="table-wrap">
            <table className="orders-table">
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Customer / Organisasi</th>
                  <th>Kontak WhatsApp</th>
                  <th>Riwayat Pesanan</th>
                  <th>Total Volume</th>
                  <th>Pesanan Terakhir</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id} onClick={() => navigate("customerDetail", c.id)}>
                    <td>
                      <span className="id-link">{c.customerCode}</span>
                    </td>
                    <td>
                      <b>{c.name}</b>
                      {c.organization && c.organization !== c.name && (
                        <small style={{ display: "block", color: "#64748b" }}>{c.organization}</small>
                      )}
                    </td>
                    <td>
                      <span>{c.phone || "-"}</span>
                      {c.email && (
                        <small style={{ display: "block", color: "#64748b" }}>{c.email}</small>
                      )}
                    </td>
                    <td>
                      <b>{c.ordersCount} pesanan</b>
                      <small style={{ display: "block", color: "#64748b" }}>
                        {c.activeOrdersCount > 0
                          ? `${c.activeOrdersCount} sedang aktif`
                          : "Tidak ada pesanan aktif"}
                      </small>
                    </td>
                    <td>
                      <b>{c.totalQuantity.toLocaleString("id-ID")} pcs</b>
                      {c.totalSpent > 0 && (
                        <small style={{ display: "block", color: "#64748b" }}>
                          {formatCurrency(c.totalSpent)}
                        </small>
                      )}
                    </td>
                    <td>{c.lastOrderAt ? formatDate(c.lastOrderAt) : "-"}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="secondary-btn"
                          style={{ padding: "6px 10px", fontSize: 12, minHeight: 32 }}
                          onClick={() => {
                            onStartOrder({
                              customerId: c.id,
                              customer: c.name,
                              customerContact: c.phone || "",
                            });
                            navigate("add");
                          }}
                        >
                          + Pesanan
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate("customerDetail", c.id)}
                          aria-label={`Buka profil ${c.name}`}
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
          <div style={{ padding: "40px 24px", textAlign: "center", color: "#64748b" }}>
            Belum ada customer yang cocok dengan pencarian Anda.
          </div>
        )}

        <div className="table-footer pagination-bar">
          <span>
            Menampilkan <b>{items.length}</b> dari <b>{total.toLocaleString("id-ID")}</b> customer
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

      {createOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={() => {
            if (!saving) setCreateOpen(false);
          }}
        >
          <div
            className="modal ai-message-modal"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2>Tambah Customer</h2>
              </div>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Tutup">
                ×
              </button>
            </div>
            <form onSubmit={handleCreate}>
              <div className="form-grid" style={{ marginBottom: 16 }}>
                <Field label="Nama customer / organisasi *">
                  <input
                    required
                    placeholder="Contoh: HMJ Manajemen UNDIP"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </Field>
                <Field label="Instansi / Organisasi">
                  <input
                    placeholder="Opsional"
                    value={form.organization}
                    onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                  />
                </Field>
                <Field label="Nomor WhatsApp">
                  <input
                    placeholder="Contoh: 085712345678"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </Field>
                <Field label="Email">
                  <input
                    type="email"
                    placeholder="Opsional"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </Field>
                <div className="full">
                  <Field label="Alamat Pengiriman">
                    <input
                      placeholder="Alamat kampus / kantor / tujuan kirim"
                      value={form.address}
                      onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    />
                  </Field>
                </div>
                <div className="full">
                  <Field label="Catatan Preferensi">
                    <textarea
                      rows={3}
                      placeholder="Mis. selalu memakai bahan American Drill, butuh pengiriman bertahap..."
                      value={form.notes}
                      onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                    />
                  </Field>
                </div>
              </div>
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={saving}
                  onClick={() => setCreateOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" className="primary-btn" disabled={saving}>
                  <Icon name="check" />
                  {saving ? "Menyimpan..." : "Simpan Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
