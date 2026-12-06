import { useState } from "react";
import { STATUSES } from "@/lib/constants";
import type { Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { StatusBadge } from "@/components/ui/badges";

export type PendingStatusChange = {
  id: string;
  customer?: string;
  from: Status;
  to: Status;
};

export function StatusConfirmModal({
  pending,
  loading = false,
  onCancel,
  onConfirm,
}: {
  pending: PendingStatusChange;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (note?: string) => void;
}) {
  const [note, setNote] = useState("");
  const fromIdx = STATUSES.indexOf(pending.from);
  const toIdx = STATUSES.indexOf(pending.to);
  const skippedStages =
    toIdx - fromIdx > 1 ? STATUSES.slice(fromIdx + 1, toIdx) : [];
  const isFinishing = pending.to === "Selesai" || pending.to === "Dikirim";

  return (
    <div className="modal-backdrop" onMouseDown={() => !loading && onCancel()}>
      <div
        className="modal confirm-modal status-confirm-modal"
        role="alertdialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span className="confirm-icon info">
          <Icon name="check" />
        </span>
        <h2>Konfirmasi Ubah Status</h2>
        <p className="status-confirm-target">
          Pesanan <b>{pending.id}</b>
          {pending.customer ? ` · ${pending.customer}` : ""}
        </p>

        <div className="status-transition-preview">
          <StatusBadge status={pending.from} />
          <Icon name="arrow" size={16} />
          <StatusBadge status={pending.to} />
        </div>

        <div className="status-confirm-notes">
          {skippedStages.length > 0 && (
            <div className="status-confirm-alert warn">
              <Icon name="bell" size={15} />
              <span>
                Anda melompati tahap: <b>{skippedStages.join(", ")}</b>. Pastikan tahapan
                sebelumnya memang sudah tuntas.
              </span>
            </div>
          )}
          {isFinishing && (
            <div className="status-confirm-alert info">
              <Icon name="check" size={15} />
              <span>
                Sisa produksi otomatis menjadi <b>0 pcs</b> dan seluruh rincian item akan ditandai
                selesai.
              </span>
            </div>
          )}
          <div className="status-confirm-alert lock">
            <Icon name="clock" size={15} />
            <span>
              Status yang sudah maju <b>tidak dapat dikembalikan</b> ke tahap sebelumnya.
            </span>
          </div>
        </div>

        <label className="status-note-field">
          <span>Catatan perubahan (opsional)</span>
          <input
            type="text"
            maxLength={250}
            value={note}
            disabled={loading}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              pending.to === "Dikirim"
                ? "Contoh: Dikirim via JNE / diambil langsung oleh pemesan"
                : "Contoh: Desain final disetujui, masuk antrean jahit"
            }
          />
        </label>

        <div className="status-confirm-actions">
          <button type="button" className="secondary-btn" onClick={onCancel} disabled={loading}>
            Batal
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={() => onConfirm(note.trim() || undefined)}
            disabled={loading}
          >
            {loading ? "Memperbarui..." : `Ya, Ubah ke ${pending.to}`}
          </button>
        </div>
      </div>
    </div>
  );
}
