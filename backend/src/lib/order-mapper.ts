import {
  MessageIntent,
  OrderStatus,
  PaymentStatus,
  Prisma,
  RiskCategory,
  SleeveType,
} from "@prisma/client";
import type {
  DetailRow,
  MessageIntentLabel,
  Order,
  OrderHistoryItem,
  PaymentStatusLabel,
  Risk,
  RiskAssessmentItem,
  Status,
} from "./types";

export const STATUS_TO_LABEL: Record<OrderStatus, Status> = {
  PENGAJUAN: "Pengajuan",
  DITERIMA: "Diterima",
  PRODUKSI: "Produksi",
  SELESAI: "Selesai",
  DIKIRIM: "Dikirim",
};

export const LABEL_TO_STATUS: Record<Status, OrderStatus> = {
  Pengajuan: OrderStatus.PENGAJUAN,
  Diterima: OrderStatus.DITERIMA,
  Produksi: OrderStatus.PRODUKSI,
  Selesai: OrderStatus.SELESAI,
  Dikirim: OrderStatus.DIKIRIM,
};

export const RISK_TO_LABEL: Record<RiskCategory, Risk> = {
  RENDAH: "Rendah",
  SEDANG: "Sedang",
  TINGGI: "Tinggi",
};

export const PAYMENT_TO_LABEL: Record<PaymentStatus, PaymentStatusLabel> = {
  BELUM_BAYAR: "Belum Bayar",
  DP: "DP",
  LUNAS: "Lunas",
};

export const LABEL_TO_PAYMENT: Record<PaymentStatusLabel, PaymentStatus> = {
  "Belum Bayar": PaymentStatus.BELUM_BAYAR,
  DP: PaymentStatus.DP,
  Lunas: PaymentStatus.LUNAS,
};

export const SLEEVE_TO_LABEL: Record<SleeveType, "Pendek" | "Panjang"> = {
  PENDEK: "Pendek",
  PANJANG: "Panjang",
};

export const LABEL_TO_SLEEVE: Record<"Pendek" | "Panjang", SleeveType> = {
  Pendek: SleeveType.PENDEK,
  Panjang: SleeveType.PANJANG,
};

export const INTENT_TO_LABEL: Record<MessageIntent, MessageIntentLabel> = {
  PEMESANAN: "Pemesanan",
  TANYA_PRODUK: "Tanya Produk",
  KELUHAN: "Keluhan",
  LAINNYA: "Lainnya",
};

export const orderListInclude = {
  product: true,
  _count: { select: { items: true } },
  items: {
    where: { isCompleted: true },
    select: { id: true, isCompleted: true },
  },
} satisfies Prisma.OrderInclude;

export const orderDetailInclude = {
  product: true,
  items: { orderBy: { sortOrder: "asc" as const } },
  statusHistory: { orderBy: { changedAt: "asc" as const } },
  riskAssessments: { orderBy: { assessedAt: "desc" as const }, take: 8 },
  _count: { select: { items: true } },
} satisfies Prisma.OrderInclude;

type PrismaOrderListRecord = Prisma.OrderGetPayload<{ include: typeof orderListInclude }>;
type PrismaOrderDetailRecord = Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>;

function toIsoDate(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function buildOrderRiskRecommendation(
  status: OrderStatus,
  riskCategory: RiskCategory,
  requiresEmbroidery: boolean,
  remainingQty: number,
  batchSize: number,
): string {
  if (status === OrderStatus.SELESAI || status === OrderStatus.DIKIRIM) {
    return "Pesanan selesai; pantau pengiriman dan masa garansi revisi 5 hari.";
  }
  const batches = requiresEmbroidery ? Math.ceil(remainingQty / Math.max(1, batchSize)) : 0;
  if (riskCategory === RiskCategory.TINGGI) {
    return requiresEmbroidery
      ? `Prioritaskan segera di slot mesin bordir (${batches} batch @${batchSize} pcs) dan komunikasikan progres ke pemesan.`
      : "Jadwalkan pengerjaan prioritas hari ini untuk menghindari keterlambatan tenggat.";
  }
  if (riskCategory === RiskCategory.SEDANG) {
    return requiresEmbroidery
      ? `Siapkan bahan & antrean bordir (${batches} batch) agar tidak menumpuk mendekati tenggat.`
      : "Pantau progres harian dan pastikan desain/rincian ukuran sudah final.";
  }
  return "Jadwal aman; kerjakan sesuai urutan antrean reguler.";
}

export function mapOrderListItem(record: PrismaOrderListRecord): Order {
  return {
    id: record.orderCode,
    dbId: record.id,
    taskName: record.taskName,
    customer: record.customerName,
    customerContact: record.customerContact,
    product: record.product.name,
    productId: record.productId,
    requiresEmbroidery: record.product.requiresEmbroidery,
    embroideryBatchSize: record.product.embroideryBatchSize,
    unitPrice: record.unitPrice,
    paymentStatus: PAYMENT_TO_LABEL[record.paymentStatus],
    quantity: record.quantity,
    remaining: record.remainingQty,
    received: toIsoDate(record.receivedAt),
    deadline: toIsoDate(record.deadlineAt),
    estimatedDurationDays: record.estimatedDurationDays,
    estimatedRemainingDays: record.estimatedRemainingDays,
    status: STATUS_TO_LABEL[record.status],
    risk: RISK_TO_LABEL[record.riskCategory],
    riskScore: record.riskScore,
    riskReason: record.riskReason,
    riskAssessedAt: record.riskAssessedAt ? record.riskAssessedAt.toISOString() : null,
    riskRecommendation: buildOrderRiskRecommendation(
      record.status,
      record.riskCategory,
      record.product.requiresEmbroidery,
      record.remainingQty,
      record.product.embroideryBatchSize,
    ),
    design: record.designUrl || "",
    notes: record.notes || undefined,
    detailsCount: record._count.items,
    completedCount: record.items.filter((item) => item.isCompleted).length,
    details: [],
    history: [],
  };
}

export function mapOrderDetail(record: PrismaOrderDetailRecord): Order {
  const details: DetailRow[] = record.items.map((item) => ({
    id: item.id,
    name: item.recipientName,
    size: item.size,
    sleeve: SLEEVE_TO_LABEL[item.sleeve],
    nameTag: item.nameTag ?? "",
    logo: item.logoPosition ?? "Tanpa logo",
    extra: item.extra ?? "",
    notes: item.notes ?? "",
    uncertain: item.isUncertain,
    completed: item.isCompleted,
    completedAt: item.completedAt ? item.completedAt.toISOString() : null,
  }));

  const history: OrderHistoryItem[] = record.statusHistory.map((h) => ({
    id: h.id,
    from: h.fromStatus ? STATUS_TO_LABEL[h.fromStatus] : null,
    to: STATUS_TO_LABEL[h.toStatus],
    note: h.note,
    at: h.changedAt.toISOString(),
  }));

  const riskHistory: RiskAssessmentItem[] = record.riskAssessments.map((ra) => ({
    id: ra.id,
    score: ra.score,
    category: RISK_TO_LABEL[ra.category],
    reason: ra.reason,
    modelVersion: ra.modelVersion,
    estimatedRemainingDays: ra.estimatedRemainingDays,
    deadlineAtSnapshot: toIsoDate(ra.deadlineAtSnapshot),
    statusAtSnapshot: STATUS_TO_LABEL[ra.statusAtSnapshot],
    factors:
      ra.factors && typeof ra.factors === "object" && !Array.isArray(ra.factors)
        ? (ra.factors as Record<string, unknown>)
        : null,
    assessedAt: ra.assessedAt.toISOString(),
  }));

  return {
    ...mapOrderListItem(record),
    detailsCount: details.length,
    details,
    history,
    riskHistory,
  };
}
