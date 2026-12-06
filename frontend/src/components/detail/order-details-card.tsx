import { useEffect, useState } from "react";
import { getProductDetailConfig, normalizeRowsForProduct } from "@/lib/product-config";
import type { DetailRow, Order } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { DetailsEditor } from "@/components/forms/details-editor";
import { PasteNamesModal } from "@/components/forms/paste-names-modal";

export function OrderDetailsCard({
  order,
  onDetails,
  notify,
}: {
  order: Order;
  onDetails: (id: string, details: DetailRow[], syncQuantity?: boolean) => Promise<unknown>;
  notify: (message: string, type?: "success" | "error") => void;
}) {
  const cfg = getProductDetailConfig(order.product);
  const [pasteNames, setPasteNames] = useState(false);
  const [rows, setRows] = useState<DetailRow[]>(() =>
    normalizeRowsForProduct(order.details, order.product),
  );
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmSync, setConfirmSync] = useState(false);

  useEffect(() => {
    setRows(normalizeRowsForProduct(order.details, order.product));
    setDirty(false);
    setConfirmSync(false);
  }, [order.id, order.details, order.product]);

  const validateNames = () => {
    const emptyNameIndex = rows.findIndex((r) => !r.name.trim());
    if (emptyNameIndex !== -1) {
      notify(`${cfg.nameLabel} pada baris ${emptyNameIndex + 1} wajib diisi.`, "error");
      return false;
    }
    return true;
  };

  const persist = async (syncQuantity: boolean) => {
    if (!validateNames()) return;
    setSaving(true);
    try {
      const normalized = normalizeRowsForProduct(rows, order.product);
      const result = await onDetails(order.id, normalized, syncQuantity);
      if (result !== null) {
        setDirty(false);
        setConfirmSync(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = async () => {
    if (!validateNames()) return;
    if (rows.length > order.quantity) {
      setConfirmSync(true);
      return;
    }
    await persist(false);
  };

  const handleSyncQuantity = async (nextQty: number) => {
    if (nextQty <= 0) return;
    if (!validateNames()) return;
    setConfirmSync(true);
  };

  return (
    <section className="card detail-card order-details-card">
      <div className="card-heading detail-card-heading">
        <div>
          <h2>{cfg.sectionTitle}</h2>
          <p>{cfg.sectionSubtitle}</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {dirty && (
            <button
              type="button"
              className="primary-btn"
              onClick={() => void handleSaveClick()}
              disabled={saving}
            >
              <Icon name="check" />
              {saving
                ? "Menyimpan..."
                : rows.length > order.quantity
                  ? `Simpan & Ubah Jumlah (${rows.length} pcs)`
                  : "Simpan Rincian"}
            </button>
          )}
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              window.print();
              notify("Rincian siap dicetak atau disimpan sebagai PDF");
            }}
          >
            <Icon name="external" />
            Unduh/Cetak Rincian
          </button>
        </div>
      </div>
      <DetailsEditor
        rows={rows}
        onChange={(nextRows) => {
          setRows(nextRows);
          setDirty(true);
        }}
        total={order.quantity}
        product={order.product}
        showCompletion
        onAiPaste={() => setPasteNames(true)}
        onSyncQuantity={(nextQty) => void handleSyncQuantity(nextQty)}
        syncQuantityLabel={`Simpan & samakan jumlah (${rows.length} pcs)`}
      />
      {pasteNames && (
        <PasteNamesModal
          product={order.product}
          onClose={() => setPasteNames(false)}
          onApply={(newRows) => {
            const normalizedNew = normalizeRowsForProduct(newRows, order.product);
            setRows((current) => [...current, ...normalizedNew]);
            setDirty(true);
            setPasteNames(false);
            notify("Daftar nama ditambahkan. Klik Simpan Rincian untuk menyimpan ke database.");
          }}
        />
      )}
      {confirmSync && (
        <div className="modal-backdrop" onMouseDown={() => !saving && setConfirmSync(false)}>
          <div
            className="modal confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="confirm-icon info">
              <Icon name="check" />
            </span>
            <h2>Samakan jumlah pesanan?</h2>
            <p>
              Jumlah pesanan <b>{order.id}</b> saat ini <b>{order.quantity} pcs</b>, sedangkan
              rincian yang akan disimpan berjumlah <b>{rows.length} item</b>.
              <br />
              Jumlah pesanan, sisa produksi, dan skor risiko akan diperbarui mengikuti{" "}
              <b>{rows.length} pcs</b>.
            </p>
            <div>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setConfirmSync(false)}
                disabled={saving}
              >
                Batal
              </button>
              <button
                type="button"
                className="primary-btn"
                onClick={() => void persist(true)}
                disabled={saving}
              >
                {saving ? "Menyimpan..." : `Ya, Samakan (${rows.length} pcs)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
