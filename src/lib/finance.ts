import type { FinanceData, Order } from "@/lib/types";

export const financeSummary = (order: Order) => {
  const data = order.finance;
  const revenue = (data?.pricePerItem || 0) * order.quantity;
  const cost = data
    ? data.materialCost +
      data.sewingCost +
      data.decorationCost +
      data.accessoriesCost +
      data.packingCost +
      data.otherCost
    : 0;
  const profit = revenue - cost;
  return {
    revenue,
    cost,
    profit,
    margin: revenue ? (profit / revenue) * 100 : 0,
    remaining: revenue - (data?.paid || 0),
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
