"use client";

import { useApp } from "@/components/app-provider";
import { OrdersPage } from "@/components/pages/orders-page";

export default function OrdersRoute() {
  const { refreshKey, navigate, statusChange, setDeleteOrder, orderPreset, setOrderPreset } =
    useApp();

  return (
    <OrdersPage
      refreshKey={refreshKey}
      navigate={navigate}
      onStatus={statusChange}
      onDelete={setDeleteOrder}
      preset={orderPreset}
      onClearPreset={() => setOrderPreset(null)}
    />
  );
}
