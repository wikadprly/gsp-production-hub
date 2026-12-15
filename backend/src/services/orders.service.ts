import { AiParseStatus, OrderChannel, OrderStatus, Prisma } from "@prisma/client";
import { resolveOrCreateCustomer } from "../lib/customer-service";
import { badRequest } from "../lib/http-error";
import { LABEL_TO_PAYMENT, LABEL_TO_SLEEVE, orderDetailInclude } from "../lib/order-mapper";
import { getProductDetailProfile, normalizeSizeForProduct } from "../lib/product-config";
import { prisma } from "../lib/prisma";
import {
  computeRemainingQtyByStatus,
  estimateDurationDaysForProduct,
  estimateRemainingDaysByStatus,
  evaluateOrderRisk,
} from "../lib/risk-service";
import { getMaxShippableQty, validateDetailRowsSync, validateManualStatusTransition } from "../lib/order-rules";
import type { DetailRow, PaymentStatusLabel, Status } from "../lib/types";
import { generateNextOrderCode, isOrderCodeConflict } from "./order-code";

export type CreateOrderInput = {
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

export async function createOrder(input: CreateOrderInput, adminId: string) {
  const product = await prisma.product.findFirst({
    where: { OR: [{ id: input.product }, { name: { equals: input.product, mode: "insensitive" } }] },
  });
  if (!product) throw badRequest(`Produk "${input.product}" tidak ditemukan.`);

  const detailsError = validateDetailRowsSync(input.quantity, input.details);
  if (detailsError) throw badRequest(detailsError);

  const productProfile = getProductDetailProfile(product.name);
  const receivedAt = new Date(`${input.received}T00:00:00.000Z`);
  const deadlineAt = new Date(`${input.deadline}T00:00:00.000Z`);
  const estimatedDurationDays =
    input.estimatedDurationDays ??
    estimateDurationDaysForProduct(input.quantity, product.defaultMinDays, product.defaultMaxDays);
  const now = new Date();

  const riskResult = await evaluateOrderRisk({
    productName: product.name,
    status: OrderStatus.PENGAJUAN,
    quantity: input.quantity,
    remainingQty: input.quantity,
    deadlineAt,
    assessedAt: now,
    estimatedDurationDays,
    estimatedRemainingDays: estimatedDurationDays,
    requiresEmbroidery: product.requiresEmbroidery,
    embroideryBatchSize: product.embroideryBatchSize,
  });

  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const orderCode = await generateNextOrderCode(tx, attempt);
        const linkedCustomer = await resolveOrCreateCustomer(tx, {
          customerId: input.customerId,
          name: input.customer,
          phone: input.customerContact,
        });
        const taskName = input.taskName?.trim() || `${linkedCustomer.name} (${orderCode})`;

        const order = await tx.order.create({
          data: {
            orderCode,
            taskName,
            customerId: linkedCustomer.id,
            customerName: linkedCustomer.name,
            customerContact: input.customerContact || linkedCustomer.phone || null,
            channel: input.channel,
            productId: product.id,
            unitPrice: input.unitPrice,
            quantity: input.quantity,
            remainingQty: input.quantity,
            shippedQty: 0,
            allowPartialDelivery: Boolean(input.allowPartialDelivery),
            status: OrderStatus.PENGAJUAN,
            paymentStatus: LABEL_TO_PAYMENT[input.paymentStatus],
            receivedAt,
            deadlineAt,
            estimatedDurationDays,
            estimatedRemainingDays: estimatedDurationDays,
            riskScore: riskResult.score,
            riskCategory: riskResult.category,
            riskReason: riskResult.reason,
            riskAssessedAt: now,
            designUrl: input.design || null,
            notes: input.notes || null,
            createdById: adminId,
            items:
              input.details.length > 0
                ? {
                    create: input.details.map((row, idx) => ({
                      sortOrder: idx + 1,
                      recipientName: row.name,
                      size: normalizeSizeForProduct(product.name, row.size),
                      sleeve: productProfile.hasSleeve ? LABEL_TO_SLEEVE[row.sleeve] : LABEL_TO_SLEEVE.Pendek,
                      nameTag: row.nameTag || null,
                      logoPosition: productProfile.hasLogoPosition ? row.logo || productProfile.defaultLogo : null,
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
                note: input.aiParseLogId
                  ? "Pesanan dibuat dari hasil analisis AI"
                  : input.allowPartialDelivery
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
                estimatedRemainingDays: estimatedDurationDays,
                deadlineAtSnapshot: deadlineAt,
                statusAtSnapshot: OrderStatus.PENGAJUAN,
                modelVersion: riskResult.modelVersion,
                assessedAt: now,
              },
            },
          },
          include: orderDetailInclude,
        });

        if (input.aiParseLogId) {
          await tx.aiParseLog.updateMany({
            where: { id: input.aiParseLogId },
            data: { orderId: order.id, customerId: linkedCustomer.id, status: AiParseStatus.SAVED, needsReview: false, reviewedAt: now },
          });
        }
        return order;
      });
      return { created, riskResult };
    } catch (err) {
      if (isOrderCodeConflict(err) && attempt < maxAttempts - 1) continue;
      throw err;
    }
  }
  throw new Error("Gagal menghasilkan kode pesanan unik. Silakan coba lagi.");
}
