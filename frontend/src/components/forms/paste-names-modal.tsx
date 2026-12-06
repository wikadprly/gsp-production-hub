import { useState } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { getProductDetailConfig } from "@/lib/product-config";
import type { DetailRow } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";

export function PasteNamesModal({
  product,
  onClose,
  onApply,
}: {
  product?: string;
  onClose: () => void;
  onApply: (rows: DetailRow[]) => void;
}) {
  const cfg = getProductDetailConfig(product);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const process = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setError("");
    try {
      const rows = await aiApi.parseNames(text, product);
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
            <p>{cfg.pasteHint}</p>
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
            placeholder={cfg.pasteExample}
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
