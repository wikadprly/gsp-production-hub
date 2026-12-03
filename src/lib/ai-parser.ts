import { MessageIntent } from "@prisma/client";
import { isoFromNow } from "@/lib/format";
import type { DetailRow, MessageIntentLabel } from "@/lib/types";

export type ParsedOrderResult = {
  intentCode: MessageIntent;
  intent: MessageIntentLabel;
  intentConfidence: number;
  modelName: string;
  needsReview: boolean;
  summary: string;
  extracted: {
    customer: string;
    product: string;
    quantity: string;
    received: string;
    deadline: string;
    notes: string;
  };
  details: DetailRow[];
  uncertainFields: string[];
};

const INTENT_LABELS: Record<MessageIntent, MessageIntentLabel> = {
  PEMESANAN: "Pemesanan",
  TANYA_PRODUK: "Tanya Produk",
  KELUHAN: "Keluhan",
  LAINNYA: "Lainnya",
};

const MONTHS_ID: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agt: 8,
  ags: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
};

const WORD_UNITS: Record<string, number> = {
  satu: 1,
  se: 1,
  dua: 2,
  tiga: 3,
  empat: 4,
  lima: 5,
  enam: 6,
  tujuh: 7,
  delapan: 8,
  sembilan: 9,
  sepuluh: 10,
  sebelas: 11,
};

const PRODUCT_MATCHERS: Array<{ canonical: string; patterns: RegExp[] }> = [
  {
    canonical: "Kemeja PDH Organisasi",
    patterns: [/\bkemeja\s*pdh\b/i, /\bpdh\b/i, /\bpdl\b/i, /\bkemeja\s+organisasi\b/i, /\bkemeja\b/i],
  },
  {
    canonical: "Jaket Angkatan",
    patterns: [/\bjaket\s+angkatan\b/i, /\bjaket\b/i, /\bvarsity\b/i, /\bhoodie\b/i, /\bparka\b/i],
  },
  {
    canonical: "Vest",
    patterns: [/\bvest\b/i, /\brompi\b/i],
  },
  {
    canonical: "Kaos",
    patterns: [/\bkaos\b/i, /\bkaus\b/i, /\bt-?shirt\b/i, /\bpolo\b/i],
  },
  {
    canonical: "Lanyard",
    patterns: [/\blanyard\b/i, /\btali\s+id\b/i],
  },
  {
    canonical: "ID Card",
    patterns: [/\bid\s*card\b/i, /\bkartu\s+panitia\b/i],
  },
  {
    canonical: "Plakat",
    patterns: [/\bplakat\b/i, /\bvandel\b/i],
  },
  {
    canonical: "Pin",
    patterns: [/\bpin\b/i, /\bbros\b/i, /\bganci\b/i],
  },
];

function parseIndonesianNumberWords(text: string): number | null {
  const lower = text.toLowerCase();
  // Tangkap pola seperti "seratus dua puluh", "sembilan puluh enam", "dua ratus", "tiga puluh"
  const match = lower.match(
    /\b((?:seratus|(?:dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)\s+ratus)?(?:\s*(?:sepuluh|sebelas|(?:dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)\s+(?:belas|puluh)))?(?:\s*(?:satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan))?)\s*(?:pcs|buah|unit|lembar|biji)\b/,
  );
  if (!match || !match[1]?.trim()) return null;

  const phrase = match[1].trim();
  const tokens = phrase.split(/\s+/);
  let total = 0;
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === "seratus") {
      total += 100;
      i += 1;
    } else if (tok === "sepuluh") {
      total += 10;
      i += 1;
    } else if (tok === "sebelas") {
      total += 11;
      i += 1;
    } else if (WORD_UNITS[tok] !== undefined) {
      const next = tokens[i + 1];
      if (next === "ratus") {
        total += WORD_UNITS[tok] * 100;
        i += 2;
      } else if (next === "puluh") {
        total += WORD_UNITS[tok] * 10;
        i += 2;
      } else if (next === "belas") {
        total += WORD_UNITS[tok] + 10;
        i += 2;
      } else {
        total += WORD_UNITS[tok];
        i += 1;
      }
    } else {
      i += 1;
    }
  }
  return total > 0 ? total : null;
}

function extractProduct(text: string): string {
  for (const matcher of PRODUCT_MATCHERS) {
    if (matcher.patterns.some((regex) => regex.test(text))) {
      return matcher.canonical;
    }
  }
  return "";
}

function extractQuantity(text: string): number | null {
  const digitPatterns = [
    /(?:sebanyak|sejumlah|jumlah(?:nya)?|kebutuhan(?:nya)?|total|order|pesan|bikin|buat)\D{0,25}?(\d{1,4})\s*(?:pcs|buah|unit|lembar|biji|orang|anggota)?/i,
    /\b(\d{1,4})\s*(?:pcs|buah|unit|lembar|biji|anggota|orang)\b/i,
  ];
  for (const pattern of digitPatterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value >= 1 && value <= 5000) {
        return value;
      }
    }
  }
  return parseIndonesianNumberWords(text);
}

function extractDeadline(text: string): string {
  // 1. YYYY-MM-DD
  const isoMatch = text.match(/\b(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // 2. DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2})\b/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }

  // 3. DD NamaBulan [YYYY] (mis. "20 September 2026" atau "28 Nov 2026" atau "20 Des")
  const monthNames = Object.keys(MONTHS_ID).join("|");
  const textDateRegex = new RegExp(
    `\\b(0?[1-9]|[12]\\d|3[01])\\s+(${monthNames})(?:\\s+(20\\d{2}))?\\b`,
    "i",
  );
  const textDateMatch = text.match(textDateRegex);
  if (textDateMatch) {
    const dayNum = textDateMatch[1].padStart(2, "0");
    const monthNum = String(MONTHS_ID[textDateMatch[2].toLowerCase()]).padStart(2, "0");
    const yearNum = textDateMatch[3] || String(new Date().getFullYear());
    return `${yearNum}-${monthNum}-${dayNum}`;
  }

  return "";
}

function cleanCustomerName(raw: string): string {
  return raw
    .replace(/^(?:atas nama|nama pemesannya|nama pemesan|pesanannya untuk|untuk|dari)\s*:?\s*/i, "")
    .replace(/[.,;!\n]+.*$/, "")
    .replace(/\b(?:sebanyak|sejumlah|jumlah|target|deadline|paling lambat|tanggal|\d+\s*(?:pcs|buah|unit))\b.*$/i, "")
    .trim();
}

function extractCustomer(text: string): string {
  const patterns = [
    /(?:dicatat\s+)?atas\s+nama\s*:?\s*([^\n.?!,;]+)/i,
    /nama\s+pemesan(?:nya)?\s*:?\s*([^\n.?!,;]+)/i,
    /pesanan(?:nya)?\s+untuk\s*:?\s*([^\n.?!,;]+)/i,
    /(?:pesan|buat|bikin)\s+(?:kemeja\s+pdh|pdh|jaket\s+angkatan|jaket|vest|rompi|kaos|kaus|lanyard|id\s*card|plakat|pin)\s+([A-Z][A-Za-z0-9\s&-]{2,40}?)(?:\s+(?:untuk|sebanyak|sejumlah|\d+|deadline|tanggal)|[.,;\n]|$)/i,
    /\b((?:BEM|HMJ|HIMA|UKM|OSIS|PRAMUKA|PANITIA|PT|CV|SENAT|MAPALA|KOMUNITAS|TEATER|KOPERASI)\s+[A-Za-z0-9\s&-]{2,40})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) {
      const cleaned = cleanCustomerName(match[1]);
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return "";
}

export function parseNameListText(text: string): DetailRow[] {
  const rows: DetailRow[] = [];
  const normalized = text
    .replace(/\s+dan\s+/gi, ", ")
    .replace(/\r\n/g, "\n");

  const candidates = normalized
    .split(/\n|,(?=\s*(?:\d+[.)]\s*)?[A-Za-z])/)
    .map((part) => part.trim())
    .filter(Boolean);

  for (const candidate of candidates) {
    // Cocokkan pola: "[1.] Nama [ukuran S/M/L/XL/XXL/XXXL] [pendek/panjang] [name tag ...] [logo ...] [pin/lanyard]"
    const cleaned = candidate.replace(/^\d+[.)]\s*/, "").replace(/^[-•*]\s*/, "").trim();
    const sizeMatch = cleaned.match(/\b(XXXL|XXL|XL|XS|S|M|L)\b/i);
    const sleeveMatch = cleaned.match(/\b(pendek|panjang)\b/i);
    if (!sizeMatch && !sleeveMatch) continue;

    // Ambil bagian nama sebelum ukuran / lengan
    let namePart = cleaned;
    if (sizeMatch && sizeMatch.index !== undefined) {
      namePart = cleaned.slice(0, sizeMatch.index);
    } else if (sleeveMatch && sleeveMatch.index !== undefined) {
      namePart = cleaned.slice(0, sleeveMatch.index);
    }
    namePart = namePart
      .replace(/^.*?\buntuk\s+/i, "")
      .replace(/[-:–]+$/, "")
      .trim();

    if (!namePart || namePart.length > 45) continue;

    const nameTagMatch = cleaned.match(/name\s*tag\s*:?\s*([A-Za-z0-9]+)/i);
    const hasGenericNameTag = /\bdengan\s+name\s*tag\b/i.test(cleaned);
    const logoMatch = cleaned.match(/\b(dada\s+kiri|dada\s+kanan|lengan|punggung|tanpa\s+logo)\b/i);
    const extraMatch = cleaned.match(/\b(pin|lanyard|id\s*card)\b/i);

    const size = sizeMatch ? sizeMatch[1].toUpperCase() : "M";
    const sleeve =
      sleeveMatch && sleeveMatch[1].toLowerCase() === "panjang" ? "Panjang" : "Pendek";
    const uncertain = !sizeMatch || !sleeveMatch;

    rows.push({
      id: `ai-row-${Date.now()}-${rows.length + 1}`,
      name: namePart,
      size,
      sleeve,
      nameTag: nameTagMatch
        ? nameTagMatch[1].toUpperCase()
        : hasGenericNameTag
          ? namePart.split(/\s+/)[0].toUpperCase()
          : "",
      logo: logoMatch
        ? logoMatch[1].charAt(0).toUpperCase() + logoMatch[1].slice(1).toLowerCase()
        : "Dada kiri",
      extra: extraMatch ? extraMatch[1] : "",
      notes: uncertain ? "Ukuran atau lengan belum disebutkan lengkap" : "",
      uncertain,
    });
  }

  return rows;
}

function classifyIntent(text: string): {
  intentCode: MessageIntent;
  confidence: number;
} {
  const lower = text.toLowerCase();

  const complaintKeywords =
    /\b(komplain|keluhan|rusak|cacat|salah\s+(?:ukuran|bordir|warna|jahit)|kurang\s+rapi|revisi|sobek|terlambat|telat|belum\s+sampai|kecewa|retur)\b/i;
  const orderKeywords =
    /\b(mau\s+(?:pesan|buat|bikin|order)|ingin\s+(?:pesan|buat|bikin|order)|boleh\s+dibantu\s+pesan|tolong\s+dicatat|pesan\s+(?:kemeja|pdh|jaket|vest|rompi|kaos|kaus|lanyard|id\s*card|plakat|pin)|order\s+\d+|jumlah(?:nya)?\s+\d+|sebanyak\s+\d+|sejumlah\s+\d+|deadline|paling\s+lambat|target\s+selesai|data\s+pesanan)\b/i;
  const productInquiryKeywords =
    /\b(tanya\s+harga|berapa\s+harga|harga\s+(?:bikin|buat|per)|daftar\s+harga|pricelist|minimal\s+order|min\s+order|bahan\s+apa|ready\s+bahan|estimasi\s+pengerjaan|bisa\s+bikin\s+.*?\?|katalog)\b/i;

  if (complaintKeywords.test(lower)) {
    return { intentCode: MessageIntent.KELUHAN, confidence: 0.91 };
  }

  const hasOrderSignal = orderKeywords.test(lower);
  const hasQtyOrDeadline = Boolean(extractQuantity(text) || extractDeadline(text));
  const hasProduct = Boolean(extractProduct(text));

  if (hasOrderSignal || (hasProduct && hasQtyOrDeadline)) {
    return {
      intentCode: MessageIntent.PEMESANAN,
      confidence: hasOrderSignal && hasQtyOrDeadline ? 0.94 : 0.84,
    };
  }

  if (productInquiryKeywords.test(lower) || (hasProduct && /\?/.test(text))) {
    return { intentCode: MessageIntent.TANYA_PRODUK, confidence: 0.88 };
  }

  return { intentCode: MessageIntent.LAINNYA, confidence: 0.78 };
}

function extractNotes(text: string): string {
  const notes: string[] = [];
  if (/desain(?:nya)?\s+menyusul/i.test(text)) notes.push("Desain menyusul.");
  if (/kirim\s+logo/i.test(text)) notes.push("Logo akan dikirim pemesan.");
  if (/bordir/i.test(text)) {
    const bordirLine = text.match(/bordir[^.\n]*/i);
    if (bordirLine) notes.push(`${bordirLine[0].trim()}.`);
  }
  if (/warna/i.test(text)) {
    const warnaLine = text.match(/warna[^.\n]*/i);
    if (warnaLine) notes.push(`${warnaLine[0].trim()}.`);
  }
  if (/bahan/i.test(text)) {
    const bahanLine = text.match(/bahan[^.\n]*/i);
    if (bahanLine) notes.push(`${bahanLine[0].trim()}.`);
  }
  return notes.join(" ");
}

export function parseOrderTextLocally(text: string): ParsedOrderResult {
  const { intentCode, confidence } = classifyIntent(text);
  const intent = INTENT_LABELS[intentCode];

  const customer = extractCustomer(text);
  const product = extractProduct(text);
  const details = parseNameListText(text);
  const qtyFromText = extractQuantity(text);
  const quantity = qtyFromText ?? (details.length > 0 ? details.length : null);
  const deadline = extractDeadline(text);
  const notes = extractNotes(text);

  const uncertainFields: string[] = [];
  if (intentCode === MessageIntent.PEMESANAN) {
    if (!customer) uncertainFields.push("Nama pemesan");
    if (!product) uncertainFields.push("Jenis produk");
    if (!quantity) uncertainFields.push("Jumlah (pcs)");
    if (!deadline) uncertainFields.push("Tenggat");
  }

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

  return {
    intentCode,
    intent,
    intentConfidence: confidence,
    modelName: "local-nlp-fallback-v1",
    needsReview: intentCode === MessageIntent.PEMESANAN,
    summary: summaryByIntent[intentCode],
    extracted: {
      customer,
      product,
      quantity: quantity ? String(quantity) : "",
      received: isoFromNow(0),
      deadline,
      notes,
    },
    details,
    uncertainFields,
  };
}

/**
 * Memanggil layanan Generative AI FastAPI (bila AI_SERVICE_URL dikonfigurasi)
 * dengan fallback otomatis ke parser NLP lokal agar alur MVP tetap berjalan end-to-end.
 */
export async function parseOrderWithAi(text: string): Promise<ParsedOrderResult> {
  const serviceUrl = process.env.AI_SERVICE_URL?.replace(/\/+$/, "");
  if (serviceUrl) {
    try {
      const response = await fetch(`${serviceUrl}/parse-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ text }),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          intent?: string;
          intent_confidence?: number;
          model_name?: string;
          customer?: string;
          product?: string;
          quantity?: number | string;
          deadline?: string;
          notes?: string;
          details?: DetailRow[];
        };
        const fallback = parseOrderTextLocally(text);
        const intentRaw = (data.intent ?? "").toUpperCase();
        const intentCode: MessageIntent =
          intentRaw === "PEMESANAN" ||
          intentRaw === "TANYA_PRODUK" ||
          intentRaw === "KELUHAN" ||
          intentRaw === "LAINNYA"
            ? (intentRaw as MessageIntent)
            : fallback.intentCode;

        const customer = data.customer || fallback.extracted.customer;
        const product = data.product || fallback.extracted.product;
        const quantity = data.quantity ? String(data.quantity) : fallback.extracted.quantity;
        const deadline = data.deadline || fallback.extracted.deadline;
        const notes = data.notes ?? fallback.extracted.notes;

        const uncertainFields: string[] = [];
        if (intentCode === MessageIntent.PEMESANAN) {
          if (!customer) uncertainFields.push("Nama pemesan");
          if (!product) uncertainFields.push("Jenis produk");
          if (!quantity) uncertainFields.push("Jumlah (pcs)");
          if (!deadline) uncertainFields.push("Tenggat");
        }

        return {
          intentCode,
          intent: INTENT_LABELS[intentCode],
          intentConfidence: data.intent_confidence ?? fallback.intentConfidence,
          modelName: data.model_name || "fastapi-genai",
          needsReview: intentCode === MessageIntent.PEMESANAN,
          summary: fallback.summary,
          extracted: {
            customer,
            product,
            quantity,
            received: isoFromNow(0),
            deadline,
            notes,
          },
          details: Array.isArray(data.details) && data.details.length ? data.details : fallback.details,
          uncertainFields,
        };
      }
    } catch {
      // Fallback ke parser lokal bila FastAPI belum aktif / kuota API habis
    }
  }
  return parseOrderTextLocally(text);
}
