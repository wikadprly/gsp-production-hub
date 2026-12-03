import { day, daysUntil, todayUtcStart } from "@/lib/format";
import type { Page, QueueResponse, Status } from "@/lib/types";
import { PageTitle, SelectStatus } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { Skeleton } from "@/components/ui/skeleton";

export function QueuePage({
  data,
  loading,
  onStatus,
  navigate,
}: {
  data: QueueResponse | null;
  loading: boolean;
  onStatus: (id: string, s: Status) => Promise<unknown> | void;
  navigate: (p: Page, id?: string) => void;
}) {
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

  return (
    <>
      <PageTitle
        title="Antrean & Timeline Produksi"
        subtitle={`Prioritas otomatis dari ${data.summary.totalActive.toLocaleString("id-ID")} pesanan aktif (menampilkan ${data.summary.displayedCount} prioritas tertinggi).`}
      />
      <div className="queue-summary">
        <div>
          <span>
            <Icon name="queue" />
          </span>
          <p>
            <b>{data.summary.totalActive.toLocaleString("id-ID")} pesanan aktif</b>
            <small>{data.summary.highRiskCount.toLocaleString("id-ID")} berisiko tinggi</small>
          </p>
        </div>
        <div>
          <span>
            <Icon name="clock" />
          </span>
          <p>
            <b>Kapasitas 12 pcs per proses</b>
            <small>
              Estimasi {data.summary.embroideryProcesses.toLocaleString("id-ID")} proses bordir
              tersisa
            </small>
          </p>
        </div>
      </div>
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
        <div className="timeline-wrap">
          <div className="today-line" style={{ left: `${Math.max(18, 18 + pos(todayMs) * 0.82)}%` }}>
            <span>Hari ini</span>
          </div>
          {sorted.map((o, i) => {
            const start = 18 + pos(o.received) * 0.82;
            const width = Math.max(4, (pos(o.deadline) - pos(o.received)) * 0.82);
            const batchSize = o.embroideryBatchSize || 12;
            return (
              <div className="timeline-row" key={o.id}>
                <button className="timeline-name" onClick={() => navigate("detail", o.id)}>
                  <b>
                    <span>{i + 1}</span>
                    {o.customer}
                  </b>
                  <small>
                    {o.id} · {o.product} · {o.quantity} pcs · Skor {o.riskScore}
                  </small>
                </button>
                <div className="bar-area">
                  <div
                    className={`timeline-bar riskbar-${o.risk.toLowerCase()}`}
                    style={{ left: `${start - 18}%`, width: `${width}%` }}
                  >
                    <span>
                      {o.requiresEmbroidery
                        ? `${Math.ceil(o.remaining / batchSize)} proses`
                        : `${o.estimatedRemainingDays} hari`}
                    </span>
                  </div>
                </div>
                {daysUntil(o.deadline) < 0 && <span className="late-tag">Terlambat</span>}
                <SelectStatus compact value={o.status} onChange={(s) => void onStatus(o.id, s)} />
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
