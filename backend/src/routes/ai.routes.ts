import { Router } from "express";
import { AiParseStatus, MessageIntent, OrderChannel, Prisma } from "@prisma/client";
import { AiServiceError, parseOrderWithAi } from "../lib/ai-service";
import { AppError, badRequest, notFound, unprocessable } from "../lib/http-error";
import { parseNameListText } from "../lib/name-list-parser";
import { INTENT_TO_LABEL } from "../lib/order-mapper";
import { prisma } from "../lib/prisma";
import type { AiLogItem, AiParseResponse } from "../lib/types";
import { requireAdmin } from "../middlewares/auth.middleware";
import { validateBody, validateQuery } from "../middlewares/validate.middleware";
import {
  aiLogsQuerySchema,
  aiParseNamesSchema,
  aiParseSchema,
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

export default router;
