import type { DetailRow, Page, ProductItem } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { OrderForm } from "@/components/forms/order-form";

export function AddOrderPage({
  products,
  initial,
  onSave,
  navigate,
}: {
  products: ProductItem[];
  initial?: Partial<OrderFormValues> | null;
  onSave: (d: OrderFormValues, details: DetailRow[]) => Promise<unknown> | void;
  navigate: (p: Page) => void;
}) {
  return (
    <>
      <PageTitle
        title={initial?.customerId ? `Pesanan Baru · ${initial.customer}` : "Tambah Pesanan"}
      />
      <section className="card form-card">
        <div className="form-content">
          <OrderForm
            key={initial ? `${initial.customerId || ""}-${initial.product || ""}-${initial.quantity || ""}` : "blank"}
            initial={initial || undefined}
            products={products}
            onSave={onSave}
            onCancel={() => navigate("orders")}
          />
        </div>
      </section>
    </>
  );
}
