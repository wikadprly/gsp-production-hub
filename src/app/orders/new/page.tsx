"use client";

import { useApp } from "@/components/app-provider";
import { AddOrderPage } from "@/components/pages/add-order-page";

export default function NewOrderRoute() {
  const { products, saveOrder, navigate } = useApp();

  return (
    <AddOrderPage
      products={products}
      onSave={(data, details) => saveOrder(data, details, true)}
      navigate={navigate}
    />
  );
}
