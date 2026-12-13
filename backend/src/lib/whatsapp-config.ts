import crypto from "node:crypto";
import { env } from "../config/env";
import { prisma } from "./prisma";

export type ResolvedWhatsappConfig = {
  phoneNumberId: string;
  businessAccountId: string;
  accessToken: string;
  verifyToken: string;
  appSecret: string;
  autoReplyEnabled: boolean;
  verifiedName: string | null;
  displayPhoneNumber: string | null;
  qualityRating: string | null;
  lastVerifiedAt: string | null;
  isConfigured: boolean;
  source: "database" | "env" | "unconfigured";
};

type RawWhatsappConfigRow = {
  id: string;
  phone_number_id: string | null;
  business_account_id: string | null;
  access_token: string | null;
  verify_token: string;
  app_secret: string | null;
  auto_reply_enabled: boolean;
  verified_name: string | null;
  display_phone_number: string | null;
  quality_rating: string | null;
  last_verified_at: Date | null;
};

export function maskSecret(secret: string): string {
  if (!secret) return "";
  if (secret.length <= 8) return "••••••••";
  return `${secret.slice(0, 4)}••••${secret.slice(-4)}`;
}

export async function getWhatsappConfig(): Promise<ResolvedWhatsappConfig> {
  let row: RawWhatsappConfigRow | null = null;
  try {
    const rows = await prisma.$queryRaw<RawWhatsappConfigRow[]>`
      SELECT id, phone_number_id, business_account_id, access_token, verify_token,
             app_secret, auto_reply_enabled, verified_name, display_phone_number,
             quality_rating, last_verified_at
      FROM whatsapp_configs
      WHERE id = 'default'
      LIMIT 1
    `;
    row = rows[0] ?? null;
  } catch {
    row = null;
  }

  const phoneNumberId = (row?.phone_number_id || env.whatsappPhoneNumberId || "").trim();
  const businessAccountId = (row?.business_account_id || "").trim();
  const accessToken = (row?.access_token || env.whatsappAccessToken || "").trim();
  const verifyToken = (row?.verify_token || env.whatsappVerifyToken || "gsp-apparel-wa-verify").trim();
  const appSecret = (row?.app_secret || env.whatsappAppSecret || "").trim();
  const autoReplyEnabled = row ? Boolean(row.auto_reply_enabled) : env.whatsappAutoReply;
  const isConfigured = Boolean(phoneNumberId && accessToken);

  const source: ResolvedWhatsappConfig["source"] =
    row?.phone_number_id && row?.access_token
      ? "database"
      : isConfigured
        ? "env"
        : "unconfigured";

  return {
    phoneNumberId,
    businessAccountId,
    accessToken,
    verifyToken,
    appSecret,
    autoReplyEnabled,
    verifiedName: row?.verified_name ?? null,
    displayPhoneNumber: row?.display_phone_number ?? null,
    qualityRating: row?.quality_rating ?? null,
    lastVerifiedAt: row?.last_verified_at ? row.last_verified_at.toISOString() : null,
    isConfigured,
    source,
  };
}

export async function saveWhatsappConfig(patch: {
  phoneNumberId?: string;
  businessAccountId?: string;
  accessToken?: string;
  verifyToken?: string;
  appSecret?: string;
  autoReplyEnabled?: boolean;
  verifiedName?: string | null;
  displayPhoneNumber?: string | null;
  qualityRating?: string | null;
  lastVerifiedAt?: Date | null;
}): Promise<ResolvedWhatsappConfig> {
  const current = await getWhatsappConfig();

  const nextPhoneNumberId =
    patch.phoneNumberId !== undefined ? patch.phoneNumberId.trim() : current.phoneNumberId;
  const nextBusinessAccountId =
    patch.businessAccountId !== undefined
      ? patch.businessAccountId.trim()
      : current.businessAccountId;
  const nextAccessToken =
    patch.accessToken !== undefined && patch.accessToken.trim() !== ""
      ? patch.accessToken.trim()
      : current.accessToken;
  const nextVerifyToken =
    patch.verifyToken !== undefined && patch.verifyToken.trim() !== ""
      ? patch.verifyToken.trim()
      : current.verifyToken;
  const nextAppSecret =
    patch.appSecret !== undefined && patch.appSecret.trim() !== ""
      ? patch.appSecret.trim()
      : current.appSecret;
  const nextAutoReply =
    patch.autoReplyEnabled !== undefined ? patch.autoReplyEnabled : current.autoReplyEnabled;
  const nextVerifiedName =
    patch.verifiedName !== undefined ? patch.verifiedName : current.verifiedName;
  const nextDisplayPhone =
    patch.displayPhoneNumber !== undefined ? patch.displayPhoneNumber : current.displayPhoneNumber;
  const nextQualityRating =
    patch.qualityRating !== undefined ? patch.qualityRating : current.qualityRating;
  const nextLastVerifiedAt =
    patch.lastVerifiedAt !== undefined
      ? patch.lastVerifiedAt
      : current.lastVerifiedAt
        ? new Date(current.lastVerifiedAt)
        : null;

  await prisma.$executeRaw`
    INSERT INTO whatsapp_configs (
      id, phone_number_id, business_account_id, access_token, verify_token,
      app_secret, auto_reply_enabled, verified_name, display_phone_number,
      quality_rating, last_verified_at, updated_at
    ) VALUES (
      'default',
      ${nextPhoneNumberId || null},
      ${nextBusinessAccountId || null},
      ${nextAccessToken || null},
      ${nextVerifyToken},
      ${nextAppSecret || null},
      ${nextAutoReply},
      ${nextVerifiedName},
      ${nextDisplayPhone},
      ${nextQualityRating},
      ${nextLastVerifiedAt},
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      phone_number_id = EXCLUDED.phone_number_id,
      business_account_id = EXCLUDED.business_account_id,
      access_token = EXCLUDED.access_token,
      verify_token = EXCLUDED.verify_token,
      app_secret = EXCLUDED.app_secret,
      auto_reply_enabled = EXCLUDED.auto_reply_enabled,
      verified_name = EXCLUDED.verified_name,
      display_phone_number = EXCLUDED.display_phone_number,
      quality_rating = EXCLUDED.quality_rating,
      last_verified_at = EXCLUDED.last_verified_at,
      updated_at = NOW()
  `;

  return getWhatsappConfig();
}

export function verifyMetaWebhookSignature(
  rawBody: Buffer | undefined,
  signatureHeader: string | undefined,
  appSecret: string,
): boolean {
  if (!appSecret) return true;
  if (!rawBody || !signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = `sha256=${crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const a = Buffer.from(signatureHeader, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
