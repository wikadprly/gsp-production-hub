"use client";

import { useApp } from "@/components/app-provider";
import { OrdersPage } from "@/components/pages/orders-page";

export default function OrdersRoute() {
  const { orders, navigate, statusChange, setDeleteOrder, orderPreset } = useApp();

  return (
    <OrdersPage
      orders={orders}
      navigate={navigate}
      onStatus={statusChange}
      onDelete={setDeleteOrder}
      preset={orderPreset}
    />
  );
}
