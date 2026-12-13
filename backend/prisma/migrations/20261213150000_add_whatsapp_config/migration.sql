-- CreateTable: whatsapp_configs
CREATE TABLE "whatsapp_configs" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "phone_number_id" TEXT,
    "business_account_id" TEXT,
    "access_token" TEXT,
    "verify_token" TEXT NOT NULL DEFAULT 'gsp-apparel-wa-verify',
    "app_secret" TEXT,
    "auto_reply_enabled" BOOLEAN NOT NULL DEFAULT true,
    "verified_name" TEXT,
    "display_phone_number" TEXT,
    "quality_rating" TEXT,
    "last_verified_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_configs_pkey" PRIMARY KEY ("id")
);
