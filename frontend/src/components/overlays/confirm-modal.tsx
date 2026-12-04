import type { Order } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function ConfirmModal({
  order,
  loading = false,
  onClose,
  onConfirm,
}: {
  order: Order;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <div className="modal confirm-modal" role="alertdialog" aria-modal="true">
        <span className="confirm-icon">
          <Icon name="trash" />
        </span>
        <h2>Hapus pesanan?</h2>
        <p>
          Pesanan <b>{order.id}</b> dari {order.customer} akan dihapus secara permanen dari
          database. Tindakan ini tidak dapat dibatalkan.
        </p>
        <div>
          <button className="secondary-btn" onClick={onClose} disabled={loading}>
            Batal
          </button>
          <button className="danger-btn" onClick={onConfirm} disabled={loading}>
            {loading ? "Menghapus..." : "Ya, Hapus"}
          </button>
        </div>
      </div>
    </div>
  );
}
