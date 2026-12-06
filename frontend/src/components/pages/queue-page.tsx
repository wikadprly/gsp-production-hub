import { day, daysUntil, formatDate, todayUtcStart } from "@/lib/format";
import type { Page, QueueResponse, Status } from "@/lib/types";
import { PageTitle, SelectStatus } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorBanner } from "@/components/ui/error-banner";

function isoFromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function QueuePage({
  data,
  loading,
  error,
  onRetry,
  onStatus,
  navigate,
}: {
  data: QueueResponse | null;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onStatus: (
    id: string,
    s: Status,
    meta?: { from?: Status; customer?: string },
  ) => Promise<unknown> | void;
  navigate: (p: Page, id?: string) => void;
}) {
  if (error && !data) {
    return (
      <>
        <PageTitle
          title="Antrean & Timeline Produksi"
          subtitle="Urutan prioritas otomatis berdasarkan prediksi risiko keterlambatan Data Science."
        />
        <ErrorBanner
          title="Gagal memuat antrean prioritas"
          message={error}
          onRetry={onRetry}
        />
      </>
    );
  }

  if (loading || !data) return <Skeleton />;

  const sorted = data.items;
  const todayMs = todayUtcStart();
  const minDate = Math.min(
    ...sorted.map((o) => new Date(`${o.received}T00:00:00Z`).getTime()),
    todayMs - 10 * day,
  );
  const maxDate = Math.max(
    ...sorted.map((o) => new Date(`${o.deadline}T00:00:00Z`).getTime()),
    todayMs + 15 * day,
  );
  const range = Math.max(day, maxDate - minDate);
  const pos = (d: string | number) => {
    const ms = typeof d === "number" ? d : new Date(`${d}T00:00:00Z`).getTime();
    return Math.min(100, Math.max(0, ((ms - minDate) / range) * 100));
  };
  const todayPct = pos(todayMs);
  const midDateMs = minDate + Math.round(range / 2);

  return (
    <>
      <PageTitle
        title="Antrean & Timeline Produksi"
        subtitle={`Prioritas otomatis dari ${data.summary.totalActive.toLocaleString("id-ID")} pesanan aktif (Model ${data.summary.modelVersion} · menampilkan ${data.summary.displayedCount} prioritas tertinggi).`}
      />

      {error && (
        <ErrorBanner title="Gagal menyegarkan data antrean" message={error} onRetry={onRetry} />
      )}

      <div className="queue-summary">
        <div>
          <span>
            <Icon name="queue" />
          </span>
          <p>
            <b>{data.summary.totalActive.toLocaleString("id-ID")} pesanan aktif</b>
            <small>
              {data.summary.highRiskCount.toLocaleString("id-ID")} tinggi ·{" "}
              {data.summary.mediumRiskCount.toLocaleString("id-ID")} sedang ·{" "}
              {data.summary.lowRiskCount.toLocaleString("id-ID")} rendah
            </small>
          </p>
        </div>
        <div>
          <span>
            <Icon name="clock" />
          </span>
          <p>
            <b>Kapasitas 12 pcs per proses bordir</b>
            <small>
              Estimasi {data.summary.embroideryProcesses.toLocaleString("id-ID")} proses bordir
              tersisa ({data.summary.totalRemainingPcs.toLocaleString("id-ID")} pcs total)
            </small>
          </p>
        </div>
      </div>

      {data.recommendations.length > 0 && (
        <section className="card ds-panel" style={{ marginBottom: "18px" }}>
          <div className="card-heading">
            <div>
              <h2>Rekomendasi Prioritas Data Science</h2>
              <p>Saran tindakan berdasarkan skor risiko, tenggat, dan kapasitas mesin bordir.</p>
            </div>
          </div>
          <div className="ds-recommendations">
            {data.recommendations.map((rec) => (
              <div key={rec.id} className={`ds-rec-item level-${rec.level}`}>
                <div>
                  <b>{rec.title}</b>
                  <p>{rec.description}</p>
                </div>
                <div className="ds-rec-meta">
                  {rec.metric && <span className="ds-rec-metric">{rec.metric}</span>}
                  {rec.actionOrderId && (
                    <button
                      type="button"
                      className="text-btn"
                      onClick={() => navigate("detail", rec.actionOrderId)}
                    >
                      Detail {rec.actionOrderId} →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card timeline-card">
        <div className="card-heading">
          <div>
            <h2>Timeline Produksi</h2>
            <p>Rentang tanggal masuk hingga tenggat tiap pesanan prioritas.</p>
          </div>
          <div className="legend">
            <span>
              <i className="green" />
              Rendah
            </span>
            <span>
              <i className="yellow" />
              Sedang
            </span>
            <span>
              <i className="red" />
              Tinggi
            </span>
          </div>
        </div>
        <div className="timeline-scroll">
          <div className="timeline-wrap">
            <div className="timeline-header">
              <span>Pesanan &amp; Prioritas</span>
              <div className="timeline-axis">
                <div className="timeline-axis-dates">
                  <span>{formatDate(isoFromMs(minDate))}</span>
                  <span>{formatDate(isoFromMs(midDateMs))}</span>
                  <span>{formatDate(isoFromMs(maxDate))}</span>
                </div>
                <span
                  className="today-pill"
                  style={{ left: `${Math.min(92, Math.max(8, todayPct))}%` }}
                >
                  Hari ini
                </span>
              </div>
              <span>Tenggat</span>
              <span>Status</span>
            </div>

            {sorted.map((o, i) => {
              const rawStart = pos(o.received);
              const rawEnd = pos(o.deadline);
              const barLeft = Math.min(92, Math.max(0, rawStart));
              const barWidth = Math.min(100 - barLeft, Math.max(8, rawEnd - barLeft));
              const batchSize = o.embroideryBatchSize || 12;
              const diff = daysUntil(o.deadline);
              const workloadLabel = o.requiresEmbroidery
                ? `${Math.ceil(o.remaining / batchSize)} proses`
                : `${o.estimatedRemainingDays} hari`;

              return (
                <div className="timeline-row" key={o.id}>
                  <button
                    type="button"
                    className="timeline-name"
                    onClick={() => navigate("detail", o.id)}
                  >
                    <b>
                      <span>{i + 1}</span>
                      <em>{o.customer}</em>
                    </b>
                    <small>
                      {o.id} · {o.product} · {o.quantity} pcs · Skor {o.riskScore}
                    </small>
                  </button>

                  <div className="bar-area">
                    <div className="today-marker" style={{ left: `${todayPct}%` }} />
                    <div
                      className={`timeline-bar riskbar-${o.risk.toLowerCase()}`}
                      style={{ left: `${barLeft}%`, width: `${barWidth}%` }}
                      title={`${o.id} · ${o.customer} (${formatDate(o.received)} – ${formatDate(o.deadline)} · ${workloadLabel})`}
                    >
                      <span>{workloadLabel}</span>
                    </div>
                  </div>

                  <div className="timeline-deadline-cell">
                    {diff < 0 ? (
                      <span className="late-tag">Terlambat {Math.abs(diff)}h</span>
                    ) : diff === 0 ? (
                      <span className="due-tag is-today">Hari ini</span>
                    ) : diff <= 3 ? (
                      <span className="due-tag is-soon">H-{diff}</span>
                    ) : (
                      <span className="due-tag">{diff} hari lagi</span>
                    )}
                    <small>{formatDate(o.deadline)}</small>
                  </div>

                  <div className="timeline-status-cell">
                    <SelectStatus
                      compact
                      value={o.status}
                      onChange={(s) =>
                        void onStatus(o.id, s, { from: o.status, customer: o.customer })
                      }
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
