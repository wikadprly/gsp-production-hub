import "../src/config/env";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";
import {
  AiParseStatus,
  KnowledgeCategory,
  MessageIntent,
  OrderChannel,
  OrderStatus,
  PaymentStatus,
  Prisma,
  PrismaClient,
  RiskCategory,
  SleeveType,
  UserRole,
  WhatsappDeliveryStatus,
  WhatsappDirection,
} from "@prisma/client";
import { hashPassword } from "../src/lib/password";
import { evaluateOrderRisk } from "../src/lib/risk-service";
import { computeTextEmbedding, EMBEDDING_DIM } from "../src/lib/vector-search";

const prisma = new PrismaClient();

const DEFAULT_EXCEL_FILENAME = "Data_Dummy_GSP_Apparel (2).xlsx";
const CHUNK_SIZE = 500;
const DAY_MS = 24 * 60 * 60 * 1000;

const MASTER_PRODUCTS = [
  {
    name: "Kemeja PDH Organisasi",
    slug: "kemeja-pdh-organisasi",
    requiresEmbroidery: true,
    embroideryBatchSize: 12,
    defaultMinDays: 7,
    defaultMaxDays: 17,
  },
  {
    name: "Jaket Angkatan",
    slug: "jaket-angkatan",
    requiresEmbroidery: true,
    embroideryBatchSize: 12,
    defaultMinDays: 9,
    defaultMaxDays: 22,
  },
  {
    name: "Vest",
    slug: "vest",
    requiresEmbroidery: true,
    embroideryBatchSize: 12,
    defaultMinDays: 6,
    defaultMaxDays: 15,
  },
  {
    name: "Kaos",
    slug: "kaos",
    requiresEmbroidery: true,
    embroideryBatchSize: 12,
    defaultMinDays: 4,
    defaultMaxDays: 11,
  },
  {
    name: "Lanyard",
    slug: "lanyard",
    requiresEmbroidery: false,
    embroideryBatchSize: 12,
    defaultMinDays: 3,
    defaultMaxDays: 11,
  },
  {
    name: "ID Card",
    slug: "id-card",
    requiresEmbroidery: false,
    embroideryBatchSize: 12,
    defaultMinDays: 2,
    defaultMaxDays: 8,
  },
  {
    name: "Plakat",
    slug: "plakat",
    requiresEmbroidery: false,
    embroideryBatchSize: 12,
    defaultMinDays: 4,
    defaultMaxDays: 10,
  },
  {
    name: "Pin",
    slug: "pin",
    requiresEmbroidery: false,
    embroideryBatchSize: 12,
    defaultMinDays: 2,
    defaultMaxDays: 8,
  },
] as const;

const FICTIONAL_NAMES = [
  "Lia Prameswari",
  "Ira Anindita",
  "Dimas Pratama",
  "Nadia Larasati",
  "Rafi Mahendra",
  "Salsa Kirana",
  "Bagas Wicaksono",
  "Tania Maharani",
  "Fikri Ramadhan",
  "Alya Puspita",
  "Reza Kurniawan",
  "Maya Safitri",
  "Arga Nugraha",
  "Nisa Azzahra",
  "Rio Saputra",
  "Vina Oktaviani",
  "Galih Prakoso",
  "Intan Permata",
  "Daffa Akbar",
  "Rara Amelia",
  "Farhan Hakim",
  "Putri Nabila",
  "Bima Arya",
  "Citra Lestari",
  "Yoga Pranata",
  "Sinta Rahma",
  "Rizky Maulana",
  "Aurel Maharani",
  "Ilham Fauzan",
  "Dinda Ayuning",
];

const SAMPLE_NON_ORDER_LOGS: Array<{
  sourceRowRef: number;
  rawText: string;
  intent: MessageIntent;
  intentConfidence: number;
  sourceChannel: OrderChannel;
  extractedData: Prisma.InputJsonValue;
}> = [
  {
    sourceRowRef: -1,
    rawText:
      "Halo Kak, mau tanya harga bikin kemeja PDH organisasi bahan American Drill minimal order berapa pcs ya? Estimasi pengerjaan berapa hari?",
    intent: MessageIntent.TANYA_PRODUK,
    intentConfidence: 0.96,
    sourceChannel: OrderChannel.WHATSAPP,
    extractedData: {
      product: "Kemeja PDH Organisasi",
      questionTopics: ["harga", "bahan", "minimal_order", "estimasi_durasi"],
    },
  },
  {
    sourceRowRef: -2,
    rawText:
      "Permisi Kak, pesanan jaket angkatan kami yang kemarin diterima ada 2 pcs ukuran XL yang bordir namanya kurang rapi. Bisa dibantu revisi ya Kak?",
    intent: MessageIntent.KELUHAN,
    intentConfidence: 0.94,
    sourceChannel: OrderChannel.WHATSAPP,
    extractedData: {
      product: "Jaket Angkatan",
      affectedQuantity: 2,
      issueType: "revisi_bordir",
    },
  },
  {
    sourceRowRef: -3,
    rawText:
      "Siang Kak, alamat toko GSP Apparel di Gayamsari Semarang buka sampai jam berapa ya hari Sabtu?",
    intent: MessageIntent.LAINNYA,
    intentConfidence: 0.92,
    sourceChannel: OrderChannel.INSTAGRAM,
    extractedData: {
      topic: "jam_operasional_dan_lokasi",
    },
  },
];

type ParsedExcelRow = {
  sourceRowRef: number;
  taskName: string;
  customerName: string;
  status: OrderStatus;
  productName: string;
  unitPrice: number;
  quantity: number;
  deadlineAt: Date;
  paymentStatus: PaymentStatus;
  receivedAt: Date;
  estimatedDurationDays: number;
  riskScore: number;
  riskCategory: RiskCategory;
  riskAssessedAt: Date;
  estimatedRemainingDays: number;
};

// ============================================================================
// Lightweight XLSX Reader (mendukung prefix namespace seperti <x:workbook>)
// ============================================================================

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function colLettersToIndex(col: string): number {
  let index = 0;
  for (let i = 0; i < col.length; i += 1) {
    index = index * 26 + (col.charCodeAt(i) - 64);
  }
  return index - 1;
}

function extractXmlText(node: unknown): string {
  if (node === null || node === undefined) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractXmlText).join("");
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    if ("#text" in record) return String(record["#text"] ?? "");
    if ("t" in record) return extractXmlText(record.t);
    if ("r" in record) return extractXmlText(record.r);
  }
  return "";
}

function parseXlsxSheets(excelPath: string): Map<string, Array<{ rowNum: number; cells: string[] }>> {
  const zipEntries = unzipSync(readFileSync(excelPath));
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: false,
  });

  const readXml = (entryName: string): Record<string, unknown> => {
    const normalized = entryName.replace(/^\/+/, "");
    const bytes = zipEntries[normalized];
    if (!bytes) {
      throw new Error(`File internal XLSX tidak ditemukan: ${normalized}`);
    }
    return parser.parse(strFromU8(bytes)) as Record<string, unknown>;
  };

  // Shared strings
  const sharedStrings: string[] = [];
  if (zipEntries["xl/sharedStrings.xml"]) {
    const sst = readXml("xl/sharedStrings.xml").sst as Record<string, unknown> | undefined;
    for (const si of asArray(sst?.si)) {
      sharedStrings.push(extractXmlText(si));
    }
  }

  // Workbook relationships
  const relsDoc = readXml("xl/_rels/workbook.xml.rels").Relationships as
    | Record<string, unknown>
    | undefined;
  const relTargets = new Map<string, string>();
  for (const rel of asArray(relsDoc?.Relationship as Record<string, string>[])) {
    relTargets.set(rel["@_Id"], rel["@_Target"]);
  }

  // Sheets
  const wb = readXml("xl/workbook.xml").workbook as Record<string, unknown>;
  const sheetsContainer = wb.sheets as Record<string, unknown>;
  const result = new Map<string, Array<{ rowNum: number; cells: string[] }>>();

  for (const sheetMeta of asArray(sheetsContainer.sheet as Record<string, string>[])) {
    const sheetName = sheetMeta["@_name"];
    const relId = sheetMeta["@_id"];
    const targetRaw = relTargets.get(relId);
    if (!targetRaw) continue;

    const targetPath = targetRaw.startsWith("/")
      ? targetRaw.slice(1)
      : targetRaw.startsWith("xl/")
        ? targetRaw
        : `xl/${targetRaw}`;

    const ws = readXml(targetPath).worksheet as Record<string, unknown>;
    const sheetData = ws.sheetData as Record<string, unknown> | undefined;
    const parsedRows: Array<{ rowNum: number; cells: string[] }> = [];

    for (const rowNode of asArray(sheetData?.row as Record<string, unknown>[])) {
      const rowNum = Number(rowNode["@_r"] ?? parsedRows.length + 1);
      const cellMap = new Map<number, string>();
      let maxCol = -1;

      for (const cellNode of asArray(rowNode.c as Record<string, unknown>[])) {
        const ref = String(cellNode["@_r"] ?? "");
        const colMatch = /^([A-Z]+)/.exec(ref);
        if (!colMatch) continue;

        const colIndex = colLettersToIndex(colMatch[1]);
        if (colIndex > maxCol) maxCol = colIndex;

        const cellType = String(cellNode["@_t"] ?? "");
        let value = "";
        if (cellType === "s") {
          const strIdx = Number(cellNode.v);
          value = Number.isFinite(strIdx) ? (sharedStrings[strIdx] ?? "") : "";
        } else if (cellType === "inlineStr") {
          value = extractXmlText(cellNode.is);
        } else if (cellNode.v !== undefined && cellNode.v !== null) {
          value = String(cellNode.v);
        }

        cellMap.set(colIndex, value);
      }

      if (maxCol >= 0) {
        const cells = Array.from({ length: maxCol + 1 }, (_, i) => (cellMap.get(i) ?? "").trim());
        parsedRows.push({ rowNum, cells });
      }
    }

    result.set(sheetName, parsedRows);
  }

  return result;
}

// ============================================================================
// Converters & Domain Helpers
// ============================================================================

function toIntValue(raw: string, fallback = 0): number {
  if (!raw) return fallback;
  const parsed = Number(raw.replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
}

function toDateValue(raw: string): Date {
  const trimmed = raw.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    // Excel serial date (epoch 1899-12-30)
    const serial = Math.round(Number(trimmed));
    return new Date(Date.UTC(1899, 11, 30) + serial * DAY_MS);
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));
  }
  throw new Error(`Format tanggal tidak valid di Excel: "${raw}"`);
}

function mapStatus(raw: string): OrderStatus {
  switch (raw.toLowerCase()) {
    case "pengajuan":
      return OrderStatus.PENGAJUAN;
    case "diterima":
    case "belum dikerjakan":
      return OrderStatus.DITERIMA;
    case "produksi":
    case "sedang dikerjakan":
      return OrderStatus.PRODUKSI;
    case "selesai":
      return OrderStatus.SELESAI;
    case "dikirim":
      return OrderStatus.DIKIRIM;
    default:
      return OrderStatus.PENGAJUAN;
  }
}

function mapPaymentStatus(raw: string): PaymentStatus {
  switch (raw.toLowerCase()) {
    case "dp":
      return PaymentStatus.DP;
    case "lunas":
      return PaymentStatus.LUNAS;
    default:
      return PaymentStatus.BELUM_BAYAR;
  }
}

function mapRiskCategory(raw: string, score: number): RiskCategory {
  switch (raw.toLowerCase()) {
    case "rendah":
      return RiskCategory.RENDAH;
    case "sedang":
      return RiskCategory.SEDANG;
    case "tinggi":
      return RiskCategory.TINGGI;
    default:
      if (score <= 33) return RiskCategory.RENDAH;
      if (score <= 66) return RiskCategory.SEDANG;
      return RiskCategory.TINGGI;
  }
}

function computeRemainingQty(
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

function buildRiskReason(
  row: ParsedExcelRow,
  requiresEmbroidery: boolean,
  remainingQty: number,
): string {
  if (row.status === OrderStatus.DIKIRIM) {
    return "Pesanan sudah selesai diproduksi dan dikirim ke pelanggan.";
  }
  if (row.status === OrderStatus.SELESAI) {
    return "Pesanan sudah selesai diproduksi.";
  }
  const daysToDeadline = Math.round(
    (row.deadlineAt.getTime() - row.riskAssessedAt.getTime()) / DAY_MS,
  );
  const embroideryNote = requiresEmbroidery
    ? ` (estimasi ${Math.ceil(remainingQty / 12)} proses bordir)`
    : "";
  if (daysToDeadline < 0) {
    return `Tenggat terlewati ${Math.abs(daysToDeadline)} hari, estimasi sisa pengerjaan ${row.estimatedRemainingDays} hari${embroideryNote}.`;
  }
  if (daysToDeadline === 0) {
    return `Tenggat jatuh hari ini, estimasi sisa pengerjaan ${row.estimatedRemainingDays} hari${embroideryNote}.`;
  }
  return `Tenggat ${daysToDeadline} hari lagi, estimasi sisa pengerjaan ${row.estimatedRemainingDays} hari${embroideryNote}.`;
}

function buildStatusHistoryEntries(
  orderId: string,
  row: ParsedExcelRow,
  adminId: string,
): Prisma.OrderStatusHistoryCreateManyInput[] {
  const entries: Prisma.OrderStatusHistoryCreateManyInput[] = [
    {
      orderId,
      fromStatus: null,
      toStatus: OrderStatus.PENGAJUAN,
      note: "Pesanan dicatat ke sistem",
      changedById: adminId,
      changedAt: row.receivedAt,
    },
  ];

  if (row.status === OrderStatus.PENGAJUAN) {
    return entries;
  }

  const endAt =
    row.status === OrderStatus.SELESAI || row.status === OrderStatus.DIKIRIM
      ? row.deadlineAt.getTime() >= row.receivedAt.getTime()
        ? row.deadlineAt
        : row.riskAssessedAt
      : row.riskAssessedAt;
  const spanMs = Math.max(DAY_MS, endAt.getTime() - row.receivedAt.getTime());

  entries.push({
    orderId,
    fromStatus: OrderStatus.PENGAJUAN,
    toStatus: OrderStatus.DITERIMA,
    note: "Pesanan dikonfirmasi dan masuk antrean",
    changedById: adminId,
    changedAt: new Date(row.receivedAt.getTime() + Math.round(spanMs * 0.25)),
  });

  if (row.status === OrderStatus.DITERIMA) {
    return entries;
  }

  entries.push({
    orderId,
    fromStatus: OrderStatus.DITERIMA,
    toStatus: OrderStatus.PRODUKSI,
    note: "Pesanan mulai dikerjakan di produksi",
    changedById: adminId,
    changedAt: new Date(row.receivedAt.getTime() + Math.round(spanMs * 0.55)),
  });

  if (row.status === OrderStatus.PRODUKSI) {
    return entries;
  }

  const finishedAt = new Date(row.receivedAt.getTime() + Math.round(spanMs * 0.85));
  entries.push({
    orderId,
    fromStatus: OrderStatus.PRODUKSI,
    toStatus: OrderStatus.SELESAI,
    note: "Produksi selesai",
    changedById: adminId,
    changedAt: finishedAt,
  });

  if (row.status === OrderStatus.SELESAI) {
    return entries;
  }

  entries.push({
    orderId,
    fromStatus: OrderStatus.SELESAI,
    toStatus: OrderStatus.DIKIRIM,
    note: "Pesanan telah dikirim ke pemesan",
    changedById: adminId,
    changedAt: new Date(finishedAt.getTime() + DAY_MS),
  });

  return entries;
}

/**
 * Menyelaraskan status historis 3.000 baris dataset agar tampilan operasional UMKM realistis:
 * - Pesanan lama (lewat tenggat > 3 hari) otomatis ditutup menjadi Selesai / Dikirim agar
 *   dashboard tidak menampilkan ribuan pesanan terlambat ratusan hari.
 * - Maksimal 24 pesanan terpilih (skala realistis UMKM konveksi) tetap aktif pada jendela
 *   waktu sekarang (terdiri dari beberapa terlambat 1–3 hari, mendekati tenggat H-0..H-3,
 *   serta antrean 4–25 hari ke depan) dengan distribusi status Pengajuan/Diterima/Produksi.
 */
function normalizeOperationalOrders(orders: ParsedExcelRow[]): {
  rows: ParsedExcelRow[];
  activeRefs: Set<number>;
} {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayMs = todayUtc.getTime();

  const cloned = orders.map((row) => ({ ...row }));
  const diffDays = (d: Date) => Math.round((d.getTime() - todayMs) / DAY_MS);

  // Pilih kandidat pesanan aktif yang masuk akal untuk kapasitas UMKM konveksi (<= 100 pcs diutamakan)
  const sortedByReasonableQty = [...cloned].sort((a, b) => {
    const aSmall = a.quantity <= 80 ? 0 : 1;
    const bSmall = b.quantity <= 80 ? 0 : 1;
    return aSmall - bSmall || a.deadlineAt.getTime() - b.deadlineAt.getTime();
  });

  const overdueCandidates = sortedByReasonableQty.filter((r) => {
    const d = diffDays(r.deadlineAt);
    return d >= -3 && d <= -1;
  });
  const approachingCandidates = sortedByReasonableQty.filter((r) => {
    const d = diffDays(r.deadlineAt);
    return d >= 0 && d <= 3;
  });
  const upcomingCandidates = sortedByReasonableQty.filter((r) => {
    const d = diffDays(r.deadlineAt);
    return d >= 4 && d <= 25;
  });

  const activeRefs = new Set<number>();
  const pick = (list: ParsedExcelRow[], maxCount: number) => {
    let picked = 0;
    for (const row of list) {
      if (picked >= maxCount) break;
      if (activeRefs.has(row.sourceRowRef)) continue;
      activeRefs.add(row.sourceRowRef);
      picked += 1;
    }
  };

  pick(overdueCandidates, 3);
  pick(approachingCandidates, 6);
  pick(upcomingCandidates, 15);

  // Fallback bila seed dijalankan di luar rentang kalender 2026: geser 24 baris terakhir relatif ke hari ini
  if (activeRefs.size < 12) {
    const fallbackOffsets = [
      -3, -2, -1, 0, 1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 17, 19, 21, 23, 25,
    ];
    const tail = cloned.slice(-fallbackOffsets.length);
    tail.forEach((row, idx) => {
      const offset = fallbackOffsets[idx] ?? 7;
      const deadline = new Date(todayMs + offset * DAY_MS);
      const duration = Math.max(4, Math.min(18, row.estimatedDurationDays));
      const received = new Date(deadline.getTime() - duration * DAY_MS);
      row.deadlineAt = deadline;
      row.receivedAt = received;
      row.estimatedDurationDays = duration;
      activeRefs.add(row.sourceRowRef);
    });
  }

  let activeIdx = 0;
  for (const row of cloned) {
    const d = diffDays(row.deadlineAt);

    if (activeRefs.has(row.sourceRowRef)) {
      const targetStatus: OrderStatus =
        d < 0
          ? OrderStatus.PRODUKSI
          : d <= 3
            ? activeIdx % 3 === 0
              ? OrderStatus.DITERIMA
              : OrderStatus.PRODUKSI
            : activeIdx % 3 === 0
              ? OrderStatus.PENGAJUAN
              : activeIdx % 3 === 1
                ? OrderStatus.DITERIMA
                : OrderStatus.PRODUKSI;
      activeIdx += 1;

      row.status = targetStatus;
      row.riskAssessedAt = now;
      if (row.receivedAt.getTime() > todayMs) {
        row.receivedAt = new Date(todayMs - Math.min(5, row.estimatedDurationDays) * DAY_MS);
      }
      row.estimatedRemainingDays =
        targetStatus === OrderStatus.PRODUKSI
          ? Math.max(2, Math.round(row.estimatedDurationDays * 0.55))
          : Math.max(3, row.estimatedDurationDays);
      if (row.paymentStatus === PaymentStatus.BELUM_BAYAR && targetStatus === OrderStatus.PRODUKSI) {
        row.paymentStatus = PaymentStatus.DP;
      }
      continue;
    }

    // Pesanan di luar jendela aktif dianggap historis (sudah Selesai atau Dikirim)
    const isOld = d < -10;
    row.status = isOld || row.sourceRowRef % 5 !== 0 ? OrderStatus.DIKIRIM : OrderStatus.SELESAI;
    row.estimatedRemainingDays = 0;
    row.riskScore = 0;
    row.riskCategory = RiskCategory.RENDAH;
    row.riskAssessedAt = row.deadlineAt.getTime() < todayMs ? row.deadlineAt : todayUtc;
    if (row.status === OrderStatus.DIKIRIM) {
      row.paymentStatus = PaymentStatus.LUNAS;
    }
  }

  return { rows: cloned, activeRefs };
}

function buildSampleItemDetails(
  orderId: string,
  quantity: number,
  completedRatio = 0,
  productName = "Kemeja PDH Organisasi",
): Prisma.OrderItemDetailCreateManyInput[] {
  const count = quantity;
  const completedThreshold = Math.ceil(count * Math.min(1, Math.max(0, completedRatio)));
  const completedAt = new Date();
  const sizes = ["S", "M", "L", "L", "XL"];
  const isVest = productName.toLowerCase().includes("vest");
  return Array.from({ length: count }, (_, idx) => {
    const baseName = FICTIONAL_NAMES[idx % FICTIONAL_NAMES.length];
    const cycle = Math.floor(idx / FICTIONAL_NAMES.length);
    const fullName = cycle === 0 ? baseName : `${baseName} #${cycle + 1}`;
    const isCompleted = idx < completedThreshold;
    return {
      orderId,
      sortOrder: idx + 1,
      recipientName: fullName,
      size: sizes[idx % sizes.length],
      sleeve: isVest ? SleeveType.PENDEK : idx % 3 === 0 ? SleeveType.PANJANG : SleeveType.PENDEK,
      nameTag: idx % 4 === 0 ? baseName.split(" ")[0].toUpperCase() : null,
      logoPosition:
        idx % 6 === 0
          ? "Dada kanan"
          : !isVest && idx % 3 === 0
            ? "Lengan"
            : "Dada kiri",
      extra: idx % 8 === 0 ? "Pin" : idx % 5 === 0 ? "Name tag" : null,
      notes: idx % 9 === 0 ? "Ukuran sudah dikonfirmasi" : null,
      isUncertain: false,
      isCompleted,
      completedAt: isCompleted ? completedAt : null,
    };
  });
}

async function createManyChunked<T>(
  items: T[],
  inserter: (chunk: T[]) => Promise<unknown>,
): Promise<void> {
  for (let i = 0; i < items.length; i += CHUNK_SIZE) {
    await inserter(items.slice(i, i + CHUNK_SIZE));
  }
}

function readExcelDataset(
  excelPath: string,
  limit?: number,
): {
  orders: ParsedExcelRow[];
  parsingByRow: Map<number, string>;
} {
  const sheets = parseXlsxSheets(excelPath);
  const dummyRows = sheets.get("Data Dummy");
  if (!dummyRows) {
    throw new Error('Sheet "Data Dummy" tidak ditemukan pada file Excel.');
  }

  const orders: ParsedExcelRow[] = [];
  for (const { rowNum, cells } of dummyRows) {
    if (rowNum === 1) continue;
    if (limit && orders.length >= limit) break;

    const taskName = cells[0] ?? "";
    if (!taskName) continue;

    const customerName = taskName.replace(/\s+\d{4}$/, "").trim() || taskName;
    const status = mapStatus(cells[1] ?? "");
    const productName = cells[2] ?? "";
    const unitPrice = toIntValue(cells[3] ?? "", 0);
    const quantity = Math.max(1, toIntValue(cells[4] ?? "", 1));
    const deadlineAt = toDateValue(cells[5] ?? "");
    const paymentStatus = mapPaymentStatus(cells[6] ?? "");
    const receivedAt = toDateValue(cells[7] ?? "");
    const estimatedDurationDays = Math.max(1, toIntValue(cells[8] ?? "", 1));
    const riskScore = Math.min(100, Math.max(0, toIntValue(cells[9] ?? "", 0)));
    const riskCategory = mapRiskCategory(cells[10] ?? "", riskScore);
    const riskAssessedAt = toDateValue(cells[11] ?? "");
    const estimatedRemainingDays = Math.max(0, toIntValue(cells[12] ?? "", 0));

    orders.push({
      sourceRowRef: rowNum,
      taskName,
      customerName,
      status,
      productName,
      unitPrice,
      quantity,
      deadlineAt,
      paymentStatus,
      receivedAt,
      estimatedDurationDays,
      riskScore,
      riskCategory,
      riskAssessedAt,
      estimatedRemainingDays,
    });
  }

  const parsingByRow = new Map<number, string>();
  const parsingRows = sheets.get("Data Parsing") ?? [];
  for (const { rowNum, cells } of parsingRows) {
    if (rowNum === 1) continue;
    const sourceRowRef = toIntValue(cells[0] ?? "", 0);
    const rawText = cells[1] ?? "";
    if (sourceRowRef > 0 && rawText) {
      parsingByRow.set(sourceRowRef, rawText);
    }
  }

  return { orders, parsingByRow };
}

function getFallbackDataset(): {
  orders: ParsedExcelRow[];
  parsingByRow: Map<number, string>;
} {
  const fallbackOrders: ParsedExcelRow[] = [
    {
      sourceRowRef: 2,
      taskName: "HMJ MANAJEMEN 1001",
      customerName: "HMJ MANAJEMEN",
      status: OrderStatus.DITERIMA,
      productName: "Kemeja PDH Organisasi",
      unitPrice: 135000,
      quantity: 40,
      deadlineAt: new Date("2026-12-06T00:00:00.000Z"),
      paymentStatus: PaymentStatus.DP,
      receivedAt: new Date("2026-11-24T00:00:00.000Z"),
      estimatedDurationDays: 12,
      riskScore: 88,
      riskCategory: RiskCategory.TINGGI,
      riskAssessedAt: new Date("2026-12-03T00:00:00.000Z"),
      estimatedRemainingDays: 12,
    },
    {
      sourceRowRef: 3,
      taskName: "BEM FAKULTAS EKONOMI 1002",
      customerName: "BEM FAKULTAS EKONOMI",
      status: OrderStatus.PRODUKSI,
      productName: "Jaket Angkatan",
      unitPrice: 185000,
      quantity: 60,
      deadlineAt: new Date("2026-12-08T00:00:00.000Z"),
      paymentStatus: PaymentStatus.DP,
      receivedAt: new Date("2026-11-21T00:00:00.000Z"),
      estimatedDurationDays: 15,
      riskScore: 72,
      riskCategory: RiskCategory.TINGGI,
      riskAssessedAt: new Date("2026-12-03T00:00:00.000Z"),
      estimatedRemainingDays: 9,
    },
    {
      sourceRowRef: 4,
      taskName: "TEATER KAMPUS 1003",
      customerName: "TEATER KAMPUS",
      status: OrderStatus.PRODUKSI,
      productName: "Vest",
      unitPrice: 130000,
      quantity: 25,
      deadlineAt: new Date("2026-12-10T00:00:00.000Z"),
      paymentStatus: PaymentStatus.LUNAS,
      receivedAt: new Date("2026-11-26T00:00:00.000Z"),
      estimatedDurationDays: 10,
      riskScore: 45,
      riskCategory: RiskCategory.SEDANG,
      riskAssessedAt: new Date("2026-12-03T00:00:00.000Z"),
      estimatedRemainingDays: 6,
    },
    {
      sourceRowRef: 5,
      taskName: "SENAT MAHASISWA 1004",
      customerName: "SENAT MAHASISWA",
      status: OrderStatus.SELESAI,
      productName: "Lanyard",
      unitPrice: 15000,
      quantity: 120,
      deadlineAt: new Date("2026-12-01T00:00:00.000Z"),
      paymentStatus: PaymentStatus.LUNAS,
      receivedAt: new Date("2026-11-20T00:00:00.000Z"),
      estimatedDurationDays: 5,
      riskScore: 0,
      riskCategory: RiskCategory.RENDAH,
      riskAssessedAt: new Date("2026-11-30T00:00:00.000Z"),
      estimatedRemainingDays: 0,
    },
  ];

  const parsingByRow = new Map<number, string>([
    [
      2,
      "Halo Kak, mau pesan kemeja PDH sebanyak 40 pcs atas nama HMJ MANAJEMEN. Target selesai 6 Desember 2026 ya Kak.",
    ],
    [
      3,
      "Selamat siang Kak, ingin bikin jaket angkatan 60 buah untuk BEM FAKULTAS EKONOMI. Deadline tanggal 08/12/2026.",
    ],
    [
      4,
      "Kak, boleh dibantu pesan vest sejumlah 25 pcs atas nama TEATER KAMPUS. Paling lambat 10 Desember 2026.",
    ],
    [
      5,
      "Permisi Kak, pesan lanyard custom 120 buah atas nama SENAT MAHASISWA, target 1 Desember 2026.",
    ],
  ]);

  return { orders: fallbackOrders, parsingByRow };
}

async function main() {
  const startedAt = Date.now();
  const isDryRun = process.argv.includes("--dry-run");
  const isReset = process.argv.includes("--reset") || process.env.SEED_RESET === "true";
  const candidateExcelPaths = [
    process.env.SEED_EXCEL_PATH ? path.resolve(process.cwd(), process.env.SEED_EXCEL_PATH) : null,
    path.resolve(__dirname, "../../ai-service/data/synthetic/Data_Dummy_GSP_Apparel (1).xlsx"),
    path.resolve(__dirname, "../../ai-service/data/synthetic/Data_Dummy_GSP_Apparel (2).xlsx"),
    path.resolve(__dirname, "../../Data_Dummy_GSP_Apparel (2).xlsx"),
    path.resolve(__dirname, "../../Data_Dummy_GSP_Apparel (1).xlsx"),
    path.resolve(process.cwd(), DEFAULT_EXCEL_FILENAME),
  ].filter((p): p is string => Boolean(p));
  const excelPath = candidateExcelPaths.find((p) => existsSync(p)) ?? candidateExcelPaths[0];
  const envLimit = process.env.SEED_LIMIT ? Number(process.env.SEED_LIMIT) : undefined;
  const limit = envLimit && Number.isFinite(envLimit) && envLimit > 0 ? envLimit : undefined;

  let dataset: { orders: ParsedExcelRow[]; parsingByRow: Map<number, string> };
  if (excelPath && existsSync(excelPath)) {
    console.log(
      `Membaca file Excel: ${path.basename(excelPath)}${limit ? ` (limit ${limit})` : ""}...`,
    );
    dataset = readExcelDataset(excelPath, limit);
  } else {
    console.warn(
      `⚠ File dataset Excel tidak ditemukan. Menggunakan data fallback sintetis.`,
    );
    dataset = getFallbackDataset();
  }

  const normalized = normalizeOperationalOrders(dataset.orders);
  dataset.orders = normalized.rows;
  const activeRefs = normalized.activeRefs;

  if (isDryRun) {
    console.log(
      `[DRY RUN] Parsed ${dataset.orders.length} pesanan dan ${dataset.parsingByRow.size} kalimat parsing.`,
    );
    console.log("[DRY RUN] Contoh baris pertama:", {
      ...dataset.orders[0],
      rawText: dataset.parsingByRow.get(dataset.orders[0]?.sourceRowRef ?? -1),
    });
    console.log("[DRY RUN] Contoh baris terakhir:", {
      ...dataset.orders[dataset.orders.length - 1],
      rawText: dataset.parsingByRow.get(
        dataset.orders[dataset.orders.length - 1]?.sourceRowRef ?? -1,
      ),
    });
    return;
  }

  console.log("Memulai seeding database GSP Apparel Production Hub...");

  // 1. Seed akun admin demo (sesuai README.md & login.tsx)
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@gspapparel.id";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "admin123";

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: "Admin GSP Apparel", isActive: true },
    create: {
      name: "Admin GSP Apparel",
      email: adminEmail,
      passwordHash: hashPassword(adminPassword),
      role: UserRole.ADMIN,
      isActive: true,
    },
  });
  console.log(`✔ Admin siap: ${admin.email}`);

  // 2. Seed 8 master produk
  const productMap = new Map<string, { id: string; requiresEmbroidery: boolean }>();
  for (const prod of MASTER_PRODUCTS) {
    const saved = await prisma.product.upsert({
      where: { name: prod.name },
      update: {
        slug: prod.slug,
        requiresEmbroidery: prod.requiresEmbroidery,
        embroideryBatchSize: prod.embroideryBatchSize,
        defaultMinDays: prod.defaultMinDays,
        defaultMaxDays: prod.defaultMaxDays,
      },
      create: prod,
    });
    productMap.set(saved.name, {
      id: saved.id,
      requiresEmbroidery: saved.requiresEmbroidery,
    });
  }
  console.log(`✔ ${productMap.size} produk master siap.`);

  // 3. Jika --reset, bersihkan data hasil seed lama (sourceRowRef != null) agar segar kembali
  if (isReset) {
    const deletedLogs = await prisma.aiParseLog.deleteMany({
      where: { sourceRowRef: { not: null } },
    });
    const deletedOrders = await prisma.order.deleteMany({
      where: { sourceRowRef: { not: null } },
    });
    console.log(
      `↻ Reset seed: ${deletedOrders.count} pesanan & ${deletedLogs.count} log hasil seed lama dihapus.`,
    );
  }

  // Cek baris yang sudah pernah di-seed agar proses idempotent
  const existingOrders = await prisma.order.findMany({
    where: { sourceRowRef: { not: null } },
    select: { sourceRowRef: true },
  });
  const existingRefs = new Set(existingOrders.map((o) => o.sourceRowRef!));
  const rowsToInsert = dataset.orders.filter((row) => !existingRefs.has(row.sourceRowRef));

  if (rowsToInsert.length === 0) {
    console.log(
      `✔ Seluruh ${dataset.orders.length} pesanan dari dataset sudah ada di database (skipped).`,
    );
  } else {
    // Pastikan semua customer unik pada rowsToInsert sudah ada di tabel customers
    const existingCustomers = await prisma.customer.findMany({
      select: { id: true, normalizedName: true, customerCode: true },
    });
    const customerByNormalized = new Map(
      existingCustomers.map((c) => [c.normalizedName, c.id]),
    );
    let nextCustNum = existingCustomers.reduce((max, c) => {
      const n = Number(c.customerCode.replace(/^CUST-/i, ""));
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);

    const newCustomers: Prisma.CustomerCreateManyInput[] = [];
    const seenNewNorm = new Set<string>();
    for (const row of rowsToInsert) {
      const norm = row.customerName.trim().toLowerCase();
      if (!customerByNormalized.has(norm) && !seenNewNorm.has(norm)) {
        seenNewNorm.add(norm);
        nextCustNum += 1;
        newCustomers.push({
          customerCode: `CUST-${String(nextCustNum).padStart(4, "0")}`,
          name: row.customerName.trim(),
          normalizedName: norm,
          organization: row.customerName.trim(),
          phone: `62857${String(10000000 + nextCustNum).slice(-8)}`,
        });
      }
    }

    if (newCustomers.length > 0) {
      await createManyChunked(newCustomers, (chunk) =>
        prisma.customer.createMany({ data: chunk, skipDuplicates: true }),
      );
      const refreshedCustomers = await prisma.customer.findMany({
        select: { id: true, normalizedName: true },
      });
      for (const c of refreshedCustomers) {
        customerByNormalized.set(c.normalizedName, c.id);
      }
      console.log(`✔ ${newCustomers.length} data customer berhasil disimpan.`);
    }

    const orderCreateRows: Prisma.OrderCreateManyInput[] = [];
    const riskModelByRef = new Map<number, string>();

    for (const row of rowsToInsert) {
      const product = productMap.get(row.productName);
      if (!product) {
        throw new Error(
          `Produk "${row.productName}" (baris ${row.sourceRowRef}) belum terdaftar di master products.`,
        );
      }

      const customerId = customerByNormalized.get(row.customerName.trim().toLowerCase());
      if (!customerId) {
        throw new Error(`Customer "${row.customerName}" gagal dipetakan saat seed.`);
      }

      const remainingQty = computeRemainingQty(
        row.status,
        row.quantity,
        row.estimatedDurationDays,
        row.estimatedRemainingDays,
      );
      const orderSeq = String(row.sourceRowRef - 1).padStart(4, "0");

      let riskScore = row.riskScore;
      let riskCategory = row.riskCategory;
      let riskReason = buildRiskReason(row, product.requiresEmbroidery, remainingQty);
      let modelVersion = "excel-baseline-v1";

      // Evaluasi ulang 24 pesanan aktif memakai model ML ai-service (atau baseline terkalibrasi hari ini)
      if (activeRefs.has(row.sourceRowRef)) {
        const evaluated = await evaluateOrderRisk(
          {
            productName: row.productName,
            status: row.status,
            quantity: row.quantity,
            remainingQty,
            deadlineAt: row.deadlineAt,
            assessedAt: row.riskAssessedAt,
            estimatedDurationDays: row.estimatedDurationDays,
            estimatedRemainingDays: row.estimatedRemainingDays,
            requiresEmbroidery: product.requiresEmbroidery,
            embroideryBatchSize: 12,
          },
          { strict: false },
        );
        riskScore = evaluated.score;
        riskCategory = evaluated.category;
        riskReason = evaluated.reason;
        modelVersion = evaluated.modelVersion;
        row.riskScore = riskScore;
        row.riskCategory = riskCategory;
      }

      riskModelByRef.set(row.sourceRowRef, modelVersion);

      orderCreateRows.push({
        orderCode: `GSP-${orderSeq}`,
        taskName: row.taskName,
        customerId,
        customerName: row.customerName,
        channel: OrderChannel.WHATSAPP,
        productId: product.id,
        unitPrice: row.unitPrice,
        quantity: row.quantity,
        remainingQty,
        shippedQty: row.status === OrderStatus.DIKIRIM ? row.quantity : 0,
        allowPartialDelivery: false,
        status: row.status,
        paymentStatus: row.paymentStatus,
        receivedAt: row.receivedAt,
        deadlineAt: row.deadlineAt,
        estimatedDurationDays: row.estimatedDurationDays,
        estimatedRemainingDays: row.estimatedRemainingDays,
        riskScore,
        riskCategory,
        riskReason,
        riskAssessedAt: row.riskAssessedAt,
        designUrl: "https://drive.google.com/",
        sourceRowRef: row.sourceRowRef,
        createdById: admin.id,
      });
    }

    await createManyChunked(orderCreateRows, (chunk) =>
      prisma.order.createMany({ data: chunk, skipDuplicates: true }),
    );
    console.log(`✔ ${orderCreateRows.length} pesanan berhasil disimpan.`);

    // Ambil ID order yang baru disimpan untuk membuat relasi anak
    const insertedRefSet = rowsToInsert.map((r) => r.sourceRowRef);
    const savedOrders = await prisma.order.findMany({
      where: { sourceRowRef: { in: insertedRefSet } },
      select: { id: true, sourceRowRef: true, remainingQty: true, riskReason: true },
    });
    const orderByRef = new Map(savedOrders.map((o) => [o.sourceRowRef!, o]));

    const statusHistories: Prisma.OrderStatusHistoryCreateManyInput[] = [];
    const riskAssessments: Prisma.RiskAssessmentCreateManyInput[] = [];
    const aiParseLogs: Prisma.AiParseLogCreateManyInput[] = [];
    const sampleItemDetails: Prisma.OrderItemDetailCreateManyInput[] = [];
    const sampleRemainingUpdates: { id: string; remainingQty: number }[] = [];

    let sampleGarmentCount = 0;

    for (const row of rowsToInsert) {
      const saved = orderByRef.get(row.sourceRowRef);
      if (!saved) continue;

      const product = productMap.get(row.productName)!;

      // Status history
      statusHistories.push(...buildStatusHistoryEntries(saved.id, row, admin.id));

      // Risk assessment snapshot
      const daysToDeadline = Math.round(
        (row.deadlineAt.getTime() - row.riskAssessedAt.getTime()) / DAY_MS,
      );
      riskAssessments.push({
        orderId: saved.id,
        score: row.riskScore,
        category: row.riskCategory,
        reason: saved.riskReason,
        factors: {
          daysToDeadline,
          estimatedDurationDays: row.estimatedDurationDays,
          estimatedRemainingDays: row.estimatedRemainingDays,
          quantity: row.quantity,
          remainingQty: saved.remainingQty,
          embroideryBatches: product.requiresEmbroidery ? Math.ceil(saved.remainingQty / 12) : 0,
        },
        estimatedRemainingDays: row.estimatedRemainingDays,
        deadlineAtSnapshot: row.deadlineAt,
        statusAtSnapshot: row.status,
        modelVersion: riskModelByRef.get(row.sourceRowRef) ?? "excel-baseline-v1",
        assessedAt: row.riskAssessedAt,
      });

      // AI Parse Log dari Sheet `Data Parsing`
      const rawText = dataset.parsingByRow.get(row.sourceRowRef);
      if (rawText) {
        aiParseLogs.push({
          orderId: saved.id,
          sourceChannel: OrderChannel.WHATSAPP,
          sourceRowRef: row.sourceRowRef,
          rawText,
          intent: MessageIntent.PEMESANAN,
          intentConfidence: 0.95,
          extractedData: {
            customerName: row.customerName,
            product: row.productName,
            quantity: row.quantity,
            deadlineAt: row.deadlineAt.toISOString().slice(0, 10),
          },
          needsReview: false,
          status: AiParseStatus.SAVED,
          modelName: "dataset-seed",
          createdById: admin.id,
          reviewedAt: row.receivedAt,
          createdAt: row.receivedAt,
        });
      }

      // Sampel rincian per orang untuk 10 pesanan garmen aktif (untuk demo Detail Page)
      if (
        sampleGarmentCount < 10 &&
        product.requiresEmbroidery &&
        row.status !== OrderStatus.SELESAI &&
        row.status !== OrderStatus.DIKIRIM &&
        row.quantity <= 80
      ) {
        const sampleRows = buildSampleItemDetails(
          saved.id,
          row.quantity,
          row.status === OrderStatus.PRODUKSI ? 0.4 : 0,
          row.productName,
        );
        sampleItemDetails.push(...sampleRows);
        const completedSample = sampleRows.filter((item) => item.isCompleted).length;
        if (completedSample > 0) {
          sampleRemainingUpdates.push({
            id: saved.id,
            remainingQty: Math.max(0, row.quantity - completedSample),
          });
        }
        sampleGarmentCount += 1;
      }
    }

    await createManyChunked(statusHistories, (chunk) =>
      prisma.orderStatusHistory.createMany({ data: chunk }),
    );
    console.log(`✔ ${statusHistories.length} riwayat status produksi disimpan.`);

    await createManyChunked(riskAssessments, (chunk) =>
      prisma.riskAssessment.createMany({ data: chunk }),
    );
    console.log(`✔ ${riskAssessments.length} riwayat penilaian risiko disimpan.`);

    await createManyChunked(aiParseLogs, (chunk) =>
      prisma.aiParseLog.createMany({ data: chunk }),
    );
    console.log(`✔ ${aiParseLogs.length} log AI parsing (sheet Data Parsing) disimpan.`);

    if (sampleItemDetails.length > 0) {
      await createManyChunked(sampleItemDetails, (chunk) =>
        prisma.orderItemDetail.createMany({ data: chunk }),
      );
      for (const update of sampleRemainingUpdates) {
        await prisma.order.update({
          where: { id: update.id },
          data: { remainingQty: update.remainingQty },
        });
      }
      console.log(
        `✔ ${sampleItemDetails.length} sampel rincian per orang (untuk ${sampleGarmentCount} pesanan garmen) disimpan.`,
      );
    }
  }

  // 4. Seed contoh AI parse log untuk 3 intent non-pesanan MVP (TANYA_PRODUK, KELUHAN, LAINNYA)
  const existingNonOrderLogs = await prisma.aiParseLog.findMany({
    where: { sourceRowRef: { in: SAMPLE_NON_ORDER_LOGS.map((s) => s.sourceRowRef) } },
    select: { sourceRowRef: true },
  });
  const existingNonOrderRefs = new Set(existingNonOrderLogs.map((l) => l.sourceRowRef!));
  const nonOrderToInsert = SAMPLE_NON_ORDER_LOGS.filter(
    (s) => !existingNonOrderRefs.has(s.sourceRowRef),
  );

  if (nonOrderToInsert.length > 0) {
    await prisma.aiParseLog.createMany({
      data: nonOrderToInsert.map((sample, idx) => {
        const needsFollowUp = idx < 2;
        return {
          sourceChannel: sample.sourceChannel,
          sourceRowRef: sample.sourceRowRef,
          rawText: sample.rawText,
          intent: sample.intent,
          intentConfidence: sample.intentConfidence,
          extractedData: sample.extractedData,
          needsReview: needsFollowUp,
          status: needsFollowUp ? AiParseStatus.DRAFT : AiParseStatus.REVIEWED,
          modelName: "dataset-seed",
          createdById: admin.id,
          reviewedAt: needsFollowUp ? null : new Date(),
        };
      }),
    });
    console.log(`✔ ${nonOrderToInsert.length} contoh log intent non-pesanan disimpan.`);
  }

  // 5. Seed sampel pengiriman bertahap (DIKIRIM_SEBAGIAN) agar demo mudah dipantau
  const existingShipments = await prisma.orderShipment.count();
  if (existingShipments === 0) {
    const candidatePartial = await prisma.order.findFirst({
      where: { status: OrderStatus.PRODUKSI, quantity: { gte: 20 } },
      orderBy: { deadlineAt: "asc" },
    });
    if (candidatePartial) {
      const firstBatchQty = Math.max(5, Math.floor(candidatePartial.quantity * 0.4));
      const remainingShipment = candidatePartial.quantity - firstBatchQty;
      await prisma.$transaction([
        prisma.orderShipment.create({
          data: {
            orderId: candidatePartial.id,
            batchNumber: 1,
            quantity: firstBatchQty,
            shippedAt: new Date(Date.now() - DAY_MS),
            recipientName: candidatePartial.customerName,
            courier: "JNE Reguler (Gratis Ongkir Jawa)",
            trackingNumber: "JNE-GSP-DEMO-01",
            notes: `Pengiriman tahap 1 (${firstBatchQty} pcs) sesuai permintaan customer; sisa ${remainingShipment} pcs masih diproduksi.`,
            createdById: admin.id,
          },
        }),
        prisma.order.update({
          where: { id: candidatePartial.id },
          data: {
            status: OrderStatus.DIKIRIM_SEBAGIAN,
            shippedQty: firstBatchQty,
            remainingQty: Math.min(candidatePartial.remainingQty, remainingShipment),
            allowPartialDelivery: true,
          },
        }),
        prisma.orderStatusHistory.create({
          data: {
            orderId: candidatePartial.id,
            fromStatus: OrderStatus.PRODUKSI,
            toStatus: OrderStatus.DIKIRIM_SEBAGIAN,
            note: `Pengiriman tahap 1 (${firstBatchQty} pcs) dikirim lebih awal; sisa kirim ${remainingShipment} pcs.`,
            changedById: admin.id,
          },
        }),
      ]);
      console.log(
        `✔ Sampel pengiriman bertahap dicatat pada ${candidatePartial.orderCode} (${firstBatchQty}/${candidatePartial.quantity} pcs).`,
      );
    }
  }

  // 6. Seed basis pengetahuan GSP Apparel untuk Vector Search (pgvector / fallback cosine) & RAG Chatbot
  const existingKnowledge = await prisma.knowledgeDocument.count();
  if (existingKnowledge === 0) {
    const knowledgeSeeds: Array<{
      title: string;
      category: KnowledgeCategory;
      content: string;
    }> = [
      {
        title: "Katalog Kemeja PDH Organisasi",
        category: KnowledgeCategory.PRODUK,
        content:
          "Kemeja PDH Organisasi bahan American Drill atau Nagata Drill, estimasi harga Rp125.000–Rp145.000/pcs, estimasi produksi 7–17 hari kerja tergantung antrean bordir (kapasitas mesin bordir 12 pcs per proses). Minimal order direkomendasikan 12 pcs.",
      },
      {
        title: "Katalog Jaket Angkatan & Vest",
        category: KnowledgeCategory.PRODUK,
        content:
          "Jaket Angkatan (Taslan/Fleece/Baby Canvas) estimasi Rp175.000–Rp210.000/pcs dengan estimasi pengerjaan 9–22 hari. Vest organisasi estimasi Rp120.000–Rp145.000/pcs, pengerjaan 6–15 hari. Membutuhkan proses bordir logo.",
      },
      {
        title: "Katalog Kaos, Lanyard, ID Card, Plakat & Pin",
        category: KnowledgeCategory.PRODUK,
        content:
          "Kaos Cotton Combed 24s/30s (4–11 hari, Rp65.000–Rp95.000/pcs), Lanyard printing custom (3–11 hari, Rp15.000–Rp22.000/pcs), ID Card PVC (2–8 hari, Rp10.000–Rp18.000/pcs), Plakat akrilik/resin (4–10 hari, Rp85.000–Rp130.000/pcs), dan Pin peniti/bros (2–8 hari, Rp6.000–Rp12.000/pcs).",
      },
      {
        title: "Kebijakan Pengiriman Bertahap & Gratis Ongkir Jawa",
        category: KnowledgeCategory.SOP,
        content:
          "GSP Apparel menyediakan gratis ongkir untuk wilayah Pulau Jawa. Customer dapat meminta pengiriman bertahap (parsial) bila sebagian barang dibutuhkan lebih cepat untuk acara. Sisa pengiriman tetap dipantau hingga 100% pesanan terkirim.",
      },
      {
        title: "Garansi Revisi & Komplain 5 Hari",
        category: KnowledgeCategory.FAQ,
        content:
          "Pelanggan mendapatkan masa garansi revisi atau komplain maksimal 5 hari sejak barang diterima (misalnya bordir nama kurang rapi atau ukuran tidak sesuai daftar final). Admin akan segera menjadwalkan perbaikan prioritas.",
      },
      {
        title: "Lokasi Toko, Jam Operasional & Alur Pemesanan",
        category: KnowledgeCategory.FAQ,
        content:
          "GSP Apparel berlokasi di Gayamsari, Semarang. Buka Senin–Sabtu pukul 09.00–17.00 WIB. Alur pemesanan: kirim spesifikasi & tautan desain Google Drive via WhatsApp Business, konfirmasi harga dan DP minimal 50%, lalu pesanan masuk antrean produksi.",
      },
    ];

    await prisma.knowledgeDocument.createMany({
      data: knowledgeSeeds.map((item) => ({
        title: item.title,
        category: item.category,
        content: item.content,
        embedding: computeTextEmbedding(`${item.title} ${item.content}`, EMBEDDING_DIM) as unknown as Prisma.InputJsonValue,
        embeddingDim: EMBEDDING_DIM,
      })),
    });
    console.log(`✔ ${knowledgeSeeds.length} dokumen basis pengetahuan (Vector Search) disimpan.`);
  }

  // 7. Seed contoh percakapan WhatsApp Business & AI Chatbot
  const existingWaCount = await prisma.whatsappMessage.count();
  if (existingWaCount === 0) {
    const sampleCustomer = await prisma.customer.findFirst({ orderBy: { createdAt: "asc" } });
    const phone = sampleCustomer?.phone || "6285710000001";
    const senderName = sampleCustomer?.name || "HMJ MANAJEMEN";
    const now = Date.now();
    await prisma.whatsappMessage.createMany({
      data: [
        {
          customerId: sampleCustomer?.id ?? null,
          phoneNumber: phone,
          senderName,
          direction: WhatsappDirection.INBOUND,
          body: "Halo Kak, mau tanya estimasi harga dan lama pengerjaan Kemeja PDH Organisasi 40 pcs apakah bisa kirim bertahap?",
          intent: MessageIntent.TANYA_PRODUK,
          intentConfidence: 0.95,
          isAutoReply: false,
          deliveryStatus: WhatsappDeliveryStatus.RECEIVED,
          createdAt: new Date(now - 3600_000),
        },
        {
          customerId: sampleCustomer?.id ?? null,
          phoneNumber: phone,
          senderName: "GSP Apparel AI Chatbot",
          direction: WhatsappDirection.OUTBOUND,
          body: "Halo Kak! Untuk Kemeja PDH Organisasi (American/Nagata Drill) estimasi harga Rp125.000–Rp145.000/pcs dengan estimasi pengerjaan 7–17 hari kerja. Pengiriman bertahap (parsial) bisa kami bantu catat per tahap dan tersedia gratis ongkir wilayah Pulau Jawa. Boleh kirimkan tautan desain & target tanggal selesai ya Kak!",
          intent: MessageIntent.TANYA_PRODUK,
          intentConfidence: 0.95,
          isAutoReply: true,
          deliveryStatus: WhatsappDeliveryStatus.SIMULATED,
          modelName: "seed-chatbot",
          createdAt: new Date(now - 3590_000),
        },
      ],
    });
    console.log("✔ Contoh percakapan WhatsApp Business & AI Chatbot disimpan.");
  }

  const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(2);
  console.log(`Seeding selesai dalam ${elapsedSec} detik.`);
}

main()
  .catch((error) => {
    console.error("Gagal menjalankan seed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
