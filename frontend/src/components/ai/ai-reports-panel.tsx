import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { formatDateTime, isoFromNow } from "@/lib/format";
import type { AiReportItem } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { ErrorBanner } from "@/components/ui/error-banner";

export function AiReportsPanel({
  notify,
}: {
  notify: (message: string, type?: "success" | "error" | "info") => void;
}) {
  const [periodPreset, setPeriodPreset] = useState<"7d" | "30d" | "month" | "custom">("30d");
  const [dateFrom, setDateFrom] = useState(isoFromNow(-29));
  const [dateTo, setDateTo] = useState(isoFromNow(0));
  const [focusPrompt, setFocusPrompt] = useState("");
  const [generating, setGenerating] = useState(false);

  const [reports, setReports] = useState<AiReportItem[]>([]);
  const [activeReport, setActiveReport] = useState<AiReportItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await aiApi.listReports();
      setReports(res.items);
      setActiveReport((prev) => prev ?? res.items[0] ?? null);
    } catch (err) {
      setError(extractApiError(err, "Gagal memuat riwayat laporan AI."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const report = await aiApi.generateReport({
        periodPreset,
        ...(periodPreset === "custom" ? { dateFrom, dateTo } : {}),
        focusPrompt: focusPrompt.trim() || undefined,
      });
      setActiveReport(report);
      setFocusPrompt("");
      notify("Laporan operasional otomatis AI berhasil dibuat.");
      void loadReports();
    } catch (err) {
      notify(extractApiError(err, "Gagal membuat laporan otomatis AI."), "error");
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadMd = (report: AiReportItem) => {
    const blob = new Blob([report.contentMd], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `laporan-gsp-${report.dateFrom}-sd-${report.dateTo}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notify("Isi laporan berhasil disalin.");
    } catch {
      notify("Gagal menyalin laporan.", "error");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await aiApi.removeReport(id);
      notify("Laporan AI berhasil dihapus.");
      if (activeReport?.id === id) setActiveReport(null);
      void loadReports();
    } catch (err) {
      notify(extractApiError(err, "Gagal menghapus laporan AI."), "error");
    }
  };

  return (
    <div className="ai-subpanel-stack">
      <section className="card detail-card">
        <div className="card-heading">
          <div>
            <h2>Laporan Otomatis AI</h2>
          </div>
        </div>

        <form onSubmit={handleGenerate} style={{ marginTop: 12 }}>
          <div className="form-grid">
            <Field label="Periode Laporan">
              <select
                value={periodPreset}
                disabled={generating}
                onChange={(e) =>
                  setPeriodPreset(e.target.value as "7d" | "30d" | "month" | "custom")
                }
              >
                <option value="7d">7 Hari Terakhir</option>
                <option value="30d">30 Hari Terakhir</option>
                <option value="month">Bulan Berjalan</option>
                <option value="custom">Rentang Tanggal Khusus</option>
              </select>
            </Field>

            <Field label="Fokus Analisis (opsional)">
              <input
                placeholder="Mis. Evaluasi pesanan pengiriman bertahap & antrean bordir"
                value={focusPrompt}
                disabled={generating}
                onChange={(e) => setFocusPrompt(e.target.value)}
              />
            </Field>

            {periodPreset === "custom" && (
              <>
                <Field label="Tanggal Awal">
                  <input
                    type="date"
                    value={dateFrom}
                    disabled={generating}
                    onChange={(e) => setDateFrom(e.target.value)}
                  />
                </Field>
                <Field label="Tanggal Akhir">
                  <input
                    type="date"
                    value={dateTo}
                    disabled={generating}
                    onChange={(e) => setDateTo(e.target.value)}
                  />
                </Field>
              </>
            )}
          </div>

          <div className="form-actions" style={{ marginTop: 14 }}>
            <button type="submit" className="primary-btn" disabled={generating}>
              <Icon name="file" size={16} />
              {generating ? "Menyusun Laporan AI..." : "Buat Laporan Otomatis AI"}
            </button>
          </div>
        </form>
      </section>

      {error && <ErrorBanner title="Gagal memuat laporan AI" message={error} onRetry={() => void loadReports()} />}

      <div className="ai-report-layout">
        <section className="card detail-card">
          <div className="card-heading">
            <div>
              <h2>Riwayat ({reports.length})</h2>
            </div>
          </div>

          {loading && !reports.length ? (
            <p style={{ color: "#64748b", padding: "12px 0" }}>Memuat riwayat laporan...</p>
          ) : reports.length ? (
            <ul className="report-history-list">
              {reports.map((r) => (
                <li
                  key={r.id}
                  className={activeReport?.id === r.id ? "is-active" : ""}
                  onClick={() => setActiveReport(r)}
                >
                  <div>
                    <b>{r.periodLabel}</b>
                    <small>{formatDateTime(r.createdAt)}</small>
                    <p>{r.summary}</p>
                  </div>
                  <button
                    type="button"
                    className="delete-icon"
                    aria-label="Hapus laporan"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(r.id);
                    }}
                  >
                    <Icon name="trash" size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ color: "#64748b", padding: "12px 0" }}>
              Belum ada laporan AI tersimpan. Klik <b>Buat Laporan Otomatis AI</b> di atas.
            </p>
          )}
        </section>

        <section className="card detail-card">
          {activeReport ? (
            <>
              <div className="card-heading">
                <div>
                  <h2>{activeReport.title}</h2>
                  <p>
                    {activeReport.dateFrom} s.d. {activeReport.dateTo} · Model:{" "}
                    <b>{activeReport.modelName || "AI"}</b>
                  </p>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => void handleCopy(activeReport.contentMd)}
                  >
                    Salin Teks
                  </button>
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => handleDownloadMd(activeReport)}
                  >
                    <Icon name="external" size={16} />
                    Unduh .md
                  </button>
                </div>
              </div>
              <pre className="ai-report-preview">{activeReport.contentMd}</pre>
            </>
          ) : (
            <div style={{ padding: "32px 12px", textAlign: "center", color: "#64748b" }}>
              Pilih atau buat laporan AI.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
