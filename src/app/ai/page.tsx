"use client";

import { useApp } from "@/components/app-provider";
import { AiPage } from "@/components/pages/ai-page";

export default function AiRoute() {
  const { aiDraft, products, saveOrder, navigate, notify } = useApp();

  return (
    <AiPage
      draft={aiDraft}
      products={products}
      onSave={(data, details) => saveOrder(data, details, true)}
      navigate={navigate}
      notify={notify}
    />
  );
}
