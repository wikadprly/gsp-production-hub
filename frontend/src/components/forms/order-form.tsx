import { useEffect, useState, type FormEvent } from "react";
import { formatCurrency } from "@/lib/format";
import { PAYMENT_STATUSES, PRODUCTS } from "@/lib/constants";
import { getProductDetailConfig, normalizeRowsForProduct } from "@/lib/product-config";
import type { DetailRow, PaymentStatusLabel, ProductItem } from "@/lib/types";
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

  const productOptions =
    products && products.length > 0 ? products.map((p) => p.name) : PRODUCTS;
  const productCfg = getProductDetailConfig(data.product);

  const update = (key: keyof OrderFormValues, value: string) => {
    setData((v) => ({ ...v, [key]: value }));
    if (key === "product" && details.length > 0) {
      setDetails((rows) => normalizeRowsForProduct(rows, value));
    }
  };

  useEffect(() => {
    if (autoQuantity && details.length > 0) {
      setData((value) => ({ ...value, quantity: String(details.length) }));
    }
  }, [details.length, autoQuantity]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    const qtyNum = Number(data.quantity);
    if (!data.customer.trim()) next.customer = "Nama pemesan wajib diisi.";
    if (!data.product) next.product = "Pilih jenis produk.";
    if (!data.quantity || qtyNum < 1) next.quantity = "Jumlah minimal 1 pcs.";
    if (details.length > 0 && qtyNum > 0 && details.length > qtyNum) {
      next.quantity = `Jumlah (${qtyNum} pcs) lebih kecil dari total baris rincian (${details.length} item). Samakan jumlah atau kurangi baris rincian.`;
    }
    const emptyNameIdx = details.findIndex((r) => !r.name.trim());
    if (emptyNameIdx !== -1) {
      next.details = `Nama pada baris rincian ke-${emptyNameIdx + 1} wajib diisi.`;
    }
    if (!data.received) next.received = "Tanggal masuk wajib diisi.";
    if (!data.deadline) next.deadline = "Tenggat wajib diisi.";
    if (data.deadline && data.received && data.deadline < data.received)
      next.deadline = "Tenggat harus sama dengan atau setelah tanggal masuk.";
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
        <Field label="Nama pemesan / organisasi" error={errors.customer}>
          <input
            placeholder="Contoh: HMJ Manajemen"
            value={data.customer}
            disabled={submitting}
            onChange={(e) => update("customer", e.target.value)}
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
        <Field label="Tenggat" error={errors.deadline}>
          <input
            type="date"
            value={data.deadline}
            disabled={submitting}
            onChange={(e) => update("deadline", e.target.value)}
          />
        </Field>
        <Field label="Harga per pcs (Rp)" hint="Opsional. Sesuai kesepakatan dengan pemesan.">
          <input
            type="number"
            min="0"
            placeholder="Contoh: 135000"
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
        <Field
          label="Estimasi durasi (hari)"
          hint="Opsional. Kosongkan untuk dihitung otomatis berdasarkan jenis produk & jumlah."
        >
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
        <Field label="Tautan desain Google Drive" hint="Pastikan akses tautan sudah dibuka.">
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
              rows={4}
              placeholder="Warna, bahan, ukuran, detail bordir, atau catatan lain..."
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
            <p>{productCfg.sectionSubtitle}</p>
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
          disabled={submitting || (requireReview && !reviewed)}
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
