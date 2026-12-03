"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { FinancePage } from "@/components/pages/finance-page";
import type { Order, OrdersListResponse } from "@/lib/types";

export default function FinanceRoute() {
  const { loggedIn, refreshKey, navigate } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    (async () => {
      const res = await fetch("/api/orders?page=1&pageSize=50&sort=newest", { cache: "no-store" });
      if (active && res.ok) {
        const json = (await res.json()) as OrdersListResponse;
        setOrders(json.items);
      }
    })();
    return () => {
      active = false;
    };
  }, [loggedIn, refreshKey]);

  return <FinancePage orders={orders} navigate={navigate} />;
}
