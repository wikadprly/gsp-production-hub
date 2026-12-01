import { useState } from "react";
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
  onDetails: (id: string, details: DetailRow[]) => void;
  notify: (message: string) => void;
}) {
  const [pasteNames, setPasteNames] = useState(false);
  return (
    <section className="card detail-card order-details-card">
      <div className="card-heading detail-card-heading">
        <div>
          <h2>Rincian Pesanan</h2>
          <p>Daftar ukuran dan personalisasi untuk tim potong, jahit, dan bordir.</p>
        </div>
        <button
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
      <DetailsEditor
        rows={order.details}
        onChange={(details) => onDetails(order.id, details)}
        total={order.quantity}
        onAiPaste={() => setPasteNames(true)}
      />
      {pasteNames && (
        <PasteNamesModal
          onClose={() => setPasteNames(false)}
          onApply={(newRows) => {
            onDetails(order.id, [...order.details, ...newRows]);
            setPasteNames(false);
            notify("Daftar nama berhasil diubah menjadi baris");
          }}
        />
      )}
    </section>
  );
}
