"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/app-provider";
import { Dashboard } from "@/components/pages/dashboard";
import type { DashboardResponse } from "@/lib/types";

export default function DashboardRoute() {
  const { loggedIn, refreshKey, navigate, setOrderPreset, setAiDraft } = useApp();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loggedIn) return;
    let active = true;
    setLoading(true);
    (async () => {
      try {
        const res = await fetch("/api/dashboard", { cache: "no-store" });
        if (active && res.ok) {
          setData((await res.json()) as DashboardResponse);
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
    <Dashboard
      data={data}
      navigate={navigate}
      loading={loading && !data}
      onFilter={(filter) => {
        setOrderPreset(filter);
        navigate("orders");
      }}
      onAi={(draft = "") => {
        setAiDraft(draft);
        navigate("ai");
      }}
    />
  );
}
