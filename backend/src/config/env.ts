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

const DEFAULT_AUTH_SECRET = "gsp-apparel-local-dev-secret-change-in-production";
const authSecret = process.env.AUTH_SECRET || DEFAULT_AUTH_SECRET;

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  corsOrigins: parseOrigins(process.env.CORS_ORIGIN),
  databaseUrl: process.env.DATABASE_URL || "",
  authSecret,
  aiServiceUrl: (process.env.AI_SERVICE_URL || "").trim().replace(/\/+$/, ""),
  aiServiceTimeoutMs: Math.max(12000, Number(process.env.AI_SERVICE_TIMEOUT_MS || 25000)),
  // Model risiko keterlambatan juga dilayani ai-service (POST {AI_SERVICE_URL}/risk-score).
  riskServiceTimeoutMs: Math.max(1000, Number(process.env.RISK_SERVICE_TIMEOUT_MS || 5000)),
  riskStrictMode: process.env.RISK_STRICT_MODE === "true" || process.env.AI_STRICT_MODE === "true",
  supabaseUrl: (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, ""),
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || "portfolio",
};

if (env.isProd && (!process.env.AUTH_SECRET || authSecret === DEFAULT_AUTH_SECRET)) {
  throw new Error("AUTH_SECRET wajib diisi dengan nilai rahasia yang kuat di production.");
}
