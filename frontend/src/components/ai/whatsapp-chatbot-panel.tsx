import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiClient, extractApiError } from "@/lib/api-client";
import { whatsappApi } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Page, WhatsappMessageItem, WhatsappStatusResponse } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { ErrorBanner } from "@/components/ui/error-banner";

function resolveWebhookUrl(path: string): string {
  const base = String(apiClient.defaults.baseURL || "/api/v1").replace(/\/api\/v1\/?$/, "");
  if (/^https?:\/\//i.test(base)) {
    return `${base}${path}`;
  }
  return `${window.location.origin}${path}`;
}

export function WhatsappChatbotPanel({
  onOpenAiLog,
  navigate,
  notify,
}: {
  onOpenAiLog: (aiParseLogId: string) => void;
  navigate: (p: Page, id?: string) => void;
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [status, setStatus] = useState<WhatsappStatusResponse | null>(null);
  const [messages, setMessages] = useState<WhatsappMessageItem[]>([]);
  const [filter, setFilter] = useState<"all" | "handoff" | "order" | "complaint">("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [configOpen, setConfigOpen] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [togglingAuto, setTogglingAuto] = useState(false);

  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [businessAccountId, setBusinessAccountId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("gsp-apparel-wa-verify");
  const [appSecret, setAppSecret] = useState("");

  const [testPhone, setTestPhone] = useState("");
  const [sendingTest, setSendingTest] = useState(false);

  const [replyPhone, setReplyPhone] = useState("");
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [st, msgRes] = await Promise.all([
        whatsappApi.status(),
        whatsappApi.listMessages({ filter, limit: 50 }),
      ]);
      setStatus(st);
      setMessages(msgRes.items);
      setPhoneNumberId(st.config.phoneNumberId || "");
      setBusinessAccountId(st.config.businessAccountId || "");
      setVerifyToken(st.config.verifyToken || "gsp-apparel-wa-verify");
      if (!st.cloudApiConfigured) {
        setConfigOpen(true);
      }
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat integrasi WhatsApp Business."));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const webhookUrl = status ? resolveWebhookUrl(status.webhookPath) : "";

  const handleCopy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      notify(`${label} disalin.`);
    } catch {
      notify(`Gagal menyalin ${label}.`, "error");
    }
  };

  const handleToggleAutoReply = async (nextValue: boolean) => {
    setTogglingAuto(true);
    try {
      await whatsappApi.saveConfig({ autoReplyEnabled: nextValue });
      setStatus((prev) => (prev ? { ...prev, autoReplyEnabled: nextValue } : prev));
      notify(nextValue ? "Balas otomatis AI diaktifkan." : "Balas otomatis AI dijeda.");
    } catch (err) {
      notify(extractApiError(err, "Gagal mengubah status balas otomatis."), "error");
    } finally {
      setTogglingAuto(false);
    }
  };

  const handleSaveConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    try {
      await whatsappApi.saveConfig({
        phoneNumberId: phoneNumberId.trim(),
        businessAccountId: businessAccountId.trim(),
        ...(accessToken.trim() ? { accessToken: accessToken.trim() } : {}),
        verifyToken: verifyToken.trim() || "gsp-apparel-wa-verify",
        ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}),
      });
      setAccessToken("");
      setAppSecret("");
      notify("Konfigurasi WhatsApp Business tersimpan.");
      await loadData();
    } catch (err) {
      notify(extractApiError(err, "Gagal menyimpan konfigurasi."), "error");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const res = await whatsappApi.testConnection();
      notify(`Terhubung ke ${res.verifiedName || "WhatsApp Business"} (${res.displayPhoneNumber || "-"}).`);
      setConfigOpen(false);
      await loadData();
    } catch (err) {
      notify(extractApiError(err, "Verifikasi koneksi Meta gagal."), "error");
    } finally {
      setTestingConn(false);
    }
  };

  const handleTestSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!testPhone.trim()) return;
    setSendingTest(true);
    try {
      await whatsappApi.testSend({ phoneNumber: testPhone.trim() });
      setTestPhone("");
      notify("Pesan uji terkirim ke WhatsApp tujuan.");
      await loadData();
    } catch (err) {
      notify(extractApiError(err, "Gagal mengirim pesan uji."), "error");
    } finally {
      setSendingTest(false);
    }
  };

  const handleReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyPhone.trim() || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await whatsappApi.reply({ phoneNumber: replyPhone.trim(), text: replyText.trim() });
      setReplyText("");
      notify("Balasan terkirim ke WhatsApp customer.");
      await loadData();
    } catch (err) {
      notify(extractApiError(err, "Gagal mengirim balasan WhatsApp."), "error");
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="ai-subpanel-stack">
      {/* Koneksi Meta WhatsApp Business Cloud API */}
      <section className="card detail-card">
        <div className="card-heading">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2>WhatsApp Business Cloud API</h2>
            {status && (
              <span
                className={`ai-status-pill ${
                  status.connected
                    ? "status-saved"
                    : status.cloudApiConfigured
                      ? "status-reviewed"
                      : "status-draft"
                }`}
              >
                {status.connected
                  ? `Terhubung · ${status.config.displayPhoneNumber || status.config.verifiedName}`
                  : status.cloudApiConfigured
                    ? "Perlu Verifikasi"
                    : "Belum Terhubung"}
              </span>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {status && (
              <label className="wa-switch">
                <input
                  type="checkbox"
                  checked={status.autoReplyEnabled}
                  disabled={togglingAuto}
                  onChange={(e) => void handleToggleAutoReply(e.target.checked)}
                />
                <span>Balas Otomatis AI</span>
              </label>
            )}
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setConfigOpen((v) => !v)}
            >
              {configOpen ? "Tutup Pengaturan" : "Pengaturan API"}
            </button>
          </div>
        </div>

        {status && (
          <div className="wa-status-strip">
            <div>
              <span>Akun Bisnis</span>
              <b>{status.config.verifiedName || "-"}</b>
            </div>
            <div>
              <span>Nomor WA Business</span>
              <b>{status.config.displayPhoneNumber || "-"}</b>
            </div>
            <div>
              <span>Pesan Masuk/Keluar</span>
              <b>{status.stats.totalMessages.toLocaleString("id-ID")}</b>
            </div>
            <div>
              <span>Balasan Otomatis AI</span>
              <b>{status.stats.autoReplies.toLocaleString("id-ID")}</b>
            </div>
            <div>
              <span>Perlu Admin</span>
              <b>{status.stats.handoffCount.toLocaleString("id-ID")}</b>
            </div>
          </div>
        )}

        {status && (
          <div className="wa-webhook-copy-grid">
            <div className="wa-copy-box">
              <div>
                <span>Webhook Callback URL (Meta Developers)</span>
                <code>{webhookUrl}</code>
              </div>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void handleCopy(webhookUrl, "Webhook URL")}
              >
                Salin
              </button>
            </div>
            <div className="wa-copy-box">
              <div>
                <span>Verify Token</span>
                <code>{status.config.verifyToken}</code>
              </div>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void handleCopy(status.config.verifyToken, "Verify Token")}
              >
                Salin
              </button>
            </div>
          </div>
        )}

        {configOpen && (
          <form onSubmit={handleSaveConfig} className="wa-config-box">
            <div className="form-grid">
              <Field label="Phone Number ID (Meta) *">
                <input
                  placeholder="Contoh: 109876543210123"
                  value={phoneNumberId}
                  disabled={savingConfig}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                />
              </Field>
              <Field label="WhatsApp Business Account ID">
                <input
                  placeholder="Opsional"
                  value={businessAccountId}
                  disabled={savingConfig}
                  onChange={(e) => setBusinessAccountId(e.target.value)}
                />
              </Field>
              <Field
                label={
                  status?.config.hasAccessToken
                    ? `Permanent Access Token (${status.config.accessTokenMasked})`
                    : "Permanent Access Token (Meta) *"
                }
              >
                <input
                  type="password"
                  placeholder={
                    status?.config.hasAccessToken
                      ? "Kosongkan jika tidak diganti"
                      : "EAA..."
                  }
                  value={accessToken}
                  disabled={savingConfig}
                  onChange={(e) => setAccessToken(e.target.value)}
                />
              </Field>
              <Field label="Verify Token">
                <input
                  value={verifyToken}
                  disabled={savingConfig}
                  onChange={(e) => setVerifyToken(e.target.value)}
                />
              </Field>
              <Field
                label={
                  status?.config.hasAppSecret
                    ? "Meta App Secret (tersimpan)"
                    : "Meta App Secret (opsional)"
                }
              >
                <input
                  type="password"
                  placeholder="Untuk verifikasi X-Hub-Signature-256"
                  value={appSecret}
                  disabled={savingConfig}
                  onChange={(e) => setAppSecret(e.target.value)}
                />
              </Field>
            </div>
            <div className="form-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="secondary-btn"
                disabled={testingConn || savingConfig}
                onClick={() => void handleTestConnection()}
              >
                {testingConn ? "Memeriksa..." : "Cek Koneksi Meta"}
              </button>
              <button type="submit" className="primary-btn" disabled={savingConfig}>
                <Icon name="check" />
                {savingConfig ? "Menyimpan..." : "Simpan Kredensial"}
              </button>
            </div>
          </form>
        )}

        {status?.cloudApiConfigured && (
          <form onSubmit={handleTestSend} className="wa-manual-reply-bar" style={{ marginTop: 14, marginBottom: 0 }}>
            <input
              placeholder="Nomor WA uji (mis. 0812xxxxxxxx)"
              value={testPhone}
              disabled={sendingTest}
              onChange={(e) => setTestPhone(e.target.value)}
              style={{ maxWidth: 260 }}
            />
            <button
              type="submit"
              className="secondary-btn"
              disabled={sendingTest || !testPhone.trim()}
            >
              {sendingTest ? "Mengirim..." : "Kirim Pesan Uji ke WA"}
            </button>
          </form>
        )}
      </section>

      {/* Log Aktivitas Webhook & Antrean Tindak Lanjut WhatsApp Business */}
      <section className="card detail-card">
        <div className="card-heading">
          <div>
            <h2>Aktivitas WhatsApp Business ({messages.length})</h2>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            {(
              [
                ["all", "Semua"],
                ["handoff", "Perlu Admin"],
                ["order", "Pesanan"],
                ["complaint", "Keluhan"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={filter === key ? "primary-btn" : "secondary-btn"}
                style={{ minHeight: 34, padding: "0 12px", fontSize: 12 }}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div style={{ marginBottom: 14 }}>
            <ErrorBanner
              title="Gagal memuat log WhatsApp"
              message={error}
              onRetry={() => void loadData()}
            />
          </div>
        )}

        {status?.cloudApiConfigured && replyPhone && (
          <form className="wa-manual-reply-bar" onSubmit={handleReply}>
            <input
              value={replyPhone}
              onChange={(e) => setReplyPhone(e.target.value)}
              style={{ maxWidth: 190 }}
            />
            <input
              placeholder="Ketik balasan langsung ke WhatsApp customer..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
            />
            <button
              type="submit"
              className="primary-btn"
              disabled={sendingReply || !replyText.trim()}
            >
              {sendingReply ? "Mengirim..." : "Kirim ke WA"}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setReplyPhone("");
                setReplyText("");
              }}
            >
              Batal
            </button>
          </form>
        )}

        {loading && !messages.length ? (
          <p style={{ color: "#64748b", padding: "18px 0" }}>Memuat aktivitas WhatsApp...</p>
        ) : messages.length ? (
          <div className="wa-thread-list">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`wa-msg-item ${m.direction === "INBOUND" ? "is-inbound" : "is-outbound"}`}
              >
                <div className="wa-msg-meta">
                  <div>
                    <b>
                      {m.direction === "INBOUND"
                        ? m.customerName || m.senderName || m.phoneNumber
                        : m.isAutoReply
                          ? "AI Chatbot · Terkirim di WA"
                          : `Admin (${m.senderName || "GSP"})`}
                    </b>
                    <small> · {m.phoneNumber}</small>
                    {m.customerId && m.direction === "INBOUND" && (
                      <button
                        type="button"
                        className="ai-order-link"
                        style={{ marginLeft: 8 }}
                        onClick={() => navigate("customerDetail", m.customerId!)}
                      >
                        Profil Customer
                      </button>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    {m.intent && m.intentCode && (
                      <span className={`intent-chip intent-${m.intentCode.toLowerCase()}`}>
                        {m.intent}
                      </span>
                    )}
                    <small>{formatDateTime(m.createdAt)}</small>
                  </div>
                </div>
                <p>{m.body}</p>
                <div className="wa-msg-foot">
                  <span>{m.deliveryStatus}</span>
                  {m.handoffRequired && m.direction === "INBOUND" && (
                    <span className="handoff-tag">Perlu Admin</span>
                  )}
                  {m.direction === "INBOUND" && m.intentCode === "PEMESANAN" && m.aiParseLogId && (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ fontSize: 12 }}
                      onClick={() => onOpenAiLog(m.aiParseLogId!)}
                    >
                      Buat Pesanan →
                    </button>
                  )}
                  {status?.cloudApiConfigured && m.direction === "INBOUND" && (
                    <button
                      type="button"
                      className="text-btn"
                      style={{ fontSize: 12 }}
                      onClick={() => setReplyPhone(m.phoneNumber)}
                    >
                      Balas via API
                    </button>
                  )}
                  <a
                    className="text-btn"
                    style={{ fontSize: 12 }}
                    href={`https://wa.me/${m.phoneNumber.replace(/[^\d]/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Buka di WhatsApp ↗
                  </a>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ color: "#64748b", padding: "18px 0" }}>
            Belum ada pesan masuk dari webhook WhatsApp Business.
          </p>
        )}
      </section>
    </div>
  );
}
