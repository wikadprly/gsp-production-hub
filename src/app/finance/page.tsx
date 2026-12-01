"use client";

import { useApp } from "@/components/app-provider";
import { FinancePage } from "@/components/pages/finance-page";

export default function FinanceRoute() {
  const { orders, navigate } = useApp();

  return <FinancePage orders={orders} navigate={navigate} />;
}
