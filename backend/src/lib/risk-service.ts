import axios from "axios";
import { OrderStatus, RiskCategory } from "@prisma/client";
import { env } from "../config/env";
import { serviceUnavailable } from "./http-error";
import type { DsRecommendation, Order, ServiceMode } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKLY_EMBROIDERY_CAPACITY_BATCHES = 5;

export type RiskCalculationInput = {
  /** Nama produk master (salah satu dari 8 kategori) — fitur `barang` model risiko ai-service. */
  productName: string;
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

// Status pesanan backend -> nilai `progres` yang dikenal model risiko ai-service.
// "Dikirim" tidak ada di data latih; secara produksi pesanan itu sudah Selesai.
const STATUS_TO_PROGRES: Record<OrderStatus, "Pengajuan" | "Diterima" | "Produksi" | "Selesai"> = {
  PENGAJUAN: "Pengajuan",
  DITERIMA: "Diterima",
  PRODUKSI: "Produksi",
  SELESAI: "Selesai",
  DIKIRIM: "Selesai",
};

const LEVEL_TO_CATEGORY: Record<string, RiskCategory> = {
  rendah: RiskCategory.RENDAH,
  sedang: RiskCategory.SEDANG,
  tinggi: RiskCategory.TINGGI,
};

/** Versi artefak yang dilaporkan ai-service bila `models/risk_model.joblib` gagal dimuat. */
const AI_RULE_BASED_VERSION = "rule-based-fallback";
export const AI_RISK_MODEL_PREFIX = "ai-risk-model";

type AiRiskScoreResponse = {
  risk_score?: number;
  level?: string;
  alasan?: string;
  model_version?: string;
};

function daysBetweenUtc(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const toUtc = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((toUtc - fromUtc) / DAY_MS);
}

function describeAxiosFailure(err: unknown): string {
  if (!axios.isAxiosError(err)) return "gangguan tidak terduga";
  if (err.code === "ECONNABORTED") return "timeout";
  if (err.code === "ECONNREFUSED") return "ai-service tidak berjalan";
  if (err.response?.status) {
    const detail = (err.response.data as { detail?: unknown } | null)?.detail;
    const text =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail
              .map((d) => (d && typeof d === "object" ? (d as { msg?: string }).msg : ""))
              .filter(Boolean)
              .join("; ")
          : "";
    return `HTTP ${err.response.status}${text ? `: ${text}` : ""}`;
  }
  return err.message;
}

/** Penanda hasil yang berasal dari model ML ai-service (bukan baseline lokal). */
export function isAiRiskModelVersion(modelVersion: string | null | undefined): boolean {
  return Boolean(modelVersion?.startsWith(AI_RISK_MODEL_PREFIX));
}

/**
 * Prediksi risiko keterlambatan memakai model ML di `ai-service` (`POST {AI_SERVICE_URL}/risk-score`)
 * — layanan FastAPI yang sama dengan AI Order Parsing.
 *
 * Bila ai-service belum dikonfigurasi / tidak terjangkau / menolak input:
 * - RISK_STRICT_MODE=true  -> melempar 503 terstruktur.
 * - RISK_STRICT_MODE=false -> fallback otomatis ke rumus baseline lokal dengan pemberitahuan jelas.
 */
export async function evaluateOrderRisk(
  input: RiskCalculationInput,
  options?: { strict?: boolean },
): Promise<RiskCalculationResult> {
  const strict = options?.strict ?? env.riskStrictMode;

  if (!env.aiServiceUrl) {
    return calculateBaselineRisk(
      input,
      "Menggunakan rumus baseline risiko lokal (ds-baseline-v1). Atur AI_SERVICE_URL di backend untuk memakai model risiko ai-service.",
    );
  }

  const assessedAt = input.assessedAt ?? new Date();
  try {
    const response = await axios.post<AiRiskScoreResponse>(
      `${env.aiServiceUrl}/risk-score`,
      {
        barang: input.productName,
        jumlah: Math.max(1, input.quantity),
        progres: STATUS_TO_PROGRES[input.status],
        estimasi_sisa_pengerjaan: Math.max(0, input.estimatedRemainingDays),
        sisa_hari_deadline: daysBetweenUtc(assessedAt, input.deadlineAt),
      },
      {
        timeout: env.riskServiceTimeoutMs,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      },
    );

    const data = response.data;
    if (typeof data?.risk_score !== "number") {
      throw new Error("respons /risk-score tidak sesuai kontrak (risk_score tidak ada)");
    }

    const baseline = calculateBaselineRisk(input);
    const score = Math.round(Math.max(0, Math.min(1, data.risk_score)) * 100);
    const category =
      LEVEL_TO_CATEGORY[(data.level ?? "").toLowerCase()] ??
      (score < 40 ? RiskCategory.RENDAH : score < 70 ? RiskCategory.SEDANG : RiskCategory.TINGGI);
    const artifactVersion = data.model_version || "unknown";
    const usesMlModel = artifactVersion !== AI_RULE_BASED_VERSION;

    return {
      ...baseline,
      score,
      category,
      reason: data.alasan || baseline.reason,
      modelVersion: usesMlModel
        ? `${AI_RISK_MODEL_PREFIX}-v${artifactVersion}`
        : `${AI_RISK_MODEL_PREFIX}-${AI_RULE_BASED_VERSION}`,
      serviceMode: usesMlModel ? "live" : "fallback",
      serviceNotice: usesMlModel
        ? null
        : "ai-service aktif tetapi models/risk_model.joblib belum termuat; skor dihitung dengan aturan cadangan ai-service.",
    };
  } catch (err) {
    const detail = err instanceof Error && !axios.isAxiosError(err) ? err.message : describeAxiosFailure(err);
    if (strict) {
      throw serviceUnavailable(
        "AI_SERVICE_UNAVAILABLE",
        `Model prediksi risiko di ai-service sedang tidak dapat diakses (${detail}). Silakan coba beberapa saat lagi.`,
      );
    }
    return calculateBaselineRisk(
      input,
      `Model risiko ai-service tidak dapat diakses (${detail}); skor dihitung dengan rumus baseline lokal.`,
    );
  }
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
