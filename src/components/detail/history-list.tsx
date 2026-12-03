import type { Order } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function HistoryList({ history }: { history: Order["history"] }) {
  return (
    <section className="card detail-card history-card">
      <div className="card-heading">
        <div>
          <h2>Riwayat Status</h2>
          <p>Catatan perubahan tahapan produksi.</p>
        </div>
      </div>
      <div className="history-list">
        {[...history].reverse().map((item, index) => {
          const date = new Date(item.at);
          return (
            <div key={item.id ?? `${item.at}-${index}`}>
              <span>
                <Icon name="check" size={15} />
              </span>
              <p>
                <b>{item.from ? `${item.from} → ${item.to}` : `Pesanan dibuat · ${item.to}`}</b>
                {item.note && (
                  <small style={{ display: "block", color: "#475569", marginTop: "2px" }}>
                    {item.note}
                  </small>
                )}
                <small>
                  {new Intl.DateTimeFormat("id-ID", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                    .format(date)
                    .replace(".", ":")}
                </small>
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
