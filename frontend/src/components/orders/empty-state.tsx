import type { Page } from "@/lib/types";
import { Icon } from "@/components/ui/icon";

export function EmptyState({ navigate }: { navigate: (p: Page) => void }) {
  return (
    <div className="empty-state">
      <span>
        <Icon name="box" size={30} />
      </span>
      <h3>Belum ada pesanan</h3>
      <p>Tambahkan pesanan pertama untuk mulai mengatur produksi.</p>
      <button className="primary-btn" onClick={() => navigate("add")}>
        <Icon name="plus" />
        Tambah Pesanan
      </button>
    </div>
  );
}
