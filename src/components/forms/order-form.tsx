import { useEffect, useState, type FormEvent } from "react";
import { formatCurrency } from "@/lib/format";
import { PRODUCTS } from "@/lib/constants";
import type { DetailRow } from "@/lib/types";
import { blankOrderForm, type OrderFormValues } from "@/lib/order-form";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { DetailsEditor } from "@/components/forms/details-editor";
import { PasteNamesModal } from "@/components/forms/paste-names-modal";

export function OrderForm({
  initial,
  initialDetails = [],
  autoQuantity = false,
  requireReview = false,
  onSave,
  onCancel,
}: {
  initial?: Partial<OrderFormValues>;
  initialDetails?: DetailRow[];
  autoQuantity?: boolean;
  requireReview?: boolean;
  onSave: (data: OrderFormValues, details: DetailRow[]) => void;
  onCancel: () => void;
}) {
  const [data, setData] = useState<OrderFormValues>({ ...blankOrderForm(), ...initial });
  const [details, setDetails] = useState<DetailRow[]>(initialDetails);
  const [pasteNames, setPasteNames] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const update = (key: keyof OrderFormValues, value: string) => setData((v) => ({ ...v, [key]: value }));
  useEffect(() => {
    if (autoQuantity) setData((value) => ({ ...value, quantity: String(details.length) }));
  }, [details.length, autoQuantity]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (!data.customer.trim()) next.customer = "Nama pemesan wajib diisi.";
    if (!data.product) next.product = "Pilih jenis produk.";
    if (!data.quantity || Number(data.quantity) < 1) next.quantity = "Jumlah minimal 1 pcs.";
    if (!data.received) next.received = "Tanggal masuk wajib diisi.";
    if (!data.deadline) next.deadline = "Tenggat wajib diisi.";
    if (data.deadline && data.received && data.deadline < data.received)
      next.deadline = "Tenggat harus setelah tanggal masuk.";
    setErrors(next);
    if (!Object.keys(next).length) onSave(data, details);
  };
  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <Field label="Nama pemesan / organisasi" error={errors.customer}>
          <input
            placeholder="Contoh: HMJ Manajemen"
            value={data.customer}
            onChange={(e) => update("customer", e.target.value)}
          />
        </Field>
        <Field label="Produk" error={errors.product}>
          <select value={data.product} onChange={(e) => update("product", e.target.value)}>
            <option value="">Pilih produk</option>
            {PRODUCTS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </Field>
        <Field label="Jumlah (pcs)" error={errors.quantity}>
          <input
            type="number"
            min="1"
            placeholder="0"
            value={data.quantity}
            onChange={(e) => update("quantity", e.target.value)}
          />
        </Field>
        <Field label="Tanggal masuk" error={errors.received}>
          <input
            type="date"
            value={data.received}
            onChange={(e) => update("received", e.target.value)}
          />
        </Field>
        <Field label="Tenggat" error={errors.deadline}>
          <input
            type="date"
            value={data.deadline}
            onChange={(e) => update("deadline", e.target.value)}
          />
        </Field>
        <Field label="Tautan desain Google Drive" hint="Pastikan akses tautan sudah dibuka.">
          <input
            type="url"
            placeholder="https://drive.google.com/..."
            value={data.design}
            onChange={(e) => update("design", e.target.value)}
          />
        </Field>
        <div className="full">
          <Field label="Catatan">
            <textarea
              rows={4}
              placeholder="Warna, ukuran, detail bordir, atau catatan lain..."
              value={data.notes}
              onChange={(e) => update("notes", e.target.value)}
            />
          </Field>
        </div>
      </div>
      <div className="form-finance-section">
        <div className="section-label">
          <div>
            <h3>Harga & Biaya</h3>
            <p>Opsional. Isi untuk menghitung omzet, HPP, dan laba kotor pesanan.</p>
          </div>
        </div>
        <div className="finance-form-grid">
          <Field label="Harga deal per pcs">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.pricePerItem}
              onChange={(e) => update("pricePerItem", e.target.value)}
            />
          </Field>
          <Field label="Bahan kain">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.materialCost}
              onChange={(e) => update("materialCost", e.target.value)}
            />
          </Field>
          <Field label="Jahit">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.sewingCost}
              onChange={(e) => update("sewingCost", e.target.value)}
            />
          </Field>
          <Field label="Bordir / sablon">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.decorationCost}
              onChange={(e) => update("decorationCost", e.target.value)}
            />
          </Field>
          <Field label="Aksesori">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.accessoriesCost}
              onChange={(e) => update("accessoriesCost", e.target.value)}
            />
          </Field>
          <Field label="Packing">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.packingCost}
              onChange={(e) => update("packingCost", e.target.value)}
            />
          </Field>
          <Field label="Biaya lain-lain">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.otherCost}
              onChange={(e) => update("otherCost", e.target.value)}
            />
          </Field>
          <Field label="DP diterima">
            <input
              type="number"
              min="0"
              placeholder="Rp 0"
              value={data.downPayment}
              onChange={(e) => update("downPayment", e.target.value)}
            />
          </Field>
        </div>
        {!!Number(data.pricePerItem) && (
          <div className="finance-live-summary">
            <span>
              Estimasi omzet{" "}
              <b>{formatCurrency(Number(data.pricePerItem) * Number(data.quantity || 0))}</b>
            </span>
            <span>
              Estimasi HPP{" "}
              <b>
                {formatCurrency(
                  [
                    "materialCost",
                    "sewingCost",
                    "decorationCost",
                    "accessoriesCost",
                    "packingCost",
                    "otherCost",
                  ].reduce((sum, key) => sum + Number(data[key as keyof OrderFormValues] || 0), 0),
                )}
              </b>
            </span>
          </div>
        )}
      </div>
      <div className="form-details-section">
        <div className="section-label">
          <div>
            <h3>Rincian per Orang</h3>
            <p>Opsional. Pesanan tetap dapat disimpan dan rincian dilengkapi nanti.</p>
          </div>
        </div>
        <DetailsEditor
          rows={details}
          onChange={setDetails}
          total={Number(data.quantity)}
          onAiPaste={() => setPasteNames(true)}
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
        <button type="button" className="secondary-btn" onClick={onCancel}>
          Batal
        </button>
        <button className="primary-btn" type="submit" disabled={requireReview && !reviewed}>
          <Icon name="check" />
          Simpan Pesanan
        </button>
      </div>
      {pasteNames && (
        <PasteNamesModal
          onClose={() => setPasteNames(false)}
          onApply={(newRows) => {
            setDetails((rows) => [...rows, ...newRows]);
            setPasteNames(false);
          }}
        />
      )}
    </form>
  );
}
