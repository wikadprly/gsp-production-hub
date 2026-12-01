import { useState } from "react";
import { isoFromNow } from "@/lib/format";
import type { DetailRow } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { OrderForm } from "@/components/forms/order-form";

export function AiPasteForm({
  onSave,
  onCancel,
  notify,
  initialText = "",
  standalone = false,
  onManual,
}: {
  onSave: (d: OrderFormValues, details: DetailRow[]) => void;
  onCancel: () => void;
  notify: (m: string, t?: "success" | "error") => void;
  initialText?: string;
  standalone?: boolean;
  onManual?: () => void;
}) {
  const [text, setText] = useState(initialText);
  const [state, setState] = useState<"idle" | "loading" | "result" | "error">("idle");
  const steps = (
    <div className="ai-steps">
      {["Tempel", "Proses", "Tinjau", "Simpan"].map((label, index) => {
        const current = state === "idle" || state === "error" ? 0 : state === "loading" ? 1 : 2;
        return (
          <div key={label} className={index <= current ? "active" : ""}>
            <span>{index + 1}</span>
            <b>{label}</b>
          </div>
        );
      })}
    </div>
  );
  const process = () => {
    if (text.trim().length < 12) {
      notify("Teks tidak dikenali, coba lagi atau isi manual.", "error");
      setState("error");
      return;
    }
    setState("loading");
    setTimeout(() => setState("result"), 1300);
  };
  if (state === "loading")
    return (
      <>
        {standalone && steps}
        <div className="ai-loading">
          <span className="spinner" />
          <h3>AI sedang merapikan pesanan...</h3>
          <p>Membaca nama pemesan, produk, jumlah, tenggat, dan rincian anggota.</p>
        </div>
      </>
    );
  if (state === "error")
    return (
      <>
        {standalone && steps}
        <div className="ai-error-state">
          <span>!</span>
          <h3>Teks tidak dikenali</h3>
          <p>Coba lagi atau isi pesanan secara manual.</p>
          <div>
            <button className="secondary-btn" onClick={() => setState("idle")}>
              Coba Lagi
            </button>
            <button className="primary-btn" onClick={onManual}>
              Isi Manual
            </button>
          </div>
        </div>
      </>
    );
  if (state === "result")
    return (
      <div>
        {standalone && steps}
        <div className="review-warning">
          <Icon name="bell" />
          <div>
            <b>Hasil AI belum disimpan. Periksa dan koreksi sebelum menyimpan.</b>
            <p>
              AI dapat membuat kesalahan. Periksa kembali semua data, terutama kolom bertanda “Perlu
              dicek”.
            </p>
          </div>
        </div>
        <div className="ai-result-head">
          <span>
            <Icon name="spark" />
            Hasil rapikan AI
          </span>
          <span className="uncertain-tag">Perlu dicek</span>
        </div>
        <div className="ai-section-title">
          <span>1</span>
          <div>
            <b>Data Pesanan</b>
            <small>Periksa pemesan, produk, tenggat, dan tautan desain.</small>
          </div>
        </div>
        <OrderForm
          initial={{
            customer: "HMJ Manajemen",
            product: "Kemeja PDH",
            quantity: "3",
            received: isoFromNow(0),
            deadline: isoFromNow(10),
            notes: "Bordir logo organisasi. Warna belum disebutkan.",
          }}
          initialDetails={[
            {
              id: "ai-order-1",
              name: "Lia Prameswari",
              size: "M",
              sleeve: "Pendek",
              nameTag: "LIA",
              logo: "Dada kiri",
              extra: "",
              notes: "",
            },
            {
              id: "ai-order-2",
              name: "Ira Anindita",
              size: "XL",
              sleeve: "Panjang",
              nameTag: "",
              logo: "Dada kiri",
              extra: "Pin",
              notes: "",
              uncertain: true,
            },
            {
              id: "ai-order-3",
              name: "Dimas Pratama",
              size: "L",
              sleeve: "Pendek",
              nameTag: "DIMAS",
              logo: "Lengan",
              extra: "",
              notes: "",
            },
          ]}
          autoQuantity
          requireReview={standalone}
          onSave={onSave}
          onCancel={onCancel}
        />
      </div>
    );
  return (
    <div className="paste-area">
      {standalone && steps}
      <div className="ai-info">
        <span>
          <Icon name="spark" />
        </span>
        <div>
          <b>Ubah pesan menjadi data pesanan</b>
          <p>
            Tempel pesan dari WhatsApp atau baris Excel. AI akan merapikannya ke dalam formulir.
          </p>
        </div>
      </div>
      {standalone && (
        <button
          className="example-link"
          onClick={() =>
            setText(
              "Pesan PDH HMJ Manajemen untuk Lia M pendek, Ira XL panjang, dan Dimas L pendek dengan name tag. Deadline 28 Nov 2026.",
            )
          }
        >
          Gunakan contoh
        </button>
      )}
      <Field label="Teks pesanan">
        <textarea
          className="big-textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            "Contoh:\nPesan PDH HMJ Manajemen 40 pcs, deadline 20 Des. Bordir logo di dada kiri, desain menyusul via Drive."
          }
        />
      </Field>
      <label className="file-upload-btn">
        <Icon name="external" />
        Unggah file Excel/CSV
        <input
          type="file"
          accept=".csv,.xls,.xlsx"
          onChange={(event) => {
            if (event.target.files?.[0]) {
              setText(
                "Data pesanan dari file: 3 anggota, produk Kemeja PDH, deadline 28 Nov 2026.",
              );
              notify("File berhasil dibaca (simulasi data dummy)");
            }
          }}
        />
      </label>
      <div className="form-actions">
        <button className="secondary-btn" onClick={onCancel}>
          Batal
        </button>
        <button className="primary-btn" onClick={process} disabled={!text.trim()}>
          <Icon name="spark" />
          Rapikan dengan AI
        </button>
      </div>
    </div>
  );
}
