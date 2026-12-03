"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useApp } from "@/components/app-provider";
import { DetailPage } from "@/components/pages/detail-page";
import type { Order } from "@/lib/types";

export default function OrderDetailRoute() {
  const params = useParams<{ id: string }>();
  const {
    loggedIn,
    refreshKey,
    navigate,
    statusChange,
    setDeleteOrder,
    updateDetails,
    updateOrderMeta,
    notify,
  } = useApp();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loggedIn || !params.id) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(params.id)}`, {
          cache: "no-store",
        });
        if (!active) return;
        if (res.ok) {
          const data = (await res.json()) as { order: Order };
          setOrder(data.order);
        } else {
          setOrder(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loggedIn, params.id, refreshKey]);

  return (
    <DetailPage
      order={order}
      loading={loading && !order}
      navigate={navigate}
      onStatus={async (id, status) => {
        const updated = await statusChange(id, status);
        if (updated) setOrder(updated);
      }}
      onDelete={setDeleteOrder}
      onDetails={async (id, details) => {
        const updated = await updateDetails(id, details);
        if (updated) setOrder(updated);
      }}
      onPaymentStatus={async (id, paymentStatus) => {
        const updated = await updateOrderMeta(id, { paymentStatus });
        if (updated) setOrder(updated);
      }}
      notify={notify}
    />
  );
}
