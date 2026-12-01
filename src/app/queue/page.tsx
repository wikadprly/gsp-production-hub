"use client";

import { useApp } from "@/components/app-provider";
import { QueuePage } from "@/components/pages/queue-page";

export default function QueueRoute() {
  const { orders, statusChange, navigate } = useApp();

  return <QueuePage orders={orders} onStatus={statusChange} navigate={navigate} />;
}
