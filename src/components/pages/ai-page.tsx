import type { DetailRow, Page } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { AiPasteForm } from "@/components/forms/ai-paste-form";

export function AiPage({
  draft,
  onSave,
  navigate,
  notify,
}: {
  draft: string;
  onSave: (data: OrderFormValues, details: DetailRow[]) => void;
  navigate: (page: Page) => void;
  notify: (message: string, type?: "success" | "error") => void;
}) {
  return (
    <>
      <PageTitle
        title="Rapikan Pesanan dengan AI"
        subtitle="Ubah pesan WhatsApp atau file Excel menjadi data pesanan yang rapi."
      />
      <section className="card ai-page-card">
        <AiPasteForm
          key={draft}
          initialText={draft}
          standalone
          onSave={onSave}
          onCancel={() => navigate("dashboard")}
          onManual={() => navigate("add")}
          notify={notify}
        />
      </section>
    </>
  );
}
