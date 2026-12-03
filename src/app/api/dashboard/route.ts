import { NextResponse } from "next/server";
import { MessageIntent, OrderStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapOrderListItem, orderListInclude } from "@/lib/order-mapper";
import type { DashboardResponse } from "@/lib/types";

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
];

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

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
      where: { status: OrderStatus.PRODUKSI },
      _sum: { remainingQty: true },
    }),
    prisma.order.aggregate({
      where: {
        status: OrderStatus.PRODUKSI,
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
  ]);

  const countByStatus = new Map<OrderStatus, number>(
    statusGroups.map((g) => [g.status, g._count._all]),
  );

  const pengajuan = countByStatus.get(OrderStatus.PENGAJUAN) ?? 0;
  const diterima = countByStatus.get(OrderStatus.DITERIMA) ?? 0;
  const produksi = countByStatus.get(OrderStatus.PRODUKSI) ?? 0;
  const selesai = countByStatus.get(OrderStatus.SELESAI) ?? 0;
  const dikirim = countByStatus.get(OrderStatus.DIKIRIM) ?? 0;

  const workingPcs = workingAgg._sum.remainingQty ?? 0;
  const embroideryPcs = embroideryAgg._sum.remainingQty ?? 0;

  const intentMap = new Map<MessageIntent, number>(
    intentGroups.map((g) => [g.intent, g._count._all]),
  );

  const payload: DashboardResponse = {
    stats: {
      total: pengajuan + diterima + produksi + selesai + dikirim,
      pengajuan,
      diterima,
      produksi,
      selesai,
      dikirim,
      approaching,
      overdue,
      workingPcs,
      embroideryProcesses: Math.ceil(embroideryPcs / 12),
    },
    priorityOrders: priorityRecords.map(mapOrderListItem),
    intentSummary: {
      Pemesanan: intentMap.get(MessageIntent.PEMESANAN) ?? 0,
      "Tanya Produk": intentMap.get(MessageIntent.TANYA_PRODUK) ?? 0,
      Keluhan: intentMap.get(MessageIntent.KELUHAN) ?? 0,
      Lainnya: intentMap.get(MessageIntent.LAINNYA) ?? 0,
    },
  };

  return NextResponse.json(payload);
}
