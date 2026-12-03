import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LABEL_TO_STATUS, mapOrderDetail, orderDetailInclude } from "@/lib/order-mapper";
import {
  computeRemainingQtyByStatus,
  estimateRemainingDaysByStatus,
  evaluateOrderRisk,
} from "@/lib/risk";
import { updateOrderStatusSchema } from "@/lib/validators";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const identifier = decodeURIComponent(id);
    const existing = await prisma.order.findFirst({
      where: { OR: [{ orderCode: identifier }, { id: identifier }] },
      include: { product: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Status pesanan tidak valid." },
        { status: 400 },
      );
    }

    const nextStatus = LABEL_TO_STATUS[parsed.data.status];
    if (existing.status === nextStatus) {
      const fresh = await prisma.order.findUniqueOrThrow({
        where: { id: existing.id },
        include: orderDetailInclude,
      });
      return NextResponse.json({ order: mapOrderDetail(fresh) });
    }

    const now = new Date();
    const nextRemainingDays = estimateRemainingDaysByStatus(
      nextStatus,
      existing.estimatedDurationDays,
      existing.estimatedRemainingDays,
    );
    const nextRemainingQty = computeRemainingQtyByStatus(
      nextStatus,
      existing.quantity,
      existing.estimatedDurationDays,
      nextRemainingDays,
    );

    const riskResult = await evaluateOrderRisk({
      status: nextStatus,
      quantity: existing.quantity,
      remainingQty: nextRemainingQty,
      deadlineAt: existing.deadlineAt,
      assessedAt: now,
      estimatedDurationDays: existing.estimatedDurationDays,
      estimatedRemainingDays: nextRemainingDays,
      requiresEmbroidery: existing.product.requiresEmbroidery,
      embroideryBatchSize: existing.product.embroideryBatchSize,
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          note: parsed.data.note || null,
          changedById: auth.user.id,
          changedAt: now,
        },
      });

      await tx.riskAssessment.create({
        data: {
          orderId: existing.id,
          score: riskResult.score,
          category: riskResult.category,
          reason: riskResult.reason,
          factors: riskResult.factors,
          estimatedRemainingDays: nextRemainingDays,
          deadlineAtSnapshot: existing.deadlineAt,
          statusAtSnapshot: nextStatus,
          modelVersion: riskResult.modelVersion,
          assessedAt: now,
        },
      });

      return tx.order.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          remainingQty: nextRemainingQty,
          estimatedRemainingDays: nextRemainingDays,
          riskScore: riskResult.score,
          riskCategory: riskResult.category,
          riskReason: riskResult.reason,
          riskAssessedAt: now,
        },
        include: orderDetailInclude,
      });
    });

    return NextResponse.json({ order: mapOrderDetail(updated) });
  } catch (error) {
    console.error("PATCH /api/orders/[id]/status error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui status produksi." },
      { status: 500 },
    );
  }
}
