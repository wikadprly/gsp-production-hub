import { formatDate } from "@/lib/format";
import type { Order, Status } from "@/lib/types";
import { Icon } from "@/components/ui/icon";
import { DeadlineBadge, ProgressBar, RiskBadge } from "@/components/ui/badges";
import { SelectStatus } from "@/components/ui/page-title";

export function OrderTable({
  orders,
  onStatus,
  onOpen,
  onDelete,
}: {
  orders: Order[];
  onStatus: (id: string, s: Status) => void;
  onOpen: (id: string) => void;
  onDelete: (o: Order) => void;
}) {
  return (
    <div className="table-wrap">
      <table className="orders-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Pemesan</th>
            <th>Produk</th>
            <th>Jumlah</th>
            <th>Tenggat</th>
            <th>Status</th>
            <th>Skor Risiko</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.id} onClick={() => onOpen(o.id)}>
              <td>
                <span className="id-link">{o.id}</span>
              </td>
              <td>
                <b>{o.customer}</b>
              </td>
              <td>{o.product}</td>
              <td>
                <b>{o.quantity} pcs</b>
                <ProgressBar completed={o.quantity - o.remaining} total={o.quantity} />
                {o.details.length === o.quantity ? (
                  <small className="detail-complete">
                    Rincian {o.details.length}/{o.quantity}
                  </small>
                ) : (
                  <small className="detail-incomplete">
                    {o.details.length
                      ? `Rincian ${o.details.length}/${o.quantity}`
                      : "Rincian belum lengkap"}
                  </small>
                )}
              </td>
              <td>
                <span>{formatDate(o.deadline)}</span>
                <DeadlineBadge deadline={o.deadline} />
              </td>
              <td onClick={(e) => e.stopPropagation()}>
                <SelectStatus value={o.status} compact onChange={(s) => onStatus(o.id, s)} />
              </td>
              <td>
                {["Selesai", "Dikirim"].includes(o.status) ? (
                  <span className="no-risk">-</span>
                ) : (
                  <RiskBadge risk={o.risk} />
                )}
              </td>
              <td onClick={(e) => e.stopPropagation()}>
                <div className="row-actions">
                  <button onClick={() => onOpen(o.id)} aria-label={`Buka ${o.id}`}>
                    <Icon name="arrow" size={18} />
                  </button>
                  <button
                    className="delete-icon"
                    onClick={() => onDelete(o)}
                    aria-label={`Hapus ${o.id}`}
                  >
                    <Icon name="trash" size={17} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
