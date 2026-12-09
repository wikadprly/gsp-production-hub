import { useState } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import type { AiParseResponse, DetailRow, ProductItem } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { OrderForm } from "@/components/forms/order-form";

const EXAMPLE_MESSAGES = [
  {
    label: "Contoh Pesanan (WA)",
    text: "Selamat sore, Kak. Saya mau pesan Kemeja PDH Organisasi sebanyak 3 pcs atas nama HMJ Manajemen untuk Lia M pendek, Ira XL panjang, dan Dimas L pendek dengan name tag. Target selesai 28 Desember 2026. Bordir logo dada kiri.",
  },
  {
    label: "Contoh Tanya Produk",
    text: "Halo Kak, mau tanya harga bikin jaket angkatan bahan taslan minimal order berapa pcs ya? Estimasi pengerjaan berapa hari?",
  },
  {
    label: "Contoh Keluhan",
    text: "Permisi Kak, pesanan kaos kami kemarin ada 3 pcs yang bordir logonya kurang rapi. Mohon dibantu revisi ya Kak.",
  },
];

export function AiPasteForm({
  onSave,
  onCancel,
  notify,
  products,
  initialText = "",
  initialChannel = "WHATSAPP",
  initialParsed = null,
  standalone = false,
  onManual,
  onParsed,
  onUpdateLogStatus,
}: {
  onSave: (d: OrderFormValues, details: DetailRow[]) => Promise<unknown> | void;
  onCancel: () => void;
  notify: (m: string, t?: "success" | "error" | "info") => void;
  products?: ProductItem[];
  initialText?: string;
  initialChannel?: "WHATSAPP" | "INSTAGRAM" | "OFFLINE" | "EXCEL";
  initialParsed?: AiParseResponse | null;
  standalone?: boolean;
  onManual?: () => void;
  onParsed?: () => void;
  onUpdateLogStatus?: (id: string, status: "REVIEWED" | "REJECTED") => Promise<boolean>;
}) {
  const [text, setText] = useState(initialText);
  const [channel, setChannel] = useState<"WHATSAPP" | "INSTAGRAM" | "OFFLINE" | "EXCEL">(
    initialChannel,
  );
  const [state, setState] = useState<"idle" | "loading" | "result" | "error">(
    initialParsed ? "result" : "idle",
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [parsed, setParsed] = useState<AiParseResponse | null>(initialParsed);
  const [forceOrderForm, setForceOrderForm] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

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

  const process = async () => {
    if (text.trim().length < 5) {
      const msg = "Teks terlalu pendek untuk diproses AI (minimal 5 karakter).";
      setErrorMsg(msg);
      notify(msg, "error");
      setState("error");
      return;
    }

    setState("loading");
    setErrorMsg("");
    setForceOrderForm(false);

    try {
      const data = await aiApi.parse(text.trim(), channel);
      setParsed(data);
      setState("result");
      notify(`Pesan berhasil dianalisis sebagai ${data.intent}.`);
      onParsed?.();
    } catch (err) {
      const msg = extractApiError(
        err,
        "Gagal memproses pesan secara otomatis. Coba lagi atau gunakan input manual.",
      );
      setErrorMsg(msg);
      notify(msg, "error");
      setState("error");
      onParsed?.();
    }
  };

  if (state === "loading") {
    return (
      <>
        {standalone && steps}
        <div className="ai-loading">
          <span className="spinner" />
          <h3>Sedang memproses pesan...</h3>
          <p>
            Mengenali jenis pesan serta mengambil data pemesan, produk, jumlah, tenggat, dan rincian
            secara otomatis.
          </p>
        </div>
      </>
    );
  }

  if (state === "error") {
    return (
      <>
        {standalone && steps}
        <div className="ai-error-state">
          <span>!</span>
          <h3>Gagal memproses pesan</h3>
          <p>{errorMsg || "Coba lagi atau isi pesanan secara manual."}</p>
          <div>
            <button className="secondary-btn" onClick={() => setState("idle")}>
              Kembali &amp; Coba Lagi
            </button>
            {onManual && (
              <button className="primary-btn" onClick={onManual}>
                Isi Manual
              </button>
            )}
          </div>
        </div>
      </>
    );
  }

  if (state === "result" && parsed) {
    const showOrderForm = parsed.intentCode === "PEMESANAN" || forceOrderForm;

    return (
      <div>
        {standalone && steps}

        {parsed.serviceNotice && (
          <div className="service-notice-banner" role="status">
            <b>Catatan peninjauan</b>
            <span>{parsed.serviceNotice}</span>
          </div>
        )}

        <div className={`intent-banner intent-${parsed.intentCode.toLowerCase()}`}>
          <div>
            <span className="intent-pill">
              Kategori pesan: <b>{parsed.intent}</b>
              {typeof parsed.intentConfidence === "number"
                ? ` (${Math.round(parsed.intentConfidence * 100)}%)`
                : ""}
            </span>
            <p>{parsed.summary}</p>
          </div>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setState("idle");
              setParsed(null);
            }}
          >
            Proses Teks Lain
          </button>
        </div>

        {!showOrderForm ? (
          <div className="non-order-card">
            <h3>Pesan bukan pemesanan baru</h3>
            <p>
              Sistem mengenali pesan ini sebagai <b>{parsed.intent}</b> dan mencatatnya ke daftar
              tindak lanjut agar tidak terlewat.
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="secondary-btn"
                disabled={updatingStatus}
                onClick={() => setForceOrderForm(true)}
              >
                Tetap Buat sebagai Pesanan
              </button>
              <button
                type="button"
                className="secondary-btn"
                disabled={updatingStatus}
                onClick={() => {
                  setText("");
                  setParsed(null);
                  setState("idle");
                }}
              >
                Simpan untuk Nanti
              </button>
              <button
                type="button"
                className="primary-btn"
                disabled={updatingStatus}
                onClick={async () => {
                  if (onUpdateLogStatus) {
                    setUpdatingStatus(true);
                    const ok = await onUpdateLogStatus(parsed.aiParseLogId, "REVIEWED");
                    setUpdatingStatus(false);
                    if (!ok) return;
                  }
                  setText("");
                  setParsed(null);
                  setState("idle");
                }}
              >
                {updatingStatus ? "Menyimpan..." : "Tandai Sudah Ditangani"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="review-warning">
              <Icon name="bell" />
              <div>
                <b>Hasil AI belum disimpan sebagai pesanan. Periksa dan koreksi sebelum menyimpan.</b>
                <p>
                  AI dapat membuat kesalahan.
                  {parsed.uncertainFields.length > 0
                    ? ` Kolom yang perlu dilengkapi: ${parsed.uncertainFields.join(", ")}.`
                    : " Pastikan seluruh data sudah sesuai sebelum klik Simpan Pesanan."}
                </p>
              </div>
            </div>
            <div className="ai-result-head">
              <span>
                <Icon name="spark" />
                Hasil rapikan AI
              </span>
              {parsed.uncertainFields.length > 0 && (
                <span className="uncertain-tag">Perlu dicek</span>
              )}
            </div>
            <div className="ai-section-title">
              <span>1</span>
              <div>
                <b>Data Pesanan</b>
                <small>Periksa pemesan, produk, jumlah, tenggat, dan tautan desain.</small>
              </div>
            </div>
            <OrderForm
              key={parsed.aiParseLogId}
              products={products}
              initial={{
                customer: parsed.extracted.customer,
                product: parsed.extracted.product,
                quantity: parsed.extracted.quantity,
                received: parsed.extracted.received,
                deadline: parsed.extracted.deadline,
                unitPrice: parsed.extracted.unitPrice || "",
                paymentStatus: parsed.extracted.paymentStatus || "Belum Bayar",
                notes: parsed.extracted.notes,
                aiParseLogId: parsed.aiParseLogId,
              }}
              initialDetails={parsed.details}
              autoQuantity={!parsed.extracted.quantity && parsed.details.length > 0}
              requireReview={standalone}
              onSave={onSave}
              onCancel={onCancel}
            />
          </>
        )}
      </div>
    );
  }

  return (
    <div className="paste-area">
      {standalone && steps}
      <div className="ai-info">
        <span>
          <Icon name="spark" />
        </span>
        <div>
          <b>Ubah pesan menjadi data pesanan secara otomatis</b>
          <p>
            Tempel pesan dari WhatsApp, Instagram, atau baris Excel/CSV. Data akan diambil otomatis
            agar dapat Anda tinjau sebelum disimpan.
          </p>
        </div>
      </div>
      {standalone && (
        <div className="example-links-row">
          {EXAMPLE_MESSAGES.map((example) => (
            <button
              key={example.label}
              type="button"
              className="example-link"
              onClick={() => setText(example.text)}
            >
              {example.label}
            </button>
          ))}
        </div>
      )}
      <div className="ai-channel-row">
        <Field label="Kanal sumber pesan">
          <select
            value={channel}
            onChange={(e) =>
              setChannel(e.target.value as "WHATSAPP" | "INSTAGRAM" | "OFFLINE" | "EXCEL")
            }
          >
            <option value="WHATSAPP">WhatsApp Business</option>
            <option value="INSTAGRAM">Instagram DM</option>
            <option value="EXCEL">Baris Excel / CSV</option>
            <option value="OFFLINE">Catatan Toko Offline</option>
          </select>
        </Field>
      </div>
      <Field label="Teks pesanan / pesan pelanggan">
        <textarea
          className="big-textarea"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            "Contoh:\nSelamat sore Kak, mau pesan Kemeja PDH 40 pcs atas nama HMJ Manajemen, deadline 20 Desember 2026. Bordir logo di dada kiri."
          }
        />
      </Field>
      <label className="file-upload-btn">
        <Icon name="external" />
        Unggah file CSV / TXT
        <input
          type="file"
          accept=".csv,.txt,.tsv"
          onChange={async (event) => {
            const file = event.target.files?.[0];
            if (!file) return;
            try {
              const content = await file.text();
              setText(content.slice(0, 4000));
              setChannel("EXCEL");
              notify(`File "${file.name}" berhasil dibaca`);
            } catch {
              notify("Gagal membaca file yang diunggah.", "error");
            }
          }}
        />
      </label>
      <div className="form-actions">
        <button type="button" className="secondary-btn" onClick={onCancel}>
          Batal
        </button>
        <button type="button" className="primary-btn" onClick={process} disabled={!text.trim()}>
          <Icon name="spark" />
          Rapikan dengan AI
        </button>
      </div>
    </div>
  );
}
