import { Router } from "express";
import { checkAiServiceHealth } from "../lib/ai-service";
import { prisma } from "../lib/prisma";
import { getVectorSearchStatus } from "../lib/vector-search";
import { getWhatsappConfig } from "../lib/whatsapp-config";

const router = Router();

router.get("/", async (_req, res, next) => {
  try {
    const [, aiHealth, vectorStatus, waCfg] = await Promise.all([
      prisma.$queryRaw`SELECT 1`,
      checkAiServiceHealth(),
      getVectorSearchStatus(),
      getWhatsappConfig(),
    ]);

    res.json({
      success: true,
      status: "ok",
      service: "gsp-production-hub-api",
      stack: {
        frontend: "Vite + React 19 + TypeScript",
        backend: "Express.js + TypeScript + Prisma ORM",
        database: "PostgreSQL (Supabase-ready + pgvector)",
        aiService: "FastAPI (Gemini + scikit-learn)",
      },
      version: "v1",
      timestamp: new Date().toISOString(),
      dependencies: {
        database: "connected",
        vectorSearch: vectorStatus,
        whatsappBusiness: {
          connected: waCfg.isConfigured && Boolean(waCfg.verifiedName || waCfg.lastVerifiedAt),
          cloudApiConfigured: waCfg.isConfigured,
          autoReplyEnabled: waCfg.autoReplyEnabled,
          displayPhoneNumber: waCfg.displayPhoneNumber,
          webhookPath: "/api/v1/whatsapp/webhook",
        },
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
