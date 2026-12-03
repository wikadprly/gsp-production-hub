import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LABEL_TO_SLEEVE, mapOrderDetail, orderDetailInclude } from "@/lib/order-mapper";
import { updateOrderItemsSchema } from "@/lib/validators";

export async function PUT(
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
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateOrderItemsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data rincian pesanan tidak valid." },
        { status: 400 },
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderItemDetail.deleteMany({ where: { orderId: existing.id } });

      if (parsed.data.details.length > 0) {
        await tx.orderItemDetail.createMany({
          data: parsed.data.details.map((row, index) => ({
            orderId: existing.id,
            sortOrder: index + 1,
            recipientName: row.name,
            size: row.size,
            sleeve: LABEL_TO_SLEEVE[row.sleeve],
            nameTag: row.nameTag || null,
            logoPosition: row.logo || null,
            extra: row.extra || null,
            notes: row.notes || null,
            isUncertain: Boolean(row.uncertain),
          })),
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id: existing.id },
        include: orderDetailInclude,
      });
    });

    return NextResponse.json({ order: mapOrderDetail(updated) });
  } catch (error) {
    console.error("PUT /api/orders/[id]/items error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan rincian pesanan." },
      { status: 500 },
    );
  }
}
