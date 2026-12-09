import { Router } from "express";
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
        // Model risiko dilayani ai-service yang sama (POST /risk-score); lihat genAiService.riskModelLoaded.
        riskModel: aiHealth.riskModelLoaded ? "ai_service_model" : "fallback_baseline",
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
