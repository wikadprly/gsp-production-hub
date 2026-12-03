import type { DetailRow, Page, ProductItem } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { AiPasteForm } from "@/components/forms/ai-paste-form";

export function AiPage({
  draft,
  products,
  onSave,
  navigate,
  notify,
}: {
  draft: string;
  products: ProductItem[];
  onSave: (data: OrderFormValues, details: DetailRow[]) => Promise<unknown> | void;
  navigate: (page: Page) => void;
  notify: (message: string, type?: "success" | "error") => void;
}) {
  return (
    <>
      <PageTitle
        title="Rapikan Pesanan dengan AI"
        subtitle="Klasifikasi intent pesan dan ubah chat WhatsApp/CSV menjadi data pesanan terstruktur."
      />
      <section className="card ai-page-card">
        <AiPasteForm
          key={draft}
          initialText={draft}
          products={products}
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
