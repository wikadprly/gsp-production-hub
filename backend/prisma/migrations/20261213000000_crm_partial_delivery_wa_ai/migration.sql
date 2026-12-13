-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'DIKIRIM_SEBAGIAN';

-- CreateEnum
CREATE TYPE "WhatsappDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "WhatsappDeliveryStatus" AS ENUM ('RECEIVED', 'SENT', 'SIMULATED', 'FAILED');

-- CreateEnum
CREATE TYPE "KnowledgeCategory" AS ENUM ('PRODUK', 'FAQ', 'SOP', 'RIWAYAT_PESANAN');

-- CreateTable: customers
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "customer_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalized_name" TEXT NOT NULL,
    "organization" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customers_customer_code_key" ON "customers"("customer_code");
CREATE INDEX "customers_normalized_name_idx" ON "customers"("normalized_name");
CREATE INDEX "customers_phone_idx" ON "customers"("phone");
CREATE INDEX "customers_name_idx" ON "customers"("name");

-- AlterTable: orders (add customer_id nullable first for safe backfill, plus partial delivery columns)
ALTER TABLE "orders"
ADD COLUMN "customer_id" TEXT,
ADD COLUMN "shipped_qty" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "allow_partial_delivery" BOOLEAN NOT NULL DEFAULT false;

-- Backfill customers from existing orders so every order is linked to a Customer record
INSERT INTO "customers" (
    "id",
    "customer_code",
    "name",
    "normalized_name",
    "phone",
    "created_at",
    "updated_at"
)
SELECT
    'cust_' || md5(LOWER(TRIM(o."customer_name"))),
    'CUST-' || LPAD(ROW_NUMBER() OVER (ORDER BY MIN(o."created_at"), LOWER(TRIM(o."customer_name")))::text, 4, '0'),
    MIN(TRIM(o."customer_name")),
    LOWER(TRIM(o."customer_name")),
    MAX(o."customer_contact"),
    COALESCE(MIN(o."created_at"), CURRENT_TIMESTAMP),
    CURRENT_TIMESTAMP
FROM "orders" o
GROUP BY LOWER(TRIM(o."customer_name"));

UPDATE "orders" o
SET
    "customer_id" = c."id",
    "shipped_qty" = CASE WHEN o."status" = 'DIKIRIM' THEN o."quantity" ELSE 0 END
FROM "customers" c
WHERE c."normalized_name" = LOWER(TRIM(o."customer_name"));

ALTER TABLE "orders" ALTER COLUMN "customer_id" SET NOT NULL;
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

ALTER TABLE "orders"
ADD CONSTRAINT "orders_customer_id_fkey"
FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable: ai_parse_logs
ALTER TABLE "ai_parse_logs" ADD COLUMN "customer_id" TEXT;
ALTER TABLE "ai_parse_logs"
ADD CONSTRAINT "ai_parse_logs_customer_id_fkey"
FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: order_shipments (pengiriman bertahap / parsial)
CREATE TABLE "order_shipments" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "batch_number" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "shipped_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recipient_name" TEXT,
    "courier" TEXT,
    "tracking_number" TEXT,
    "notes" TEXT,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_shipments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "order_shipments_order_id_batch_number_idx" ON "order_shipments"("order_id", "batch_number");
CREATE INDEX "order_shipments_order_id_shipped_at_idx" ON "order_shipments"("order_id", "shipped_at");

ALTER TABLE "order_shipments"
ADD CONSTRAINT "order_shipments_order_id_fkey"
FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_shipments"
ADD CONSTRAINT "order_shipments_created_by_id_fkey"
FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: whatsapp_messages
CREATE TABLE "whatsapp_messages" (
    "id" TEXT NOT NULL,
    "wa_message_id" TEXT,
    "customer_id" TEXT,
    "order_id" TEXT,
    "ai_parse_log_id" TEXT,
    "phone_number" TEXT NOT NULL,
    "sender_name" TEXT,
    "direction" "WhatsappDirection" NOT NULL,
    "body" TEXT NOT NULL,
    "intent" "MessageIntent",
    "intent_confidence" DOUBLE PRECISION,
    "is_auto_reply" BOOLEAN NOT NULL DEFAULT false,
    "handoff_required" BOOLEAN NOT NULL DEFAULT false,
    "delivery_status" "WhatsappDeliveryStatus" NOT NULL DEFAULT 'RECEIVED',
    "model_name" TEXT,
    "metadata" JSONB,
    "sent_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_messages_wa_message_id_key" ON "whatsapp_messages"("wa_message_id");
CREATE INDEX "whatsapp_messages_phone_number_created_at_idx" ON "whatsapp_messages"("phone_number", "created_at" DESC);
CREATE INDEX "whatsapp_messages_customer_id_created_at_idx" ON "whatsapp_messages"("customer_id", "created_at" DESC);
CREATE INDEX "whatsapp_messages_direction_idx" ON "whatsapp_messages"("direction");

ALTER TABLE "whatsapp_messages"
ADD CONSTRAINT "whatsapp_messages_customer_id_fkey"
FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "whatsapp_messages"
ADD CONSTRAINT "whatsapp_messages_order_id_fkey"
FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "whatsapp_messages"
ADD CONSTRAINT "whatsapp_messages_sent_by_id_fkey"
FOREIGN KEY ("sent_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: ai_reports
CREATE TABLE "ai_reports" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "period_label" TEXT NOT NULL,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "focus_prompt" TEXT,
    "summary" TEXT NOT NULL,
    "content_md" TEXT NOT NULL,
    "metrics" JSONB NOT NULL,
    "model_name" TEXT,
    "service_mode" TEXT NOT NULL DEFAULT 'live',
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_reports_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_reports_created_at_idx" ON "ai_reports"("created_at" DESC);

ALTER TABLE "ai_reports"
ADD CONSTRAINT "ai_reports_created_by_id_fkey"
FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable: knowledge_documents
CREATE TABLE "knowledge_documents" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "KnowledgeCategory" NOT NULL DEFAULT 'FAQ',
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "embedding" JSONB,
    "embedding_dim" INTEGER NOT NULL DEFAULT 64,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "knowledge_documents_category_idx" ON "knowledge_documents"("category");
