"use client";

import { useApp } from "@/components/app-provider";
import { AddOrderPage } from "@/components/pages/add-order-page";

export default function NewOrderRoute() {
  const { saveOrder, navigate } = useApp();

  return <AddOrderPage onSave={saveOrder} navigate={navigate} />;
}
