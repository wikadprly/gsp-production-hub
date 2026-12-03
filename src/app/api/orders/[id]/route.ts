import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { LABEL_TO_PAYMENT, mapOrderDetail, orderDetailInclude } from "@/lib/order-mapper";
import { updateOrderSchema } from "@/lib/validators";

async function findOrderByIdentifier(identifier: string) {
  return prisma.order.findFirst({
    where: {
      OR: [{ orderCode: identifier }, { id: identifier }],
    },
    include: orderDetailInclude,
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const record = await findOrderByIdentifier(decodeURIComponent(id));
  if (!record) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  }

  return NextResponse.json({ order: mapOrderDetail(record) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const existing = await findOrderByIdentifier(decodeURIComponent(id));
    if (!existing) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data pembaruan tidak valid." },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const updated = await prisma.order.update({
      where: { id: existing.id },
      data: {
        paymentStatus: data.paymentStatus ? LABEL_TO_PAYMENT[data.paymentStatus] : undefined,
        remainingQty:
          data.remaining !== undefined ? Math.min(existing.quantity, data.remaining) : undefined,
        unitPrice: data.unitPrice,
        designUrl: data.design !== undefined ? data.design || null : undefined,
        notes: data.notes !== undefined ? data.notes || null : undefined,
      },
      include: orderDetailInclude,
    });

    return NextResponse.json({ order: mapOrderDetail(updated) });
  } catch (error) {
    console.error("PATCH /api/orders/[id] error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui pesanan." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.order.findFirst({
    where: {
      OR: [{ orderCode: decodeURIComponent(id) }, { id: decodeURIComponent(id) }],
    },
    select: { id: true, orderCode: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  }

  await prisma.order.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true, id: existing.orderCode });
}
