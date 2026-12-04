import { useState } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import type { DetailRow } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";

export function PasteNamesModal({
  onClose,
  onApply,
}: {
  onClose: () => void;
  onApply: (rows: DetailRow[]) => void;
}) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const process = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setError("");
    try {
      const rows = await aiApi.parseNames(text);
      if (!rows.length) {
        setError("Belum ada baris nama yang dikenali.");
        return;
      }
      onApply(rows);
    } catch (err) {
      setError(extractApiError(err, "Gagal menghubungi server untuk memproses daftar nama."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div
        className="modal paste-names-modal"
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="modal-head">
          <div>
            <h2>Tempel Daftar Nama</h2>
            <p>Salin daftar mentah dari WhatsApp atau Excel.</p>
          </div>
          <button onClick={onClose} aria-label="Tutup">
            ×
          </button>
        </div>
        <div className="review-warning compact-warning">
          <Icon name="bell" />
          <div>
            <b>Wajib tinjau hasil AI</b>
            <p>Kolom yang kurang yakin akan diberi tanda kuning.</p>
          </div>
        </div>
        {error && (
          <div className="login-error" style={{ marginBottom: "12px" }}>
            <span>!</span>
            {error}
          </div>
        )}
        <Field label="Daftar nama">
          <textarea
            rows={8}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
            placeholder={
              "Contoh:\n1. Lia Prameswari M pendek\n2. Ira Anindita XL panjang\n3. Dimas Pratama L pendek, name tag DIMAS"
            }
          />
        </Field>
        <div className="form-actions">
          <button type="button" className="secondary-btn" onClick={onClose} disabled={loading}>
            Batal
          </button>
          <button
            type="button"
            className="primary-btn"
            onClick={process}
            disabled={!text.trim() || loading}
          >
            {loading ? <span className="mini-spinner" /> : <Icon name="spark" />}
            {loading ? "AI sedang membaca..." : "Ubah Menjadi Baris"}
          </button>
        </div>
      </div>
    </div>
  );
}
