import { Router } from "express";
import { env } from "../config/env";
import { checkAiServiceHealth } from "../lib/ai-service";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const [, aiHealth] = await Promise.all([prisma.$queryRaw`SELECT 1`, checkAiServiceHealth()]);

    res.json({
      success: true,
      status: "ok",
      service: "gsp-production-hub-api",
      version: "v1",
      timestamp: new Date().toISOString(),
      dependencies: {
        database: "connected",
        genAiService: aiHealth,
        dataScienceService: env.dsServiceUrl ? "configured_fastapi" : "fallback_baseline",
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
