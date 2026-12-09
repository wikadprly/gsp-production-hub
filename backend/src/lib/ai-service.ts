import axios from "axios";
import { MessageIntent, OrderChannel } from "@prisma/client";
import { env } from "../config/env";
import { AppError, serviceUnavailable } from "./http-error";
import { INTENT_TO_LABEL } from "./order-mapper";
import type { DetailRow, MessageIntentLabel, ServiceMode } from "./types";

type AiServiceIntent = "pesanan_baru" | "pertanyaan_produk" | "keluhan" | "lainnya";

type AiServiceParsedData = {
  intent: AiServiceIntent;
  tugas: string | null;
  barang: string | null;
  jumlah: number | null;
  deadline: string | null;
  harga: number | null;
  pembayaran: "DP" | "Lunas" | null;
  catatan: string | null;
  field_tidak_yakin: string[];
};

type AiServiceParseOrderResponse = {
  berhasil: boolean;
  data: AiServiceParsedData | null;
  model_ai: string;
  versi_prompt: string;
  latency_ms: number;
  pesan_error: string | null;
};

type AiServiceHealthResponse = {
  status?: string;
  gemini_configured?: boolean;
  gemini_model?: string;
  prompt_version?: string;
  risk_model_loaded?: boolean;
};

export type AiServiceHealthStatus = {
  status: "connected" | "degraded" | "unreachable" | "not_configured";
  urlConfigured: boolean;
  geminiConfigured?: boolean;
  geminiModel?: string;
  promptVersion?: string;
  detail?: string;
};

export type ParsedOrderResult = {
  intentCode: MessageIntent;
  intent: MessageIntentLabel;
  intentConfidence: number | null;
  modelName: string;
  promptVersion: string | null;
  latencyMs: number | null;
  serviceMode: ServiceMode;
  serviceNotice: string | null;
  needsReview: boolean;
  summary: string;
  extracted: {
    customer: string;
    product: string;
    quantity: string;
    received: string;
    deadline: string;
    unitPrice: string;
    paymentStatus: "" | "DP" | "Lunas";
    notes: string;
  };
  details: DetailRow[];
  uncertainFields: string[];
};

export class AiServiceError extends AppError {
  modelName: string | null;
  promptVersion: string | null;
  latencyMs: number | null;

  constructor(
    message: string,
    meta?: { modelName?: string | null; promptVersion?: string | null; latencyMs?: number | null },
  ) {
    super(503, "AI_SERVICE_UNAVAILABLE", message);
    this.modelName = meta?.modelName ?? null;
    this.promptVersion = meta?.promptVersion ?? null;
    this.latencyMs = meta?.latencyMs ?? null;
  }
}

const INTENT_MAP: Record<AiServiceIntent, MessageIntent> = {
  pesanan_baru: MessageIntent.PEMESANAN,
  pertanyaan_produk: MessageIntent.TANYA_PRODUK,
  keluhan: MessageIntent.KELUHAN,
  lainnya: MessageIntent.LAINNYA,
};

const UNCERTAIN_FIELD_LABELS: Record<string, string> = {
  tugas: "Nama pemesan",
  barang: "Jenis produk",
  jumlah: "Jumlah (pcs)",
  deadline: "Tenggat",
  harga: "Harga per pcs",
  pembayaran: "Status pembayaran",
};

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function mapSourceChannelToSumber(sourceChannel: OrderChannel): "whatsapp" | "excel" {
  return sourceChannel === OrderChannel.EXCEL ? "excel" : "whatsapp";
}

function mapUncertainFields(rawFields: unknown): string[] {
  if (!Array.isArray(rawFields)) return [];
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const item of rawFields) {
    if (typeof item !== "string") continue;
    const key = item.trim();
    if (!key) continue;
    const label = UNCERTAIN_FIELD_LABELS[key] ?? key;
    if (!seen.has(label)) {
      seen.add(label);
      labels.push(label);
    }
  }
  return labels;
}

function buildSummary(intentCode: MessageIntent, uncertainFields: string[]): string {
  const summaryByIntent: Record<MessageIntent, string> = {
    PEMESANAN:
      uncertainFields.length > 0
        ? `Terdeteksi sebagai pesanan baru. Kolom yang perlu dilengkapi/dicek: ${uncertainFields.join(", ")}.`
        : "Terdeteksi sebagai pesanan baru. Seluruh field utama berhasil diekstrak — silakan tinjau sebelum menyimpan.",
    TANYA_PRODUK:
      "Pesan terklasifikasi sebagai pertanyaan produk/harga, bukan pesanan siap produksi. Dicatat ke log AI.",
    KELUHAN:
      "Pesan terklasifikasi sebagai keluhan/revisi pelanggan. Prioritaskan tindak lanjut oleh admin.",
    LAINNYA:
      "Pesan terklasifikasi sebagai percakapan umum (lainnya). Tidak otomatis dibuat menjadi pesanan.",
  };
  return summaryByIntent[intentCode];
}

function formatAxiosFailure(err: unknown): string {
  if (axios.isAxiosError(err)) {
    if (err.code === "ECONNABORTED") {
      return "permintaan melebihi batas waktu (timeout)";
    }
    if (err.code === "ECONNREFUSED") {
      return "koneksi ditolak — pastikan server FastAPI ai-service sedang berjalan";
    }
    if (err.response?.status) {
      const bodyDetail =
        typeof err.response.data === "object" && err.response.data !== null
          ? (err.response.data as { detail?: unknown; pesan_error?: unknown }).pesan_error ??
            (err.response.data as { detail?: unknown }).detail
          : null;
      const detailText = typeof bodyDetail === "string" ? `: ${bodyDetail}` : "";
      return `HTTP ${err.response.status}${detailText}`;
    }
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "gangguan tidak terduga";
}

/**
 * Mengakses layanan Generative AI (FastAPI `ai-service`) MELALUI BACKEND menggunakan Axios.
 * Tidak menggunakan parser lokal, template, ataupun data dummy: bila layanan AI belum
 * dikonfigurasi, tidak terjangkau, atau mengembalikan `berhasil=false`, backend mengembalikan
 * HTTP 503 terstruktur dan mencatat status FAILED pada tabel `ai_parse_logs`.
 */
export async function parseOrderWithAi(params: {
  text: string;
  sourceChannel: OrderChannel;
  orderDate?: string;
}): Promise<ParsedOrderResult> {
  if (!env.aiServiceUrl) {
    throw serviceUnavailable(
      "AI_SERVICE_UNAVAILABLE",
      "Layanan Generative AI (AI_SERVICE_URL) belum dikonfigurasi di backend. Jalankan ai-service dan atur AI_SERVICE_URL terlebih dahulu.",
    );
  }

  const tanggalPesan = params.orderDate || todayIso();
  const sumber = mapSourceChannelToSumber(params.sourceChannel);

  let payload: AiServiceParseOrderResponse;
  try {
    const response = await axios.post<AiServiceParseOrderResponse>(
      `${env.aiServiceUrl}/parse-order`,
      {
        teks: params.text,
        sumber,
        tanggal_pesan: tanggalPesan,
      },
      {
        timeout: env.aiServiceTimeoutMs,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      },
    );
    payload = response.data;
  } catch (err) {
    const detail = formatAxiosFailure(err);
    throw new AiServiceError(
      `Layanan Generative AI tidak dapat dihubungi (${detail}). Silakan coba lagi atau gunakan formulir input manual.`,
      { modelName: "ai-service-unreachable" },
    );
  }

  if (!payload || typeof payload.berhasil !== "boolean") {
    throw new AiServiceError(
      "Respons dari layanan Generative AI tidak sesuai kontrak API yang disepakati.",
      { modelName: "ai-service-invalid-response" },
    );
  }

  if (!payload.berhasil || !payload.data) {
    const reason =
      payload.pesan_error?.trim() ||
      "Layanan Generative AI gagal memproses pesan. Silakan coba lagi atau gunakan input manual.";
    throw new AiServiceError(reason, {
      modelName: payload.model_ai || "ai-service-error",
      promptVersion: payload.versi_prompt || null,
      latencyMs: typeof payload.latency_ms === "number" ? payload.latency_ms : null,
    });
  }

  const data = payload.data;
  const intentCode = INTENT_MAP[data.intent];
  if (!intentCode) {
    throw new AiServiceError(
      `Intent '${String(data.intent)}' dari layanan Generative AI tidak dikenali.`,
      {
        modelName: payload.model_ai || "ai-service-invalid-intent",
        promptVersion: payload.versi_prompt || null,
        latencyMs: typeof payload.latency_ms === "number" ? payload.latency_ms : null,
      },
    );
  }

  const uncertainFields = mapUncertainFields(data.field_tidak_yakin);
  const paymentStatus: "" | "DP" | "Lunas" =
    data.pembayaran === "DP" || data.pembayaran === "Lunas" ? data.pembayaran : "";

  return {
    intentCode,
    intent: INTENT_TO_LABEL[intentCode],
    intentConfidence: null,
    modelName: payload.model_ai || "ai-service",
    promptVersion: payload.versi_prompt || null,
    latencyMs: typeof payload.latency_ms === "number" ? payload.latency_ms : null,
    serviceMode: "live",
    serviceNotice: null,
    needsReview: intentCode === MessageIntent.PEMESANAN,
    summary: buildSummary(intentCode, uncertainFields),
    extracted: {
      customer: data.tugas?.trim() || "",
      product: data.barang?.trim() || "",
      quantity: typeof data.jumlah === "number" ? String(data.jumlah) : "",
      received: tanggalPesan,
      deadline: data.deadline?.trim() || "",
      unitPrice: typeof data.harga === "number" ? String(data.harga) : "",
      paymentStatus,
      notes: data.catatan?.trim() || "",
    },
    details: [],
    uncertainFields,
  };
}

export async function checkAiServiceHealth(): Promise<AiServiceHealthStatus> {
  if (!env.aiServiceUrl) {
    return {
      status: "not_configured",
      urlConfigured: false,
      detail: "AI_SERVICE_URL belum diatur di backend.",
    };
  }

  try {
    const response = await axios.get<AiServiceHealthResponse>(`${env.aiServiceUrl}/health`, {
      timeout: 3000,
      headers: { Accept: "application/json" },
    });
    const data = response.data || {};
    const geminiConfigured = Boolean(data.gemini_configured);
    return {
      status: geminiConfigured ? "connected" : "degraded",
      urlConfigured: true,
      geminiConfigured,
      geminiModel: data.gemini_model,
      promptVersion: data.prompt_version,
      detail: geminiConfigured
        ? undefined
        : "ai-service aktif tetapi GEMINI_API_KEY belum dikonfigurasi.",
    };
  } catch (err) {
    return {
      status: "unreachable",
      urlConfigured: true,
      detail: formatAxiosFailure(err),
    };
  }
}
