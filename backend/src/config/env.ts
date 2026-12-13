import path from "node:path";
import dotenv from "dotenv";

// Muat backend/.env terlebih dahulu, lalu fallback ke root .env untuk pengembangan lokal
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

function parseOrigins(raw: string | undefined): string[] {
  if (!raw || !raw.trim()) {
    return ["http://localhost:5173", "http://localhost:3000", "http://127.0.0.1:5173"];
  }
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  databaseUrl: process.env.DATABASE_URL || "",
  authSecret: process.env.AUTH_SECRET || "gsp-apparel-local-dev-secret-change-in-production",
  aiServiceUrl: (process.env.AI_SERVICE_URL || "").trim().replace(/\/+$/, ""),
  aiServiceTimeoutMs: Math.max(12000, Number(process.env.AI_SERVICE_TIMEOUT_MS || 25000)),
  // Model risiko keterlambatan juga dilayani ai-service (POST {AI_SERVICE_URL}/risk-score).
  riskServiceTimeoutMs: Math.max(1000, Number(process.env.RISK_SERVICE_TIMEOUT_MS || 5000)),
  riskStrictMode: process.env.RISK_STRICT_MODE === "true" || process.env.AI_STRICT_MODE === "true",
  // Integrasi WhatsApp Business Cloud API (Meta)
  whatsappAccessToken: (process.env.WHATSAPP_ACCESS_TOKEN || "").trim(),
  whatsappPhoneNumberId: (process.env.WHATSAPP_PHONE_NUMBER_ID || "").trim(),
  whatsappVerifyToken: (process.env.WHATSAPP_VERIFY_TOKEN || "gsp-apparel-wa-verify").trim(),
  whatsappAppSecret: (process.env.WHATSAPP_APP_SECRET || "").trim(),
  whatsappAutoReply: process.env.WHATSAPP_AUTO_REPLY !== "false",
};
