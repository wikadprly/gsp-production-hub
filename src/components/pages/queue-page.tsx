import { day, daysUntil, DEMO_TODAY } from "@/lib/format";
import type { Order, Page, Status } from "@/lib/types";
import { PageTitle, SelectStatus } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";

export function QueuePage({
  orders,
  onStatus,
  navigate,
}: {
  orders: Order[];
  onStatus: (id: string, s: Status) => void;
  navigate: (p: Page, id?: string) => void;
}) {
  const riskOrder = { Tinggi: 0, Sedang: 1, Rendah: 2 };
  const sorted = [...orders]
    .filter((o) => !["Selesai", "Dikirim"].includes(o.status))
    .sort((a, b) => riskOrder[a.risk] - riskOrder[b.risk]);
  const minDate = Math.min(
    ...sorted.map((o) => new Date(o.received).getTime()),
    DEMO_TODAY - 10 * day,
  );
  const maxDate = Math.max(
    ...sorted.map((o) => new Date(o.deadline).getTime()),
    DEMO_TODAY + 15 * day,
  );
  const range = maxDate - minDate;
  const pos = (d: string | number) =>
    (((typeof d === "number" ? d : new Date(d).getTime()) - minDate) / range) * 100;
  return (
    <>
      <PageTitle
        title="Antrean & Timeline Produksi"
        subtitle="Prioritas otomatis berdasarkan risiko keterlambatan."
      />
      <div className="queue-summary">
        <div>
          <span>
            <Icon name="queue" />
          </span>
          <p>
            <b>{sorted.length} pesanan aktif</b>
            <small>Diurutkan dari risiko tertinggi</small>
          </p>
        </div>
        <div>
          <span>
            <Icon name="clock" />
          </span>
          <p>
            <b>Kapasitas 12 pcs per proses</b>
            <small>Estimasi kapasitas bordir</small>
          </p>
        </div>
      </div>
      <section className="card timeline-card">
        <div className="card-heading">
          <div>
            <h2>Timeline Produksi</h2>
            <p>Rentang tanggal masuk hingga tenggat tiap pesanan.</p>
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
          <div className="today-line" style={{ left: `${Math.max(18, pos(DEMO_TODAY))}%` }}>
            <span>Hari ini</span>
          </div>
          {sorted.map((o, i) => {
            const start = 18 + pos(o.received) * 0.82;
            const width = Math.max(4, (pos(o.deadline) - pos(o.received)) * 0.82);
            return (
              <div className="timeline-row" key={o.id}>
                <button className="timeline-name" onClick={() => navigate("detail", o.id)}>
                  <b>
                    <span>{i + 1}</span>
                    {o.customer}
                  </b>
                  <small>
                    {o.product} · {o.quantity} pcs
                  </small>
                </button>
                <div className="bar-area">
                  <div
                    className={`timeline-bar riskbar-${o.risk.toLowerCase()}`}
                    style={{ left: `${start - 18}%`, width: `${width}%` }}
                  >
                    <span>{Math.ceil(o.quantity / 12)} proses</span>
                  </div>
                </div>
                {daysUntil(o.deadline) < 0 && <span className="late-tag">Terlambat</span>}
                <SelectStatus compact value={o.status} onChange={(s) => onStatus(o.id, s)} />
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
