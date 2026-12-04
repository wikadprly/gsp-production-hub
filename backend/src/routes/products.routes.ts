import { Router } from "express";
import { prisma } from "../lib/prisma";
import { requireAdmin } from "../middlewares/auth.middleware";

const router = Router();

router.get("/", requireAdmin, async (_req, res, next) => {
  try {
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
    res.json({ success: true, items: products });
  } catch (err) {
    next(err);
  }
});

export default router;
