import type { DetailRow, Order, Status } from "./types";

export function isValidHttpUrl(value: string | null | undefined): boolean {
  if (!value || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function getNextManualStatus(status: Status): Status | null {
  if (status === "Pengajuan") return "Diterima";
  if (status === "Diterima") return "Produksi";
  if (status === "Produksi") return "Selesai";
  return null;
}

export function validateDetailsSync(
  quantity: number,
  details: DetailRow[],
): { valid: boolean; message: string | null } {
  if (details.length === 0) return { valid: true, message: null };

  for (let i = 0; i < details.length; i += 1) {
    if (!details[i].name.trim()) {
      return { valid: false, message: `Nama baris #${i + 1} wajib diisi.` };
    }
    if (!details[i].size.trim()) {
      return { valid: false, message: `Ukuran baris #${i + 1} wajib diisi.` };
    }
  }

  if (quantity > 0 && details.length !== quantity) {
    return {
      valid: false,
      message: `Jumlah rincian (${details.length} item) belum sesuai dengan total pesanan (${quantity} pcs).`,
    };
  }

  return { valid: true, message: null };
}

export function evaluateNextStatusGuard(order: Order): {
  nextStatus: Status | null;
  allowed: boolean;
  blockers: string[];
} {
  const nextStatus = getNextManualStatus(order.status);
  if (!nextStatus) {
    return { nextStatus: null, allowed: false, blockers: [] };
  }

  const blockers: string[] = [];

  if (order.status === "Pengajuan" && nextStatus === "Diterima") {
    if (!order.customer.trim() || !order.product.trim() || order.quantity <= 0) {
      blockers.push("Data pesanan belum lengkap");
    }
    if (!order.unitPrice || order.unitPrice <= 0) {
      blockers.push("Harga/pcs > Rp0");
    }
    if (order.deadline < order.received) {
      blockers.push("Tenggat < tanggal masuk");
    }
    if (order.paymentStatus === "Belum Bayar") {
      blockers.push("Pembayaran minimal DP / Lunas");
    }
  }

  if (order.status === "Diterima" && nextStatus === "Produksi") {
    const detailCount = order.details.length > 0 ? order.details.length : order.detailsCount;
    if (detailCount !== order.quantity) {
      blockers.push(`Rincian ${detailCount}/${order.quantity} item`);
    }
    if (order.details.length > 0) {
      const invalid = order.details.some((d) => !d.name.trim() || !d.size.trim());
      if (invalid) blockers.push("Nama & ukuran wajib terisi");
    }
    if (!isValidHttpUrl(order.design)) {
      blockers.push("Tautan desain URL valid");
    }
  }

  if (order.status === "Produksi" && nextStatus === "Selesai") {
    const detailCount = order.details.length > 0 ? order.details.length : order.detailsCount;
    const completedCount =
      order.details.length > 0
        ? order.details.filter((d) => d.completed).length
        : order.completedCount;
    if (detailCount !== order.quantity) {
      blockers.push(`Rincian ${detailCount}/${order.quantity} item`);
    } else if (completedCount < order.quantity) {
      blockers.push(`Selesai ${completedCount}/${order.quantity} item`);
    }
  }

  return {
    nextStatus,
    allowed: blockers.length === 0,
    blockers,
  };
}

export function evaluateShipmentGuard(order: Order): {
  producedCount: number;
  maxShippable: number;
  remainingShipment: number;
  blocker: string | null;
} {
  const remainingShipment = Math.max(0, order.quantity - order.shippedQty);
  const detailCount = order.details.length > 0 ? order.details.length : order.detailsCount;
  const completedCount =
    order.details.length > 0
      ? order.details.filter((d) => d.completed).length
      : order.completedCount;

  const producedCount =
    detailCount > 0
      ? completedCount
      : order.status === "Selesai" || order.status === "Dikirim"
        ? order.quantity
        : 0;

  if (remainingShipment <= 0) {
    return { producedCount, maxShippable: 0, remainingShipment: 0, blocker: null };
  }

  if (order.status === "Pengajuan" || order.status === "Diterima") {
    return {
      producedCount,
      maxShippable: 0,
      remainingShipment,
      blocker: "Belum masuk Produksi",
    };
  }

  const readyToShip = Math.max(0, producedCount - order.shippedQty);
  const maxShippable = Math.min(remainingShipment, readyToShip);

  if (maxShippable <= 0) {
    return {
      producedCount,
      maxShippable: 0,
      remainingShipment,
      blocker: `Siap kirim 0 pcs (${producedCount}/${order.quantity} selesai)`,
    };
  }

  return { producedCount, maxShippable, remainingShipment, blocker: null };
}
