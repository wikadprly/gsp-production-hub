import { OrderStatus, PaymentStatus } from "@prisma/client";

export type OrderTransitionCheckInput = {
  status: OrderStatus;
  customerName: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  receivedAt: Date;
  deadlineAt: Date;
  paymentStatus: PaymentStatus;
  designUrl: string | null;
  shippedQty: number;
  items: Array<{
    recipientName: string;
    size: string;
    isCompleted: boolean;
  }>;
};

export function isValidHttpUrl(value: string | null | undefined): boolean {
  if (!value || !value.trim()) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateDetailRowsSync(
  quantity: number,
  details: Array<{ name: string; size: string }>,
): string | null {
  if (details.length === 0) return null;

  for (let i = 0; i < details.length; i += 1) {
    const row = details[i];
    if (!row.name?.trim()) {
      return `Nama pada baris rincian ke-${i + 1} wajib diisi.`;
    }
    if (!row.size?.trim()) {
      return `Ukuran pada baris rincian ke-${i + 1} wajib diisi.`;
    }
  }

  if (details.length !== quantity) {
    return `Jumlah rincian (${details.length} item) belum sesuai dengan total pesanan (${quantity} pcs).`;
  }

  return null;
}

export function getProducedCompletedCount(input: {
  status: OrderStatus;
  quantity: number;
  items: Array<{ isCompleted: boolean }>;
}): number {
  if (input.items.length > 0) {
    return input.items.filter((i) => i.isCompleted).length;
  }
  if (input.status === OrderStatus.SELESAI || input.status === OrderStatus.DIKIRIM) {
    return input.quantity;
  }
  return 0;
}

export function getMaxShippableQty(input: {
  status: OrderStatus;
  quantity: number;
  shippedQty: number;
  items: Array<{ isCompleted: boolean }>;
}): { maxShippable: number; producedCount: number; remainingShipment: number; reason: string | null } {
  const remainingShipment = Math.max(0, input.quantity - input.shippedQty);
  const producedCount = getProducedCompletedCount(input);

  if (remainingShipment <= 0) {
    return {
      maxShippable: 0,
      producedCount,
      remainingShipment: 0,
      reason: "Seluruh pesanan sudah terkirim.",
    };
  }

  if (input.status === OrderStatus.PENGAJUAN || input.status === OrderStatus.DITERIMA) {
    return {
      maxShippable: 0,
      producedCount,
      remainingShipment,
      reason: "Pesanan belum masuk tahap produksi.",
    };
  }

  const readyToShip = Math.max(0, producedCount - input.shippedQty);
  const maxShippable = Math.min(remainingShipment, readyToShip);

  if (maxShippable <= 0) {
    return {
      maxShippable: 0,
      producedCount,
      remainingShipment,
      reason: `Belum ada item selesai produksi yang siap dikirim (${producedCount}/${input.quantity} selesai, ${input.shippedQty} sudah dikirim).`,
    };
  }

  return { maxShippable, producedCount, remainingShipment, reason: null };
}

/**
 * Validasi ketat transisi status manual (PATCH /api/v1/orders/:id/status).
 * Aturan:
 * - Tidak boleh lompat tahap (harus berurutan 1 tahap).
 * - DIKIRIM_SEBAGIAN & DIKIRIM tidak boleh dipilih manual — hanya lewat Catat Pengiriman.
 * - Setiap tahap memeriksa syarat objektif data & progres rincian.
 */
export function validateManualStatusTransition(
  order: OrderTransitionCheckInput,
  nextStatus: OrderStatus,
): string | null {
  if (nextStatus === order.status) return null;

  if (nextStatus === OrderStatus.DIKIRIM_SEBAGIAN || nextStatus === OrderStatus.DIKIRIM) {
    return "Status pengiriman tidak dapat diubah manual. Gunakan fitur Catat Pengiriman.";
  }

  const allowedNext: Partial<Record<OrderStatus, OrderStatus>> = {
    [OrderStatus.PENGAJUAN]: OrderStatus.DITERIMA,
    [OrderStatus.DITERIMA]: OrderStatus.PRODUKSI,
    [OrderStatus.PRODUKSI]: OrderStatus.SELESAI,
  };

  if (allowedNext[order.status] !== nextStatus) {
    return `Transisi status tidak diizinkan (${order.status} → ${nextStatus}). Perubahan status wajib berurutan tanpa melompati tahap.`;
  }

  if (order.status === OrderStatus.PENGAJUAN && nextStatus === OrderStatus.DITERIMA) {
    if (!order.customerName.trim() || !order.productId || order.quantity <= 0 || order.unitPrice <= 0) {
      return "Data pemesan, produk, jumlah (> 0), dan harga (> 0) harus lengkap sebelum diterima.";
    }
    if (order.deadlineAt < order.receivedAt) {
      return "Tenggat tidak boleh lebih awal dari tanggal masuk.";
    }
    if (order.paymentStatus === PaymentStatus.BELUM_BAYAR) {
      return "Minimal status pembayaran DP atau Lunas diperlukan sebelum masuk tahap Diterima.";
    }
    return null;
  }

  if (order.status === OrderStatus.DITERIMA && nextStatus === OrderStatus.PRODUKSI) {
    if (order.items.length !== order.quantity) {
      return `Rincian per orang wajib lengkap 100% (${order.items.length}/${order.quantity} item) sebelum masuk Produksi.`;
    }
    const invalidRowIdx = order.items.findIndex(
      (item) => !item.recipientName.trim() || !item.size.trim(),
    );
    if (invalidRowIdx !== -1) {
      return `Rincian baris ke-${invalidRowIdx + 1} belum memiliki nama atau ukuran yang valid.`;
    }
    if (!isValidHttpUrl(order.designUrl)) {
      return "Tautan desain Google Drive (URL valid) wajib diisi sebelum masuk Produksi.";
    }
    return null;
  }

  if (order.status === OrderStatus.PRODUKSI && nextStatus === OrderStatus.SELESAI) {
    if (order.items.length !== order.quantity) {
      return `Rincian per orang wajib lengkap (${order.items.length}/${order.quantity} item) sebelum menandai Selesai.`;
    }
    const completedCount = order.items.filter((i) => i.isCompleted).length;
    if (completedCount < order.quantity) {
      return `Seluruh rincian wajib selesai (${completedCount}/${order.quantity} selesai) sebelum mengubah status ke Selesai.`;
    }
    return null;
  }

  return "Transisi status tidak valid.";
}
