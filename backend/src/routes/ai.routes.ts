import { Router } from "express";
import {
  AiParseStatus,
  KnowledgeCategory,
  MessageIntent,
  OrderChannel,
  OrderStatus,
  Prisma,
  RiskCategory,
} from "@prisma/client";
import { AiServiceError, generateReportWithAi, parseOrderWithAi } from "../lib/ai-service";
import { AppError, badRequest, notFound, unprocessable } from "../lib/http-error";
import { parseNameListText } from "../lib/name-list-parser";
import { INTENT_TO_LABEL } from "../lib/order-mapper";
import { prisma } from "../lib/prisma";
import type { AiLogItem, AiParseResponse, AiReportItem } from "../lib/types";
import {
  getVectorSearchStatus,
  searchKnowledgeByVector,
  upsertKnowledgeDocument,
} from "../lib/vector-search";
import { requireAdmin } from "../middlewares/auth.middleware";
import { validateBody, validateQuery } from "../middlewares/validate.middleware";
import {
  aiLogsQuerySchema,
  aiParseNamesSchema,
  aiParseSchema,
  aiReportGenerateSchema,
  knowledgeCreateSchema,
  knowledgeQuerySchema,
  updateAiLogStatusSchema,
} from "../validators/schemas";

const router = Router();

router.post("/parse", requireAdmin, validateBody(aiParseSchema), async (req, res, next) => {
  const { text, sourceChannel } = req.body as {
    text: string;
    sourceChannel: OrderChannel;
  };

  try {
    const result = await parseOrderWithAi({ text, sourceChannel });

    const log = await prisma.aiParseLog.create({
      data: {
        sourceChannel,
        rawText: text,
        intent: result.intentCode,
        intentConfidence: result.intentConfidence,
        extractedData: {
          ...result.extracted,
          details: result.details as unknown as Prisma.InputJsonValue,
          detailsCount: result.details.length,
          uncertainFields: result.uncertainFields,
          summary: result.summary,
          serviceMode: result.serviceMode,
          promptVersion: result.promptVersion,
          latencyMs: result.latencyMs,
        },
        needsReview: true,
        status: AiParseStatus.DRAFT,
        modelName: result.modelName,
        createdById: req.user!.id,
        reviewedAt: null,
      },
    });

    const payload: AiParseResponse = {
      aiParseLogId: log.id,
      intent: result.intent,
      intentCode: result.intentCode,
      intentConfidence: result.intentConfidence,
      modelName: result.modelName,
      promptVersion: result.promptVersion,
      latencyMs: result.latencyMs,
      serviceMode: result.serviceMode,
      serviceNotice: result.serviceNotice,
      needsReview: result.needsReview,
      summary: result.summary,
      extracted: result.extracted,
      details: result.details,
      uncertainFields: result.uncertainFields,
    };

    res.json(payload);
  } catch (err) {
    // Catat kegagalan pemanggilan Gen AI ke database ai_parse_logs agar audit trail lengkap
    try {
      await prisma.aiParseLog.create({
        data: {
          sourceChannel,
          rawText: text,
          intent: MessageIntent.LAINNYA,
          needsReview: false,
          status: AiParseStatus.FAILED,
          modelName: err instanceof AiServiceError && err.modelName ? err.modelName : "ai-service-error",
          errorMessage: err instanceof Error ? err.message : "Unknown Gen AI error",
          createdById: req.user!.id,
        },
      });
    } catch {
      // jangan menutupi error asli jika pencatatan log gagal
    }

    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(err);
  }
});

router.post(
  "/parse-names",
  requireAdmin,
  validateBody(aiParseNamesSchema),
  async (req, res, next) => {
    try {
      const { text, product } = req.body as { text: string; product?: string };
      const rows = parseNameListText(text, product);
      if (rows.length === 0) {
        next(
          unprocessable(
            "Belum ada baris nama yang dikenali. Pastikan tiap penerima dipisahkan per baris.",
          ),
        );
        return;
      }
      res.json({ success: true, rows });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/logs", requireAdmin, validateQuery(aiLogsQuerySchema), async (req, res, next) => {
  try {
    const intent = String(req.query.intent ?? "").trim();
    const status = String(req.query.status ?? "").trim();
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 15);

    const where: Prisma.AiParseLogWhereInput = {};
    if (intent) where.intent = intent as MessageIntent;
    if (status) where.status = status as AiParseStatus;

    const [total, records] = await Promise.all([
      prisma.aiParseLog.count({ where }),
      prisma.aiParseLog.findMany({
        where,
        orderBy: [{ sourceRowRef: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          order: { select: { orderCode: true } },
        },
      }),
    ]);

    const items: AiLogItem[] = records.map((row) => ({
      id: row.id,
      orderId: row.orderId,
      orderCode: row.order?.orderCode ?? null,
      sourceChannel: row.sourceChannel,
      rawText: row.rawText,
      intent: INTENT_TO_LABEL[row.intent],
      intentCode: row.intent,
      intentConfidence: row.intentConfidence,
      status: row.status,
      modelName: row.modelName,
      errorMessage: row.errorMessage,
      needsReview: row.needsReview,
      extractedData:
        row.extractedData &&
        typeof row.extractedData === "object" &&
        !Array.isArray(row.extractedData)
          ? (row.extractedData as Record<string, unknown>)
          : null,
      createdAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    }));

    res.json({
      success: true,
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/logs/:id", requireAdmin, async (req, res, next) => {
  try {
    const logId = String(req.params.id);
    const row = await prisma.aiParseLog.findUnique({
      where: { id: logId },
      include: { order: { select: { orderCode: true } } },
    });
    if (!row) {
      next(notFound("Riwayat pemrosesan AI tidak ditemukan."));
      return;
    }

    const item: AiLogItem = {
      id: row.id,
      orderId: row.orderId,
      orderCode: row.order?.orderCode ?? null,
      sourceChannel: row.sourceChannel,
      rawText: row.rawText,
      intent: INTENT_TO_LABEL[row.intent],
      intentCode: row.intent,
      intentConfidence: row.intentConfidence,
      status: row.status,
      modelName: row.modelName,
      errorMessage: row.errorMessage,
      needsReview: row.needsReview,
      extractedData:
        row.extractedData &&
        typeof row.extractedData === "object" &&
        !Array.isArray(row.extractedData)
          ? (row.extractedData as Record<string, unknown>)
          : null,
      createdAt: row.createdAt.toISOString(),
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    };

    res.json({ success: true, log: item });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/logs/:id/status",
  requireAdmin,
  validateBody(updateAiLogStatusSchema),
  async (req, res, next) => {
    try {
      const logId = String(req.params.id);
      const { status } = req.body as { status: "DRAFT" | "REVIEWED" | "REJECTED" };

      const existing = await prisma.aiParseLog.findUnique({
        where: { id: logId },
        select: { id: true, status: true, orderId: true },
      });

      if (!existing) {
        next(notFound("Riwayat pemrosesan AI tidak ditemukan."));
        return;
      }

      if (existing.status === AiParseStatus.SAVED || existing.orderId) {
        next(
          badRequest("Riwayat yang sudah tersimpan menjadi pesanan tidak dapat diubah statusnya."),
        );
        return;
      }

      const nextStatus = status as AiParseStatus;
      const updated = await prisma.aiParseLog.update({
        where: { id: logId },
        data: {
          status: nextStatus,
          needsReview: nextStatus === AiParseStatus.DRAFT,
          reviewedAt: nextStatus === AiParseStatus.DRAFT ? null : new Date(),
        },
        include: { order: { select: { orderCode: true } } },
      });

      const item: AiLogItem = {
        id: updated.id,
        orderId: updated.orderId,
        orderCode: updated.order?.orderCode ?? null,
        sourceChannel: updated.sourceChannel,
        rawText: updated.rawText,
        intent: INTENT_TO_LABEL[updated.intent],
        intentCode: updated.intent,
        intentConfidence: updated.intentConfidence,
        status: updated.status,
        modelName: updated.modelName,
        errorMessage: updated.errorMessage,
        needsReview: updated.needsReview,
        extractedData:
          updated.extractedData &&
          typeof updated.extractedData === "object" &&
          !Array.isArray(updated.extractedData)
            ? (updated.extractedData as Record<string, unknown>)
            : null,
        createdAt: updated.createdAt.toISOString(),
        reviewedAt: updated.reviewedAt ? updated.reviewedAt.toISOString() : null,
      };

      res.json({ success: true, log: item });
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/logs/:id", requireAdmin, async (req, res, next) => {
  try {
    const logId = String(req.params.id);
    const existing = await prisma.aiParseLog.findUnique({
      where: { id: logId },
      select: { id: true },
    });

    if (!existing) {
      next(notFound("Riwayat pemrosesan AI tidak ditemukan."));
      return;
    }

    await prisma.aiParseLog.delete({ where: { id: logId } });
    res.json({ success: true, ok: true, id: logId });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// AI Automated Reports (/api/v1/ai/reports)
// ============================================================================

const ACTIVE_ORDER_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
  OrderStatus.DIKIRIM_SEBAGIAN,
];

function mapAiReport(row: {
  id: string;
  title: string;
  periodLabel: string;
  dateFrom: Date;
  dateTo: Date;
  focusPrompt: string | null;
  summary: string;
  contentMd: string;
  metrics: Prisma.JsonValue;
  modelName: string | null;
  serviceMode: string;
  createdAt: Date;
}): AiReportItem {
  return {
    id: row.id,
    title: row.title,
    periodLabel: row.periodLabel,
    dateFrom: row.dateFrom.toISOString().slice(0, 10),
    dateTo: row.dateTo.toISOString().slice(0, 10),
    focusPrompt: row.focusPrompt,
    summary: row.summary,
    contentMd: row.contentMd,
    metrics:
      row.metrics && typeof row.metrics === "object" && !Array.isArray(row.metrics)
        ? (row.metrics as Record<string, unknown>)
        : {},
    modelName: row.modelName,
    serviceMode: row.serviceMode,
    createdAt: row.createdAt.toISOString(),
  };
}

router.post(
  "/reports/generate",
  requireAdmin,
  validateBody(aiReportGenerateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        periodPreset: "7d" | "30d" | "month" | "custom";
        dateFrom?: string;
        dateTo?: string;
        focusPrompt?: string | null;
      };

      const now = new Date();
      const todayUtc = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );

      let fromDate: Date;
      let toDate: Date = todayUtc;
      let periodLabel: string;

      if (body.periodPreset === "custom" && body.dateFrom && body.dateTo) {
        fromDate = new Date(`${body.dateFrom}T00:00:00.000Z`);
        toDate = new Date(`${body.dateTo}T00:00:00.000Z`);
        periodLabel = `${body.dateFrom} s.d. ${body.dateTo}`;
      } else if (body.periodPreset === "7d") {
        fromDate = new Date(todayUtc.getTime() - 6 * 24 * 60 * 60 * 1000);
        periodLabel = "7 Hari Terakhir";
      } else if (body.periodPreset === "month") {
        fromDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        periodLabel = `Bulan ${now.toLocaleDateString("id-ID", { month: "long", year: "numeric" })}`;
      } else {
        fromDate = new Date(todayUtc.getTime() - 29 * 24 * 60 * 60 * 1000);
        periodLabel = "30 Hari Terakhir";
      }

      if (toDate < fromDate) {
        next(badRequest("Tanggal akhir laporan harus sama dengan atau setelah tanggal awal."));
        return;
      }

      const toDateEnd = new Date(toDate.getTime() + 24 * 60 * 60 * 1000 - 1);

      const [
        periodOrders,
        statusGroups,
        partialOrders,
        shipmentsInPeriod,
        totalCustomers,
        customerGroups,
        highRiskActive,
        overdueActive,
        embroideryAgg,
        waTotal,
        waAuto,
        aiLogsCount,
      ] = await Promise.all([
        prisma.order.findMany({
          where: { receivedAt: { gte: fromDate, lte: toDate } },
          select: {
            quantity: true,
            unitPrice: true,
            customerId: true,
            customerName: true,
          },
        }),
        prisma.order.groupBy({
          by: ["status"],
          _count: { _all: true },
        }),
        prisma.order.findMany({
          where: { status: OrderStatus.DIKIRIM_SEBAGIAN },
          select: { quantity: true, shippedQty: true },
        }),
        prisma.orderShipment.count({
          where: { shippedAt: { gte: fromDate, lte: toDateEnd } },
        }),
        prisma.customer.count(),
        prisma.order.groupBy({
          by: ["customerId"],
          _count: { _all: true },
          _sum: { quantity: true },
        }),
        prisma.order.count({
          where: { status: { in: ACTIVE_ORDER_STATUSES }, riskCategory: RiskCategory.TINGGI },
        }),
        prisma.order.count({
          where: { status: { in: ACTIVE_ORDER_STATUSES }, deadlineAt: { lt: todayUtc } },
        }),
        prisma.order.aggregate({
          where: {
            status: { in: ACTIVE_ORDER_STATUSES },
            product: { requiresEmbroidery: true },
          },
          _sum: { remainingQty: true },
        }),
        prisma.whatsappMessage.count({
          where: { createdAt: { gte: fromDate, lte: toDateEnd } },
        }),
        prisma.whatsappMessage.count({
          where: { createdAt: { gte: fromDate, lte: toDateEnd }, isAutoReply: true },
        }),
        prisma.aiParseLog.count({
          where: { createdAt: { gte: fromDate, lte: toDateEnd } },
        }),
      ]);

      const statusMap = new Map(statusGroups.map((g) => [g.status, g._count._all]));
      const pengajuan = statusMap.get(OrderStatus.PENGAJUAN) ?? 0;
      const diterima = statusMap.get(OrderStatus.DITERIMA) ?? 0;
      const produksi = statusMap.get(OrderStatus.PRODUKSI) ?? 0;
      const dikirimSebagian = statusMap.get(OrderStatus.DIKIRIM_SEBAGIAN) ?? 0;
      const activeTotal = pengajuan + diterima + produksi + dikirimSebagian;

      const totalQuantityInPeriod = periodOrders.reduce((s, o) => s + o.quantity, 0);
      const estimatedRevenueInPeriod = periodOrders.reduce(
        (s, o) => s + o.quantity * o.unitPrice,
        0,
      );
      const totalRemainingShipmentPcs = partialOrders.reduce(
        (s, o) => s + Math.max(0, o.quantity - o.shippedQty),
        0,
      );

      const repeatCustomers = customerGroups.filter((g) => g._count._all >= 2).length;
      const topCustomerGroups = [...customerGroups]
        .sort((a, b) => b._count._all - a._count._all || (b._sum.quantity ?? 0) - (a._sum.quantity ?? 0))
        .slice(0, 5);
      const topCustomerIds = topCustomerGroups.map((g) => g.customerId);
      const topCustomerRecords = await prisma.customer.findMany({
        where: { id: { in: topCustomerIds } },
        select: { id: true, name: true },
      });
      const custNameById = new Map(topCustomerRecords.map((c) => [c.id, c.name]));

      const metrics = {
        orders: {
          totalInPeriod: periodOrders.length,
          totalQuantityInPeriod,
          estimatedRevenueInPeriod,
          activeTotal,
          pengajuan,
          diterima,
          produksi,
          selesai: statusMap.get(OrderStatus.SELESAI) ?? 0,
          dikirim: statusMap.get(OrderStatus.DIKIRIM) ?? 0,
        },
        delivery: {
          partialDeliveryOrders: dikirimSebagian,
          totalRemainingShipmentPcs,
          shipmentsRecordedInPeriod: shipmentsInPeriod,
        },
        customers: {
          totalCustomers,
          repeatCustomers,
          topCustomers: topCustomerGroups.map((g) => ({
            name: custNameById.get(g.customerId) || "Customer",
            ordersCount: g._count._all,
            totalQty: g._sum.quantity ?? 0,
          })),
        },
        risk: {
          highRiskActive,
          overdueActive,
          activeEmbroideryBatches: Math.ceil((embroideryAgg._sum.remainingQty ?? 0) / 12),
        },
        whatsappAi: {
          whatsappMessagesInPeriod: waTotal,
          autoRepliesInPeriod: waAuto,
          aiParseLogsInPeriod: aiLogsCount,
        },
      };

      const dateFromStr = fromDate.toISOString().slice(0, 10);
      const dateToStr = toDate.toISOString().slice(0, 10);

      const generated = await generateReportWithAi({
        periodLabel,
        dateFrom: dateFromStr,
        dateTo: dateToStr,
        focusPrompt: body.focusPrompt,
        metrics,
      });

      const saved = await prisma.aiReport.create({
        data: {
          title: generated.title,
          periodLabel,
          dateFrom: fromDate,
          dateTo: toDate,
          focusPrompt: body.focusPrompt?.trim() || null,
          summary: generated.summary,
          contentMd: generated.contentMd,
          metrics: metrics as Prisma.InputJsonValue,
          modelName: generated.modelName,
          serviceMode: generated.serviceMode,
          createdById: req.user!.id,
        },
      });

      res.status(201).json({
        success: true,
        report: mapAiReport(saved),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/reports", requireAdmin, async (_req, res, next) => {
  try {
    const records = await prisma.aiReport.findMany({
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    res.json({
      success: true,
      items: records.map(mapAiReport),
      total: records.length,
    });
  } catch (err) {
    next(err);
  }
});

router.delete("/reports/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.aiReport.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      next(notFound("Laporan AI tidak ditemukan."));
      return;
    }
    await prisma.aiReport.delete({ where: { id } });
    res.json({ success: true, ok: true, id });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// Knowledge Base & Vector Search (pgvector / cosine fallback)
// ============================================================================

router.get(
  "/knowledge",
  requireAdmin,
  validateQuery(knowledgeQuerySchema),
  async (req, res, next) => {
    try {
      const q = String(req.query.q ?? "").trim();
      const categoryParam = String(req.query.category ?? "").trim();
      const limit = Number(req.query.limit ?? 12);
      const category = categoryParam ? (categoryParam as KnowledgeCategory) : undefined;

      const vectorStatus = await getVectorSearchStatus();

      if (q) {
        const search = await searchKnowledgeByVector(q, { limit, category, minScore: 0.01 });
        res.json({
          success: true,
          query: q,
          vectorStatus,
          items: search.results,
        });
        return;
      }

      const docs = await prisma.knowledgeDocument.findMany({
        where: category ? { category } : undefined,
        orderBy: { updatedAt: "desc" },
        take: limit,
      });

      res.json({
        success: true,
        query: "",
        vectorStatus,
        items: docs.map((d) => ({
          id: d.id,
          title: d.title,
          category: d.category,
          content: d.content,
          updatedAt: d.updatedAt.toISOString(),
        })),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/knowledge",
  requireAdmin,
  validateBody(knowledgeCreateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        title: string;
        category: KnowledgeCategory;
        content: string;
      };
      const saved = await upsertKnowledgeDocument(body);
      res.status(201).json({
        success: true,
        document: {
          id: saved.id,
          title: saved.title,
          category: saved.category,
          content: saved.content,
          updatedAt: saved.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/knowledge/:id", requireAdmin, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.knowledgeDocument.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      next(notFound("Dokumen basis pengetahuan tidak ditemukan."));
      return;
    }
    await prisma.knowledgeDocument.delete({ where: { id } });
    res.json({ success: true, ok: true, id });
  } catch (err) {
    next(err);
  }
});

export default router;
