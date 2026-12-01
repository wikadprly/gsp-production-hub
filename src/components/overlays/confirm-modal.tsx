import type { Order } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function ConfirmModal({
  order,
  onClose,
  onConfirm,
}: {
  order: Order;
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
          Pesanan <b>{order.id}</b> dari {order.customer} akan dihapus. Tindakan ini tidak dapat
          dibatalkan.
        </p>
        <div>
          <button className="secondary-btn" onClick={onClose}>
            Batal
          </button>
          <button className="danger-btn" onClick={onConfirm}>
            Ya, Hapus
          </button>
        </div>
      </div>
    </div>
  );
}
