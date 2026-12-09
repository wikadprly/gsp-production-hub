import { Router } from "express";
import { AiParseStatus, OrderChannel, OrderStatus, Prisma } from "@prisma/client";
import {
  computeRemainingQtyByStatus,
  estimateDurationDaysForProduct,
  estimateRemainingDaysByStatus,
  evaluateOrderRisk,
} from "../lib/risk-service";
import { badRequest, notFound } from "../lib/http-error";
import {
  LABEL_TO_PAYMENT,
  LABEL_TO_SLEEVE,
  LABEL_TO_STATUS,
  RISK_TO_LABEL,
  STATUS_TO_LABEL,
  mapOrderDetail,
  mapOrderListItem,
  orderDetailInclude,
  orderListInclude,
} from "../lib/order-mapper";
import { getProductDetailProfile, normalizeSizeForProduct } from "../lib/product-config";
import { prisma } from "../lib/prisma";
import type { DetailRow, OrdersListResponse, PaymentStatusLabel, Status } from "../lib/types";
import { requireAdmin } from "../middlewares/auth.middleware";
import { validateBody, validateQuery } from "../middlewares/validate.middleware";
import {
  createOrderSchema,
  ordersListQuerySchema,
  updateOrderItemsSchema,
  updateOrderSchema,
  updateOrderStatusSchema,
} from "../validators/schemas";

const router = Router();

const ACTIVE_STATUSES: OrderStatus[] = [
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
];

const STATUS_RANK: Record<OrderStatus, number> = {
  [OrderStatus.PENGAJUAN]: 0,
  [OrderStatus.DITERIMA]: 1,
  [OrderStatus.PRODUKSI]: 2,
  [OrderStatus.SELESAI]: 3,
  [OrderStatus.DIKIRIM]: 4,
};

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

async function findOrderByIdentifier(identifier: string) {
  return prisma.order.findFirst({
    where: { OR: [{ orderCode: identifier }, { id: identifier }] },
    include: orderDetailInclude,
  });
}

router.get("/", requireAdmin, validateQuery(ordersListQuerySchema), async (req, res, next) => {
  try {
    const q = String(req.query.q ?? "").trim();
    const statusParam = String(req.query.status ?? "").trim();
    const deadlineParam = String(req.query.deadline ?? "").trim();
    const sortParam = String(req.query.sort ?? "risk").trim();
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 25);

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
          ? [{ sourceRowRef: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }]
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

    res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.post("/", requireAdmin, validateBody(createOrderSchema), async (req, res, next) => {
  try {
    const data = req.body as {
      customer: string;
      taskName?: string;
      customerContact?: string;
      product: string;
      quantity: number;
      received: string;
      deadline: string;
      design: string;
      notes: string;
      unitPrice: number;
      paymentStatus: PaymentStatusLabel;
      estimatedDurationDays?: number;
      channel: OrderChannel;
      aiParseLogId?: string;
      details: DetailRow[];
    };

    const product = await prisma.product.findFirst({
      where: {
        OR: [{ id: data.product }, { name: { equals: data.product, mode: "insensitive" } }],
      },
    });

    if (!product) {
      next(badRequest(`Produk "${data.product}" tidak ditemukan di master produk.`));
      return;
    }

    if (data.details.length > data.quantity) {
      next(
        badRequest(
          `Jumlah baris rincian (${data.details.length}) melebihi jumlah pesanan (${data.quantity} pcs). Samakan jumlah pesanan atau kurangi baris rincian.`,
        ),
      );
      return;
    }

    const productProfile = getProductDetailProfile(product.name);

    const receivedAt = new Date(`${data.received}T00:00:00.000Z`);
    const deadlineAt = new Date(`${data.deadline}T00:00:00.000Z`);
    const estimatedDurationDays =
      data.estimatedDurationDays ??
      estimateDurationDaysForProduct(
        data.quantity,
        product.defaultMinDays,
        product.defaultMaxDays,
      );
    const estimatedRemainingDays = estimatedDurationDays;
    const now = new Date();

    const riskResult = await evaluateOrderRisk({
      productName: product.name,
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
    const adminId = req.user!.id;

    const created = await prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          orderCode,
          taskName,
          customerName: data.customer,
          customerContact: data.customerContact || null,
          channel: data.channel,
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
          createdById: adminId,
          items:
            data.details.length > 0
              ? {
                  create: data.details.map((row, idx) => ({
                    sortOrder: idx + 1,
                    recipientName: row.name,
                    size: normalizeSizeForProduct(product.name, row.size),
                    sleeve: productProfile.hasSleeve
                      ? LABEL_TO_SLEEVE[row.sleeve]
                      : LABEL_TO_SLEEVE.Pendek,
                    nameTag: row.nameTag || null,
                    logoPosition: productProfile.hasLogoPosition
                      ? row.logo || productProfile.defaultLogo
                      : null,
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
              changedById: adminId,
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

    res.status(201).json({
      success: true,
      order: mapOrderDetail(created),
      riskService: {
        mode: riskResult.serviceMode,
        modelVersion: riskResult.modelVersion,
        notice: riskResult.serviceNotice,
      },
    });
  } catch (err) {
    next(err);
  }
});

function csvEscape(value: unknown): string {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\n;]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function toCsv(headers: string[], rows: (string | number)[][]): string {
  const bom = "\uFEFF";
  const lines = [headers, ...rows].map((row) => row.map(csvEscape).join(","));
  return bom + lines.join("\n");
}

function formatDateId(value: Date): string {
  return value.toISOString().slice(0, 10);
}

router.get("/export", requireAdmin, validateQuery(ordersListQuerySchema), async (req, res, next) => {
  try {
    const q = String(req.query.q ?? "").trim();
    const statusParam = String(req.query.status ?? "").trim();
    const deadlineParam = String(req.query.deadline ?? "").trim();
    const sortParam = String(req.query.sort ?? "risk").trim();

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
      if (!where.status) where.status = { in: ACTIVE_STATUSES };
    } else if (deadlineParam === "Terlambat" || deadlineParam === "overdue") {
      where.deadlineAt = { lt: todayUtc };
      if (!where.status) where.status = { in: ACTIVE_STATUSES };
    }

    const orderBy: Prisma.OrderOrderByWithRelationInput[] =
      sortParam === "deadline" || sortParam === "Tenggat Terdekat"
        ? [{ deadlineAt: "asc" }, { riskScore: "desc" }]
        : sortParam === "newest" || sortParam === "Terbaru"
          ? [{ sourceRowRef: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }]
          : [{ riskScore: "desc" }, { deadlineAt: "asc" }];

    const records = await prisma.order.findMany({
      where,
      include: orderListInclude,
      orderBy,
      take: 5000,
    });

    const headers = [
      "Kode Pesanan",
      "Pemesan",
      "Produk",
      "Jumlah (pcs)",
      "Sisa (pcs)",
      "Status",
      "Pembayaran",
      "Harga Satuan (Rp)",
      "Total (Rp)",
      "Tanggal Masuk",
      "Tenggat",
      "Risiko",
      "Skor Risiko",
      "Alasan Risiko",
      "Catatan",
    ];
    const rows = records.map((r) => [
      r.orderCode,
      r.customerName,
      r.product.name,
      r.quantity,
      r.remainingQty,
      STATUS_TO_LABEL[r.status],
      r.paymentStatus === "LUNAS" ? "Lunas" : r.paymentStatus === "DP" ? "DP" : "Belum Bayar",
      r.unitPrice,
      r.unitPrice * r.quantity,
      formatDateId(r.receivedAt),
      formatDateId(r.deadlineAt),
      RISK_TO_LABEL[r.riskCategory],
      r.riskScore,
      r.riskReason ?? "",
      r.notes ?? "",
    ]);

    const csv = toCsv(headers, rows);
    const date = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="pesanan-gsp-${date}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAdmin, async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const record = await findOrderByIdentifier(identifier);
    if (!record) {
      next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
      return;
    }
    res.json({ success: true, order: mapOrderDetail(record) });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireAdmin, validateBody(updateOrderSchema), async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const existing = await findOrderByIdentifier(identifier);
    if (!existing) {
      next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
      return;
    }

    const data = req.body as {
      paymentStatus?: PaymentStatusLabel;
      remaining?: number;
      unitPrice?: number;
      design?: string;
      notes?: string;
    };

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

    res.json({ success: true, order: mapOrderDetail(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const existing = await prisma.order.findFirst({
      where: { OR: [{ orderCode: identifier }, { id: identifier }] },
      select: { id: true, orderCode: true },
    });

    if (!existing) {
      next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
      return;
    }

    await prisma.order.delete({ where: { id: existing.id } });
    res.json({ success: true, ok: true, id: existing.orderCode });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/:id/status",
  requireAdmin,
  validateBody(updateOrderStatusSchema),
  async (req, res, next) => {
    try {
      const identifier = decodeURIComponent(String(req.params.id));
      const existing = await prisma.order.findFirst({
        where: { OR: [{ orderCode: identifier }, { id: identifier }] },
        include: {
          product: true,
          items: { where: { isCompleted: true }, select: { id: true } },
          _count: { select: { items: true } },
        },
      });

      if (!existing) {
        next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
        return;
      }

      const { status: statusLabel, note } = req.body as { status: Status; note?: string };
      const nextStatus = LABEL_TO_STATUS[statusLabel];

      if (existing.status === nextStatus) {
        const fresh = await prisma.order.findUniqueOrThrow({
          where: { id: existing.id },
          include: orderDetailInclude,
        });
        res.json({ success: true, order: mapOrderDetail(fresh) });
        return;
      }

      if (STATUS_RANK[nextStatus] < STATUS_RANK[existing.status]) {
        next(
          badRequest(
            `Status produksi tidak dapat mundur dari "${STATUS_TO_LABEL[existing.status]}" ke "${STATUS_TO_LABEL[nextStatus]}". Perubahan status hanya diperbolehkan maju ke tahap berikutnya.`,
          ),
        );
        return;
      }

      const now = new Date();
      const nextRemainingDays = estimateRemainingDaysByStatus(
        nextStatus,
        existing.estimatedDurationDays,
        existing.estimatedRemainingDays,
      );
      const hasItemDetails = existing._count.items > 0;
      const completedCount = existing.items.length;
      const isFinishing = nextStatus === OrderStatus.SELESAI || nextStatus === OrderStatus.DIKIRIM;
      let nextRemainingQty = computeRemainingQtyByStatus(
        nextStatus,
        existing.quantity,
        existing.estimatedDurationDays,
        nextRemainingDays,
      );
      // Jika rincian per orang sudah ada, progress mengikuti item yang benar-benar selesai.
      if (hasItemDetails) {
        nextRemainingQty = isFinishing
          ? 0
          : Math.max(0, Math.min(existing.quantity, existing.quantity - completedCount));
      }

      const riskResult = await evaluateOrderRisk({
        productName: existing.product.name,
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
            note: note || null,
            changedById: req.user!.id,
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

        // Saat pesanan ditutup, tandai seluruh rincian per orang selesai agar konsisten.
        if (hasItemDetails && isFinishing) {
          await tx.orderItemDetail.updateMany({
            where: { orderId: existing.id, isCompleted: false },
            data: { isCompleted: true, completedAt: now },
          });
        }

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

      res.json({
        success: true,
        order: mapOrderDetail(updated),
        riskService: {
          mode: riskResult.serviceMode,
          modelVersion: riskResult.modelVersion,
          notice: riskResult.serviceNotice,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  "/:id/items",
  requireAdmin,
  validateBody(updateOrderItemsSchema),
  async (req, res, next) => {
    try {
      const identifier = decodeURIComponent(String(req.params.id));
      const existing = await prisma.order.findFirst({
        where: { OR: [{ orderCode: identifier }, { id: identifier }] },
        include: { product: true },
      });

      if (!existing) {
        next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
        return;
      }

      const { details, syncQuantity = false } = req.body as {
        details: DetailRow[];
        syncQuantity?: boolean;
      };

      if (details.length > existing.quantity && !syncQuantity) {
        next(
          badRequest(
            `Jumlah baris rincian (${details.length}) melebihi jumlah pesanan (${existing.quantity} pcs). Sesuaikan jumlah pesanan atau kurangi baris rincian.`,
          ),
        );
        return;
      }

      const productProfile = getProductDetailProfile(existing.product.name);
      const isClosed =
        existing.status === OrderStatus.SELESAI || existing.status === OrderStatus.DIKIRIM;
      const nextQuantity =
        syncQuantity && details.length > 0 ? details.length : existing.quantity;
      const completedCount = isClosed
        ? details.length
        : details.filter((row) => row.completed).length;

      const nextDurationDays =
        nextQuantity !== existing.quantity
          ? estimateDurationDaysForProduct(
              nextQuantity,
              existing.product.defaultMinDays,
              existing.product.defaultMaxDays,
            )
          : existing.estimatedDurationDays;
      const nextRemainingDays =
        nextQuantity !== existing.quantity
          ? estimateRemainingDaysByStatus(
              existing.status,
              nextDurationDays,
              existing.estimatedRemainingDays,
            )
          : existing.estimatedRemainingDays;

      const nextRemainingQty =
        details.length > 0
          ? isClosed
            ? 0
            : Math.max(0, Math.min(nextQuantity, nextQuantity - completedCount))
          : computeRemainingQtyByStatus(
              existing.status,
              nextQuantity,
              nextDurationDays,
              nextRemainingDays,
            );

      const now = new Date();
      const shouldReassessRisk =
        nextQuantity !== existing.quantity || nextRemainingQty !== existing.remainingQty;
      const riskResult = shouldReassessRisk
        ? await evaluateOrderRisk({
            productName: existing.product.name,
            status: existing.status,
            quantity: nextQuantity,
            remainingQty: nextRemainingQty,
            deadlineAt: existing.deadlineAt,
            assessedAt: now,
            estimatedDurationDays: nextDurationDays,
            estimatedRemainingDays: nextRemainingDays,
            requiresEmbroidery: existing.product.requiresEmbroidery,
            embroideryBatchSize: existing.product.embroideryBatchSize,
          })
        : null;

      const updated = await prisma.$transaction(async (tx) => {
        await tx.orderItemDetail.deleteMany({ where: { orderId: existing.id } });

        if (details.length > 0) {
          await tx.orderItemDetail.createMany({
            data: details.map((row, index) => {
              const rowCompleted = isClosed ? true : Boolean(row.completed);
              return {
                orderId: existing.id,
                sortOrder: index + 1,
                recipientName: row.name,
                size: normalizeSizeForProduct(existing.product.name, row.size),
                sleeve: productProfile.hasSleeve
                  ? LABEL_TO_SLEEVE[row.sleeve]
                  : LABEL_TO_SLEEVE.Pendek,
                nameTag: row.nameTag || null,
                logoPosition: productProfile.hasLogoPosition
                  ? row.logo || productProfile.defaultLogo
                  : null,
                extra: row.extra || null,
                notes: row.notes || null,
                isUncertain: Boolean(row.uncertain),
                isCompleted: rowCompleted,
                completedAt: rowCompleted
                  ? row.completedAt
                    ? new Date(row.completedAt)
                    : now
                  : null,
              };
            }),
          });
        }

        await tx.order.update({
          where: { id: existing.id },
          data: {
            quantity: nextQuantity,
            remainingQty: nextRemainingQty,
            estimatedDurationDays: nextDurationDays,
            estimatedRemainingDays: nextRemainingDays,
            ...(riskResult
              ? {
                  riskScore: riskResult.score,
                  riskCategory: riskResult.category,
                  riskReason: riskResult.reason,
                  riskAssessedAt: now,
                }
              : {}),
          },
        });

        return tx.order.findUniqueOrThrow({
          where: { id: existing.id },
          include: orderDetailInclude,
        });
      });

      res.json({ success: true, order: mapOrderDetail(updated) });
    } catch (err) {
      next(err);
    }
  },
);

router.post("/:id/risk/reassess", requireAdmin, async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const existing = await prisma.order.findFirst({
      where: { OR: [{ orderCode: identifier }, { id: identifier }] },
      include: { product: true },
    });

    if (!existing) {
      next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
      return;
    }

    const now = new Date();
    const riskResult = await evaluateOrderRisk({
      productName: existing.product.name,
      status: existing.status,
      quantity: existing.quantity,
      remainingQty: existing.remainingQty,
      deadlineAt: existing.deadlineAt,
      assessedAt: now,
      estimatedDurationDays: existing.estimatedDurationDays,
      estimatedRemainingDays: existing.estimatedRemainingDays,
      requiresEmbroidery: existing.product.requiresEmbroidery,
      embroideryBatchSize: existing.product.embroideryBatchSize,
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.riskAssessment.create({
        data: {
          orderId: existing.id,
          score: riskResult.score,
          category: riskResult.category,
          reason: riskResult.reason,
          factors: riskResult.factors,
          estimatedRemainingDays: existing.estimatedRemainingDays,
          deadlineAtSnapshot: existing.deadlineAt,
          statusAtSnapshot: existing.status,
          modelVersion: riskResult.modelVersion,
          assessedAt: now,
        },
      });

      return tx.order.update({
        where: { id: existing.id },
        data: {
          riskScore: riskResult.score,
          riskCategory: riskResult.category,
          riskReason: riskResult.reason,
          riskAssessedAt: now,
        },
        include: orderDetailInclude,
      });
    });

    res.json({
      success: true,
      order: mapOrderDetail(updated),
      riskService: {
        mode: riskResult.serviceMode,
        modelVersion: riskResult.modelVersion,
        notice: riskResult.serviceNotice,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
