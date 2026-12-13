import { Router } from "express";
import { MessageIntent, OrderStatus, RiskCategory } from "@prisma/client";
import {
  buildDsRecommendations,
  isAiRiskModelVersion,
  WEEKLY_EMBROIDERY_CAPACITY_BATCHES,
} from "../lib/risk-service";
import { mapOrderListItem, orderListInclude } from "../lib/order-mapper";
import { prisma } from "../lib/prisma";
import type { DashboardResponse } from "../lib/types";
import { requireAdmin } from "../middlewares/auth.middleware";

const router = Router();

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
  OrderStatus.DIKIRIM_SEBAGIAN,
];

router.get("/", requireAdmin, async (_req, res, next) => {
  try {
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const threeDaysLater = new Date(todayUtc.getTime() + 3 * 24 * 60 * 60 * 1000);

    const [
      statusGroups,
      approaching,
      overdue,
      workingAgg,
      embroideryAgg,
      priorityRecords,
      intentGroups,
      riskGroups,
      avgRiskAgg,
      latestRiskAssessment,
      partialOrdersAgg,
      totalCustomers,
      repeatCustomerGroups,
    ] = await Promise.all([
      prisma.order.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
      prisma.order.count({
        where: {
          status: { in: ACTIVE_STATUSES },
          deadlineAt: { gte: todayUtc, lte: threeDaysLater },
        },
      }),
      prisma.order.count({
        where: {
          status: { in: ACTIVE_STATUSES },
          deadlineAt: { lt: todayUtc },
        },
      }),
      prisma.order.aggregate({
        where: { status: { in: [OrderStatus.PRODUKSI, OrderStatus.DIKIRIM_SEBAGIAN] } },
        _sum: { remainingQty: true },
      }),
      prisma.order.aggregate({
        where: {
          status: { in: ACTIVE_STATUSES },
          product: { requiresEmbroidery: true },
        },
        _sum: { remainingQty: true },
      }),
      prisma.order.findMany({
        where: { status: { in: ACTIVE_STATUSES } },
        include: orderListInclude,
        orderBy: [{ riskScore: "desc" }, { deadlineAt: "asc" }],
        take: 5,
      }),
      prisma.aiParseLog.groupBy({
        by: ["intent"],
        _count: { _all: true },
      }),
      prisma.order.groupBy({
        by: ["riskCategory"],
        where: { status: { in: ACTIVE_STATUSES } },
        _count: { _all: true },
      }),
      prisma.order.aggregate({
        where: { status: { in: ACTIVE_STATUSES } },
        _avg: { riskScore: true },
      }),
      prisma.riskAssessment.findFirst({
        orderBy: { assessedAt: "desc" },
        select: { modelVersion: true },
      }),
      prisma.order.aggregate({
        where: { status: OrderStatus.DIKIRIM_SEBAGIAN },
        _sum: { quantity: true, shippedQty: true },
      }),
      prisma.customer.count(),
      prisma.order.groupBy({
        by: ["customerId"],
        _count: { _all: true },
      }),
    ]);

    const countByStatus = new Map<OrderStatus, number>(
      statusGroups.map((g) => [g.status, g._count._all]),
    );

    const pengajuan = countByStatus.get(OrderStatus.PENGAJUAN) ?? 0;
    const diterima = countByStatus.get(OrderStatus.DITERIMA) ?? 0;
    const produksi = countByStatus.get(OrderStatus.PRODUKSI) ?? 0;
    const selesai = countByStatus.get(OrderStatus.SELESAI) ?? 0;
    const dikirimSebagian = countByStatus.get(OrderStatus.DIKIRIM_SEBAGIAN) ?? 0;
    const dikirim = countByStatus.get(OrderStatus.DIKIRIM) ?? 0;

    const workingPcs = workingAgg._sum.remainingQty ?? 0;
    const remainingShipmentPcs = Math.max(
      0,
      (partialOrdersAgg._sum.quantity ?? 0) - (partialOrdersAgg._sum.shippedQty ?? 0),
    );
    const repeatCustomers = repeatCustomerGroups.filter((g) => g._count._all >= 2).length;
    const embroideryPcs = embroideryAgg._sum.remainingQty ?? 0;
    const activeEmbroideryBatches = Math.ceil(embroideryPcs / 12);

    const intentMap = new Map<MessageIntent, number>(
      intentGroups.map((g) => [g.intent, g._count._all]),
    );

    const riskMap = new Map<RiskCategory, number>(
      riskGroups.map((g) => [g.riskCategory, g._count._all]),
    );

    const priorityOrders = priorityRecords.map(mapOrderListItem);
    const highRiskCount = riskMap.get(RiskCategory.TINGGI) ?? 0;
    const mediumRiskCount = riskMap.get(RiskCategory.SEDANG) ?? 0;
    const lowRiskCount = riskMap.get(RiskCategory.RENDAH) ?? 0;

    const recommendations = buildDsRecommendations({
      highRiskCount,
      overdueCount: overdue,
      approachingCount: approaching,
      activeEmbroideryBatches,
      topOrder: priorityOrders[0],
    });

    const payload: DashboardResponse = {
      stats: {
        total: pengajuan + diterima + produksi + selesai + dikirimSebagian + dikirim,
        pengajuan,
        diterima,
        produksi,
        selesai,
        dikirimSebagian,
        dikirim,
        approaching,
        overdue,
        workingPcs,
        remainingShipmentPcs,
        embroideryProcesses: activeEmbroideryBatches,
        totalCustomers,
        repeatCustomers,
      },
      priorityOrders,
      intentSummary: {
        Pemesanan: intentMap.get(MessageIntent.PEMESANAN) ?? 0,
        "Tanya Produk": intentMap.get(MessageIntent.TANYA_PRODUK) ?? 0,
        Keluhan: intentMap.get(MessageIntent.KELUHAN) ?? 0,
        Lainnya: intentMap.get(MessageIntent.LAINNYA) ?? 0,
      },
      dsInsights: {
        modelVersion: latestRiskAssessment?.modelVersion || "ds-baseline-v1",
        serviceMode: isAiRiskModelVersion(latestRiskAssessment?.modelVersion) ? "live" : "fallback",
        serviceNotice: null,
        riskDistribution: {
          rendah: lowRiskCount,
          sedang: mediumRiskCount,
          tinggi: highRiskCount,
        },
        averageActiveRiskScore: Math.round(avgRiskAgg._avg.riskScore ?? 0),
        weeklyEmbroideryCapacityBatches: WEEKLY_EMBROIDERY_CAPACITY_BATCHES,
        activeEmbroideryBatches,
        capacityUtilizationPercent: Math.round(
          (activeEmbroideryBatches / WEEKLY_EMBROIDERY_CAPACITY_BATCHES) * 100,
        ),
        recommendations,
      },
    };

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

export default router;
