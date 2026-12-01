"use client";

import { useApp } from "@/components/app-provider";
import { AiPage } from "@/components/pages/ai-page";

export default function AiRoute() {
  const { aiDraft, saveOrder, navigate, notify } = useApp();

  return (
    <AiPage
      draft={aiDraft}
      onSave={(data, details) => saveOrder(data, details, true)}
      navigate={navigate}
      notify={notify}
    />
  );
}
