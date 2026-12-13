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

  const validateRows = () => {
    const emptyNameIndex = rows.findIndex((r) => !r.name.trim());
    if (emptyNameIndex !== -1) {
      notify(`${cfg.nameLabel} pada baris ${emptyNameIndex + 1} wajib diisi.`, "error");
      return false;
    }
    const emptySizeIndex = rows.findIndex((r) => !r.size.trim());
    if (emptySizeIndex !== -1) {
      notify(`${cfg.sizeLabel} pada baris ${emptySizeIndex + 1} wajib diisi.`, "error");
      return false;
    }
    return true;
  };

  const completedCount = rows.filter((r) => r.completed).length;
  const qtyMismatch = rows.length > 0 && rows.length !== order.quantity;
  const lockedByShipped = order.shippedQty > 0 && completedCount < order.shippedQty;
  const willDowngradeToProduksi =
    order.status === "Selesai" && order.shippedQty === 0 && rows.length > 0 && completedCount < rows.length;
  const emptyBlocked =
    rows.length === 0 &&
    ["Produksi", "Selesai", "Dikirim Sebagian", "Dikirim"].includes(order.status);

  const persist = async (syncQuantity: boolean) => {
    if (!validateRows()) return;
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
    if (!validateRows()) return;
    if (lockedByShipped) {
      notify(`Minimal ${order.shippedQty} item harus tetap selesai (sudah dikirim).`, "error");
      return;
    }
    if (emptyBlocked) {
      notify("Rincian tidak boleh kosong saat pesanan sudah masuk Produksi.", "error");
      return;
    }
    if (qtyMismatch) {
      notify(
        `Jumlah rincian (${rows.length} item) belum sesuai dengan total pesanan (${order.quantity} pcs).`,
        "error",
      );
      return;
    }
    await persist(false);
  };

  const handleSyncQuantity = async (nextQty: number) => {
    if (nextQty <= 0) return;
    if (nextQty < order.shippedQty) {
      notify(`Jumlah minimal ${order.shippedQty} pcs (sudah dikirim).`, "error");
      return;
    }
    if (!validateRows()) return;
    setConfirmSync(true);
  };

  return (
    <section className="card detail-card order-details-card">
      <div className="card-heading detail-card-heading">
        <div>
          <h2>{cfg.sectionTitle}</h2>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          {dirty && willDowngradeToProduksi && (
            <span className="partial-ship-pill" style={{ marginTop: 0 }}>
              Status → Produksi
            </span>
          )}
          {dirty && (
            <button
              type="button"
              className="primary-btn"
              onClick={() => void handleSaveClick()}
              disabled={saving || qtyMismatch || lockedByShipped || emptyBlocked}
              title={
                qtyMismatch
                  ? `Jumlah rincian (${rows.length} item) belum sesuai total pesanan (${order.quantity} pcs).`
                  : lockedByShipped
                    ? `Minimal ${order.shippedQty} item sudah dikirim.`
                    : undefined
              }
            >
              <Icon name="check" />
              {saving ? "Menyimpan..." : "Simpan Rincian"}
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
            Cetak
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
        minCompletedLocked={order.shippedQty}
        onAiPaste={() => setPasteNames(true)}
        onSyncQuantity={(nextQty) => void handleSyncQuantity(nextQty)}
        syncQuantityLabel={`Samakan (${rows.length} pcs)`}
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
            notify("Daftar nama ditambahkan. Klik Simpan Rincian untuk menyimpan perubahan.");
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
