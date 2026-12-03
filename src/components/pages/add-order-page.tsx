import type { DetailRow, Page, ProductItem } from "@/lib/types";
import type { OrderFormValues } from "@/lib/order-form";
import { PageTitle } from "@/components/ui/page-title";
import { Icon } from "@/components/ui/icon";
import { OrderForm } from "@/components/forms/order-form";

export function AddOrderPage({
  products,
  onSave,
  navigate,
}: {
  products: ProductItem[];
  onSave: (d: OrderFormValues, details: DetailRow[]) => Promise<unknown> | void;
  navigate: (p: Page) => void;
}) {
  return (
    <>
      <PageTitle
        title="Tambah Pesanan"
        subtitle="Masukkan data pesanan baru. Skor risiko keterlambatan akan dihitung otomatis saat disimpan."
      />
      <section className="card form-card">
        <div className="manual-form-heading">
          <span>
            <Icon name="box" />
          </span>
          <div>
            <h2>Data Pesanan</h2>
            <p>Isi informasi utama pesanan secara manual.</p>
          </div>
        </div>
        <div className="form-content">
          <OrderForm products={products} onSave={onSave} onCancel={() => navigate("orders")} />
        </div>
      </section>
    </>
  );
}
