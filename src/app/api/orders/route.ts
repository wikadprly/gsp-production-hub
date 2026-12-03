import { NextResponse } from "next/server";
import { AiParseStatus, OrderChannel, OrderStatus, Prisma } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  LABEL_TO_PAYMENT,
  LABEL_TO_SLEEVE,
  LABEL_TO_STATUS,
  mapOrderDetail,
  mapOrderListItem,
  orderDetailInclude,
  orderListInclude,
} from "@/lib/order-mapper";
import {
  estimateDurationDaysForProduct,
  evaluateOrderRisk,
} from "@/lib/risk";
import { createOrderSchema } from "@/lib/validators";
import type { OrdersListResponse, Status } from "@/lib/types";

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
];

async function generateNextOrderCode(): Promise<string> {
  const latest = await prisma.order.findFirst({
    where: { orderCode: { startsWith: "GSP-" } },
    orderBy: { orderCode: "desc" },
    select: { orderCode: true },
  });
  const latestNum = latest ? Number(latest.orderCode.replace(/^GSP-/i, "")) : 3000;
  const nextNum = Number.isFinite(latestNum) ? latestNum + 1 : Date.now() % 100000;
  return `GSP-${String(nextNum).padStart(4, "0")}`;
}

export async function GET(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const statusParam = (searchParams.get("status") ?? "").trim();
  const deadlineParam = (searchParams.get("deadline") ?? "").trim();
  const sortParam = (searchParams.get("sort") ?? "risk").trim();
  const pageParam = Number(searchParams.get("page") ?? 1);
  const pageSizeParam = Number(searchParams.get("pageSize") ?? 25);

  const page = Number.isFinite(pageParam) && pageParam >= 1 ? Math.floor(pageParam) : 1;
  const pageSize = Number.isFinite(pageSizeParam)
    ? Math.min(100, Math.max(5, Math.floor(pageSizeParam)))
    : 25;

  const where: Prisma.OrderWhereInput = {};

  if (q) {
    where.OR = [
      { customerName: { contains: q, mode: "insensitive" } },
      { taskName: { contains: q, mode: "insensitive" } },
      { orderCode: { contains: q, mode: "insensitive" } },
      { product: { name: { contains: q, mode: "insensitive" } } },
    ];
  }

  if (statusParam && statusParam !== "Semua Status" && statusParam in LABEL_TO_STATUS) {
    where.status = LABEL_TO_STATUS[statusParam as Status];
  }

  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  if (deadlineParam === "Minggu ini" || deadlineParam === "week") {
    const sevenDaysLater = new Date(todayUtc.getTime() + 7 * 24 * 60 * 60 * 1000);
    where.deadlineAt = { gte: todayUtc, lte: sevenDaysLater };
    if (!where.status) {
      where.status = { in: ACTIVE_STATUSES };
    }
  } else if (deadlineParam === "Terlambat" || deadlineParam === "overdue") {
    where.deadlineAt = { lt: todayUtc };
    if (!where.status) {
      where.status = { in: ACTIVE_STATUSES };
    }
  }

  const orderBy: Prisma.OrderOrderByWithRelationInput[] =
    sortParam === "deadline" || sortParam === "Tenggat Terdekat"
      ? [{ deadlineAt: "asc" }, { riskScore: "desc" }]
      : sortParam === "newest" || sortParam === "Terbaru"
        ? [{ createdAt: "desc" }]
        : [{ riskScore: "desc" }, { deadlineAt: "asc" }];

  const [total, records] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      include: orderListInclude,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const payload: OrdersListResponse = {
    items: records.map(mapOrderListItem),
    total,
    page,
    pageSize,
    totalPages,
  };

  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid.",
          issues: parsed.error.issues,
        },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const product = await prisma.product.findFirst({
      where: {
        OR: [{ id: data.product }, { name: { equals: data.product, mode: "insensitive" } }],
      },
    });

    if (!product) {
      return NextResponse.json(
        { error: `Produk "${data.product}" tidak ditemukan di master produk.` },
        { status: 400 },
      );
    }

    const receivedAt = new Date(`${data.received}T00:00:00.000Z`);
    const deadlineAt = new Date(`${data.deadline}T00:00:00.000Z`);
    const estimatedDurationDays =
      data.estimatedDurationDays ??
      estimateDurationDaysForProduct(data.quantity, product.defaultMinDays, product.defaultMaxDays);
    const estimatedRemainingDays = estimatedDurationDays;
    const now = new Date();

    const riskResult = await evaluateOrderRisk({
      status: OrderStatus.PENGAJUAN,
      quantity: data.quantity,
      remainingQty: data.quantity,
      deadlineAt,
      assessedAt: now,
      estimatedDurationDays,
      estimatedRemainingDays,
      requiresEmbroidery: product.requiresEmbroidery,
      embroideryBatchSize: product.embroideryBatchSize,
    });

    const orderCode = await generateNextOrderCode();
    const taskName = data.taskName?.trim() || `${data.customer} (${orderCode})`;

    const created = await prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          orderCode,
          taskName,
          customerName: data.customer,
          customerContact: data.customerContact || null,
          channel: data.channel as OrderChannel,
          productId: product.id,
          unitPrice: data.unitPrice,
          quantity: data.quantity,
          remainingQty: data.quantity,
          status: OrderStatus.PENGAJUAN,
          paymentStatus: LABEL_TO_PAYMENT[data.paymentStatus],
          receivedAt,
          deadlineAt,
          estimatedDurationDays,
          estimatedRemainingDays,
          riskScore: riskResult.score,
          riskCategory: riskResult.category,
          riskReason: riskResult.reason,
          riskAssessedAt: now,
          designUrl: data.design || null,
          notes: data.notes || null,
          createdById: auth.user.id,
          items:
            data.details.length > 0
              ? {
                  create: data.details.map((row, idx) => ({
                    sortOrder: idx + 1,
                    recipientName: row.name,
                    size: row.size,
                    sleeve: LABEL_TO_SLEEVE[row.sleeve],
                    nameTag: row.nameTag || null,
                    logoPosition: row.logo || null,
                    extra: row.extra || null,
                    notes: row.notes || null,
                    isUncertain: Boolean(row.uncertain),
                  })),
                }
              : undefined,
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: OrderStatus.PENGAJUAN,
              note: data.aiParseLogId
                ? "Pesanan dibuat dari hasil tinjauan AI parsing"
                : "Pesanan baru dicatat admin",
              changedById: auth.user.id,
              changedAt: now,
            },
          },
          riskAssessments: {
            create: {
              score: riskResult.score,
              category: riskResult.category,
              reason: riskResult.reason,
              factors: riskResult.factors,
              estimatedRemainingDays,
              deadlineAtSnapshot: deadlineAt,
              statusAtSnapshot: OrderStatus.PENGAJUAN,
              modelVersion: riskResult.modelVersion,
              assessedAt: now,
            },
          },
        },
        include: orderDetailInclude,
      });

      if (data.aiParseLogId) {
        await tx.aiParseLog.updateMany({
          where: { id: data.aiParseLogId },
          data: {
            orderId: order.id,
            status: AiParseStatus.SAVED,
            needsReview: false,
            reviewedAt: now,
          },
        });
      }

      return order;
    });

    return NextResponse.json({ order: mapOrderDetail(created) }, { status: 201 });
  } catch (error) {
    console.error("POST /api/orders error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pesanan." },
      { status: 500 },
    );
  }
}
