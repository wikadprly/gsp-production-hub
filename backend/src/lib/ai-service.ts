import axios from "axios";
import { MessageIntent, OrderChannel } from "@prisma/client";
import { env } from "../config/env";
import { AppError, serviceUnavailable } from "./http-error";
import { parseNameListText } from "./name-list-parser";
import { INTENT_TO_LABEL } from "./order-mapper";
import { getProductDetailProfile } from "./product-config";
import type { DetailRow, MessageIntentLabel, ServiceMode } from "./types";

/*
 * Kontrak FastAPI `ai-service` (lihat ai-service/app/schemas/parse_order.py):
 *   POST /parse-order  { raw_text, tanggal_referensi? }  ->  HasilParsing
 *   GET  /health       -> { llm_configured, llm_model, parser_prompt_version, ... }
 */

type AiServiceIntent = "pesanan_baru" | "pertanyaan_produk" | "keluhan" | "lainnya";

/** Asal hasil parsing: Gemini, parser rule-based (fallback), atau pre-filter intent model. */
type AiServiceSumber = "llm" | "rule_based" | "pre_filter";

type AiServiceBarang = {
  produk: string | null;
  jumlah: number | null;
  satuan: string | null;
  catatan: string | null;
  /** Harga per pcs (Rupiah) yang disebut pelanggan; saran AI. */
  harga_satuan?: number | null;
};

type AiServiceParseOrderResponse = {
  intent: AiServiceIntent;
  nama_pelanggan: string | null;
  daftar_barang: AiServiceBarang[];
  deadline: string | null;
  /** Pengakuan pelanggan soal pembayaran; admin tetap memverifikasi bukti transfer. */
  status_pembayaran?: "DP" | "Lunas" | null;
  raw_text: string;
  confidence: number;
  sumber: AiServiceSumber;
  model: string | null;
};

type AiServiceHealthResponse = {
  status?: string;
  llm_configured?: boolean;
  llm_model?: string;
  parser_prompt_version?: string;
  intent_model_loaded?: boolean;
  risk_model_loaded?: boolean;
  risk_model_version?: string;
};

export type AiServiceHealthStatus = {
  status: "connected" | "degraded" | "unreachable" | "not_configured";
  urlConfigured: boolean;
  geminiConfigured?: boolean;
  geminiModel?: string;
  promptVersion?: string;
  intentModelLoaded?: boolean;
  riskModelLoaded?: boolean;
  riskModelVersion?: string;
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

const PAYMENT_CHECK_LABEL = "Status pembayaran (cek bukti transfer)";

const RULE_BASED_NOTICE =
  "Hasil ekstraksi otomatis mungkin kurang lengkap saat ini. Mohon periksa kembali seluruh kolom dengan teliti sebelum menyimpan.";

// Versi prompt tidak ikut dalam respons /parse-order; ambil dari /health dan simpan sebentar.
const PROMPT_VERSION_TTL_MS = 5 * 60 * 1000;
let promptVersionCache: { value: string | null; fetchedAt: number } | null = null;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function cleanText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function describeItem(item: AiServiceBarang): string {
  const qty = typeof item.jumlah === "number" ? `${item.jumlah} ${item.satuan || "pcs"} ` : "";
  const extras = [cleanText(item.catatan)];
  if (typeof item.harga_satuan === "number" && item.harga_satuan > 0) {
    extras.push(`Rp${item.harga_satuan.toLocaleString("id-ID")}/pcs`);
  }
  const detail = extras.filter(Boolean).join(", ");
  return `${qty}${cleanText(item.produk) || "barang lain"}${detail ? ` (${detail})` : ""}`;
}

/** Barang pertama mengisi kolom produk/jumlah; barang tambahan dicatat agar tidak hilang. */
function buildNotes(items: AiServiceBarang[]): string {
  const notes: string[] = [];
  const firstNote = items[0] ? cleanText(items[0].catatan) : "";
  if (firstNote) notes.push(/[.!?]$/.test(firstNote) ? firstNote : `${firstNote}.`);
  if (items.length > 1) {
    notes.push(`Barang lain dalam pesan: ${items.slice(1).map(describeItem).join("; ")}.`);
  }
  return notes.join(" ");
}

function buildSummary(intentCode: MessageIntent, uncertainFields: string[]): string {
  const summaryByIntent: Record<MessageIntent, string> = {
    PEMESANAN:
      uncertainFields.length > 0
        ? `Terdeteksi sebagai pesanan baru. Kolom yang perlu dilengkapi/dicek: ${uncertainFields.join(", ")}.`
        : "Terdeteksi sebagai pesanan baru. Data utama berhasil dibaca — silakan tinjau sebelum menyimpan.",
    TANYA_PRODUK:
      "Pesan dikenali sebagai pertanyaan produk atau harga, bukan pesanan baru. Pesan telah dicatat di riwayat.",
    KELUHAN:
      "Pesan dikenali sebagai keluhan atau revisi pelanggan. Prioritaskan tindak lanjut oleh admin.",
    LAINNYA:
      "Pesan dikenali sebagai percakapan umum. Tidak otomatis dibuat menjadi pesanan.",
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
      const body = err.response.data as { detail?: unknown } | null;
      const detail = body && typeof body === "object" ? body.detail : null;
      const detailText =
        typeof detail === "string"
          ? `: ${detail}`
          : Array.isArray(detail)
            ? `: ${detail
                .map((d) => (d && typeof d === "object" ? (d as { msg?: string }).msg : ""))
                .filter(Boolean)
                .join("; ")}`
            : "";
      return `HTTP ${err.response.status}${detailText}`;
    }
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "gangguan tidak terduga";
}

function isValidPayload(payload: unknown): payload is AiServiceParseOrderResponse {
  if (!payload || typeof payload !== "object") return false;
  const p = payload as Partial<AiServiceParseOrderResponse>;
  return typeof p.intent === "string" && Array.isArray(p.daftar_barang);
}

async function getPromptVersion(): Promise<string | null> {
  const now = Date.now();
  if (promptVersionCache && now - promptVersionCache.fetchedAt < PROMPT_VERSION_TTL_MS) {
    return promptVersionCache.value;
  }
  const health = await checkAiServiceHealth();
  const value = health.promptVersion ?? null;
  promptVersionCache = { value, fetchedAt: now };
  return value;
}

/**
 * Mengakses layanan Generative AI (FastAPI `ai-service`) MELALUI BACKEND menggunakan Axios.
 * Fallback saat Gemini gagal ditangani di ai-service (`sumber="rule_based"`) dan ditandai
 * `serviceMode="fallback"` di sini. Bila ai-service sendiri tidak terjangkau atau
 * responsnya tidak sesuai kontrak, backend mengembalikan HTTP 503 terstruktur.
 */
export async function parseOrderWithAi(params: {
  text: string;
  sourceChannel: OrderChannel;
  orderDate?: string;
}): Promise<ParsedOrderResult> {
  if (!env.aiServiceUrl) {
    console.warn("[AI Service] AI_SERVICE_URL belum dikonfigurasi.");
    throw serviceUnavailable(
      "AI_SERVICE_UNAVAILABLE",
      "Layanan pemrosesan otomatis sedang tidak tersedia. Silakan gunakan formulir input manual.",
    );
  }

  const tanggalReferensi = params.orderDate || todayIso();
  const startedAt = Date.now();

  let payload: unknown;
  try {
    const response = await axios.post<AiServiceParseOrderResponse>(
      `${env.aiServiceUrl}/parse-order`,
      { raw_text: params.text, tanggal_referensi: tanggalReferensi },
      {
        timeout: env.aiServiceTimeoutMs,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      },
    );
    payload = response.data;
  } catch (err) {
    console.error("[AI Service Error]", formatAxiosFailure(err));
    throw new AiServiceError(
      "Layanan pemrosesan otomatis sedang tidak dapat dihubungi. Silakan coba lagi atau gunakan formulir input manual.",
      { modelName: "ai-service-unreachable", latencyMs: Date.now() - startedAt },
    );
  }
  const latencyMs = Date.now() - startedAt;

  if (!isValidPayload(payload)) {
    console.error("[AI Service Error] Invalid response payload from /parse-order");
    throw new AiServiceError(
      "Gagal memproses pesan secara otomatis. Silakan coba lagi atau gunakan formulir input manual.",
      { modelName: "ai-service-invalid-response", latencyMs },
    );
  }

  const modelName = payload.model || "ai-service";
  const intentCode = INTENT_MAP[payload.intent];
  if (!intentCode) {
    console.error(`[AI Service Error] Unrecognized intent: ${String(payload.intent)}`);
    throw new AiServiceError(
      "Kategori pesan tidak dapat dikenali. Silakan coba lagi atau gunakan formulir input manual.",
      { modelName, latencyMs },
    );
  }

  const isOrder = intentCode === MessageIntent.PEMESANAN;
  const items = isOrder ? payload.daftar_barang : [];
  const firstItem = items[0];

  const customer = cleanText(payload.nama_pelanggan);
  const product = cleanText(firstItem?.produk);
  const quantity = typeof firstItem?.jumlah === "number" ? String(firstItem.jumlah) : "";
  const deadline = cleanText(payload.deadline);
  const unitPrice =
    typeof firstItem?.harga_satuan === "number" && firstItem.harga_satuan > 0
      ? String(firstItem.harga_satuan)
      : "";
  const paymentStatus: "" | "DP" | "Lunas" =
    isOrder && (payload.status_pembayaran === "DP" || payload.status_pembayaran === "Lunas")
      ? payload.status_pembayaran
      : "";

  const uncertainFields: string[] = [];
  if (isOrder) {
    if (!customer) uncertainFields.push("Nama pemesan");
    if (!product) uncertainFields.push("Jenis produk");
    if (!quantity) uncertainFields.push("Jumlah (pcs)");
    if (!deadline) uncertainFields.push("Tenggat");
    // Status bayar dari chat hanya pengakuan pelanggan — selalu minta admin memverifikasi.
    if (paymentStatus) uncertainFields.push(PAYMENT_CHECK_LABEL);
  }

  const isFallback = payload.sumber === "rule_based";
  // pre_filter tidak memakai prompt; versi prompt hanya relevan bila Gemini dipanggil.
  const promptVersion = payload.sumber === "llm" ? await getPromptVersion().catch(() => null) : null;

  // Ekstrak rincian nama & ukuran dari chat bila produk berupa pakaian dan pola rincian jelas
  const details: DetailRow[] =
    isOrder && product && getProductDetailProfile(product).hasApparelSize
      ? parseNameListText(params.text, product).filter(
          (row) =>
            !/^(selamat|halo|permisi|kak|mas|mbak|saya|kami|mau|ingin|pesan|order|atas nama|target|deadline|tolong)\b/i.test(
              row.name,
            ),
        )
      : [];

  return {
    intentCode,
    intent: INTENT_TO_LABEL[intentCode],
    intentConfidence: typeof payload.confidence === "number" ? payload.confidence : null,
    modelName,
    promptVersion,
    latencyMs,
    serviceMode: isFallback ? "fallback" : "live",
    serviceNotice: isFallback ? RULE_BASED_NOTICE : null,
    needsReview: isOrder,
    summary: buildSummary(intentCode, uncertainFields),
    extracted: {
      customer,
      product,
      quantity,
      received: tanggalReferensi,
      deadline,
      // Kosong bila tidak disebut di chat → admin mengisi dari harga master produk.
      unitPrice,
      paymentStatus,
      notes: buildNotes(items),
    },
    details,
    uncertainFields,
  };
}

export type ChatbotReplyResult = {
  intentCode: MessageIntent;
  intent: MessageIntentLabel;
  intentConfidence: number;
  replyText: string;
  suggestedActions: string[];
  shouldHandoffToAdmin: boolean;
  parsedOrder: ParsedOrderResult | null;
  serviceMode: ServiceMode;
  modelName: string;
};

type AiServiceChatbotResponse = {
  intent: AiServiceIntent;
  confidence: number;
  reply_text: string;
  suggested_actions?: string[];
  should_handoff_to_admin?: boolean;
  parsed_order?: AiServiceParseOrderResponse | null;
  sumber?: "llm" | "rule_based";
  model?: string;
};

type AiServiceReportResponse = {
  title: string;
  summary: string;
  content_md: string;
  sumber?: "llm" | "rule_based";
  model?: string;
};

function mapParsedPayload(
  payload: AiServiceParseOrderResponse,
  rawText: string,
  tanggalReferensi: string,
): ParsedOrderResult {
  const intentCode = INTENT_MAP[payload.intent] ?? MessageIntent.LAINNYA;
  const isOrder = intentCode === MessageIntent.PEMESANAN;
  const items = isOrder ? payload.daftar_barang : [];
  const firstItem = items[0];
  const customer = cleanText(payload.nama_pelanggan);
  const product = cleanText(firstItem?.produk);
  const quantity = typeof firstItem?.jumlah === "number" ? String(firstItem.jumlah) : "";
  const deadline = cleanText(payload.deadline);
  const unitPrice =
    typeof firstItem?.harga_satuan === "number" && firstItem.harga_satuan > 0
      ? String(firstItem.harga_satuan)
      : "";
  const paymentStatus: "" | "DP" | "Lunas" =
    isOrder && (payload.status_pembayaran === "DP" || payload.status_pembayaran === "Lunas")
      ? payload.status_pembayaran
      : "";

  const uncertainFields: string[] = [];
  if (isOrder) {
    if (!customer) uncertainFields.push("Nama pemesan");
    if (!product) uncertainFields.push("Jenis produk");
    if (!quantity) uncertainFields.push("Jumlah (pcs)");
    if (!deadline) uncertainFields.push("Tenggat");
    if (paymentStatus) uncertainFields.push(PAYMENT_CHECK_LABEL);
  }

  const details: DetailRow[] =
    isOrder && product && getProductDetailProfile(product).hasApparelSize
      ? parseNameListText(rawText, product).filter(
          (row) =>
            !/^(selamat|halo|permisi|kak|mas|mbak|saya|kami|mau|ingin|pesan|order|atas nama|target|deadline|tolong)\b/i.test(
              row.name,
            ),
        )
      : [];

  return {
    intentCode,
    intent: INTENT_TO_LABEL[intentCode],
    intentConfidence: typeof payload.confidence === "number" ? payload.confidence : null,
    modelName: payload.model || "ai-service",
    promptVersion: null,
    latencyMs: null,
    serviceMode: payload.sumber === "rule_based" ? "fallback" : "live",
    serviceNotice: payload.sumber === "rule_based" ? RULE_BASED_NOTICE : null,
    needsReview: isOrder,
    summary: buildSummary(intentCode, uncertainFields),
    extracted: {
      customer,
      product,
      quantity,
      received: tanggalReferensi,
      deadline,
      unitPrice,
      paymentStatus,
      notes: buildNotes(items),
    },
    details,
    uncertainFields,
  };
}

function buildLocalChatbotFallback(params: {
  rawText: string;
  senderName?: string | null;
  knowledgeContext: Array<{ title: string; category: string; content: string }>;
  recentOrders: Array<{
    orderCode: string;
    product: string;
    quantity: number;
    shippedQty: number;
    status: string;
    deadline: string;
  }>;
}): ChatbotReplyResult {
  const lower = params.rawText.toLowerCase();
  const greeting = params.senderName ? `Halo Kak ${params.senderName}!` : "Halo Kak!";

  let intentCode: MessageIntent = MessageIntent.LAINNYA;
  if (/\b(keluhan|komplain|cacat|rusak|salah|revisi|kurang rapi|telat|terlambat)\b/.test(lower)) {
    intentCode = MessageIntent.KELUHAN;
  } else if (/\b(pesan|order|bikin|buat)\b/.test(lower) && /\d+/.test(lower)) {
    intentCode = MessageIntent.PEMESANAN;
  } else if (/\b(harga|berapa|bahan|minimal|estimasi|katalog|ongkir|bertahap|parsial)\b/.test(lower)) {
    intentCode = MessageIntent.TANYA_PRODUK;
  }

  let replyText = "";
  let suggestedActions: string[] = [];
  let shouldHandoffToAdmin = false;

  if (intentCode === MessageIntent.KELUHAN) {
    replyText = `${greeting} Mohon maaf atas ketidaknyamanannya. Pesan Anda sudah kami tandai prioritas untuk segera dicek tim admin GSP Apparel (garansi revisi 5 hari sejak barang diterima). Boleh kirimkan foto detail bagian yang perlu direvisi ya Kak.`;
    suggestedActions = ["Segera hubungi customer untuk tindak lanjut revisi"];
    shouldHandoffToAdmin = true;
  } else if (intentCode === MessageIntent.PEMESANAN) {
    replyText = `${greeting} Terima kasih sudah menghubungi GSP Apparel. Permintaan pesanan Anda sudah kami catat sebagai draf awal. Mohon kirimkan tautan desain Google Drive dan konfirmasi jumlah/target tanggal selesai agar admin segera menghitungkan total & DP ya Kak.`;
    suggestedActions = ["Lanjutkan draf pesanan ke form order", "Konfirmasi harga & DP"];
    shouldHandoffToAdmin = true;
  } else if (intentCode === MessageIntent.TANYA_PRODUK) {
    const kb = params.knowledgeContext[0]?.content;
    replyText = `${greeting} ${
      kb ||
      "GSP Apparel melayani Kemeja PDH Organisasi, Jaket Angkatan, Vest, Kaos, Lanyard, ID Card, Plakat, dan Pin dengan gratis ongkir wilayah Jawa serta dukungan pengiriman bertahap."
    } Boleh info jumlah pcs dan target tanggal acaranya agar kami bantu estimasinya ya Kak.`;
    suggestedActions = ["Kirim daftar harga jika dibutuhkan"];
  } else {
    const latest = params.recentOrders[0];
    if (latest && /\b(status|progres|kirim|resi|sampai)\b/.test(lower)) {
      const shipNote =
        latest.shippedQty > 0 && latest.shippedQty < latest.quantity
          ? ` (terkirim ${latest.shippedQty}/${latest.quantity} pcs, sisa kirim ${latest.quantity - latest.shippedQty} pcs)`
          : "";
      replyText = `${greeting} Pesanan terbaru Anda ${latest.orderCode} (${latest.product} ${latest.quantity} pcs) saat ini berstatus ${latest.status}${shipNote} dengan tenggat ${latest.deadline}.`;
    } else {
      replyText = `${greeting} Terima kasih sudah menghubungi GSP Apparel (Gayamsari, Semarang). Ada kebutuhan pemesanan konveksi atau pertanyaan yang bisa kami bantu hari ini?`;
    }
    suggestedActions = ["Pantau balasan lanjutan customer"];
  }

  return {
    intentCode,
    intent: INTENT_TO_LABEL[intentCode],
    intentConfidence: 0.72,
    replyText,
    suggestedActions,
    shouldHandoffToAdmin,
    parsedOrder: null,
    serviceMode: "fallback",
    modelName: "backend-chatbot-fallback",
  };
}

/**
 * Pipeline AI Chatbot melalui ai-service (`POST /chatbot/reply`),
 * dengan fallback lokal bila ai-service sedang offline.
 */
export async function generateChatbotReplyWithAi(params: {
  rawText: string;
  senderName?: string | null;
  recentOrders: Array<{
    orderCode: string;
    product: string;
    quantity: number;
    shippedQty: number;
    status: string;
    deadline: string;
  }>;
  knowledgeContext: Array<{
    title: string;
    category: string;
    content: string;
    similarity?: number;
  }>;
}): Promise<ChatbotReplyResult> {
  const refDate = todayIso();
  if (!env.aiServiceUrl) {
    return buildLocalChatbotFallback(params);
  }

  try {
    const response = await axios.post<AiServiceChatbotResponse>(
      `${env.aiServiceUrl}/chatbot/reply`,
      {
        raw_text: params.rawText,
        sender_name: params.senderName || null,
        tanggal_referensi: refDate,
        recent_orders: params.recentOrders.map((o) => ({
          order_code: o.orderCode,
          product: o.product,
          quantity: o.quantity,
          shipped_qty: o.shippedQty,
          status: o.status,
          deadline: o.deadline,
        })),
        knowledge_context: params.knowledgeContext,
      },
      {
        timeout: env.aiServiceTimeoutMs,
        headers: { "Content-Type": "application/json", Accept: "application/json" },
      },
    );

    const data = response.data;
    const intentCode = INTENT_MAP[data.intent] ?? MessageIntent.LAINNYA;
    const parsedOrder = data.parsed_order
      ? mapParsedPayload(data.parsed_order, params.rawText, refDate)
      : null;

    return {
      intentCode,
      intent: INTENT_TO_LABEL[intentCode],
      intentConfidence: typeof data.confidence === "number" ? data.confidence : 0.8,
      replyText: data.reply_text,
      suggestedActions: Array.isArray(data.suggested_actions) ? data.suggested_actions : [],
      shouldHandoffToAdmin: Boolean(data.should_handoff_to_admin),
      parsedOrder,
      serviceMode: data.sumber === "rule_based" ? "fallback" : "live",
      modelName: data.model || "ai-service-chatbot",
    };
  } catch (err) {
    console.warn("[Chatbot AI Fallback]", formatAxiosFailure(err));
    return buildLocalChatbotFallback(params);
  }
}

export async function generateReportWithAi(params: {
  periodLabel: string;
  dateFrom: string;
  dateTo: string;
  focusPrompt?: string | null;
  metrics: Record<string, unknown>;
}): Promise<{
  title: string;
  summary: string;
  contentMd: string;
  serviceMode: ServiceMode;
  modelName: string;
}> {
  if (env.aiServiceUrl) {
    try {
      const response = await axios.post<AiServiceReportResponse>(
        `${env.aiServiceUrl}/reports/generate`,
        {
          period_label: params.periodLabel,
          date_from: params.dateFrom,
          date_to: params.dateTo,
          focus_prompt: params.focusPrompt || null,
          metrics: params.metrics,
        },
        {
          timeout: Math.max(env.aiServiceTimeoutMs, 30000),
          headers: { "Content-Type": "application/json", Accept: "application/json" },
        },
      );
      const data = response.data;
      if (data?.content_md) {
        return {
          title: data.title || `Laporan Operasional — ${params.periodLabel}`,
          summary: data.summary || "Laporan operasional otomatis berhasil dibuat.",
          contentMd: data.content_md,
          serviceMode: data.sumber === "rule_based" ? "fallback" : "live",
          modelName: data.model || "ai-service-report",
        };
      }
    } catch (err) {
      console.warn("[AI Report Fallback]", formatAxiosFailure(err));
    }
  }

  // Fallback lokal deterministik di backend bila ai-service offline
  const orders = (params.metrics.orders ?? {}) as Record<string, number>;
  const delivery = (params.metrics.delivery ?? {}) as Record<string, number>;
  const customers = (params.metrics.customers ?? {}) as {
    totalCustomers?: number;
    repeatCustomers?: number;
    topCustomers?: Array<{ name: string; ordersCount: number; totalQty: number }>;
  };
  const risk = (params.metrics.risk ?? {}) as Record<string, number>;

  const title = `Laporan Operasional GSP Apparel - ${params.periodLabel}`;
  const summary = `Periode ${params.periodLabel}: ${orders.totalInPeriod ?? 0} pesanan (${orders.totalQuantityInPeriod ?? 0} pcs), ${orders.activeTotal ?? 0} pesanan aktif (${risk.highRiskActive ?? 0} risiko tinggi), serta ${delivery.partialDeliveryOrders ?? 0} pesanan pengiriman bertahap (sisa kirim ${delivery.totalRemainingShipmentPcs ?? 0} pcs).`;
  const topLines =
    (customers.topCustomers ?? [])
      .slice(0, 5)
      .map((c) => `- ${c.name}: ${c.ordersCount} pesanan (${c.totalQty} pcs)`)
      .join("\n") || "- Belum ada transaksi pelanggan pada periode ini.";

  const content = `LAPORAN OPERASIONAL GSP APPAREL
Periode Laporan: ${params.periodLabel}
Rentang Data: ${params.dateFrom} s.d. ${params.dateTo}
${params.focusPrompt ? `Fokus Evaluasi Admin: ${params.focusPrompt}\n` : ""}
RINGKASAN EKSEKUTIF
${summary}

KINERJA PESANAN & PRODUKSI
Pesanan masuk periode ini: ${orders.totalInPeriod ?? 0} pesanan (${orders.totalQuantityInPeriod ?? 0} pcs)
Estimasi nilai pesanan periode ini: Rp${Number(orders.estimatedRevenueInPeriod ?? 0).toLocaleString("id-ID")}
Total pesanan aktif saat ini: ${orders.activeTotal ?? 0} pesanan

MONITORING PENGIRIMAN BERTAHAP & SISA KIRIM
Pesanan berstatus Dikirim Sebagian: ${delivery.partialDeliveryOrders ?? 0} pesanan
Total sisa barang belum dikirim (pesanan parsial): ${delivery.totalRemainingShipmentPcs ?? 0} pcs
Jumlah tahap pengiriman dicatat pada periode ini: ${delivery.shipmentsRecordedInPeriod ?? 0} tahap

ANALISIS PELANGGAN & REPEAT ORDER
Total customer terdaftar: ${customers.totalCustomers ?? 0} customer
Customer repeat order (>= 2 pesanan): ${customers.repeatCustomers ?? 0} customer
Customer paling aktif:
${topLines}

RISIKO KETERLAMBATAN & KAPASITAS BORDIR
Pesanan aktif risiko tinggi: ${risk.highRiskActive ?? 0} pesanan
Pesanan aktif melewati tenggat: ${risk.overdueActive ?? 0} pesanan
Estimasi beban mesin bordir aktif: ${risk.activeEmbroideryBatches ?? 0} proses (@12 pcs/proses)

REKOMENDASI TINDAK LANJUT PRIORITAS
1. Prioritaskan penjadwalan produksi & slot mesin bordir pada ${risk.highRiskActive ?? 0} pesanan risiko tinggi dan ${risk.overdueActive ?? 0} pesanan terlambat.
2. Pantau penyelesaian sisa ${delivery.totalRemainingShipmentPcs ?? 0} pcs pada ${delivery.partialDeliveryOrders ?? 0} pesanan Pengiriman Bertahap.
3. Berikan layanan cepat bagi ${customers.repeatCustomers ?? 0} pelanggan repeat order.
`;

  return {
    title,
    summary,
    contentMd: content.trim(),
    serviceMode: "fallback",
    modelName: "backend-report-template-v1",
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
    const geminiConfigured = Boolean(data.llm_configured);
    return {
      status: geminiConfigured ? "connected" : "degraded",
      urlConfigured: true,
      geminiConfigured,
      geminiModel: data.llm_model,
      promptVersion: data.parser_prompt_version,
      intentModelLoaded: data.intent_model_loaded,
      riskModelLoaded: data.risk_model_loaded,
      riskModelVersion: data.risk_model_version,
      detail: geminiConfigured
        ? undefined
        : "ai-service aktif tetapi GEMINI_API_KEY belum dikonfigurasi (parsing memakai rule-based).",
    };
  } catch (err) {
    return {
      status: "unreachable",
      urlConfigured: true,
      detail: formatAxiosFailure(err),
    };
  }
}
