import { useEffect, useState, type FormEvent } from "react";
import { customersApi } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { PAYMENT_STATUSES, PRODUCTS } from "@/lib/constants";
import { getProductDetailConfig, normalizeRowsForProduct } from "@/lib/product-config";
import { isValidHttpUrl, validateDetailsSync } from "@/lib/order-rules";
import type { CustomerItem, DetailRow, PaymentStatusLabel, ProductItem } from "@/lib/types";
import { blankOrderForm, type OrderFormValues } from "@/lib/order-form";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { DetailsEditor } from "@/components/forms/details-editor";
import { PasteNamesModal } from "@/components/forms/paste-names-modal";

export function OrderForm({
  initial,
  initialDetails = [],
  products,
  autoQuantity = false,
  requireReview = false,
  onSave,
  onCancel,
}: {
  initial?: Partial<OrderFormValues>;
  initialDetails?: DetailRow[];
  products?: ProductItem[];
  autoQuantity?: boolean;
  requireReview?: boolean;
  onSave: (data: OrderFormValues, details: DetailRow[]) => Promise<unknown> | void;
  onCancel: () => void;
}) {
  const [data, setData] = useState<OrderFormValues>({ ...blankOrderForm(), ...initial });
  const [details, setDetails] = useState<DetailRow[]>(initialDetails);
  const [pasteNames, setPasteNames] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [customerOptions, setCustomerOptions] = useState<CustomerItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const productOptions =
    products && products.length > 0 ? products.map((p) => p.name) : PRODUCTS;
  const productCfg = getProductDetailConfig(data.product);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await customersApi.list({
          q: data.customer.trim() || undefined,
          pageSize: 8,
          sort: "recent",
        });
        if (active) setCustomerOptions(res.items);
      } catch {
        // non-blocking autocomplete
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [data.customer]);

  const update = (key: keyof OrderFormValues, value: string | boolean) => {
    setData((v) => ({ ...v, [key]: value }));
    if (key === "product" && typeof value === "string" && details.length > 0) {
      setDetails((rows) => normalizeRowsForProduct(rows, value));
    }
  };

  useEffect(() => {
    if (autoQuantity && details.length > 0) {
      setData((value) => ({ ...value, quantity: String(details.length) }));
    }
  }, [details.length, autoQuantity]);

  const qtyNum = Number(data.quantity);
  const priceNum = Number(data.unitPrice);
  const detailsSync = validateDetailsSync(qtyNum, details);
  const hasQtyMismatch = details.length > 0 && qtyNum > 0 && details.length !== qtyNum;
  const hasInvalidDetailRow = details.some((r) => !r.name.trim() || !r.size.trim());
  const hasDateError = Boolean(data.deadline && data.received && data.deadline < data.received);
  const hasDesignError = Boolean(data.design.trim() && !isValidHttpUrl(data.design));
  const canSubmit =
    Boolean(data.customer.trim()) &&
    Boolean(data.product) &&
    qtyNum > 0 &&
    priceNum > 0 &&
    Boolean(data.received) &&
    Boolean(data.deadline) &&
    !hasDateError &&
    !hasDesignError &&
    !hasQtyMismatch &&
    !hasInvalidDetailRow;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!data.customer.trim()) next.customer = "Nama pemesan wajib diisi.";
    if (!data.product) next.product = "Pilih jenis produk.";
    if (!data.quantity || qtyNum < 1) next.quantity = "Jumlah wajib lebih dari 0.";
    if (!data.unitPrice || priceNum < 1) next.unitPrice = "Harga per pcs wajib lebih dari Rp0.";
    if (!detailsSync.valid && detailsSync.message) {
      next.details = detailsSync.message;
    }
    if (!data.received) next.received = "Tanggal masuk wajib diisi.";
    if (!data.deadline) next.deadline = "Tenggat wajib diisi.";
    if (hasDateError) next.deadline = "Tenggat tidak boleh lebih awal dari tanggal masuk.";
    if (hasDesignError) next.design = "Format URL desain harus diawali http:// atau https://.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSubmitting(true);
    try {
      await onSave(data, normalizeRowsForProduct(details, data.product));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <Field label="Customer / Pemesan" error={errors.customer}>
          <div className="customer-picker-wrap">
            <input
              placeholder="Pilih atau ketik nama customer..."
              value={data.customer}
              disabled={submitting}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 160)}
              onChange={(e) => {
                setData((v) => ({ ...v, customer: e.target.value, customerId: "" }));
                setShowSuggestions(true);
              }}
            />
            {data.customerId && <span className="customer-linked-tag">Terhubung</span>}
            {showSuggestions && customerOptions.length > 0 && (
              <div className="customer-suggestions" role="listbox">
                {customerOptions.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setData((v) => ({
                        ...v,
                        customerId: c.id,
                        customer: c.name,
                        customerContact: c.phone || v.customerContact || "",
                      }));
                      setShowSuggestions(false);
                    }}
                  >
                    <span>
                      <b>{c.name}</b>
                      <small>
                        {c.customerCode}
                        {c.phone ? ` · ${c.phone}` : ""}
                      </small>
                    </span>
                    <em className="customer-count-chip">{c.ordersCount} order</em>
                  </button>
                ))}
              </div>
            )}
          </div>
        </Field>
        <Field label="Kontak WhatsApp">
          <input
            placeholder="0857xxxxxxxx (opsional)"
            value={data.customerContact || ""}
            disabled={submitting}
            onChange={(e) => update("customerContact", e.target.value)}
          />
        </Field>
        <Field label="Produk" error={errors.product}>
          <select
            value={data.product}
            disabled={submitting}
            onChange={(e) => update("product", e.target.value)}
          >
            <option value="">Pilih produk</option>
            {productOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Jumlah (pcs)" error={errors.quantity}>
          <input
            type="number"
            min="1"
            placeholder="0"
            value={data.quantity}
            disabled={submitting}
            onChange={(e) => update("quantity", e.target.value)}
          />
        </Field>
        <Field label="Tanggal masuk" error={errors.received}>
          <input
            type="date"
            value={data.received}
            disabled={submitting}
            onChange={(e) => update("received", e.target.value)}
          />
        </Field>
        <Field label="Tenggat" error={errors.deadline || (hasDateError ? "Tenggat tidak boleh lebih awal dari tanggal masuk." : undefined)}>
          <input
            type="date"
            min={data.received || undefined}
            value={data.deadline}
            disabled={submitting}
            onChange={(e) => update("deadline", e.target.value)}
          />
        </Field>
        <Field label="Harga per pcs (Rp) *" error={errors.unitPrice}>
          <input
            type="number"
            min="1"
            required
            placeholder="135000"
            value={data.unitPrice}
            disabled={submitting}
            onChange={(e) => update("unitPrice", e.target.value)}
          />
        </Field>
        <Field label="Status pembayaran">
          <select
            value={data.paymentStatus}
            disabled={submitting}
            onChange={(e) => update("paymentStatus", e.target.value as PaymentStatusLabel)}
          >
            {PAYMENT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Estimasi durasi (hari)">
          <input
            type="number"
            min="1"
            max="365"
            placeholder="Otomatis"
            value={data.estimatedDurationDays}
            disabled={submitting}
            onChange={(e) => update("estimatedDurationDays", e.target.value)}
          />
        </Field>
        <Field label="Tautan desain Google Drive" error={errors.design || (hasDesignError ? "Format URL harus http:// atau https://." : undefined)}>
          <input
            type="url"
            placeholder="https://drive.google.com/..."
            value={data.design}
            disabled={submitting}
            onChange={(e) => update("design", e.target.value)}
          />
        </Field>
        <div className="full">
          <Field label="Catatan">
            <textarea
              rows={3}
              placeholder="Warna, bahan, bordir, atau catatan khusus..."
              value={data.notes}
              disabled={submitting}
              onChange={(e) => update("notes", e.target.value)}
            />
          </Field>
        </div>
      </div>

      {!!Number(data.unitPrice) && !!Number(data.quantity) && (
        <div className="finance-live-summary" style={{ marginBottom: "20px" }}>
          <span>
            Estimasi nilai pesanan{" "}
            <b>{formatCurrency(Number(data.unitPrice) * Number(data.quantity))}</b>
          </span>
          <span>
            Status pembayaran <b>{data.paymentStatus}</b>
          </span>
        </div>
      )}

      <div className="form-details-section">
        <div className="section-label">
          <div>
            <h3>{productCfg.sectionTitle}</h3>
          </div>
        </div>
        {errors.details && (
          <p className="field-error" style={{ margin: "0 0 12px" }}>
            {errors.details}
          </p>
        )}
        <DetailsEditor
          rows={details}
          onChange={setDetails}
          total={Number(data.quantity)}
          product={data.product}
          onAiPaste={() => setPasteNames(true)}
          onSyncQuantity={(nextQty) => {
            update("quantity", String(nextQty));
            setErrors((prev) => {
              const copy = { ...prev };
              delete copy.quantity;
              return copy;
            });
          }}
        />
      </div>

      <div className="form-actions">
        {requireReview && (
          <label className="review-confirm">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(event) => setReviewed(event.target.checked)}
            />
            Saya sudah memeriksa seluruh hasil AI
          </label>
        )}
        <button type="button" className="secondary-btn" onClick={onCancel} disabled={submitting}>
          Batal
        </button>
        <button
          className="primary-btn"
          type="submit"
          disabled={submitting || !canSubmit || (requireReview && !reviewed)}
          title={
            hasQtyMismatch
              ? `Jumlah rincian (${details.length} item) belum sesuai dengan total pesanan (${qtyNum} pcs).`
              : hasInvalidDetailRow
                ? "Lengkapi nama dan ukuran pada seluruh baris rincian."
                : priceNum <= 0
                  ? "Harga per pcs wajib lebih dari Rp0."
                  : undefined
          }
        >
          <Icon name="check" />
          {submitting ? "Menyimpan..." : "Simpan Pesanan"}
        </button>
      </div>

      {pasteNames && (
        <PasteNamesModal
          product={data.product}
          onClose={() => setPasteNames(false)}
          onApply={(newRows) => {
            const normalizedNew = normalizeRowsForProduct(newRows, data.product);
            setDetails((rows) => {
              const combined = [...rows, ...normalizedNew];
              if (!Number(data.quantity) || combined.length > Number(data.quantity)) {
                setData((prev) => ({ ...prev, quantity: String(combined.length) }));
              }
              return combined;
            });
            setPasteNames(false);
          }}
        />
      )}
    </form>
  );
}
