import { useState } from "react";
import { formatCurrency } from "@/lib/format";
import { finance, financeSummary } from "@/lib/finance";
import type { FinanceData, Order } from "@/lib/types";

export function FinanceCard({
  order,
  onFinance,
  notify,
}: {
  order: Order;
  onFinance: (id: string, finance: FinanceData) => void;
  notify: (message: string) => void;
}) {
  const empty = finance(0, 0, 0);
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState<FinanceData>(order.finance || empty);
  const summary = financeSummary({ ...order, finance: data });
  const update = (key: keyof FinanceData, value: string) =>
    setData((current) => ({ ...current, [key]: Number(value) }));
  return (
    <section className="card detail-card finance-card">
      <div className="card-heading">
        <div>
          <h2>Ringkasan Keuangan</h2>
          <p>Harga deal, biaya produksi, dan pembayaran.</p>
        </div>
        <button
          className="secondary-btn"
          onClick={() => {
            if (editing) {
              onFinance(order.id, data);
              notify("Data keuangan berhasil diperbarui");
            }
            setEditing((value) => !value);
          }}
        >
          {editing ? "Simpan Keuangan" : "Edit Keuangan"}
        </button>
      </div>
      <div className="finance-card-summary">
        <div>
          <span>Omzet</span>
          <b>{formatCurrency(summary.revenue)}</b>
        </div>
        <div>
          <span>Total HPP</span>
          <b>{formatCurrency(summary.cost)}</b>
        </div>
        <div className="profit">
          <span>Laba Kotor</span>
          <b>{formatCurrency(summary.profit)}</b>
        </div>
        <div>
          <span>Margin</span>
          <b>{summary.margin.toFixed(1)}%</b>
        </div>
      </div>
      {editing ? (
        <div className="finance-edit-grid">
          {(
            [
              ["pricePerItem", "Harga deal / pcs"],
              ["materialCost", "Bahan kain"],
              ["sewingCost", "Jahit"],
              ["decorationCost", "Bordir / sablon"],
              ["accessoriesCost", "Aksesori"],
              ["packingCost", "Packing"],
              ["otherCost", "Lain-lain"],
              ["downPayment", "DP"],
              ["paid", "Total dibayar"],
            ] as [keyof FinanceData, string][]
          ).map(([key, label]) => (
            <label key={key}>
              <span>{label}</span>
              <input
                type="number"
                min="0"
                value={data[key]}
                onChange={(event) => update(key, event.target.value)}
              />
            </label>
          ))}
        </div>
      ) : (
        <>
          <div className="cost-breakdown">
            <span>Bahan {formatCurrency(data.materialCost)}</span>
            <span>Jahit {formatCurrency(data.sewingCost)}</span>
            <span>Bordir/Sablon {formatCurrency(data.decorationCost)}</span>
            <span>Aksesori {formatCurrency(data.accessoriesCost)}</span>
            <span>Packing {formatCurrency(data.packingCost)}</span>
            <span>Lain-lain {formatCurrency(data.otherCost)}</span>
          </div>
          <div className="payment-summary">
            <span>
              Total dibayar <b>{formatCurrency(data.paid)}</b>
            </span>
            <span>
              Sisa pembayaran <b>{formatCurrency(Math.max(0, summary.remaining))}</b>
            </span>
          </div>
        </>
      )}
    </section>
  );
}
