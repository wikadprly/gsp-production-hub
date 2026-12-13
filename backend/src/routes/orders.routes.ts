import { Router } from "express";
import { AiParseStatus, OrderChannel, OrderStatus, Prisma } from "@prisma/client";
import {
  computeRemainingQtyByStatus,
  estimateDurationDaysForProduct,
  estimateRemainingDaysByStatus,
  evaluateOrderRisk,
} from "../lib/risk-service";
import { resolveOrCreateCustomer } from "../lib/customer-service";
import { badRequest, notFound } from "../lib/http-error";
import {
  getMaxShippableQty,
  getProducedCompletedCount,
  isValidHttpUrl,
  validateDetailRowsSync,
  validateManualStatusTransition,
} from "../lib/order-rules";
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
  createShipmentSchema,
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
  OrderStatus.DIKIRIM_SEBAGIAN,
];

const STATUS_RANK: Record<OrderStatus, number> = {
  [OrderStatus.PENGAJUAN]: 0,
  [OrderStatus.DITERIMA]: 1,
  [OrderStatus.PRODUKSI]: 2,
  [OrderStatus.SELESAI]: 3,
  [OrderStatus.DIKIRIM_SEBAGIAN]: 3,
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
    const customerIdParam = String(req.query.customerId ?? "").trim();
    const partialOnly = Boolean(req.query.partialOnly);
    const sortParam = String(req.query.sort ?? "risk").trim();
    const page = Number(req.query.page ?? 1);
    const pageSize = Number(req.query.pageSize ?? 25);

    const where: Prisma.OrderWhereInput = {};

    if (q) {
      where.OR = [
        { customerName: { contains: q, mode: "insensitive" } },
        { customer: { name: { contains: q, mode: "insensitive" } } },
        { customer: { customerCode: { contains: q, mode: "insensitive" } } },
        { taskName: { contains: q, mode: "insensitive" } },
        { orderCode: { contains: q, mode: "insensitive" } },
        { product: { name: { contains: q, mode: "insensitive" } } },
      ];
    }

    if (customerIdParam) {
      where.OR = [
        ...(where.OR ?? []),
      ];
      where.customer = {
        OR: [{ id: customerIdParam }, { customerCode: customerIdParam }],
      };
    }

    if (partialOnly) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { status: OrderStatus.DIKIRIM_SEBAGIAN },
            { allowPartialDelivery: true, status: { not: OrderStatus.DIKIRIM } },
          ],
        },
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
      customerId?: string | null;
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
      allowPartialDelivery?: boolean;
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
      next(badRequest(`Produk "${data.product}" tidak ditemukan.`));
      return;
    }

    const detailsError = validateDetailRowsSync(data.quantity, data.details);
    if (detailsError) {
      next(badRequest(detailsError));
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
    const adminId = req.user!.id;

    const created = await prisma.$transaction(async (tx) => {
      const linkedCustomer = await resolveOrCreateCustomer(tx, {
        customerId: data.customerId,
        name: data.customer,
        phone: data.customerContact,
      });
      const taskName = data.taskName?.trim() || `${linkedCustomer.name} (${orderCode})`;

      const order = await tx.order.create({
        data: {
          orderCode,
          taskName,
          customerId: linkedCustomer.id,
          customerName: linkedCustomer.name,
          customerContact: data.customerContact || linkedCustomer.phone || null,
          channel: data.channel,
          productId: product.id,
          unitPrice: data.unitPrice,
          quantity: data.quantity,
          remainingQty: data.quantity,
          shippedQty: 0,
          allowPartialDelivery: Boolean(data.allowPartialDelivery),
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
                ? "Pesanan dibuat dari hasil analisis AI"
                : data.allowPartialDelivery
                  ? "Pesanan baru dicatat admin (pengiriman bertahap diaktifkan)"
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
            customerId: linkedCustomer.id,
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
      "Sisa Produksi (pcs)",
      "Sudah Dikirim (pcs)",
      "Sisa Kirim (pcs)",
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
      r.shippedQty,
      Math.max(0, r.quantity - r.shippedQty),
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
      customerId?: string | null;
      customer?: string;
      customerContact?: string | null;
      taskName?: string;
      product?: string;
      quantity?: number;
      received?: string;
      deadline?: string;
      estimatedDurationDays?: number;
      paymentStatus?: PaymentStatusLabel;
      remaining?: number;
      unitPrice?: number;
      allowPartialDelivery?: boolean;
      channel?: OrderChannel;
      design?: string;
      notes?: string;
    };

    const nextQuantity = data.quantity ?? existing.quantity;
    if (nextQuantity <= 0) {
      next(badRequest("Jumlah pesanan wajib lebih dari 0."));
      return;
    }
    if (data.unitPrice !== undefined && data.unitPrice <= 0) {
      next(badRequest("Harga per pcs wajib lebih dari Rp0."));
      return;
    }
    if (nextQuantity < existing.shippedQty) {
      next(
        badRequest(
          `Jumlah pesanan (${nextQuantity} pcs) tidak boleh lebih kecil dari jumlah yang sudah dikirim (${existing.shippedQty} pcs).`,
        ),
      );
      return;
    }

    if (existing.items.length > 0 && nextQuantity !== existing.items.length) {
      next(
        badRequest(
          `Jumlah rincian (${existing.items.length} item) belum sesuai dengan total pesanan (${nextQuantity} pcs). Ubah jumlah melalui Rincian per Orang.`,
        ),
      );
      return;
    }

    if (
      existing.status !== OrderStatus.PENGAJUAN &&
      data.paymentStatus === "Belum Bayar"
    ) {
      next(
        badRequest(
          "Status pembayaran tidak dapat dikembalikan ke Belum Bayar setelah pesanan diterima.",
        ),
      );
      return;
    }

    if (
      (existing.status === OrderStatus.PRODUKSI ||
        existing.status === OrderStatus.SELESAI ||
        existing.status === OrderStatus.DIKIRIM_SEBAGIAN ||
        existing.status === OrderStatus.DIKIRIM) &&
      data.design !== undefined &&
      !isValidHttpUrl(data.design)
    ) {
      next(
        badRequest(
          "Tautan desain Google Drive (URL valid) tidak boleh dikosongkan setelah pesanan masuk tahap Produksi.",
        ),
      );
      return;
    }

    let nextProduct = existing.product;
    if (data.product && data.product !== existing.product.name && data.product !== existing.productId) {
      const foundProduct = await prisma.product.findFirst({
        where: {
          OR: [{ id: data.product }, { name: { equals: data.product, mode: "insensitive" } }],
        },
      });
      if (!foundProduct) {
        next(badRequest(`Produk "${data.product}" tidak ditemukan.`));
        return;
      }
      nextProduct = foundProduct;
    }

    const nextReceivedAt = data.received
      ? new Date(`${data.received}T00:00:00.000Z`)
      : existing.receivedAt;
    const nextDeadlineAt = data.deadline
      ? new Date(`${data.deadline}T00:00:00.000Z`)
      : existing.deadlineAt;

    if (nextDeadlineAt < nextReceivedAt) {
      next(badRequest("Tenggat harus sama dengan atau setelah tanggal masuk."));
      return;
    }

    const productOrQtyChanged =
      nextProduct.id !== existing.productId || nextQuantity !== existing.quantity;
    const nextEstimatedDurationDays =
      data.estimatedDurationDays ??
      (productOrQtyChanged
        ? estimateDurationDaysForProduct(
            nextQuantity,
            nextProduct.defaultMinDays,
            nextProduct.defaultMaxDays,
          )
        : existing.estimatedDurationDays);

    const nextEstimatedRemainingDays =
      data.estimatedDurationDays !== undefined || productOrQtyChanged
        ? estimateRemainingDaysByStatus(
            existing.status,
            nextEstimatedDurationDays,
            existing.estimatedRemainingDays,
          )
        : existing.estimatedRemainingDays;

    const completedItemsCount = existing.items.filter((i) => i.isCompleted).length;
    const isFinished =
      existing.status === OrderStatus.SELESAI || existing.status === OrderStatus.DIKIRIM;
    let nextRemainingQty =
      data.remaining !== undefined
        ? Math.min(nextQuantity, Math.max(0, data.remaining))
        : existing.items.length > 0
          ? isFinished
            ? 0
            : Math.max(0, nextQuantity - completedItemsCount)
          : productOrQtyChanged
            ? computeRemainingQtyByStatus(
                existing.status,
                nextQuantity,
                nextEstimatedDurationDays,
                nextEstimatedRemainingDays,
              )
            : Math.min(nextQuantity, existing.remainingQty);

    // Jika pesanan sebelumnya DIKIRIM penuh lalu jumlahnya ditambah (mis. customer reorder/tambah pcs),
    // otomatis buka kembali status menjadi DIKIRIM_SEBAGIAN agar sisa pengiriman terpantau!
    let nextStatus = existing.status;
    let nextAllowPartial =
      data.allowPartialDelivery !== undefined
        ? data.allowPartialDelivery
        : existing.allowPartialDelivery;
    if (existing.status === OrderStatus.DIKIRIM && nextQuantity > existing.shippedQty) {
      nextStatus = OrderStatus.DIKIRIM_SEBAGIAN;
      nextAllowPartial = true;
      nextRemainingQty = Math.max(1, nextQuantity - existing.shippedQty);
    }

    const shouldReassessRisk =
      productOrQtyChanged ||
      data.deadline !== undefined ||
      data.estimatedDurationDays !== undefined ||
      data.remaining !== undefined ||
      nextStatus !== existing.status;

    const now = new Date();
    const riskResult = shouldReassessRisk
      ? await evaluateOrderRisk({
          productName: nextProduct.name,
          status: nextStatus,
          quantity: nextQuantity,
          remainingQty: nextRemainingQty,
          deadlineAt: nextDeadlineAt,
          assessedAt: now,
          estimatedDurationDays: nextEstimatedDurationDays,
          estimatedRemainingDays: nextEstimatedRemainingDays,
          requiresEmbroidery: nextProduct.requiresEmbroidery,
          embroideryBatchSize: nextProduct.embroideryBatchSize,
        })
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      let nextCustomerId = existing.customerId;
      let nextCustomerName = existing.customerName;
      let nextCustomerContact =
        data.customerContact !== undefined ? data.customerContact || null : existing.customerContact;

      if (data.customerId || data.customer) {
        const linked = await resolveOrCreateCustomer(tx, {
          customerId: data.customerId,
          name: data.customer || existing.customerName,
          phone: nextCustomerContact,
        });
        nextCustomerId = linked.id;
        nextCustomerName = linked.name;
        if (data.customerContact === undefined && linked.phone) {
          nextCustomerContact = linked.phone;
        }
      }

      if (nextStatus !== existing.status) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: existing.id,
            fromStatus: existing.status,
            toStatus: nextStatus,
            note: `Jumlah pesanan diperbarui menjadi ${nextQuantity} pcs (terkirim ${existing.shippedQty} pcs, sisa kirim ${nextQuantity - existing.shippedQty} pcs).`,
            changedById: req.user!.id,
            changedAt: now,
          },
        });
      }

      if (riskResult) {
        await tx.riskAssessment.create({
          data: {
            orderId: existing.id,
            score: riskResult.score,
            category: riskResult.category,
            reason: riskResult.reason,
            factors: riskResult.factors,
            estimatedRemainingDays: nextEstimatedRemainingDays,
            deadlineAtSnapshot: nextDeadlineAt,
            statusAtSnapshot: nextStatus,
            modelVersion: riskResult.modelVersion,
            assessedAt: now,
          },
        });
      }

      return tx.order.update({
        where: { id: existing.id },
        data: {
          customerId: nextCustomerId,
          customerName: nextCustomerName,
          customerContact: nextCustomerContact,
          taskName: data.taskName?.trim() || undefined,
          productId: nextProduct.id,
          quantity: nextQuantity,
          remainingQty: nextRemainingQty,
          allowPartialDelivery: nextAllowPartial,
          status: nextStatus,
          receivedAt: nextReceivedAt,
          deadlineAt: nextDeadlineAt,
          estimatedDurationDays: nextEstimatedDurationDays,
          estimatedRemainingDays: nextEstimatedRemainingDays,
          paymentStatus: data.paymentStatus ? LABEL_TO_PAYMENT[data.paymentStatus] : undefined,
          unitPrice: data.unitPrice,
          channel: data.channel,
          designUrl: data.design !== undefined ? data.design || null : undefined,
          notes: data.notes !== undefined ? data.notes || null : undefined,
          ...(riskResult
            ? {
                riskScore: riskResult.score,
                riskCategory: riskResult.category,
                riskReason: riskResult.reason,
                riskAssessedAt: now,
              }
            : {}),
        },
        include: orderDetailInclude,
      });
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
          items: {
            select: { id: true, recipientName: true, size: true, isCompleted: true },
          },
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

      const transitionError = validateManualStatusTransition(existing, nextStatus);
      if (transitionError) {
        next(badRequest(transitionError));
        return;
      }

      const now = new Date();
      const nextRemainingDays = estimateRemainingDaysByStatus(
        nextStatus,
        existing.estimatedDurationDays,
        existing.estimatedRemainingDays,
      );
      const hasItemDetails = existing.items.length > 0;
      const completedCount = existing.items.filter((i) => i.isCompleted).length;
      const nextRemainingQty =
        nextStatus === OrderStatus.SELESAI
          ? 0
          : hasItemDetails
            ? Math.max(0, Math.min(existing.quantity, existing.quantity - completedCount))
            : computeRemainingQtyByStatus(
                nextStatus,
                existing.quantity,
                existing.estimatedDurationDays,
                nextRemainingDays,
              );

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
            note:
              note?.trim() ||
              `Status diperbarui oleh admin (${STATUS_TO_LABEL[existing.status]} → ${STATUS_TO_LABEL[nextStatus]}).`,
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

      const nextQuantity =
        syncQuantity && details.length > 0 ? details.length : existing.quantity;

      if (details.length === 0) {
        if (
          existing.status === OrderStatus.PRODUKSI ||
          existing.status === OrderStatus.SELESAI ||
          existing.status === OrderStatus.DIKIRIM_SEBAGIAN ||
          existing.status === OrderStatus.DIKIRIM
        ) {
          next(
            badRequest(
              "Rincian per orang tidak boleh dikosongkan setelah pesanan masuk tahap Produksi.",
            ),
          );
          return;
        }
      } else {
        const syncErr = validateDetailRowsSync(nextQuantity, details);
        if (syncErr) {
          next(badRequest(syncErr));
          return;
        }
      }

      if (nextQuantity < existing.shippedQty) {
        next(
          badRequest(
            `Jumlah pesanan (${nextQuantity} pcs) tidak boleh kurang dari jumlah yang sudah dikirim (${existing.shippedQty} pcs).`,
          ),
        );
        return;
      }

      const productProfile = getProductDetailProfile(existing.product.name);
      const completedCount = details.filter((row) => Boolean(row.completed)).length;

      // Integritas Data: blokir pembatalan centang selesai jika barang sudah tercatat dikirim
      if (existing.shippedQty > 0 && completedCount < existing.shippedQty) {
        next(
          badRequest(
            `Tidak dapat membatalkan centang selesai: ${existing.shippedQty} pcs sudah tercatat dikirim (minimal ${existing.shippedQty} item harus tetap selesai).`,
          ),
        );
        return;
      }

      // Integritas Data: jika status sudah SELESAI (dan belum dikirim) lalu centang dibatalkan,
      // turunkan status otomatis kembali ke PRODUKSI + catat audit trail!
      let nextStatus = existing.status;
      let statusChangeNote: string | null = null;
      if (
        existing.status === OrderStatus.SELESAI &&
        existing.shippedQty === 0 &&
        completedCount < nextQuantity
      ) {
        nextStatus = OrderStatus.PRODUKSI;
        statusChangeNote = `Status otomatis turun ke Produksi karena rincian selesai berkurang menjadi ${completedCount}/${nextQuantity} item.`;
      } else if (existing.status === OrderStatus.DIKIRIM && nextQuantity > existing.shippedQty) {
        nextStatus = OrderStatus.DIKIRIM_SEBAGIAN;
        statusChangeNote = `Status berubah ke Dikirim Sebagian karena jumlah pesanan disesuaikan menjadi ${nextQuantity} pcs (terkirim ${existing.shippedQty} pcs).`;
      }

      const nextDurationDays =
        nextQuantity !== existing.quantity
          ? estimateDurationDaysForProduct(
              nextQuantity,
              existing.product.defaultMinDays,
              existing.product.defaultMaxDays,
            )
          : existing.estimatedDurationDays;
      const nextRemainingDays =
        nextQuantity !== existing.quantity || nextStatus !== existing.status
          ? estimateRemainingDaysByStatus(
              nextStatus,
              nextDurationDays,
              existing.estimatedRemainingDays,
            )
          : existing.estimatedRemainingDays;

      const nextRemainingQty =
        details.length > 0
          ? Math.max(0, Math.min(nextQuantity, nextQuantity - completedCount))
          : computeRemainingQtyByStatus(
              nextStatus,
              nextQuantity,
              nextDurationDays,
              nextRemainingDays,
            );

      const now = new Date();
      const shouldReassessRisk =
        nextQuantity !== existing.quantity ||
        nextRemainingQty !== existing.remainingQty ||
        nextStatus !== existing.status;
      const riskResult = shouldReassessRisk
        ? await evaluateOrderRisk({
            productName: existing.product.name,
            status: nextStatus,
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
              const rowCompleted = Boolean(row.completed);
              return {
                orderId: existing.id,
                sortOrder: index + 1,
                recipientName: row.name.trim(),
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

        if (nextStatus !== existing.status && statusChangeNote) {
          await tx.orderStatusHistory.create({
            data: {
              orderId: existing.id,
              fromStatus: existing.status,
              toStatus: nextStatus,
              note: statusChangeNote,
              changedById: req.user!.id,
              changedAt: now,
            },
          });
        }

        if (riskResult) {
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
        }

        await tx.order.update({
          where: { id: existing.id },
          data: {
            status: nextStatus,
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

router.post(
  "/:id/shipments",
  requireAdmin,
  validateBody(createShipmentSchema),
  async (req, res, next) => {
    try {
      const identifier = decodeURIComponent(String(req.params.id));
      const existing = await prisma.order.findFirst({
        where: { OR: [{ orderCode: identifier }, { id: identifier }] },
        include: {
          product: true,
          shipments: true,
          items: { select: { isCompleted: true } },
        },
      });

      if (!existing) {
        next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
        return;
      }

      const body = req.body as {
        quantity: number;
        shippedAt?: string;
        recipientName?: string | null;
        courier?: string | null;
        trackingNumber?: string | null;
        notes?: string | null;
      };

      const shipCheck = getMaxShippableQty(existing);
      if (shipCheck.maxShippable <= 0) {
        next(badRequest(shipCheck.reason || "Pesanan belum memiliki item siap kirim."));
        return;
      }

      if (body.quantity > shipCheck.remainingShipment) {
        next(
          badRequest(
            `Jumlah kirim (${body.quantity} pcs) melebihi sisa pengiriman (${shipCheck.remainingShipment} pcs).`,
          ),
        );
        return;
      }

      if (body.quantity > shipCheck.maxShippable) {
        next(
          badRequest(
            `Jumlah kirim (${body.quantity} pcs) melebihi item yang selesai diproduksi (siap kirim: ${shipCheck.maxShippable} pcs dari ${shipCheck.producedCount}/${existing.quantity} selesai).`,
          ),
        );
        return;
      }

      const now = new Date();
      const shippedAt = body.shippedAt ? new Date(`${body.shippedAt}T00:00:00.000Z`) : now;
      const nextBatchNumber =
        existing.shipments.reduce((max, s) => Math.max(max, s.batchNumber), 0) + 1;
      const nextShippedQty = existing.shippedQty + body.quantity;
      const remainingAfter = Math.max(0, existing.quantity - nextShippedQty);
      const isFullyShipped = remainingAfter === 0;
      const nextStatus = isFullyShipped ? OrderStatus.DIKIRIM : OrderStatus.DIKIRIM_SEBAGIAN;
      const producedCount = shipCheck.producedCount;
      const nextRemainingQty = isFullyShipped
        ? 0
        : Math.max(0, existing.quantity - producedCount);
      const nextRemainingDays = isFullyShipped
        ? 0
        : nextRemainingQty === 0
          ? 0
          : Math.max(1, existing.estimatedRemainingDays);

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
        await tx.orderShipment.create({
          data: {
            orderId: existing.id,
            batchNumber: nextBatchNumber,
            quantity: body.quantity,
            shippedAt,
            recipientName: body.recipientName?.trim() || existing.customerName,
            courier: body.courier?.trim() || null,
            trackingNumber: body.trackingNumber?.trim() || null,
            notes: body.notes?.trim() || null,
            createdById: req.user!.id,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: existing.id,
            fromStatus: existing.status,
            toStatus: nextStatus,
            note: isFullyShipped
              ? `Catat Pengiriman tahap #${nextBatchNumber} (${body.quantity} pcs) — seluruh ${existing.quantity} pcs terkirim.`
              : `Catat Pengiriman tahap #${nextBatchNumber} (${body.quantity} pcs) — terkirim ${nextShippedQty}/${existing.quantity} pcs, sisa ${remainingAfter} pcs.`,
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

        return tx.order.update({
          where: { id: existing.id },
          data: {
            shippedQty: nextShippedQty,
            remainingQty: nextRemainingQty,
            estimatedRemainingDays: nextRemainingDays,
            allowPartialDelivery: existing.allowPartialDelivery || !isFullyShipped,
            status: nextStatus,
            riskScore: riskResult.score,
            riskCategory: riskResult.category,
            riskReason: riskResult.reason,
            riskAssessedAt: now,
          },
          include: orderDetailInclude,
        });
      });

      res.status(201).json({
        success: true,
        order: mapOrderDetail(updated),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.delete("/:id/shipments/:shipmentId", requireAdmin, async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const shipmentId = String(req.params.shipmentId);
    const existing = await prisma.order.findFirst({
      where: { OR: [{ orderCode: identifier }, { id: identifier }] },
      include: {
        product: true,
        shipments: true,
        items: { select: { isCompleted: true } },
      },
    });

    if (!existing) {
      next(notFound(`Pesanan "${identifier}" tidak ditemukan.`));
      return;
    }

    const targetShipment = existing.shipments.find((s) => s.id === shipmentId);
    if (!targetShipment) {
      next(notFound("Catatan tahap pengiriman tidak ditemukan."));
      return;
    }

    const nextShippedQty = Math.max(0, existing.shippedQty - targetShipment.quantity);
    const producedCount = getProducedCompletedCount(existing);
    const allProduced = producedCount >= existing.quantity;
    const nextStatus =
      nextShippedQty === 0
        ? allProduced
          ? OrderStatus.SELESAI
          : OrderStatus.PRODUKSI
        : nextShippedQty < existing.quantity
          ? OrderStatus.DIKIRIM_SEBAGIAN
          : OrderStatus.DIKIRIM;
    const nextRemainingQty =
      nextStatus === OrderStatus.DIKIRIM || allProduced
        ? 0
        : Math.max(1, existing.quantity - producedCount);
    const now = new Date();

    const riskResult = await evaluateOrderRisk({
      productName: existing.product.name,
      status: nextStatus,
      quantity: existing.quantity,
      remainingQty: nextRemainingQty,
      deadlineAt: existing.deadlineAt,
      assessedAt: now,
      estimatedDurationDays: existing.estimatedDurationDays,
      estimatedRemainingDays:
        nextStatus === OrderStatus.SELESAI ? 0 : Math.max(1, existing.estimatedRemainingDays || 3),
      requiresEmbroidery: existing.product.requiresEmbroidery,
      embroideryBatchSize: existing.product.embroideryBatchSize,
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.orderShipment.delete({ where: { id: shipmentId } });
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          note: `Tahap pengiriman #${targetShipment.batchNumber} (${targetShipment.quantity} pcs) dibatalkan admin.`,
          changedById: req.user!.id,
          changedAt: now,
        },
      });
      return tx.order.update({
        where: { id: existing.id },
        data: {
          shippedQty: nextShippedQty,
          remainingQty: nextRemainingQty,
          status: nextStatus,
          riskScore: riskResult.score,
          riskCategory: riskResult.category,
          riskReason: riskResult.reason,
          riskAssessedAt: now,
        },
        include: orderDetailInclude,
      });
    });

    res.json({ success: true, order: mapOrderDetail(updated) });
  } catch (err) {
    next(err);
  }
});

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
