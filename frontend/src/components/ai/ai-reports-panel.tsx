import { useCallback, useEffect, useState, type FormEvent } from "react";
import { aiApi } from "@/lib/api";
import { extractApiError } from "@/lib/api-client";
import { formatDateTime, isoFromNow } from "@/lib/format";
import type { AiReportItem } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { Field } from "@/components/ui/field";
import { ErrorBanner } from "@/components/ui/error-banner";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function downloadReportAsExcel(report: AiReportItem) {
  const lines = report.contentMd.split(/\r?\n/);
  const rows: Array<{ type: "meta" | "section" | "kv" | "text" | "blank"; a: string; b?: string }> = [
    { type: "meta", a: "Judul Laporan", b: report.title },
    { type: "meta", a: "Periode", b: report.periodLabel },
    { type: "meta", a: "Tanggal Awal", b: report.dateFrom },
    { type: "meta", a: "Tanggal Akhir", b: report.dateTo },
    { type: "meta", a: "Dibuat Pada", b: formatDateTime(report.createdAt) },
    { type: "blank", a: "" },
  ];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      rows.push({ type: "blank", a: "" });
      continue;
    }
    // Skip duplicate top metadata lines already included
    if (/^(LAPORAN OPERASIONAL GSP APPAREL|Periode Laporan:|Rentang Data:|Fokus Evaluasi Admin:)/i.test(line)) {
      if (/^Fokus Evaluasi Admin:/i.test(line)) {
        rows.push({ type: "meta", a: "Fokus Evaluasi", b: line.replace(/^Fokus Evaluasi Admin:\s*/i, "") });
      }
      continue;
    }
    // Section heading (ALL CAPS / known headings)
    if (/^[A-Z0-9& ()\/.-]+$/.test(line) && line.length <= 80 && /[A-Z]/.test(line)) {
      rows.push({ type: "section", a: line });
      continue;
    }
    // Key: Value
    const kv = line.match(/^([^:]{2,60}):\s+(.+)$/);
    if (kv) {
      rows.push({ type: "kv", a: kv[1].trim(), b: kv[2].trim() });
      continue;
    }
    // Bullet / plain text
    const text = line.replace(/^[-*]\s+/, "");
    rows.push({ type: "text", a: text });
  }

  const tableRows = rows
    .map((row) => {
      if (row.type === "blank") {
        return '<tr><td style="padding:4px;border:none;"></td><td style="padding:4px;border:none;"></td></tr>';
      }
      if (row.type === "section") {
        return `<tr>
          <td colspan="2" style="border:1px solid #cbd5e1;padding:8px 10px;background:#e8f1fb;font-weight:700;font-size:11pt;font-family:Calibri,Arial,sans-serif;">${escapeHtml(row.a)}</td>
        </tr>`;
      }
      if (row.type === "meta" || row.type === "kv") {
        return `<tr>
          <td style="border:1px solid #d0d7de;padding:6px 10px;vertical-align:top;font-weight:600;width:38%;font-family:Calibri,Arial,sans-serif;font-size:11pt;background:#f8fafc;">${escapeHtml(row.a)}</td>
          <td style="border:1px solid #d0d7de;padding:6px 10px;vertical-align:top;white-space:pre-wrap;font-family:Calibri,Arial,sans-serif;font-size:11pt;">${escapeHtml(row.b ?? "")}</td>
        </tr>`;
      }
      return `<tr>
        <td colspan="2" style="border:1px solid #d0d7de;padding:6px 10px;vertical-align:top;white-space:pre-wrap;font-family:Calibri,Arial,sans-serif;font-size:11pt;">${escapeHtml(row.a)}</td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"></head>
<body>
  <table style="border-collapse:collapse;width:100%;font-family:Calibri,Arial,sans-serif;font-size:11pt;">
    <colgroup><col style="width:38%"><col style="width:62%"></colgroup>
    ${tableRows}
  </table>
</body></html>`;

  const blob = new Blob(["\uFEFF", html], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `laporan-gsp-${report.dateFrom}-sd-${report.dateTo}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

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
          <div className="ai-report-form-grid">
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

            {periodPreset === "custom" ? (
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
            ) : (
              <div className="ai-report-form-spacer" aria-hidden="true" />
            )}

            <div className="ai-report-form-full">
              <Field label="Fokus Analisis (opsional)">
                <input
                  placeholder="Mis. Evaluasi pesanan pengiriman bertahap & antrean bordir"
                  value={focusPrompt}
                  disabled={generating}
                  onChange={(e) => setFocusPrompt(e.target.value)}
                />
              </Field>
            </div>
          </div>

          <div className="form-actions ai-report-form-actions">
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
            <p className="ai-report-empty-note">Memuat riwayat laporan...</p>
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
            <p className="ai-report-empty-note">
              Belum ada laporan AI tersimpan. Klik <b>Buat Laporan Otomatis AI</b> di atas.
            </p>
          )}
        </section>

        <section className="card detail-card">
          {activeReport ? (
            <>
              <div className="card-heading ai-report-detail-head">
                <div>
                  <h2>{activeReport.title}</h2>
                  <p>
                    {activeReport.dateFrom} s.d. {activeReport.dateTo}
                  </p>
                </div>
                <div className="ai-report-actions">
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
                    onClick={() => downloadReportAsExcel(activeReport)}
                  >
                    <Icon name="external" size={16} />
                    Unduh Excel
                  </button>
                </div>
              </div>
              <div className="ai-report-preview">{activeReport.contentMd}</div>
            </>
          ) : (
            <div className="ai-report-empty-state">
              Pilih atau buat laporan AI.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
