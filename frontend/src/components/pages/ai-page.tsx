import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { formatDateTime, isoFromNow } from "@/lib/format";
import type {
  AiLogItem,
  AiLogsListResponse,
  AiParseResponse,
  DetailRow,
  Page,
  ProductItem,
} from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { AiPasteForm } from "@/components/forms/ai-paste-form";
import { WhatsappChatbotPanel } from "@/components/ai/whatsapp-chatbot-panel";
import { AiReportsPanel } from "@/components/ai/ai-reports-panel";
import { KnowledgeVectorPanel } from "@/components/ai/knowledge-vector-panel";
import { ErrorBanner } from "@/components/ui/error-banner";
import { Icon } from "@/components/ui/icon";

const PREVIEW_LIMIT = 110;

const CHANNEL_LABELS: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  OFFLINE: "Toko Offline",
  EXCEL: "Excel / CSV",
};

function getAiStatusLabel(item: Pick<AiLogItem, "status" | "intentCode">): string {
  if (item.status === "DRAFT") {
    return item.intentCode === "PEMESANAN" ? "Belum Disimpan" : "Perlu Ditindaklanjuti";
  }
  switch (item.status) {
    case "REVIEWED":
      return "Sudah Ditangani";
    case "SAVED":
      return "Tersimpan ke Pesanan";
    case "REJECTED":
      return "Diabaikan";
    case "FAILED":
      return "Gagal Diproses";
    default:
      return item.status;
  }
}

function buildParsedFromLog(item: AiLogItem): AiParseResponse {
  const data = item.extractedData ?? {};
  const str = (key: string): string => (typeof data[key] === "string" ? data[key] : "");
  const rawDetails = Array.isArray(data.details) ? (data.details as DetailRow[]) : [];
  const rawUncertain = Array.isArray(data.uncertainFields)
    ? data.uncertainFields.filter((v): v is string => typeof v === "string")
    : [];
  const paymentRaw = str("paymentStatus");
  const paymentStatus: "" | "DP" | "Lunas" =
    paymentRaw === "DP" || paymentRaw === "Lunas" ? paymentRaw : "";

  return {
    aiParseLogId: item.id,
    intent: item.intent,
    intentCode: item.intentCode,
    intentConfidence: item.intentConfidence,
    modelName: item.modelName || "",
    serviceMode: "live",
    serviceNotice: null,
    needsReview: item.needsReview,
    summary:
      str("summary") ||
      "Melanjutkan draf pesanan dari riwayat. Periksa kembali seluruh kolom sebelum menyimpan.",
    extracted: {
      customer: str("customer") || str("customerName"),
      product: str("product"),
      quantity:
        typeof data.quantity === "number" ? String(data.quantity) : str("quantity"),
      received: str("received") || item.createdAt.slice(0, 10) || isoFromNow(0),
      deadline: str("deadline") || str("deadlineAt"),
      unitPrice:
        typeof data.unitPrice === "number" ? String(data.unitPrice) : str("unitPrice"),
      paymentStatus,
      notes: str("notes"),
    },
    details: rawDetails,
    uncertainFields: rawUncertain,
  };
}

function AiActionMenu({
  item,
  busy,
  onAction,
}: {
  item: AiLogItem;
  busy: boolean;
  onAction: (action: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; openUp: boolean }>({
    top: 0,
    left: 0,
    openUp: false,
  });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 196;
    const estimatedHeight = 190;
    const openUp =
      window.innerHeight - rect.bottom < estimatedHeight && rect.top > estimatedHeight;
    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.right - menuWidth));
    const top = openUp ? rect.top - 6 : rect.bottom + 6;
    setPos({ top, left, openUp });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const handleClose = () => setOpen(false);

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleClose, true);
    window.addEventListener("resize", handleClose);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleClose, true);
      window.removeEventListener("resize", handleClose);
    };
  }, [open, updatePosition]);

  const options: Array<{ value: string; label: string; tone?: "info" }> = [
    { value: "view", label: "Lihat Pesan Lengkap", tone: "info" },
  ];

  if (item.status === "SAVED" && item.orderCode) {
    options.push({ value: "open", label: `Lihat Pesanan (${item.orderCode})` });
  }
  if (item.status === "DRAFT" && item.intentCode === "PEMESANAN") {
    options.push({ value: "resume", label: "Lanjutkan Draf" });
    options.push({ value: "reject", label: "Tandai Diabaikan" });
  }
  if (item.status === "DRAFT" && item.intentCode !== "PEMESANAN") {
    options.push({ value: "review", label: "Tandai Sudah Ditangani" });
    options.push({ value: "reject", label: "Tandai Diabaikan" });
  }
  if (item.status === "REVIEWED" || item.status === "REJECTED") {
    options.push({ value: "reopen", label: "Buka Kembali" });
  }
  if (item.status === "FAILED") {
    options.push({ value: "retry", label: "Coba Proses Lagi" });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`ai-action-trigger ${open ? "is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{busy ? "Menyimpan..." : "Pilih aksi"}</span>
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="M5.5 7.5L10 12l4.5-4.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className={`ai-action-dropdown ${pos.openUp ? "is-up" : ""}`}
            role="menu"
            style={{ top: `${pos.top}px`, left: `${pos.left}px` }}
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                type="button"
                role="menuitem"
                className={`ai-dropdown-item ${opt.tone === "info" ? "is-info" : ""}`}
                onClick={() => {
                  setOpen(false);
                  onAction(opt.value);
                }}
              >
                {opt.label}
              </button>
            ))}
            <div className="ai-dropdown-divider" role="separator" />
            <button
              type="button"
              role="menuitem"
              className="ai-dropdown-item is-danger"
              onClick={() => {
                setOpen(false);
                onAction("delete");
              }}
            >
              Hapus Riwayat
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

export function AiPage({
  draft,
  products,
  onSave,
  navigate,
  notify,
}: {
  draft: string;
  products: ProductItem[];
  onSave: (data: OrderFormValues, details: DetailRow[]) => Promise<unknown> | void;
  navigate: (page: Page, id?: string) => void;
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [activeTab, setActiveTab] = useState<"parser" | "whatsapp" | "reports" | "vector">("parser");
  const [logs, setLogs] = useState<AiLogsListResponse | null>(null);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [intentFilter, setIntentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [logsPage, setLogsPage] = useState(1);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [selectedLog, setSelectedLog] = useState<AiLogItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AiLogItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [formSession, setFormSession] = useState<{
    key: string;
    text: string;
    channel: "WHATSAPP" | "INSTAGRAM" | "OFFLINE" | "EXCEL";
    parsed: AiParseResponse | null;
  }>(() => ({
    key: `draft-${draft}`,
    text: draft,
    channel: "WHATSAPP",
    parsed: null,
  }));

  useEffect(() => {
    setFormSession({
      key: `draft-${draft}-${Date.now()}`,
      text: draft,
      channel: "WHATSAPP",
      parsed: null,
    });
  }, [draft]);

  useEffect(() => {
    if (!selectedLog && !deleteTarget) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (deleteTarget && !deleting) {
        setDeleteTarget(null);
      } else if (selectedLog) {
        setSelectedLog(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedLog, deleteTarget, deleting]);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    setLogsError(null);
    try {
      const data = await aiApi.listLogs({
        intent: intentFilter || undefined,
        status: statusFilter || undefined,
        page: logsPage,
        pageSize: 8,
      });
      setLogs(data);
    } catch (err) {
      setLogsError(extractApiError(err, "Gagal memuat riwayat pemrosesan AI."));
    } finally {
      setLogsLoading(false);
    }
  }, [intentFilter, statusFilter, logsPage]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const handleUpdateStatus = useCallback(
    async (
      id: string,
      nextStatus: "DRAFT" | "REVIEWED" | "REJECTED",
      successMessage?: string,
    ): Promise<boolean> => {
      setUpdatingId(id);
      try {
        const updated = await aiApi.updateLogStatus(id, nextStatus);
        setSelectedLog((current) => (current && current.id === id ? updated : current));
        notify(
          successMessage ||
            (nextStatus === "REVIEWED"
              ? "Pesan ditandai sudah ditangani."
              : nextStatus === "REJECTED"
                ? "Riwayat ditandai diabaikan."
                : "Riwayat dibuka kembali untuk ditindaklanjuti."),
        );
        await loadLogs();
        return true;
      } catch (err) {
        notify(extractApiError(err, "Gagal memperbarui status riwayat."), "error");
        return false;
      } finally {
        setUpdatingId(null);
      }
    },
    [loadLogs, notify],
  );

  const handleResumeDraft = (item: AiLogItem) => {
    const channel =
      item.sourceChannel === "INSTAGRAM" ||
      item.sourceChannel === "OFFLINE" ||
      item.sourceChannel === "EXCEL"
        ? item.sourceChannel
        : "WHATSAPP";
    setSelectedLog(null);
    setFormSession({
      key: `resume-${item.id}-${Date.now()}`,
      text: item.rawText,
      channel,
      parsed: buildParsedFromLog(item),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    notify("Draf pesanan dimuat ke formulir. Periksa lalu klik Simpan Pesanan.", "info");
  };

  const handleRetryFailed = (item: AiLogItem) => {
    const channel =
      item.sourceChannel === "INSTAGRAM" ||
      item.sourceChannel === "OFFLINE" ||
      item.sourceChannel === "EXCEL"
        ? item.sourceChannel
        : "WHATSAPP";
    setSelectedLog(null);
    setFormSession({
      key: `retry-${item.id}-${Date.now()}`,
      text: item.rawText,
      channel,
      parsed: null,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    notify("Teks pesan dimuat kembali. Klik Rapikan dengan AI untuk memproses ulang.", "info");
  };

  const handleRowAction = (item: AiLogItem, action: string) => {
    switch (action) {
      case "view":
        setSelectedLog(item);
        break;
      case "open":
        if (item.orderCode) navigate("detail", item.orderCode);
        break;
      case "resume":
        handleResumeDraft(item);
        break;
      case "review":
        void handleUpdateStatus(item.id, "REVIEWED");
        break;
      case "reject":
        void handleUpdateStatus(item.id, "REJECTED");
        break;
      case "reopen":
        void handleUpdateStatus(item.id, "DRAFT");
        break;
      case "retry":
        handleRetryFailed(item);
        break;
      case "delete":
        setDeleteTarget(item);
        break;
      default:
        break;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    try {
      await aiApi.removeLog(target.id);
      setDeleteTarget(null);
      if (selectedLog?.id === target.id) setSelectedLog(null);
      notify("Riwayat pemrosesan AI berhasil dihapus.");
      if (logs && logs.items.length === 1 && logsPage > 1) {
        setLogsPage((p) => Math.max(1, p - 1));
      } else {
        await loadLogs();
      }
    } catch (err) {
      notify(extractApiError(err, "Gagal menghapus riwayat pemrosesan AI."), "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopyMessage = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Isi pesan berhasil disalin.");
    } catch {
      notify("Gagal menyalin pesan.", "error");
    }
  };

  return (
    <>
      <PageTitle title="AI & WhatsApp" />

      <div className="ai-tabs-bar" role="tablist" aria-label="Fitur AI dan WhatsApp">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "parser"}
          className={activeTab === "parser" ? "active" : ""}
          onClick={() => setActiveTab("parser")}
        >
          <Icon name="spark" size={16} />
          Rapikan Pesanan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "whatsapp"}
          className={activeTab === "whatsapp" ? "active" : ""}
          onClick={() => setActiveTab("whatsapp")}
        >
          <Icon name="chat" size={16} />
          WhatsApp Chatbot
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "reports"}
          className={activeTab === "reports" ? "active" : ""}
          onClick={() => setActiveTab("reports")}
        >
          <Icon name="file" size={16} />
          Laporan AI
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "vector"}
          className={activeTab === "vector" ? "active" : ""}
          onClick={() => setActiveTab("vector")}
        >
          <Icon name="search" size={16} />
          Vector Search
        </button>
      </div>

      {activeTab === "whatsapp" && (
        <WhatsappChatbotPanel
          navigate={navigate}
          notify={notify}
          onOpenAiLog={async (logId) => {
            try {
              const log = await aiApi.getLog(logId);
              handleResumeDraft(log);
              setActiveTab("parser");
            } catch (err) {
              notify(extractApiError(err, "Gagal membuka draf pesanan dari pesan WA."), "error");
            }
          }}
        />
      )}

      {activeTab === "reports" && <AiReportsPanel notify={notify} />}

      {activeTab === "vector" && <KnowledgeVectorPanel notify={notify} />}

      {activeTab === "parser" && (
        <>
      <section className="card ai-page-card">
        <AiPasteForm
          key={formSession.key}
          initialText={formSession.text}
          initialChannel={formSession.channel}
          initialParsed={formSession.parsed}
          products={products}
          standalone
          onSave={async (data, details) => {
            await onSave(data, details);
            void loadLogs();
          }}
          onCancel={() => navigate("dashboard")}
          onManual={() => navigate("add")}
          onParsed={() => {
            setLogsPage(1);
            void loadLogs();
          }}
          onUpdateLogStatus={(id, status) => handleUpdateStatus(id, status)}
          notify={notify}
        />
      </section>

      <section className="card table-card ai-history-section">
        <div className="card-heading">
          <div>
            <h2>Riwayat AI ({(logs?.total ?? 0).toLocaleString("id-ID")})</h2>
          </div>
          <div className="ai-history-filters">
            <select
              aria-label="Filter kategori pesan"
              value={intentFilter}
              onChange={(e) => {
                setIntentFilter(e.target.value);
                setLogsPage(1);
              }}
            >
              <option value="">Semua Kategori</option>
              <option value="PEMESANAN">Pemesanan</option>
              <option value="TANYA_PRODUK">Tanya Produk</option>
              <option value="KELUHAN">Keluhan</option>
              <option value="LAINNYA">Lainnya</option>
            </select>
            <select
              aria-label="Filter status pemrosesan"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setLogsPage(1);
              }}
            >
              <option value="">Semua Status</option>
              <option value="DRAFT">Menunggu Tindak Lanjut</option>
              <option value="REVIEWED">Sudah Ditangani</option>
              <option value="SAVED">Tersimpan ke Pesanan</option>
              <option value="REJECTED">Diabaikan</option>
              <option value="FAILED">Gagal Diproses</option>
            </select>
          </div>
        </div>

        {logsError ? (
          <div style={{ padding: "16px 24px" }}>
            <ErrorBanner
              title="Gagal memuat riwayat AI"
              message={logsError}
              onRetry={() => void loadLogs()}
            />
          </div>
        ) : logsLoading && !logs ? (
          <div style={{ padding: "32px 24px", textAlign: "center", color: "#64748b" }}>
            Memuat riwayat pemrosesan AI...
          </div>
        ) : logs && logs.items.length > 0 ? (
          <>
            <div className="table-wrap">
              <table className="ai-history-table">
                <thead>
                  <tr>
                    <th>Waktu &amp; Kanal</th>
                    <th>Ringkasan Pesan</th>
                    <th>Kategori</th>
                    <th>Status</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.items.map((item) => {
                    const busy = updatingId === item.id;
                    const isTruncated = item.rawText.length > PREVIEW_LIMIT;
                    const previewText = isTruncated
                      ? item.rawText.slice(0, PREVIEW_LIMIT).trimEnd()
                      : item.rawText;

                    return (
                      <tr key={item.id}>
                        <td className="ai-time-cell">
                          <b>{formatDateTime(item.createdAt)}</b>
                          <small>{CHANNEL_LABELS[item.sourceChannel] || item.sourceChannel}</small>
                        </td>
                        <td className="ai-log-text-cell">
                          <span className="ai-log-preview-text">
                            {previewText}
                            {isTruncated ? "…" : ""}
                          </span>
                          {item.status === "FAILED" && (
                            <small className="danger-text">Pesan gagal diproses otomatis.</small>
                          )}
                        </td>
                        <td className="ai-nowrap-cell">
                          <span className={`intent-chip intent-${item.intentCode.toLowerCase()}`}>
                            {item.intent}
                            {typeof item.intentConfidence === "number"
                              ? ` · ${Math.round(item.intentConfidence * 100)}%`
                              : ""}
                          </span>
                        </td>
                        <td className="ai-status-cell">
                          <span className={`ai-status-pill status-${item.status.toLowerCase()}`}>
                            {getAiStatusLabel(item)}
                          </span>
                          {item.orderCode && (
                            <button
                              type="button"
                              className="ai-order-link"
                              onClick={() => navigate("detail", item.orderCode!)}
                            >
                              {item.orderCode}
                            </button>
                          )}
                        </td>
                        <td className="ai-action-cell">
                          <AiActionMenu
                            item={item}
                            busy={busy}
                            onAction={(action) => handleRowAction(item, action)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="table-footer pagination-bar">
              <span>
                Menampilkan <b>{logs.items.length}</b> dari{" "}
                <b>{logs.total.toLocaleString("id-ID")}</b> riwayat · Halaman {logs.page} /{" "}
                {logs.totalPages}
              </span>
              {logs.totalPages > 1 && (
                <div className="pagination-actions">
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={logsPage <= 1 || logsLoading}
                    onClick={() => setLogsPage((p) => Math.max(1, p - 1))}
                  >
                    ← Sebelumnya
                  </button>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={logsPage >= logs.totalPages || logsLoading}
                    onClick={() => setLogsPage((p) => Math.min(logs.totalPages, p + 1))}
                  >
                    Berikutnya →
                  </button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div style={{ padding: "32px 24px", textAlign: "center", color: "#64748b" }}>
            Belum ada riwayat pemrosesan AI yang sesuai filter.
          </div>
        )}
      </section>
        </>
      )}

      {selectedLog && (
        <div className="modal-backdrop" onMouseDown={() => setSelectedLog(null)}>
          <div
            className="modal ai-message-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ai-message-modal-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div>
                <h2 id="ai-message-modal-title">Detail Pesan Pelanggan</h2>
                <p>
                  {CHANNEL_LABELS[selectedLog.sourceChannel] || selectedLog.sourceChannel} ·{" "}
                  {formatDateTime(selectedLog.createdAt)}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedLog(null)} aria-label="Tutup">
                ×
              </button>
            </div>

            <div className="ai-message-meta">
              <span className={`intent-chip intent-${selectedLog.intentCode.toLowerCase()}`}>
                {selectedLog.intent}
                {typeof selectedLog.intentConfidence === "number"
                  ? ` · ${Math.round(selectedLog.intentConfidence * 100)}%`
                  : ""}
              </span>
              <span className={`ai-status-pill status-${selectedLog.status.toLowerCase()}`}>
                {getAiStatusLabel(selectedLog)}
              </span>
              {selectedLog.orderCode && (
                <button
                  type="button"
                  className="ai-order-link is-pill"
                  onClick={() => {
                    const code = selectedLog.orderCode!;
                    setSelectedLog(null);
                    navigate("detail", code);
                  }}
                >
                  {selectedLog.orderCode} →
                </button>
              )}
            </div>

            <div className="ai-message-full-box">{selectedLog.rawText}</div>

            <div className="ai-message-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => void handleCopyMessage(selectedLog.rawText)}
              >
                Salin Pesan
              </button>
              <div className="ai-message-actions-right">
                {selectedLog.status === "DRAFT" && selectedLog.intentCode === "PEMESANAN" && (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => handleResumeDraft(selectedLog)}
                  >
                    Lanjutkan Draf
                  </button>
                )}
                {selectedLog.status === "DRAFT" && selectedLog.intentCode !== "PEMESANAN" && (
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={updatingId === selectedLog.id}
                    onClick={() => void handleUpdateStatus(selectedLog.id, "REVIEWED")}
                  >
                    {updatingId === selectedLog.id ? "Menyimpan..." : "Tandai Sudah Ditangani"}
                  </button>
                )}
                {selectedLog.status === "FAILED" && (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => handleRetryFailed(selectedLog)}
                  >
                    Coba Proses Lagi
                  </button>
                )}
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => setSelectedLog(null)}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {deleteTarget && (
        <div
          className="modal-backdrop"
          onMouseDown={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="modal confirm-modal"
            role="alertdialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="confirm-icon">
              <Icon name="trash" />
            </span>
            <h2>Hapus riwayat ini?</h2>
            <p>
              Catatan pesan dari{" "}
              <b>{CHANNEL_LABELS[deleteTarget.sourceChannel] || deleteTarget.sourceChannel}</b> (
              {formatDateTime(deleteTarget.createdAt)}) akan dihapus secara permanen.
              {deleteTarget.orderCode
                ? ` Pesanan ${deleteTarget.orderCode} tetap tersimpan dan tidak ikut terhapus.`
                : " Tindakan ini tidak dapat dibatalkan."}
            </p>
            <div>
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Batal
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
              >
                {deleting ? "Menghapus..." : "Ya, Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
