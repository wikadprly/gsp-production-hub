"use client";

import { useApp } from "@/components/app-provider";
import { Dashboard } from "@/components/pages/dashboard";

export default function DashboardRoute() {
  const { orders, navigate, loading, setOrderPreset, setAiDraft } = useApp();

  return (
    <Dashboard
      orders={orders}
      navigate={navigate}
      loading={loading}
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
