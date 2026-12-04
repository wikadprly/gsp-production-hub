import { useCallback, useEffect, useState } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import type { AiLogsListResponse, DetailRow, Page, ProductItem } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { AiPasteForm } from "@/components/forms/ai-paste-form";
import { ErrorBanner } from "@/components/ui/error-banner";

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draf Tinjauan",
  REVIEWED: "Ditinjau",
  SAVED: "Tersimpan ke Pesanan",
  REJECTED: "Ditolak",
  FAILED: "Gagal Diproses",
};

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
  const [logs, setLogs] = useState<AiLogsListResponse | null>(null);
  const [logsLoading, setLogsLoading] = useState(true);
  const [logsError, setLogsError] = useState<string | null>(null);
  const [intentFilter, setIntentFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [logsPage, setLogsPage] = useState(1);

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
      setLogsError(extractApiError(err, "Gagal memuat riwayat layanan Gen AI dari database."));
    } finally {
      setLogsLoading(false);
    }
  }, [intentFilter, statusFilter, logsPage]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <>
      <PageTitle
        title="Rapikan Pesanan dengan AI"
        subtitle="Klasifikasi intent pesan dan ubah chat WhatsApp/CSV menjadi data pesanan terstruktur melalui Express Backend."
      />
      <section className="card ai-page-card">
        <AiPasteForm
          key={draft}
          initialText={draft}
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
          notify={notify}
        />
      </section>

      <section className="card table-card ai-history-section">
        <div className="card-heading">
          <div>
            <h2>Riwayat Layanan Gen AI (Database)</h2>
            <p>
              Seluruh hasil klasifikasi intent &amp; ekstraksi AI tersimpan persisten pada tabel{" "}
              <code>ai_parse_logs</code> ({(logs?.total ?? 0).toLocaleString("id-ID")} catatan).
            </p>
          </div>
          <div className="ai-history-filters">
            <select
              aria-label="Filter intent AI"
              value={intentFilter}
              onChange={(e) => {
                setIntentFilter(e.target.value);
                setLogsPage(1);
              }}
            >
              <option value="">Semua Intent</option>
              <option value="PEMESANAN">Pemesanan</option>
              <option value="TANYA_PRODUK">Tanya Produk</option>
              <option value="KELUHAN">Keluhan</option>
              <option value="LAINNYA">Lainnya</option>
            </select>
            <select
              aria-label="Filter status log AI"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setLogsPage(1);
              }}
            >
              <option value="">Semua Status</option>
              <option value="SAVED">Tersimpan ke Pesanan</option>
              <option value="DRAFT">Draf Tinjauan</option>
              <option value="REVIEWED">Ditinjau</option>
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
            Memuat riwayat pemrosesan Gen AI dari PostgreSQL...
          </div>
        ) : logs && logs.items.length > 0 ? (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Waktu &amp; Kanal</th>
                    <th>Ringkasan Pesan</th>
                    <th>Intent AI</th>
                    <th>Model</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.items.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        if (item.orderCode) navigate("detail", item.orderCode);
                      }}
                      style={{ cursor: item.orderCode ? "pointer" : "default" }}
                    >
                      <td>
                        <b>{formatDateTime(item.createdAt)}</b>
                        <small>{item.sourceChannel}</small>
                      </td>
                      <td className="ai-log-text-cell">
                        <span>{item.rawText.slice(0, 120)}{item.rawText.length > 120 ? "…" : ""}</span>
                        {item.errorMessage && (
                          <small className="danger-text">Error: {item.errorMessage}</small>
                        )}
                      </td>
                      <td>
                        <span className={`intent-chip intent-${item.intentCode.toLowerCase()}`}>
                          {item.intent}
                          {typeof item.intentConfidence === "number"
                            ? ` · ${Math.round(item.intentConfidence * 100)}%`
                            : ""}
                        </span>
                      </td>
                      <td>
                        <small>{item.modelName || "-"}</small>
                      </td>
                      <td>
                        <span className={`ai-status-pill status-${item.status.toLowerCase()}`}>
                          {STATUS_LABELS[item.status] || item.status}
                        </span>
                        {item.orderCode && <small>{item.orderCode}</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-footer pagination-bar">
              <span>
                Menampilkan <b>{logs.items.length}</b> dari{" "}
                <b>{logs.total.toLocaleString("id-ID")}</b> log AI · Halaman {logs.page} /{" "}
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
  );
}
