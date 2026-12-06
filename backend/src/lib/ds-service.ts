import axios from "axios";
import { OrderStatus, RiskCategory } from "@prisma/client";
import { env } from "../config/env";
import { serviceUnavailable } from "./http-error";
import type { DsRecommendation, Order, ServiceMode } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKLY_EMBROIDERY_CAPACITY_BATCHES = 5;

export type RiskCalculationInput = {
  status: OrderStatus;
  quantity: number;
  remainingQty: number;
  deadlineAt: Date;
  assessedAt?: Date;
  estimatedDurationDays: number;
  estimatedRemainingDays: number;
  requiresEmbroidery: boolean;
  embroideryBatchSize: number;
};

export type RiskCalculationResult = {
  score: number;
  category: RiskCategory;
  reason: string;
  modelVersion: string;
  serviceMode: ServiceMode;
  serviceNotice: string | null;
  factors: {
    daysToDeadline: number;
    estimatedDurationDays: number;
    estimatedRemainingDays: number;
    quantity: number;
    remainingQty: number;
    embroideryBatches: number;
  };
};

export function estimateDurationDaysForProduct(
  quantity: number,
  defaultMinDays: number | null,
  defaultMaxDays: number | null,
): number {
  const minDays = defaultMinDays ?? 5;
  const maxDays = defaultMaxDays ?? 14;
  if (quantity <= 24) return minDays;
  if (quantity >= 200) return maxDays;
  const ratio = (quantity - 24) / (200 - 24);
  return Math.max(1, Math.round(minDays + ratio * (maxDays - minDays)));
}

export function estimateRemainingDaysByStatus(
  status: OrderStatus,
  estimatedDurationDays: number,
  currentRemainingDays?: number,
): number {
  if (status === OrderStatus.SELESAI || status === OrderStatus.DIKIRIM) return 0;
  if (status === OrderStatus.PENGAJUAN || status === OrderStatus.DITERIMA) {
    return Math.max(1, estimatedDurationDays);
  }
  if (
    currentRemainingDays &&
    currentRemainingDays > 0 &&
    currentRemainingDays < estimatedDurationDays
  ) {
    return currentRemainingDays;
  }
  return Math.max(1, Math.round(estimatedDurationDays * 0.65));
}

export function computeRemainingQtyByStatus(
  status: OrderStatus,
  quantity: number,
  estimatedDurationDays: number,
  estimatedRemainingDays: number,
): number {
  if (status === OrderStatus.SELESAI || status === OrderStatus.DIKIRIM) return 0;
  if (status === OrderStatus.PENGAJUAN || status === OrderStatus.DITERIMA) return quantity;
  if (estimatedDurationDays <= 0) return quantity;
  const ratio = Math.min(1, Math.max(0, estimatedRemainingDays / estimatedDurationDays));
  return Math.max(1, Math.min(quantity, Math.round(quantity * ratio)));
}

export function calculateBaselineRisk(
  input: RiskCalculationInput,
  serviceNotice: string | null = null,
): RiskCalculationResult {
  const assessedAt = input.assessedAt ?? new Date();
  const assessedUtc = Date.UTC(
    assessedAt.getUTCFullYear(),
    assessedAt.getUTCMonth(),
    assessedAt.getUTCDate(),
  );
  const deadlineUtc = Date.UTC(
    input.deadlineAt.getUTCFullYear(),
    input.deadlineAt.getUTCMonth(),
    input.deadlineAt.getUTCDate(),
  );
  const daysToDeadline = Math.round((deadlineUtc - assessedUtc) / DAY_MS);
  const batchSize = Math.max(1, input.embroideryBatchSize || 12);
  const embroideryBatches = input.requiresEmbroidery
    ? Math.ceil(input.remainingQty / batchSize)
    : 0;

  if (input.status === OrderStatus.SELESAI || input.status === OrderStatus.DIKIRIM) {
    return {
      score: 0,
      category: RiskCategory.RENDAH,
      reason:
        input.status === OrderStatus.DIKIRIM
          ? "Pesanan sudah selesai dan dikirim ke pelanggan."
          : "Pesanan sudah selesai diproduksi.",
      modelVersion: "ds-baseline-v1",
      serviceMode: "fallback",
      serviceNotice,
      factors: {
        daysToDeadline,
        estimatedDurationDays: input.estimatedDurationDays,
        estimatedRemainingDays: 0,
        quantity: input.quantity,
        remainingQty: 0,
        embroideryBatches: 0,
      },
    };
  }

  // Formula tervalidasi tim Data Science (selaras dengan Data_Dummy_GSP_Apparel.xlsx):
  // ROUND(MAX(0, MIN(100, 50 + 50 * (M - (F - L)) / M)), 0)
  const remDays = Math.max(1, input.estimatedRemainingDays);
  const rawScore = 50 + (50 * (remDays - daysToDeadline)) / remDays;
  const score = Math.round(Math.max(0, Math.min(100, rawScore)));
  const category =
    score <= 33 ? RiskCategory.RENDAH : score <= 66 ? RiskCategory.SEDANG : RiskCategory.TINGGI;

  const embroideryText = input.requiresEmbroidery
    ? ` (estimasi ${embroideryBatches} proses bordir @${batchSize} pcs)`
    : "";

  const reason =
    daysToDeadline < 0
      ? `Tenggat terlewati ${Math.abs(daysToDeadline)} hari, sisa ${input.remainingQty} pcs, estimasi sisa pengerjaan ${remDays} hari${embroideryText}.`
      : daysToDeadline === 0
        ? `Tenggat jatuh hari ini, sisa ${input.remainingQty} pcs, estimasi sisa pengerjaan ${remDays} hari${embroideryText}.`
        : `Tenggat ${daysToDeadline} hari lagi, sisa ${input.remainingQty} pcs, estimasi sisa pengerjaan ${remDays} hari${embroideryText}.`;

  return {
    score,
    category,
    reason,
    modelVersion: "ds-baseline-v1",
    serviceMode: "fallback",
    serviceNotice,
    factors: {
      daysToDeadline,
      estimatedDurationDays: input.estimatedDurationDays,
      estimatedRemainingDays: remDays,
      quantity: input.quantity,
      remainingQty: input.remainingQty,
      embroideryBatches,
    },
  };
}

/**
 * Memanggil layanan Data Science eksternal (FastAPI /risk-score) menggunakan Axios.
 * Jika layanan tidak tersedia:
 * - AI_STRICT_MODE=true -> melempar error 503 terstruktur.
 * - AI_STRICT_MODE=false -> fallback otomatis ke model baseline lokal dengan pemberitahuan jelas.
 */
export async function evaluateOrderRisk(
  input: RiskCalculationInput,
  options?: { strict?: boolean },
): Promise<RiskCalculationResult> {
  const strict = options?.strict ?? env.dsStrictMode;

  if (env.dsServiceUrl) {
    try {
      const response = await axios.post<{
        score?: number;
        category?: string;
        reason?: string;
        model_version?: string;
      }>(
        `${env.dsServiceUrl}/risk-score`,
        {
          status: input.status,
          quantity: input.quantity,
          remaining_qty: input.remainingQty,
          deadline: input.deadlineAt.toISOString().slice(0, 10),
          estimated_duration_days: input.estimatedDurationDays,
          estimated_remaining_days: input.estimatedRemainingDays,
          requires_embroidery: input.requiresEmbroidery,
          embroidery_batch_size: input.embroideryBatchSize,
        },
        {
          timeout: 5000,
          headers: { "Content-Type": "application/json" },
        },
      );

      const data = response.data;
      if (typeof data?.score === "number") {
        const fallback = calculateBaselineRisk(input);
        const score = Math.round(Math.max(0, Math.min(100, data.score)));
        const catRaw = (data.category ?? "").toUpperCase();
        const category =
          catRaw === "TINGGI"
            ? RiskCategory.TINGGI
            : catRaw === "SEDANG"
              ? RiskCategory.SEDANG
              : catRaw === "RENDAH"
                ? RiskCategory.RENDAH
                : score <= 33
                  ? RiskCategory.RENDAH
                  : score <= 66
                    ? RiskCategory.SEDANG
                    : RiskCategory.TINGGI;

        return {
          ...fallback,
          score,
          category,
          reason: data.reason || fallback.reason,
          modelVersion: data.model_version || "fastapi-ds-model",
          serviceMode: "live",
          serviceNotice: null,
        };
      }
    } catch (err) {
      const detail = axios.isAxiosError(err)
        ? err.code === "ECONNABORTED"
          ? "timeout"
          : err.response?.status
            ? `HTTP ${err.response.status}`
            : err.message
        : "gangguan tidak terduga";

      if (strict) {
        throw serviceUnavailable(
          "DS_SERVICE_UNAVAILABLE",
          `Layanan prediksi risiko Data Science sedang tidak dapat diakses (${detail}). Silakan coba beberapa saat lagi.`,
        );
      }

      return calculateBaselineRisk(
        input,
        `Layanan Data Science eksternal sedang tidak aktif (${detail}); skor dihitung menggunakan model baseline lokal.`,
      );
    }
  }

  return calculateBaselineRisk(
    input,
    "Menggunakan model baseline risiko lokal (ds-baseline-v1). Konfigurasikan DS_SERVICE_URL di backend untuk memakai model FastAPI eksternal.",
  );
}

export function buildDsRecommendations(params: {
  highRiskCount: number;
  overdueCount: number;
  approachingCount: number;
  activeEmbroideryBatches: number;
  topOrder?: Order;
}): DsRecommendation[] {
  const recs: DsRecommendation[] = [];

  if (params.topOrder && params.topOrder.risk === "Tinggi") {
    recs.push({
      id: "top-priority",
      level: "high",
      title: `Dahulukan ${params.topOrder.id} (${params.topOrder.customer})`,
      description:
        params.topOrder.riskReason ||
        `Skor risiko ${params.topOrder.riskScore}/100 untuk ${params.topOrder.product} (${params.topOrder.remaining} pcs tersisa).`,
      metric: `Skor ${params.topOrder.riskScore}/100`,
      actionOrderId: params.topOrder.id,
    });
  }

  if (params.activeEmbroideryBatches > WEEKLY_EMBROIDERY_CAPACITY_BATCHES) {
    recs.push({
      id: "embroidery-bottleneck",
      level: "high",
      title: "Antrean Mesin Bordir Melebihi Kapasitas",
      description: `Terdapat estimasi ${params.activeEmbroideryBatches.toLocaleString("id-ID")} proses bordir aktif (@12 pcs/proses). Pertimbangkan penjadwalan shift tambahan atau pecah batch prioritas untuk pesanan berisiko tinggi.`,
      metric: `${params.activeEmbroideryBatches} batch`,
    });
  }

  if (params.overdueCount > 0) {
    recs.push({
      id: "overdue-followup",
      level: "medium",
      title: `${params.overdueCount.toLocaleString("id-ID")} Pesanan Melewati Tenggat`,
      description:
        "Segera konfirmasi ulang estimasi pengiriman ke pelanggan untuk meminimalkan komplain dan evaluasi ulang prioritas antrean.",
      metric: `${params.overdueCount} terlambat`,
    });
  }

  if (params.approachingCount > 0) {
    recs.push({
      id: "approaching-deadline",
      level: "info",
      title: `${params.approachingCount.toLocaleString("id-ID")} Pesanan Mendekati Tenggat (≤ H-3)`,
      description:
        "Pastikan kelengkapan rincian ukuran, bahan, dan tautan desain Google Drive sebelum masuk tahap jahit/bordir.",
      metric: `${params.approachingCount} pesanan`,
    });
  }

  if (recs.length === 0) {
    recs.push({
      id: "healthy-queue",
      level: "info",
      title: "Kapasitas Produksi Terkendali",
      description:
        "Tidak ada pesanan berisiko tinggi yang mendesak saat ini. Lanjutkan pengerjaan sesuai urutan tenggat terdekat.",
    });
  }

  return recs;
}
