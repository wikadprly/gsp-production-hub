import { Router } from "express";
import { OrderStatus, RiskCategory } from "@prisma/client";
import {
  buildDsRecommendations,
  WEEKLY_EMBROIDERY_CAPACITY_BATCHES,
} from "../lib/risk-service";
import { mapOrderListItem, orderListInclude } from "../lib/order-mapper";
import { prisma } from "../lib/prisma";
import type { QueueResponse } from "../lib/types";
import { requireAdmin } from "../middlewares/auth.middleware";
import { validateQuery } from "../middlewares/validate.middleware";
import { queueQuerySchema } from "../validators/schemas";

const router = Router();

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
  OrderStatus.DIKIRIM_SEBAGIAN,
];

router.get("/", requireAdmin, validateQuery(queueQuerySchema), async (req, res, next) => {
  try {
    const limit = Number(req.query.limit ?? 40);
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const threeDaysLater = new Date(todayUtc.getTime() + 3 * 24 * 60 * 60 * 1000);

    const [
      items,
      totalActive,
      riskGroups,
      overdueCount,
      approachingCount,
      totalRemainingAgg,
      embroideryAgg,
      latestRiskAssessment,
    ] = await Promise.all([
      prisma.order.findMany({
        where: { status: { in: ACTIVE_STATUSES } },
        include: orderListInclude,
        orderBy: [{ riskScore: "desc" }, { deadlineAt: "asc" }],
        take: limit,
      }),
      prisma.order.count({
        where: { status: { in: ACTIVE_STATUSES } },
      }),
      prisma.order.groupBy({
        by: ["riskCategory"],
        where: { status: { in: ACTIVE_STATUSES } },
        _count: { _all: true },
      }),
      prisma.order.count({
        where: { status: { in: ACTIVE_STATUSES }, deadlineAt: { lt: todayUtc } },
      }),
      prisma.order.count({
        where: {
          status: { in: ACTIVE_STATUSES },
          deadlineAt: { gte: todayUtc, lte: threeDaysLater },
        },
      }),
      prisma.order.aggregate({
        where: { status: { in: ACTIVE_STATUSES } },
        _sum: { remainingQty: true },
      }),
      prisma.order.aggregate({
        where: {
          status: { in: ACTIVE_STATUSES },
          product: { requiresEmbroidery: true },
        },
        _sum: { remainingQty: true },
      }),
      prisma.riskAssessment.findFirst({
        orderBy: { assessedAt: "desc" },
        select: { modelVersion: true },
      }),
    ]);

    const riskMap = new Map<RiskCategory, number>(
      riskGroups.map((g) => [g.riskCategory, g._count._all]),
    );
    const highRiskCount = riskMap.get(RiskCategory.TINGGI) ?? 0;
    const mediumRiskCount = riskMap.get(RiskCategory.SEDANG) ?? 0;
    const lowRiskCount = riskMap.get(RiskCategory.RENDAH) ?? 0;

    const totalRemainingPcs = totalRemainingAgg._sum.remainingQty ?? 0;
    const embroideryPcs = embroideryAgg._sum.remainingQty ?? 0;
    const embroideryProcesses = Math.ceil(embroideryPcs / 12);
    const mappedItems = items.map(mapOrderListItem);

    const payload: QueueResponse = {
      items: mappedItems,
      summary: {
        totalActive,
        displayedCount: mappedItems.length,
        highRiskCount,
        mediumRiskCount,
        lowRiskCount,
        totalRemainingPcs,
        embroideryProcesses,
        weeklyCapacityBatches: WEEKLY_EMBROIDERY_CAPACITY_BATCHES,
        modelVersion: latestRiskAssessment?.modelVersion || "ds-baseline-v1",
      },
      recommendations: buildDsRecommendations({
        highRiskCount,
        overdueCount,
        approachingCount,
        activeEmbroideryBatches: embroideryProcesses,
        topOrder: mappedItems[0],
      }),
    };

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
