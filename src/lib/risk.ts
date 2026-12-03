import { OrderStatus, RiskCategory } from "@prisma/client";

const DAY_MS = 24 * 60 * 60 * 1000;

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
  // PRODUKSI: jika sebelumnya belum mulai, kurangi progres awal ~35%
  if (currentRemainingDays && currentRemainingDays > 0 && currentRemainingDays < estimatedDurationDays) {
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

export function calculateBaselineRisk(input: RiskCalculationInput): RiskCalculationResult {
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
      modelVersion: "excel-baseline-v1",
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

  // Formula identik dengan kolom J pada Data_Dummy_GSP_Apparel.xlsx:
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
    modelVersion: "excel-baseline-v1",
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
 * Memanggil layanan Data Science FastAPI (bila AI_SERVICE_URL dikonfigurasi)
 * dengan fallback otomatis ke formula baseline lokal agar MVP tetap berjalan andal.
 */
export async function evaluateOrderRisk(
  input: RiskCalculationInput,
): Promise<RiskCalculationResult> {
  const serviceUrl = process.env.AI_SERVICE_URL?.replace(/\/+$/, "");
  if (serviceUrl) {
    try {
      const response = await fetch(`${serviceUrl}/risk-score`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(4000),
        body: JSON.stringify({
          status: input.status,
          quantity: input.quantity,
          remaining_qty: input.remainingQty,
          deadline: input.deadlineAt.toISOString().slice(0, 10),
          estimated_duration_days: input.estimatedDurationDays,
          estimated_remaining_days: input.estimatedRemainingDays,
          requires_embroidery: input.requiresEmbroidery,
          embroidery_batch_size: input.embroideryBatchSize,
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          score?: number;
          category?: string;
          reason?: string;
          model_version?: string;
        };
        if (typeof data.score === "number") {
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
          };
        }
      }
    } catch {
      // Fallback ke baseline lokal sesuai rencana manajemen risiko README
    }
  }
  return calculateBaselineRisk(input);
}
