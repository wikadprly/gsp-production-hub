import { formatCurrency } from "@/lib/format";
import { financeSummary } from "@/lib/finance";
import type { Order, Page } from "@/lib/types";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";

export function FinancePage({
  orders,
  navigate,
}: {
  orders: Order[];
  navigate: (page: Page, id?: string) => void;
}) {
  const totals = orders.reduce(
    (result, order) => {
      const summary = financeSummary(order);
      return {
        revenue: result.revenue + summary.revenue,
        cost: result.cost + summary.cost,
        profit: result.profit + summary.profit,
        remaining: result.remaining + Math.max(0, summary.remaining),
      };
    },
    { revenue: 0, cost: 0, profit: 0, remaining: 0 },
  );
  const margin = totals.revenue ? (totals.profit / totals.revenue) * 100 : 0;
  return (
    <>
      <PageTitle
        title="Keuangan"
        subtitle="Pantau omzet, biaya produksi, dan laba kotor setiap pesanan."
      />
      <div className="finance-stats">
        <div className="card">
          <span>Omzet</span>
          <b>{formatCurrency(totals.revenue)}</b>
          <small>Total harga deal</small>
        </div>
        <div className="card">
          <span>Total HPP</span>
          <b>{formatCurrency(totals.cost)}</b>
          <small>Biaya produksi langsung</small>
        </div>
        <div className="card profit">
          <span>Laba Kotor</span>
          <b>{formatCurrency(totals.profit)}</b>
          <small>Margin {margin.toFixed(1)}%</small>
        </div>
        <div className="card warning">
          <span>Belum Dibayar</span>
          <b>{formatCurrency(totals.remaining)}</b>
          <small>Sisa pembayaran customer</small>
        </div>
      </div>
      <section className="card table-card">
        <div className="card-heading">
          <div>
            <h2>Keuangan per Pesanan</h2>
            <p>Harga deal dan biaya produksi langsung.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="finance-table">
            <thead>
              <tr>
                <th>Pesanan</th>
                <th>Omzet</th>
                <th>HPP</th>
                <th>Laba Kotor</th>
                <th>Margin</th>
                <th>Pembayaran</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => {
                const summary = financeSummary(order);
                const paid = order.finance?.paid || 0;
                return (
                  <tr key={order.id} onClick={() => navigate("detail", order.id)}>
                    <td>
                      <b>{order.customer}</b>
                      <small>
                        {order.id} · {order.product}
                      </small>
                    </td>
                    <td>{formatCurrency(summary.revenue)}</td>
                    <td>{formatCurrency(summary.cost)}</td>
                    <td>
                      <b className={summary.profit >= 0 ? "profit-text" : "loss-text"}>
                        {formatCurrency(summary.profit)}
                      </b>
                    </td>
                    <td>{summary.margin.toFixed(1)}%</td>
                    <td>
                      <span
                        className={`payment-badge ${paid >= summary.revenue ? "paid" : paid > 0 ? "partial" : "unpaid"}`}
                      >
                        {paid >= summary.revenue
                          ? "Lunas"
                          : paid > 0
                            ? `Kurang ${formatCurrency(summary.remaining)}`
                            : "Belum dibayar"}
                      </span>
                    </td>
                    <td>
                      <Icon name="arrow" size={17} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
