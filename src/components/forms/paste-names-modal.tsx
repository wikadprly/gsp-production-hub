import { useState } from "react";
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
  const process = () => {
    if (!text.trim()) return;
    setLoading(true);
    setTimeout(() => {
      onApply([
        {
          id: `ai-${Date.now()}-1`,
          name: "Lia",
          size: "M",
          sleeve: "Pendek",
          nameTag: "",
          logo: "Dada kiri",
          extra: "",
          notes: "",
          uncertain: false,
        },
        {
          id: `ai-${Date.now()}-2`,
          name: "Ira",
          size: "XL",
          sleeve: "Panjang",
          nameTag: "",
          logo: "Tanpa logo",
          extra: "",
          notes: "Lokasi logo belum disebutkan",
          uncertain: true,
        },
        {
          id: `ai-${Date.now()}-3`,
          name: "Dimas",
          size: "L",
          sleeve: "Pendek",
          nameTag: "DIMAS",
          logo: "Dada kiri",
          extra: "Pin",
          notes: "",
          uncertain: false,
        },
      ]);
    }, 900);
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
        <Field label="Daftar nama">
          <textarea
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              "Contoh:\n1. Lia M pendek\n2. Ira XL panjang\n3. Dimas L pendek, name tag DIMAS"
            }
          />
        </Field>
        <div className="form-actions">
          <button className="secondary-btn" onClick={onClose}>
            Batal
          </button>
          <button className="primary-btn" onClick={process} disabled={!text.trim() || loading}>
            {loading ? <span className="mini-spinner" /> : <Icon name="spark" />}
            {loading ? "AI sedang membaca..." : "Ubah Menjadi Baris"}
          </button>
        </div>
      </div>
    </div>
  );
}
