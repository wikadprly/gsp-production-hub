import { NextResponse } from "next/server";
import { OrderStatus, RiskCategory } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { mapOrderListItem, orderListInclude } from "@/lib/order-mapper";
import type { QueueResponse } from "@/lib/types";

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
];

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get("limit") ?? 40);
  const limit = Number.isFinite(limitParam) ? Math.min(100, Math.max(5, Math.round(limitParam))) : 40;

  const [items, totalActive, highRiskCount, totalRemainingAgg, embroideryAgg] = await Promise.all([
    prisma.order.findMany({
      where: { status: { in: ACTIVE_STATUSES } },
      include: orderListInclude,
      orderBy: [{ riskScore: "desc" }, { deadlineAt: "asc" }],
      take: limit,
    }),
    prisma.order.count({
      where: { status: { in: ACTIVE_STATUSES } },
    }),
    prisma.order.count({
      where: {
        status: { in: ACTIVE_STATUSES },
        riskCategory: RiskCategory.TINGGI,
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
  ]);

  const totalRemainingPcs = totalRemainingAgg._sum.remainingQty ?? 0;
  const embroideryPcs = embroideryAgg._sum.remainingQty ?? 0;

  const payload: QueueResponse = {
    items: items.map(mapOrderListItem),
    summary: {
      totalActive,
      displayedCount: items.length,
      highRiskCount,
      totalRemainingPcs,
      embroideryProcesses: Math.ceil(embroideryPcs / 12),
    },
  };

  return NextResponse.json(payload);
}
