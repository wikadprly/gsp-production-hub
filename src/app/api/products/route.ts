import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      slug: true,
      requiresEmbroidery: true,
      embroideryBatchSize: true,
      defaultMinDays: true,
      defaultMaxDays: true,
    },
  });

  return NextResponse.json({ items: products });
}
