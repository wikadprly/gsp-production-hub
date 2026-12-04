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
  dsServiceUrl: (process.env.DS_SERVICE_URL || process.env.AI_SERVICE_URL || "")
    .trim()
    .replace(/\/+$/, ""),
  aiStrictMode: process.env.AI_STRICT_MODE === "true",
  geminiApiKey: (process.env.GEMINI_API_KEY || "").trim(),
  geminiModel: (process.env.GEMINI_MODEL || "gemini-2.0-flash").trim(),
};
