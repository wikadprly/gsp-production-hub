import { Router } from "express";
import { env } from "../config/env";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      status: "ok",
      service: "gsp-production-hub-api",
      version: "v1",
      timestamp: new Date().toISOString(),
      dependencies: {
        database: "connected",
        genAiService: env.aiServiceUrl
          ? "configured_fastapi"
          : env.geminiApiKey
            ? "configured_gemini"
            : "fallback_local",
        dataScienceService: env.dsServiceUrl ? "configured_fastapi" : "fallback_baseline",
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
