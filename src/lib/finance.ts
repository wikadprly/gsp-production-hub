import type { FinanceData, Order } from "@/lib/types";

export const financeSummary = (order: Order) => {
  const data = order.finance;
  const unitPrice = data?.pricePerItem ?? order.unitPrice ?? 0;
  const revenue = unitPrice * order.quantity;
  const cost = data
    ? data.materialCost +
      data.sewingCost +
      data.decorationCost +
      data.accessoriesCost +
      data.packingCost +
      data.otherCost
    : 0;
  const profit = revenue - cost;
  const paid =
    data?.paid ??
    (order.paymentStatus === "Lunas"
      ? revenue
      : order.paymentStatus === "DP"
        ? Math.round(revenue * 0.5)
        : 0);
  return {
    revenue,
    cost,
    profit,
    margin: revenue ? (profit / revenue) * 100 : 0,
    remaining: revenue - paid,
  };
};

export const finance = (
  pricePerItem: number,
  totalCost: number,
  downPayment: number,
  paid = downPayment,
): FinanceData => ({
  pricePerItem,
  materialCost: Math.round(totalCost * 0.55),
  sewingCost: Math.round(totalCost * 0.2),
  decorationCost: Math.round(totalCost * 0.12),
  accessoriesCost: Math.round(totalCost * 0.05),
  packingCost: Math.round(totalCost * 0.03),
  otherCost: Math.round(totalCost * 0.05),
  downPayment,
  paid,
});
