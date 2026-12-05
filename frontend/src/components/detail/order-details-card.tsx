import { useEffect, useState } from "react";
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
  onDetails: (id: string, details: DetailRow[]) => Promise<unknown>;
  notify: (message: string, type?: "success" | "error") => void;
}) {
  const [pasteNames, setPasteNames] = useState(false);
  const [rows, setRows] = useState<DetailRow[]>(order.details);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setRows(order.details);
    setDirty(false);
  }, [order.id, order.details]);

  const handleSave = async () => {
    const emptyNameIndex = rows.findIndex((r) => !r.name.trim());
    if (emptyNameIndex !== -1) {
      notify(`Nama penerima pada baris ${emptyNameIndex + 1} wajib diisi.`, "error");
      return;
    }
    setSaving(true);
    try {
      await onDetails(order.id, rows);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card detail-card order-details-card">
      <div className="card-heading detail-card-heading">
        <div>
          <h2>Rincian Pesanan</h2>
          <p>Daftar ukuran dan personalisasi untuk tim potong, jahit, dan bordir.</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {dirty && (
            <button
              type="button"
              className="primary-btn"
              onClick={handleSave}
              disabled={saving}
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
        showCompletion
        onAiPaste={() => setPasteNames(true)}
      />
      {pasteNames && (
        <PasteNamesModal
          onClose={() => setPasteNames(false)}
          onApply={(newRows) => {
            setRows((current) => [...current, ...newRows]);
            setDirty(true);
            setPasteNames(false);
            notify("Daftar nama ditambahkan. Klik Simpan Rincian untuk menyimpan ke database.");
          }}
        />
      )}
    </section>
  );
}
