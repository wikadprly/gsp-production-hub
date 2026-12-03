-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENGAJUAN', 'DITERIMA', 'PRODUKSI', 'SELESAI', 'DIKIRIM');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('BELUM_BAYAR', 'DP', 'LUNAS');

-- CreateEnum
CREATE TYPE "RiskCategory" AS ENUM ('RENDAH', 'SEDANG', 'TINGGI');

-- CreateEnum
CREATE TYPE "OrderChannel" AS ENUM ('WHATSAPP', 'INSTAGRAM', 'OFFLINE', 'EXCEL');

-- CreateEnum
CREATE TYPE "SleeveType" AS ENUM ('PENDEK', 'PANJANG');

-- CreateEnum
CREATE TYPE "MessageIntent" AS ENUM ('PEMESANAN', 'TANYA_PRODUK', 'KELUHAN', 'LAINNYA');

-- CreateEnum
CREATE TYPE "AiParseStatus" AS ENUM ('DRAFT', 'REVIEWED', 'SAVED', 'REJECTED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'ADMIN',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "requires_embroidery" BOOLEAN NOT NULL DEFAULT false,
    "embroidery_batch_size" INTEGER NOT NULL DEFAULT 12,
    "default_min_days" INTEGER,
    "default_max_days" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "order_code" TEXT NOT NULL,
    "task_name" TEXT NOT NULL,
    "customer_name" TEXT NOT NULL,
    "customer_contact" TEXT,
    "channel" "OrderChannel" NOT NULL DEFAULT 'WHATSAPP',
    "product_id" TEXT NOT NULL,
    "unit_price" INTEGER NOT NULL DEFAULT 0,
    "quantity" INTEGER NOT NULL,
    "remaining_qty" INTEGER NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENGAJUAN',
    "payment_status" "PaymentStatus" NOT NULL DEFAULT 'BELUM_BAYAR',
    "received_at" DATE NOT NULL,
    "deadline_at" DATE NOT NULL,
    "estimated_duration_days" INTEGER NOT NULL,
    "estimated_remaining_days" INTEGER NOT NULL,
    "risk_score" INTEGER NOT NULL DEFAULT 0,
    "risk_category" "RiskCategory" NOT NULL DEFAULT 'RENDAH',
    "risk_reason" TEXT,
    "risk_assessed_at" TIMESTAMP(3),
    "design_url" TEXT,
    "notes" TEXT,
    "source_row_ref" INTEGER,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_item_details" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "recipient_name" TEXT NOT NULL,
    "size" TEXT NOT NULL DEFAULT 'M',
    "sleeve" "SleeveType" NOT NULL DEFAULT 'PENDEK',
    "name_tag" TEXT,
    "logo_position" TEXT,
    "extra" TEXT,
    "notes" TEXT,
    "is_uncertain" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_item_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_status_histories" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "from_status" "OrderStatus",
    "to_status" "OrderStatus" NOT NULL,
    "note" TEXT,
    "changed_by_id" TEXT,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_parse_logs" (
    "id" TEXT NOT NULL,
    "order_id" TEXT,
    "source_channel" "OrderChannel" NOT NULL DEFAULT 'WHATSAPP',
    "source_row_ref" INTEGER,
    "raw_text" TEXT NOT NULL,
    "intent" "MessageIntent" NOT NULL DEFAULT 'PEMESANAN',
    "intent_confidence" DOUBLE PRECISION,
    "extracted_data" JSONB,
    "needs_review" BOOLEAN NOT NULL DEFAULT true,
    "status" "AiParseStatus" NOT NULL DEFAULT 'DRAFT',
    "model_name" TEXT,
    "error_message" TEXT,
    "created_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_parse_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_assessments" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "category" "RiskCategory" NOT NULL,
    "reason" TEXT,
    "factors" JSONB,
    "estimated_remaining_days" INTEGER NOT NULL,
    "deadline_at_snapshot" DATE NOT NULL,
    "status_at_snapshot" "OrderStatus" NOT NULL,
    "model_version" TEXT,
    "assessed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "products_name_key" ON "products"("name");

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_code_key" ON "orders"("order_code");

-- CreateIndex
CREATE UNIQUE INDEX "orders_source_row_ref_key" ON "orders"("source_row_ref");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_risk_category_risk_score_idx" ON "orders"("risk_category", "risk_score" DESC);

-- CreateIndex
CREATE INDEX "orders_deadline_at_idx" ON "orders"("deadline_at");

-- CreateIndex
CREATE INDEX "orders_received_at_idx" ON "orders"("received_at");

-- CreateIndex
CREATE INDEX "orders_product_id_idx" ON "orders"("product_id");

-- CreateIndex
CREATE INDEX "orders_customer_name_idx" ON "orders"("customer_name");

-- CreateIndex
CREATE INDEX "orders_payment_status_idx" ON "orders"("payment_status");

-- CreateIndex
CREATE INDEX "order_item_details_order_id_sort_order_idx" ON "order_item_details"("order_id", "sort_order");

-- CreateIndex
CREATE INDEX "order_status_histories_order_id_changed_at_idx" ON "order_status_histories"("order_id", "changed_at");

-- CreateIndex
CREATE INDEX "ai_parse_logs_order_id_idx" ON "ai_parse_logs"("order_id");

-- CreateIndex
CREATE INDEX "ai_parse_logs_intent_idx" ON "ai_parse_logs"("intent");

-- CreateIndex
CREATE INDEX "ai_parse_logs_status_idx" ON "ai_parse_logs"("status");

-- CreateIndex
CREATE INDEX "ai_parse_logs_source_row_ref_idx" ON "ai_parse_logs"("source_row_ref");

-- CreateIndex
CREATE INDEX "risk_assessments_order_id_assessed_at_idx" ON "risk_assessments"("order_id", "assessed_at" DESC);

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_item_details" ADD CONSTRAINT "order_item_details_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_status_histories" ADD CONSTRAINT "order_status_histories_changed_by_id_fkey" FOREIGN KEY ("changed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_parse_logs" ADD CONSTRAINT "ai_parse_logs_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_parse_logs" ADD CONSTRAINT "ai_parse_logs_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_assessments" ADD CONSTRAINT "risk_assessments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
