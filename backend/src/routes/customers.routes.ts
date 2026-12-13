import { Router } from "express";
import { OrderStatus, Prisma } from "@prisma/client";
import {
  generateNextCustomerCode,
  normalizeCustomerName,
  normalizePhoneNumber,
} from "../lib/customer-service";
import { badRequest, notFound } from "../lib/http-error";
import { mapOrderListItem, orderListInclude } from "../lib/order-mapper";
import { prisma } from "../lib/prisma";
import type { CustomerItem } from "../lib/types";
import { requireAdmin } from "../middlewares/auth.middleware";
import { validateBody, validateQuery } from "../middlewares/validate.middleware";
import {
  createCustomerSchema,
  customersListQuerySchema,
  updateCustomerSchema,
} from "../validators/schemas";

const router = Router();

const ACTIVE_ORDER_STATUSES = new Set<OrderStatus>([
  OrderStatus.PENGAJUAN,
  OrderStatus.DITERIMA,
  OrderStatus.PRODUKSI,
  OrderStatus.DIKIRIM_SEBAGIAN,
]);

type CustomerWithOrderSummary = Prisma.CustomerGetPayload<{
  include: {
    orders: {
      select: {
        id: true;
        status: true;
        quantity: true;
        unitPrice: true;
        receivedAt: true;
      };
    };
  };
}>;

function mapCustomerItem(record: CustomerWithOrderSummary): CustomerItem {
  let activeOrdersCount = 0;
  let totalQuantity = 0;
  let totalSpent = 0;
  let lastOrderAt: Date | null = null;

  for (const order of record.orders) {
    if (ACTIVE_ORDER_STATUSES.has(order.status)) activeOrdersCount += 1;
    totalQuantity += order.quantity;
    totalSpent += order.quantity * order.unitPrice;
    if (!lastOrderAt || order.receivedAt > lastOrderAt) {
      lastOrderAt = order.receivedAt;
    }
  }

  return {
    id: record.id,
    customerCode: record.customerCode,
    name: record.name,
    organization: record.organization,
    phone: record.phone,
    email: record.email,
    address: record.address,
    notes: record.notes,
    ordersCount: record.orders.length,
    activeOrdersCount,
    totalQuantity,
    totalSpent,
    isRepeatCustomer: record.orders.length >= 2,
    lastOrderAt: lastOrderAt ? lastOrderAt.toISOString().slice(0, 10) : null,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

router.get(
  "/",
  requireAdmin,
  validateQuery(customersListQuerySchema),
  async (req, res, next) => {
    try {
      const q = String(req.query.q ?? "").trim();
      const sort = String(req.query.sort ?? "recent");
      const repeatOnly = Boolean(req.query.repeatOnly);
      const page = Number(req.query.page ?? 1);
      const pageSize = Number(req.query.pageSize ?? 25);

      const where: Prisma.CustomerWhereInput = {};
      if (q) {
        where.OR = [
          { name: { contains: q, mode: "insensitive" } },
          { customerCode: { contains: q, mode: "insensitive" } },
          { organization: { contains: q, mode: "insensitive" } },
          { phone: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
        ];
      }

      const records = await prisma.customer.findMany({
        where,
        include: {
          orders: {
            select: {
              id: true,
              status: true,
              quantity: true,
              unitPrice: true,
              receivedAt: true,
            },
          },
        },
        orderBy:
          sort === "name" ? [{ name: "asc" }] : [{ updatedAt: "desc" }, { createdAt: "desc" }],
      });

      let mapped = records.map(mapCustomerItem);
      if (repeatOnly) {
        mapped = mapped.filter((c) => c.isRepeatCustomer);
      }

      if (sort === "orders") {
        mapped.sort((a, b) => b.ordersCount - a.ordersCount || b.totalQuantity - a.totalQuantity);
      } else if (sort === "recent") {
        mapped.sort((a, b) => {
          const da = a.lastOrderAt || a.updatedAt.slice(0, 10);
          const db = b.lastOrderAt || b.updatedAt.slice(0, 10);
          return db.localeCompare(da) || b.ordersCount - a.ordersCount;
        });
      }

      const total = mapped.length;
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const paged = mapped.slice((page - 1) * pageSize, page * pageSize);

      res.json({
        success: true,
        items: paged,
        total,
        repeatTotal: records.filter((r) => r.orders.length >= 2).length,
        page,
        pageSize,
        totalPages,
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post("/", requireAdmin, validateBody(createCustomerSchema), async (req, res, next) => {
  try {
    const body = req.body as {
      name: string;
      organization?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      notes?: string | null;
    };

    const normalizedName = normalizeCustomerName(body.name);
    const phone = normalizePhoneNumber(body.phone);

    const existing = await prisma.customer.findFirst({
      where: phone
        ? { OR: [{ normalizedName }, { phone }] }
        : { normalizedName },
    });

    if (existing) {
      next(
        badRequest(
          `Customer "${existing.name}" (${existing.customerCode}) sudah terdaftar. Anda dapat langsung menambahkan pesanan ke customer tersebut.`,
        ),
      );
      return;
    }

    const customerCode = await generateNextCustomerCode(prisma);
    const created = await prisma.customer.create({
      data: {
        customerCode,
        name: body.name.trim(),
        normalizedName,
        organization: body.organization?.trim() || null,
        phone,
        email: body.email?.trim() || null,
        address: body.address?.trim() || null,
        notes: body.notes?.trim() || null,
      },
      include: {
        orders: {
          select: {
            id: true,
            status: true,
            quantity: true,
            unitPrice: true,
            receivedAt: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      customer: mapCustomerItem(created),
    });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", requireAdmin, async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const record = await prisma.customer.findFirst({
      where: { OR: [{ id: identifier }, { customerCode: identifier }] },
      include: {
        orders: {
          include: orderListInclude,
          orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }],
        },
      },
    });

    if (!record) {
      next(notFound(`Customer "${identifier}" tidak ditemukan.`));
      return;
    }

    const summary = mapCustomerItem({
      ...record,
      orders: record.orders.map((o) => ({
        id: o.id,
        status: o.status,
        quantity: o.quantity,
        unitPrice: o.unitPrice,
        receivedAt: o.receivedAt,
      })),
    });

    res.json({
      success: true,
      customer: summary,
      orders: record.orders.map(mapOrderListItem),
    });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", requireAdmin, validateBody(updateCustomerSchema), async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const existing = await prisma.customer.findFirst({
      where: { OR: [{ id: identifier }, { customerCode: identifier }] },
    });

    if (!existing) {
      next(notFound(`Customer "${identifier}" tidak ditemukan.`));
      return;
    }

    const body = req.body as {
      name?: string;
      organization?: string | null;
      phone?: string | null;
      email?: string | null;
      address?: string | null;
      notes?: string | null;
    };

    const nextName = body.name ? body.name.trim() : existing.name;
    const nextPhone =
      body.phone !== undefined ? normalizePhoneNumber(body.phone) : existing.phone;

    const updated = await prisma.$transaction(async (tx) => {
      const cust = await tx.customer.update({
        where: { id: existing.id },
        data: {
          name: nextName,
          normalizedName: normalizeCustomerName(nextName),
          organization:
            body.organization !== undefined ? body.organization?.trim() || null : undefined,
          phone: body.phone !== undefined ? nextPhone : undefined,
          email: body.email !== undefined ? body.email?.trim() || null : undefined,
          address: body.address !== undefined ? body.address?.trim() || null : undefined,
          notes: body.notes !== undefined ? body.notes?.trim() || null : undefined,
        },
        include: {
          orders: {
            select: {
              id: true,
              status: true,
              quantity: true,
              unitPrice: true,
              receivedAt: true,
            },
          },
        },
      });

      // Sinkronkan nama/kontak customer pada pesanan aktif terkait agar selalu konsisten
      if (body.name || body.phone !== undefined) {
        await tx.order.updateMany({
          where: { customerId: existing.id },
          data: {
            ...(body.name ? { customerName: nextName } : {}),
            ...(body.phone !== undefined ? { customerContact: nextPhone } : {}),
          },
        });
      }

      return cust;
    });

    res.json({
      success: true,
      customer: mapCustomerItem(updated),
    });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireAdmin, async (req, res, next) => {
  try {
    const identifier = decodeURIComponent(String(req.params.id));
    const existing = await prisma.customer.findFirst({
      where: { OR: [{ id: identifier }, { customerCode: identifier }] },
      include: { _count: { select: { orders: true } } },
    });

    if (!existing) {
      next(notFound(`Customer "${identifier}" tidak ditemukan.`));
      return;
    }

    if (existing._count.orders > 0) {
      next(
        badRequest(
          `Customer "${existing.name}" masih terhubung dengan ${existing._count.orders} pesanan dan tidak dapat dihapus.`,
        ),
      );
      return;
    }

    await prisma.customer.delete({ where: { id: existing.id } });
    res.json({ success: true, ok: true, id: existing.id });
  } catch (err) {
    next(err);
  }
});

export default router;
