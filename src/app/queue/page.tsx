"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { QueuePage } from "@/components/pages/queue-page";
import type { QueueResponse } from "@/lib/types";

export default function QueueRoute() {
  const { loggedIn, refreshKey, statusChange, navigate } = useApp();
  const [data, setData] = useState<QueueResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch("/api/queue?limit=40", { cache: "no-store" });
        if (active && res.ok) {
          setData((await res.json()) as QueueResponse);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [loggedIn, refreshKey]);

  return (
    <QueuePage
      data={data}
      loading={loading && !data}
      onStatus={statusChange}
      navigate={navigate}
    />
  );
}
